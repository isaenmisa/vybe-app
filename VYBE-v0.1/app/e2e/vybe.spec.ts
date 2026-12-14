// =====================================================================
// VYBE! · pruebas de extremo a extremo (móvil, gestos táctiles simulados)
// Requiere: base de datos local con migraciones + semilla, servidor local
// (npm run dev:backend) y la app (npm run dev:app). Ver docs/DESARROLLO.md
// =====================================================================
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

const API = process.env.API_URL || 'http://localhost:54321';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54329/vybe' });
const PASS = 'granada2026';
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function anonKey() { return (await (await fetch(`${API}/__anon_key`)).json()).anon_key as string; }
/** Alta rápida por API (sin foto) */
async function apiUser(name = 'Prueba') {
  const email = `e2e${uniq()}@test.vybe`;
  const key = await anonKey();
  const r = await fetch(`${API}/auth/v1/signup`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS, data: { display_name: name } }) });
  expect(r.ok).toBeTruthy();
  return email;
}
async function login(page: Page, email: string, pass = PASS) {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Entrar' }).click();
  await page.locator('input[autocomplete=username]').fill(email);
  await page.locator('input[autocomplete=current-password]').fill(pass);
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('.topbar')).toBeVisible();
}
async function tokenFor(title: string) {
  return (await db.query(`select q.token from event_qr_codes q join events e on e.id = q.event_id where e.title = $1`, [title])).rows[0].token as string;
}
const tab = (page: Page, name: 'Inicio' | 'Mapa' | 'Pasaporte') => page.locator('.tabbar').getByRole('button', { name }).click();

test.afterAll(async () => { await db.end(); });

// ------------------------------------------------------------------ registro y sesión
test('registro con validación, foto de perfil y ID VYBE!', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear mi pasaporte' }).click();
  await expect(page.getByText('Añade tu fotografía de perfil')).toBeVisible();
  await expect(page.getByText('Correo no válido')).toBeVisible();
  await expect(page.getByText('Mínimo 8 caracteres')).toBeVisible();

  await page.setInputFiles('[data-testid=photo-input]', 'e2e/fixtures/face.jpg');
  await page.locator('input[autocomplete=nickname]').fill('Lucía');
  await page.locator('input[type=email]').fill(`alta${uniq()}@test.vybe`);
  await page.locator('input[autocomplete=new-password]').nth(0).fill(PASS);
  await page.locator('input[autocomplete=new-password]').nth(1).fill('otra-cosa-1');
  await page.getByRole('button', { name: 'Crear mi pasaporte' }).click();
  await expect(page.getByText('Las contraseñas no coinciden')).toBeVisible();
  await page.locator('input[autocomplete=new-password]').nth(1).fill(PASS);
  await page.getByRole('button', { name: 'Crear mi pasaporte' }).click();

  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.topbar__me img')).toHaveAttribute('src', /\/storage\/v1\/object\/public\/avatars\//);
  // la imagen se sirve de verdad
  const src = await page.locator('.topbar__me img').getAttribute('src');
  expect((await fetch(src!)).status).toBe(200);

  await tab(page, 'Pasaporte');
  await expect(page.getByTestId('public-id')).toHaveText(/^VYB-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  await expect(page.getByTestId('stamp-count')).toHaveText('0');
});

test('la sesión se recuerda al reabrir y se cierra al salir', async ({ page }) => {
  const email = await apiUser('Sesión');
  await login(page, email);
  await page.reload();
  await expect(page.locator('.topbar')).toBeVisible();
  await tab(page, 'Pasaporte');
  await page.getByLabel('Mi perfil y ajustes').click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
});

test('credenciales incorrectas y recuperación de contraseña por correo', async ({ page }) => {
  const email = await apiUser('Olvidadiza');
  await page.goto('/');
  await page.getByRole('tab', { name: 'Entrar' }).click();
  await page.locator('input[autocomplete=username]').fill(email);
  await page.locator('input[autocomplete=current-password]').fill('incorrecta-9');
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('incorrectos');

  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.locator('form input').fill(email);
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText(/recibirás un enlace/)).toBeVisible();

  const mails = await (await fetch(`${API}/__outbox`)).json() as { kind: string; to: string; link: string }[];
  const link = mails.reverse().find((m) => m.kind === 'recovery' && m.to === email)!.link;
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Nueva contraseña' })).toBeVisible();
  await page.locator('input[type=password]').nth(0).fill('nueva-clave-7');
  await page.locator('input[type=password]').nth(1).fill('nueva-clave-7');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.locator('.topbar')).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await login(page, email, 'nueva-clave-7');
});

