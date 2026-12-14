// =====================================================================
// Servidor local compatible con Supabase · SOLO PARA PRUEBAS AUTOMÁTICAS
//
// Implementa el subconjunto de las APIs de Supabase que usan la app y el
// panel (Auth/GoTrue, REST/PostgREST y Storage) sobre un Postgres real
// con las migraciones de /supabase aplicadas. Cada consulta se ejecuta con
// el rol del usuario (anon / authenticated) y sus claims JWT, de modo que
// las políticas RLS y las funciones del servidor son las reales.
//
// No sustituye a Supabase en producción. Ver docs/DESARROLLO.md.
// =====================================================================
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const PORT = Number(process.env.PORT || 54321);
const JWT_SECRET = process.env.JWT_SECRET || 'vybe-local-dev-secret-not-for-production-000000';
const DB_URL = process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54329/vybe';
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
const DATA_DIR = path.resolve(process.env.DATA_DIR || new URL('./.local-data', import.meta.url).pathname);
fs.mkdirSync(path.join(DATA_DIR, 'storage'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'outbox'), { recursive: true });

pg.types.setTypeParser(1700, (v) => Number(v)); // numeric → number (como PostgREST)
pg.types.setTypeParser(20, (v) => Number(v));   // bigint → number
pg.types.setTypeParser(1082, (v) => v);         // date → 'YYYY-MM-DD'
pg.types.setTypeParser(1186, (v) => v);         // interval → '01:00:00' (como PostgREST)
const pool = new pg.Pool({ connectionString: DB_URL, max: 8 });
// si la base de datos se recrea (dev/reset-db.sh) las conexiones caídas se descartan sin tumbar el servidor
pool.on('error', (e) => console.warn('[pg] conexión descartada:', e.message));