// ------------------------------------------------------------------ pantalla principal
test('calendario: seleccionar día, desplegar con gesto e indicadores por categoría', async ({ page }) => {
  await login(page, await apiUser());
  const days = page.locator('.cal__week .day');
  await expect(days).toHaveCount(7);
  await expect(page.locator('.cal__week .day__disc').first()).toBeVisible();

  // elegir otro día de la semana actualiza el listado
  const other = days.nth(await days.nth(0).getAttribute('aria-selected') === 'true' ? 1 : 0);
  const label = await other.getAttribute('aria-label');
  await other.click();
  await expect(page.locator('.list__head .t-s')).toContainText(label!.split(',')[0]);

  // deslizar hacia abajo despliega la vista mensual
  const box = (await page.locator('.cal').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 140, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.cal')).toHaveClass(/is-expanded/);
  await expect(page.locator('.calm__name')).toBeVisible();
  await expect(page.locator('.legend li')).toHaveCount(5);
  // los indicadores usan exactamente los colores oficiales
  const colors = await page.locator('.calm__grid .day__disc').evaluateAll((els) => [...new Set(els.map((e) => getComputedStyle(e).backgroundColor))]);
  for (const c of colors) expect(['rgb(36, 91, 255)', 'rgb(255, 224, 0)', 'rgb(57, 231, 95)', 'rgb(255, 105, 0)', 'rgb(255, 45, 170)']).toContain(c);
  // y hacia arriba lo pliega
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.cal')).not.toHaveClass(/is-expanded/);
});

test('filtro por categoría y Destacados', async ({ page }) => {
  await login(page, await apiUser());
  await expect(page.locator('.ecard').first()).toBeVisible();
  await page.locator('.cats').getByRole('button', { name: 'Arte' }).click();
  for (const cat of await page.locator('.ecard__cat span').allInnerTexts()) expect(cat.toUpperCase()).toBe('ARTE');
  await page.locator('.cats').getByRole('button', { name: 'Destacados' }).click();
  const n = await page.locator('.ecard').count();
  expect(await page.locator('.ecard__flag').count()).toBe(n);
});

test('buscador por barrio y espacio, ficha completa y favoritos persistentes', async ({ page }) => {
  await login(page, await apiUser());
  await page.getByLabel('Buscar eventos').click();
  await page.getByLabel('Buscar', { exact: true }).fill('albaicin');
  await expect(page.locator('.ritem').first()).toContainText(/Albaicín/i);
  await page.getByLabel('Buscar', { exact: true }).fill('planta baja');
  await expect(page.locator('.ritem').first()).toContainText('Sala Planta Baja');
  await page.locator('.ritem').first().click();
  await expect(page.locator('.detail__title')).toBeVisible();
  await expect(page.locator('.detail__facts')).toContainText('Sala Planta Baja');
  const title = await page.locator('.detail__title').innerText();
  await page.locator('.detail').getByRole('button', { name: 'Guardar en favoritos' }).click();
  await expect(page.locator('.detail').getByRole('button', { name: 'Quitar de favoritos' })).toBeVisible();

  // al reabrir la ficha sigue indicando que está guardado
  await page.reload();
  await expect(page.locator('.detail').getByRole('button', { name: 'Quitar de favoritos' })).toBeVisible();
  await page.goto('/pasaporte');
  await page.getByLabel('Mi perfil y ajustes').click();
  await page.getByRole('button', { name: 'Eventos guardados' }).click();
  await expect(page.locator('.profile-sheet')).toContainText(title);
});

// ------------------------------------------------------------------ QR, sellos y Pasaporte
test('validación QR en servidor: código inválido, sello conseguido y sin duplicados', async ({ page }) => {
  await login(page, await apiUser());
  await page.goto('/escanear');
  await page.getByRole('button', { name: 'Escribir el código' }).click();
  await page.locator('.scanner input').fill('codigo-que-no-existe');
  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByRole('alert')).toContainText('no pertenece');

  const token = await tokenFor('Laboratorio abierto de serigrafía');
  await page.getByRole('button', { name: 'Volver a intentarlo' }).click();
  await page.getByRole('button', { name: 'Escribir el código' }).click();
  await page.locator('.scanner input').fill(`https://vybe.app/s/${token}`);
  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByRole('heading', { name: '¡Sello conseguido!' })).toBeVisible();
  await page.getByRole('button', { name: 'Más tarde' }).click();

  await page.goto(`/escanear?code=${token}`);
  await expect(page.getByRole('alert')).toContainText('Ya tienes este sello');
  // evento futuro → aún es pronto
  await page.goto('/escanear');
  await page.getByRole('button', { name: 'Escribir el código' }).click();
  await page.locator('.scanner input').fill(await tokenFor('Flamenco en el teatro'));
  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByRole('alert')).toContainText('Aún es pronto');
});

test('Pasaporte: estampar arrastrando, girar, persistir, sincronizar y devolver a la bandeja', async ({ page, browser }) => {
  const email = await apiUser('Estampadora');
  await login(page, email);
  await page.goto(`/escanear?code=${await tokenFor('Laboratorio abierto de serigrafía')}`);
  await page.getByRole('button', { name: 'Estampar en mi Pasaporte' }).click();
  await expect(page.locator('.tray__item')).toHaveCount(1);
  await expect(page.getByTestId('stamp-count')).toHaveText('1');

  // arrastrar desde la bandeja hasta la página visible de su colección
  const target = page.locator('.page[data-pkey="arte:0"]');
  await expect(target).toBeVisible();
  const from = (await page.locator('.tray__item').boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width * 0.3, to.y + to.height * 0.35, { steps: 14 });
  await page.mouse.up();
  const stamp = target.locator('.pstamp');
  await expect(stamp).toHaveCount(1);
  await expect(stamp).toHaveClass(/is-stamping/);
  await expect(stamp).not.toHaveClass(/is-stamping/, { timeout: 3000 });

  // girar y escalar con el asa
  await stamp.click();
  const h = (await page.locator('.pstamp__handle').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 40, h.y + 30, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const db1 = (await db.query(`select p.* from passport_placements p join auth.users u on u.id = p.user_id where u.email = $1`, [email])).rows[0];
  expect(db1.collection_id).toBe('arte');
  expect(db1.page).toBe(0);
  expect(Math.abs(db1.x - 0.3)).toBeLessThan(0.08);
  expect(db1.scale).not.toBe(1);

  // otro dispositivo ve exactamente la misma composición
  const other = await browser.newPage();
  await login(other, email);
  await tab(other, 'Pasaporte');
  await other.locator('.pp-tabs').getByRole('button', { name: 'Arte' }).click();
  await other.getByLabel('Página siguiente').click();
  const s2 = other.locator('.page[data-pkey="arte:0"] .pstamp');
  await expect(s2).toHaveCount(1);
  const style = await s2.getAttribute('style');
  expect(style).toContain(`rotate(${db1.rotation}deg)`);
  await other.close();

  // devolver a la bandeja: el sello no se pierde
  await stamp.click();
  await page.getByLabel('Devolver a la bandeja').click({ timeout: 8000 });
  await expect(target.locator('.pstamp')).toHaveCount(0);
  await page.locator('.tray-btn').click();
  await expect(page.locator('.tray__item')).toHaveCount(1);
  const us = await db.query(`select placed from user_stamps s join auth.users u on u.id = s.user_id where u.email = $1`, [email]);
  expect(us.rows).toEqual([{ placed: false }]);
});

test('Pasaporte: pasar páginas, colecciones y añadir página', async ({ page }) => {
  await login(page, await apiUser());
  await tab(page, 'Pasaporte');
  await expect(page.locator('.page[data-pkey="id"]')).toBeVisible();
  await page.getByLabel('Página siguiente').click();
  await expect(page.locator('.page[data-pkey="musica:index"]')).toBeVisible();
  await page.locator('.pp-tabs').getByRole('button', { name: 'Rutas' }).click();
  await expect(page.locator('.page[data-pkey="naturaleza:index"]')).toBeVisible();
  // retroceder con el botón tras un salto directo a una colección
  await page.getByLabel('Página anterior').click();
  await expect(page.locator('.pp-tabs .is-on')).toHaveText('Arte');
  await page.getByLabel('Página siguiente').click();
  await expect(page.locator('.pp-tabs .is-on')).toHaveText('Rutas');
  await page.getByLabel('Página siguiente').click();
  await page.getByRole('button', { name: 'Página', exact: true }).click();
  // durante el giro, page-flip dibuja una copia temporal de la hoja: esperar a que termine
  await expect(page.locator('.page[data-pkey="naturaleza:2"]')).toHaveCount(1);
  await expect(page.locator('.page[data-pkey="naturaleza:2"]')).toBeVisible();
  await expect(page.locator('.pp-tabs .is-on')).toHaveText('Rutas');
  await page.reload();
  await tab(page, 'Pasaporte');
  await expect(page.locator('.page[data-pkey="naturaleza:2"]')).toHaveCount(1);
});

// ------------------------------------------------------------------ mapa
test('mapa: marcadores de la base de datos, tarjeta y eventos cercanos con permiso', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 37.1766, longitude: -3.5990 });
  await login(page, await apiUser());
  await tab(page, 'Mapa');
  await expect(page.locator('.pin').first()).toBeVisible({ timeout: 15000 });
  const count = await page.locator('.map-pill').innerText();
  expect(Number(count.match(/\d+/)![0])).toBeGreaterThan(5);
  // un marcador individual abre su tarjeta (los racimos acercan el mapa)
  for (let i = 0; i < 4 && !(await page.locator('.map-card').isVisible()); i++) {
    await page.locator('.pin:not(.pin--cluster)').first().click({ force: true });
    await page.waitForTimeout(800);
  }
  await expect(page.locator('.map-card .mcard').first()).toBeVisible();
  await page.locator('.map-card').getByRole('button', { name: 'Ver ficha' }).first().click();
  await expect(page.locator('.detail__title')).toBeVisible();
  await page.getByLabel('Volver').click();
  await page.getByLabel('Eventos cerca de mí').click();
  await expect(page.locator('.near .ritem').first()).toContainText(/\d+ m|km/);
});