// ------------------------------------------------------------------ JWT
const b64u = (b) => Buffer.from(b).toString('base64url');
function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyJwt(token) {
  const [h, b, s] = String(token || '').split('.');
  if (!s) return null;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${b}`).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(s.padEnd(sig.length).slice(0, sig.length)))) return null;
  const p = JSON.parse(Buffer.from(b, 'base64url').toString());
  if (p.exp && p.exp < Date.now() / 1000) return null;
  return p;
}
export const ANON_KEY = signJwt({ role: 'anon', iss: 'vybe-local', iat: 1765000000, exp: 2081000000 });

// ------------------------------------------------------------------ utilidades HTTP
function send(res, status, body, headers = {}) {
  const h = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS',
    'access-control-expose-headers': 'content-range, x-total-count',
    ...headers,
  };
  if (body === undefined || body === null || status === 204) { res.writeHead(status, h); return res.end(); }
  if (Buffer.isBuffer(body)) { res.writeHead(status, h); return res.end(body); }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...h });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
const readBody = (req) => new Promise((ok, ko) => {
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', ko);
});
const readJson = async (req) => { const b = await readBody(req); return b.length ? JSON.parse(b.toString()) : {}; };
function claimsOf(req) {
  const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers.apikey;
  return verifyJwt(tok) || { role: 'anon' };
}
function pgError(res, e) {
  const map = { '42501': 403, '28000': 401, '23505': 409, '23503': 409, '23514': 400, 'P0001': 400, '22P02': 400, '42703': 400, '42P01': 404, '42883': 404 };
  send(res, map[e.code] || 400, { code: e.code, message: e.message, details: e.detail || null, hint: e.hint || null });
}

// Ejecuta en una transacción con el rol y los claims del solicitante (como PostgREST)
async function asUser(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const role = ['anon', 'authenticated', 'service_role'].includes(claims.role) ? claims.role : 'anon';
    await c.query(`select set_config('role', $1, true), set_config('request.jwt.claims', $2, true)`, [role, JSON.stringify(claims)]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const ident = (s) => { if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)) throw Object.assign(new Error(`identificador no válido: ${s}`), { code: '42703' }); return `"${s}"`; };

// ------------------------------------------------------------------ AUTH (GoTrue)
const refreshTokens = new Map(); // token → user id
function userJson(u) {
  return {
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email || '', phone: u.phone || '',
    email_confirmed_at: u.email_confirmed_at, phone_confirmed_at: u.phone_confirmed_at,
    confirmed_at: u.email_confirmed_at || u.phone_confirmed_at, last_sign_in_at: u.last_sign_in_at,
    app_metadata: { provider: u.email ? 'email' : 'phone', providers: [u.email ? 'email' : 'phone'] },
    user_metadata: u.raw_user_meta_data || {}, identities: [], created_at: u.created_at, updated_at: u.updated_at,
  };
}
async function session(u) {
  await pool.query('update auth.users set last_sign_in_at = now() where id = $1', [u.id]);
  const now = Math.floor(Date.now() / 1000);
  const access_token = signJwt({ sub: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, phone: u.phone, iat: now, exp: now + 3600, session_id: crypto.randomUUID() });
  const refresh_token = crypto.randomBytes(24).toString('base64url');
  refreshTokens.set(refresh_token, u.id);
  return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(u) };
}
const authErr = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg });
const getUser = async (id) => (await pool.query('select * from auth.users where id = $1', [id])).rows[0];
function outbox(kind, to, data) {
  const file = path.join(DATA_DIR, 'outbox', `${Date.now()}-${kind}.json`);
  fs.writeFileSync(file, JSON.stringify({ kind, to, ...data, at: new Date().toISOString() }, null, 2));
  console.log(`[outbox] ${kind} → ${to}`);
}
const normPhone = (p) => (p ? String(p).replace(/[^\d+]/g, '') : p);

async function auth(req, res, url) {
  const p = url.pathname.replace('/auth/v1', '');
  if (p === '/settings') return send(res, 200, { external: { email: true, phone: true }, mailer_autoconfirm: true, phone_autoconfirm: true });
  if (p === '/signup' && req.method === 'POST') {
    const b = await readJson(req);
    const email = b.email?.trim().toLowerCase() || null, phone = normPhone(b.phone) || null;
    if (!email && !phone) return authErr(res, 400, 'validation_failed', 'Falta correo o teléfono');
    if (!b.password || b.password.length < 8) return authErr(res, 422, 'weak_password', 'Password should be at least 8 characters.');
    const exists = await pool.query('select 1 from auth.users where email = $1 or phone = $2', [email, phone]);
    if (exists.rowCount) return authErr(res, 422, 'user_already_exists', 'User already registered');
    const hash = await bcrypt.hash(b.password, 10);
    const u = (await pool.query(
      `insert into auth.users (email, phone, encrypted_password, email_confirmed_at, phone_confirmed_at, raw_user_meta_data)
       values ($1, $2, $3, case when $1::text is not null then now() end, case when $2::text is not null then now() end, $4) returning *`,
      [email, phone, hash, b.data || {}])).rows[0];
    return send(res, 200, await session(u));
  }
  if (p === '/token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type'); const b = await readJson(req);
    if (grant === 'password') {
      const email = b.email?.trim().toLowerCase(), phone = normPhone(b.phone);
      const u = (await pool.query('select * from auth.users where (email = $1 and $1 is not null) or (phone = $2 and $2 is not null)', [email || null, phone || null])).rows[0];
      if (!u || !(await bcrypt.compare(b.password || '', u.encrypted_password || ''))) return authErr(res, 400, 'invalid_credentials', 'Invalid login credentials');
      return send(res, 200, await session(u));
    }
    if (grant === 'refresh_token') {
      const uid = refreshTokens.get(b.refresh_token);
      if (!uid) return authErr(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      refreshTokens.delete(b.refresh_token);
      return send(res, 200, await session(await getUser(uid)));
    }
    return authErr(res, 400, 'unsupported_grant_type', 'unsupported grant');
  }
  if (p === '/user') {
    const c = claimsOf(req); if (!c.sub) return authErr(res, 401, 'no_authorization', 'Not authenticated');
    if (req.method === 'GET') { const u = await getUser(c.sub); return u ? send(res, 200, userJson(u)) : authErr(res, 404, 'user_not_found', 'User not found'); }
    if (req.method === 'PUT') {
      const b = await readJson(req);
      if (b.password) {
        if (b.password.length < 8) return authErr(res, 422, 'weak_password', 'Password should be at least 8 characters.');
        await pool.query('update auth.users set encrypted_password = $2, updated_at = now() where id = $1', [c.sub, await bcrypt.hash(b.password, 10)]);
      }
      if (b.data) await pool.query(`update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}') || $2, updated_at = now() where id = $1`, [c.sub, b.data]);
      return send(res, 200, userJson(await getUser(c.sub)));
    }
  }
  if (p === '/logout' && req.method === 'POST') return send(res, 204);
  if (p === '/recover' && req.method === 'POST') {
    const b = await readJson(req);
    const u = (await pool.query('select * from auth.users where email = $1', [b.email?.trim().toLowerCase()])).rows[0];
    if (u) {
      const token = crypto.randomBytes(20).toString('hex');
      await pool.query('update auth.users set recovery_token = $2, recovery_sent_at = now() where id = $1', [u.id, token]);
      const redirect = url.searchParams.get('redirect_to') || b.redirect_to || 'http://localhost:5173/';
      outbox('recovery', u.email, { link: `${PUBLIC_URL}/auth/v1/verify?token=${token}&type=recovery&redirect_to=${encodeURIComponent(redirect)}` });
    }
    return send(res, 200, {}); // misma respuesta exista o no la cuenta
  }
  if (p === '/verify' && req.method === 'GET') {
    const token = url.searchParams.get('token');
    const u = (await pool.query(`select * from auth.users where recovery_token = $1 and recovery_sent_at > now() - interval '1 hour'`, [token])).rows[0];
    const redirect = url.searchParams.get('redirect_to') || 'http://localhost:5173/';
    if (!u) return send(res, 303, null, { location: `${redirect}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired` });
    await pool.query('update auth.users set recovery_token = null where id = $1', [u.id]);
    const s = await session(u);
    const frag = new URLSearchParams({ access_token: s.access_token, expires_at: s.expires_at, expires_in: s.expires_in, refresh_token: s.refresh_token, token_type: 'bearer', type: 'recovery' });
    return send(res, 303, null, { location: `${redirect}#${frag}` });
  }
  if (p === '/otp' && req.method === 'POST') { // recuperación por SMS
    const b = await readJson(req); const phone = normPhone(b.phone);
    const u = (await pool.query('select * from auth.users where phone = $1', [phone])).rows[0];
    if (u) {
      const code = String(crypto.randomInt(100000, 999999));
      await pool.query('update auth.users set recovery_token = $2, recovery_sent_at = now() where id = $1', [u.id, 'sms:' + code]);
      outbox('sms', phone, { code });
    } else if (b.create_user === false) return authErr(res, 422, 'otp_disabled', 'Signups not allowed for otp');
    return send(res, 200, {});
  }
  if (p === '/verify' && req.method === 'POST') {
    const b = await readJson(req);
    const u = (await pool.query(`select * from auth.users where phone = $1 and recovery_token = $2 and recovery_sent_at > now() - interval '10 minutes'`, [normPhone(b.phone), 'sms:' + b.token])).rows[0];
    if (!u) return authErr(res, 403, 'otp_expired', 'Token has expired or is invalid');
    await pool.query('update auth.users set recovery_token = null where id = $1', [u.id]);
    return send(res, 200, await session(u));
  }
  return authErr(res, 404, 'not_found', `auth: ruta no implementada ${req.method} ${p}`);
}