test('un evento creado por administración aparece en la app', async ({ page }) => {
  const title = `Evento admin ${uniq()}`;
  await db.query(`insert into events (city_id, venue_id, category_id, title, starts_at, status, is_demo)
    values ('granada', 'a0000000-0000-4000-8000-000000000001', 'cine', $1, now() + interval '2 hours', 'published', true)`, [title]);
  await login(page, await apiUser());
  await page.getByLabel('Buscar eventos').click();
  await page.getByLabel('Buscar', { exact: true }).fill(title);
  await expect(page.locator('.ritem').first()).toContainText(title);
  await page.locator('.ritem').first().click();
  await expect(page.locator('.detail__stamp')).toContainText('Sello de este evento');
});

test('un administrador usa la app y solo ve sus propios datos', async ({ page }) => {
  const email = await apiUser('Admin app');
  await db.query(`insert into admins (user_id) select id from auth.users where email = $1`, [email]);
  await login(page, email);
  await tab(page, 'Pasaporte');
  await expect(page.getByTestId('stamp-count')).toHaveText('0');
  await expect(page.locator('.idp__data')).toContainText('Admin app');
});

test('eliminar la cuenta borra sus datos y cierra la sesión', async ({ page }) => {
  const email = await apiUser('Me voy');
  await login(page, email);
  await page.goto(`/escanear?code=${await tokenFor('Laboratorio abierto de serigrafía')}`);
  await expect(page.getByRole('heading', { name: '¡Sello conseguido!' })).toBeVisible();
  await page.goto('/pasaporte');
  await page.getByLabel('Mi perfil y ajustes').click();
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await page.locator('.profile-sheet input').fill('eliminar');
  await page.getByRole('button', { name: 'Eliminar definitivamente' }).click();
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
  expect((await db.query('select count(*)::int as n from auth.users where email = $1', [email])).rows[0].n).toBe(0);
});