// ------------------------------------------------------------------ REST (PostgREST)
const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' };
function parseFilters(params, values) {
  const where = [];
  for (const [k, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    let v = raw, neg = false;
    if (v.startsWith('not.')) { neg = true; v = v.slice(4); }
    const dot = v.indexOf('.'); const op = v.slice(0, dot), val = v.slice(dot + 1);
    let cond;
    if (OPS[op]) { values.push(op.includes('like') ? val.replaceAll('*', '%') : val); cond = `${ident(k)} ${OPS[op]} $${values.length}`; }
    else if (op === 'in') {
      const items = val.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''));
      values.push(items); cond = `${ident(k)}::text = any($${values.length}::text[])`;
    } else if (op === 'is') { cond = `${ident(k)} is ${({ null: 'null', true: 'true', false: 'false' })[val] || 'null'}`; }
    else throw Object.assign(new Error(`operador no soportado: ${op}`), { code: '42883' });
    where.push(neg ? `not (${cond})` : cond);
  }
  return where.length ? ` where ${where.join(' and ')}` : '';
}
function parseSelect(sel) {
  if (!sel || sel === '*') return '*';
  return sel.split(',').map((c) => c.trim()).filter(Boolean).map((c) => {
    if (c.includes('(')) throw Object.assign(new Error('embeddings no soportados en el servidor local'), { code: '42703' });
    const [alias, col] = c.includes(':') ? c.split(':') : [null, c];
    return alias ? `${ident(col)} as ${ident(alias)}` : ident(col);
  }).join(', ');
}
function parseOrder(o) {
  if (!o) return '';
  return ' order by ' + o.split(',').map((part) => {
    const [col, ...mods] = part.split('.');
    return `${ident(col)} ${mods.includes('desc') ? 'desc' : 'asc'}${mods.includes('nullslast') ? ' nulls last' : mods.includes('nullsfirst') ? ' nulls first' : ''}`;
  }).join(', ');
}
function wantsSingle(req) { return (req.headers.accept || '').includes('vnd.pgrst.object'); }
function respondRows(req, res, rows, status = 200, count) {
  const headers = {};
  if (count !== undefined) headers['content-range'] = `${rows.length ? 0 : '*'}-${rows.length ? rows.length - 1 : ''}/${count}`.replace('*-/', '*/');
  if (wantsSingle(req)) {
    if (rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows`, hint: null });
    return send(res, status, rows[0], headers);
  }
  if (req.method === 'HEAD') return send(res, status, null, headers);
  return send(res, status, rows, headers);
}
const pkCache = new Map();
async function primaryKey(c, table) {
  if (pkCache.has(table)) return pkCache.get(table);
  const r = await pool.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = ('public.' || $1)::regclass and i.indisprimary`, [table]);
  const cols = r.rows.map((x) => x.attname); pkCache.set(table, cols); return cols;
}

async function rest(req, res, url) {
  const claims = claimsOf(req);
  const p = url.pathname.replace('/rest/v1/', '');
  const params = [...url.searchParams.entries()];
  const prefer = req.headers.prefer || '';
  const returnRep = prefer.includes('return=representation');
  if (p.startsWith('rpc/')) {
    const fn = p.slice(4);
    const args = req.method === 'GET' ? Object.fromEntries(params) : await readJson(req);
    const values = []; const named = Object.entries(args).map(([k, v]) => { values.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v); return `${ident(k)} := $${values.length}`; });
    const meta = (await pool.query(`select p.proretset, t.typtype from pg_proc p join pg_type t on t.oid = p.prorettype join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 limit 1`, [fn])).rows[0];
    if (!meta) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` });
    const out = await asUser(claims, (c) => c.query(`select * from public.${ident(fn)}(${named.join(', ')})`, values));
    if (meta.proretset || meta.typtype === 'c') return respondRows(req, res, out.rows);
    const v = out.rows[0] ? Object.values(out.rows[0])[0] : null;
    return send(res, 200, JSON.stringify(v));
  }
  const table = ident(p);
  const values = [];
  if (req.method === 'GET' || req.method === 'HEAD') {
    const where = parseFilters(url.searchParams, values);
    const limit = url.searchParams.get('limit'), offset = url.searchParams.get('offset');
    const sql = `select ${parseSelect(url.searchParams.get('select'))} from public.${table}${where}${parseOrder(url.searchParams.get('order'))}` +
      `${limit ? ` limit ${Number(limit)}` : ''}${offset ? ` offset ${Number(offset)}` : ''}`;
    const out = await asUser(claims, async (c) => {
      const rows = (await c.query(sql, values)).rows;
      const count = prefer.includes('count=') ? Number((await c.query(`select count(*) from public.${table}${where}`, values)).rows[0].count) : undefined;
      return { rows, count };
    });
    return respondRows(req, res, out.rows, 200, out.count);
  }
  if (req.method === 'POST') {
    let body = await readJson(req); if (!Array.isArray(body)) body = [body];
    if (!body.length) return send(res, 201, []);
    const cols = [...new Set(body.flatMap((r) => Object.keys(r)))].map(ident);
    values.push(JSON.stringify(body));
    let sql = `insert into public.${table} (${cols.join(', ')}) select ${cols.join(', ')} from json_populate_recordset(null::public.${table}, $1)`;
    if (prefer.includes('resolution=')) {
      const conflict = url.searchParams.get('on_conflict')?.split(',').map(ident) || (await primaryKey(null, p)).map(ident);
      const upd = cols.filter((c) => !conflict.includes(c));
      sql += prefer.includes('ignore-duplicates') || !upd.length
        ? ` on conflict (${conflict.join(', ')}) do nothing`
        : ` on conflict (${conflict.join(', ')}) do update set ${upd.map((c) => `${c} = excluded.${c}`).join(', ')}`;
    }
    sql += ` returning ${parseSelect(url.searchParams.get('select'))}`;
    const out = await asUser(claims, (c) => c.query(sql, values));
    return returnRep ? respondRows(req, res, out.rows, 201) : send(res, 201);
  }
  if (req.method === 'PATCH') {
    const body = await readJson(req); const cols = Object.keys(body).map(ident);
    values.push(JSON.stringify(body));
    const where = parseFilters(url.searchParams, values);
    const sql = `update public.${table} set (${cols.join(', ')}) = (select ${cols.join(', ')} from json_populate_record(null::public.${table}, $1))${where} returning ${parseSelect(url.searchParams.get('select'))}`;
    const out = await asUser(claims, (c) => c.query(cols.length === 1 ? sql.replace(/set \(([^)]+)\) = \(select ([^)]+?) from/, 'set $1 = (select $2 from') : sql, values));
    return returnRep ? respondRows(req, res, out.rows) : send(res, 204);
  }
  if (req.method === 'DELETE') {
    const where = parseFilters(url.searchParams, values);
    if (!where) return send(res, 400, { code: '21000', message: 'DELETE requires a WHERE clause' });
    const out = await asUser(claims, (c) => c.query(`delete from public.${table}${where} returning *`, values));
    return returnRep ? respondRows(req, res, out.rows) : send(res, 204);
  }
  return send(res, 405, { message: 'method not allowed' });
}

// ------------------------------------------------------------------ STORAGE
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
async function storage(req, res, url) {
  const p = decodeURIComponent(url.pathname.replace('/storage/v1', ''));
  let m;
  if ((m = p.match(/^\/object\/public\/([^/]+)\/(.+)$/)) && (req.method === 'GET' || req.method === 'HEAD')) {
    const [, bucket, name] = m;
    const b = (await pool.query('select public from storage.buckets where id = $1', [bucket])).rows[0];
    const file = path.join(DATA_DIR, 'storage', bucket, name);
    if (!b?.public || !file.startsWith(path.join(DATA_DIR, 'storage')) || !fs.existsSync(file)) return send(res, 404, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    return send(res, 200, fs.readFileSync(file), { 'content-type': MIME[path.extname(name).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
  }
  if ((m = p.match(/^\/object\/([^/]+)\/(.+)$/)) && (req.method === 'POST' || req.method === 'PUT')) {
    const [, bucket, name] = m; const claims = claimsOf(req);
    const buf = await readBody(req);
    const b = (await pool.query('select * from storage.buckets where id = $1', [bucket])).rows[0];
    if (!b) return send(res, 400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
    const ctype = (req.headers['content-type'] || '').split(';')[0];
    if (b.allowed_mime_types && !b.allowed_mime_types.includes(ctype)) return send(res, 400, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${ctype} is not supported` });
    if (b.file_size_limit && buf.length > b.file_size_limit) return send(res, 400, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
    const upsert = req.headers['x-upsert'] === 'true' || req.method === 'PUT';
    try {
      // la política RLS real de storage.objects decide si se permite
      await asUser(claims, (c) => c.query(
        `insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4)
         ${upsert ? 'on conflict (bucket_id, name) do update set updated_at = now(), metadata = excluded.metadata' : ''}`,
        [bucket, name, claims.sub || null, { size: buf.length, mimetype: ctype }]));
    } catch (e) {
      if (e.code === '23505') return send(res, 400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
    }
    const file = path.join(DATA_DIR, 'storage', bucket, name);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf);
    return send(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
  }
  if ((m = p.match(/^\/object\/([^/]+)$/)) && req.method === 'DELETE') {
    const [, bucket] = m; const { prefixes = [] } = await readJson(req); const claims = claimsOf(req);
    const out = await asUser(claims, (c) => c.query('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [bucket, prefixes]));
    for (const r of out.rows) fs.rmSync(path.join(DATA_DIR, 'storage', bucket, r.name), { force: true });
    return send(res, 200, out.rows);
  }
  return send(res, 404, { message: `storage: ruta no implementada ${req.method} ${p}` });
}

// ------------------------------------------------------------------ servidor
http.createServer(async (req, res) => {
  const url = new URL(req.url, PUBLIC_URL);
  if (req.method === 'OPTIONS') return send(res, 204);
  try {
    if (url.pathname.startsWith('/auth/v1')) return await auth(req, res, url);
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
    if (url.pathname.startsWith('/storage/v1')) return await storage(req, res, url);
    if (url.pathname === '/__outbox') {
      const files = fs.readdirSync(path.join(DATA_DIR, 'outbox')).sort();
      return send(res, 200, files.map((f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'outbox', f)))));
    }
    if (url.pathname === '/__anon_key') return send(res, 200, { anon_key: ANON_KEY });
    send(res, 404, { message: 'not found' });
  } catch (e) {
    if (e.code) return pgError(res, e);
    console.error(e); send(res, 500, { message: String(e.message || e) });
  }
}).listen(PORT, () => {
  console.log(`VYBE! servidor local en ${PUBLIC_URL}`);
  console.log(`VITE_SUPABASE_URL=${PUBLIC_URL}`);
  console.log(`VITE_SUPABASE_ANON_KEY=${ANON_KEY}`);
});
