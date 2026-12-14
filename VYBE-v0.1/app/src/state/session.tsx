// Sesión, perfil, favoritos, sellos y avisos compartidos por toda la app.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { EventFeed, Profile, Stamp, UserStamp } from '@vybe/shared';
import { supabase, humanError } from '../lib/supabase';
import * as api from '../lib/api';
import { cancelReminder, scheduleReminder, squareJpeg, tap } from '../lib/device';

type Toast = { id: number; text: string; tone?: 'ok' | 'error' };

interface Ctx {
  ready: boolean;
  session: Session | null;
  recovery: boolean;
  setRecovery: (v: boolean) => void;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  saveProfile: (patch: Parameters<typeof api.updateProfile>[1]) => Promise<void>;
  changeAvatar: (file: Blob) => Promise<void>;
  signOut: () => Promise<void>;
  // favoritos
  favorites: Set<string>;
  toggleFavorite: (ev: EventFeed) => Promise<void>;
  // sellos
  userStamps: Map<string, UserStamp>;
  stamps: Map<string, Stamp>;
  refreshStamps: () => Promise<void>;
  // avisos
  toasts: Toast[];
  toast: (text: string, tone?: Toast['tone']) => void;
}

const SessionCtx = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(SessionCtx); if (!c) throw new Error('SessionProvider ausente'); return c; };

const PENDING_AVATAR = 'vybe.pendingAvatar';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [userStamps, setUserStamps] = useState<Map<string, UserStamp>>(new Map());
  const [stamps, setStamps] = useState<Map<string, Stamp>>(new Map());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const uidRef = useRef<string | null>(null);
  const refreshProfile = useCallback(async () => { if (uidRef.current) setProfile(await api.myProfile(uidRef.current)); }, []);
  const refreshStamps = useCallback(async () => {
    if (!uidRef.current) return;
    const us = await api.myStamps(uidRef.current);
    setUserStamps(new Map(us.map((u) => [u.stamp_id, u])));
    const st = await api.stampsByIds(us.map((u) => u.stamp_id));
    setStamps((prev) => { const m = new Map(prev); st.forEach((s) => m.set(s.id, s)); return m; });
  }, []);

  // Carga de datos del usuario al iniciar sesión
  const loadUser = useCallback(async (s: Session) => {
    uidRef.current = s.user.id;
    try {
      const p = await api.myProfile(s.user.id);
      // foto elegida en el registro cuando la cuenta requería confirmación
      const pending = localStorage.getItem(PENDING_AVATAR);
      if (pending && !p.avatar_url) {
        try {
          const blob = await (await fetch(pending)).blob();
          const url = await api.uploadAvatar(s.user.id, blob);
          setProfile(await api.updateProfile(s.user.id, { avatar_url: url }));
        } catch { setProfile(p); }
        localStorage.removeItem(PENDING_AVATAR);
      } else setProfile(p);
      const [fav] = await Promise.all([api.favoriteIds(s.user.id), refreshStamps()]);
      setFavorites(fav);
    } catch (e) {
      console.error(e);
      toast(humanError(e), 'error');
    }
  }, [refreshStamps, toast]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      uidRef.current = data.session?.user.id ?? null;
      setSession(data.session);
      if (data.session) await loadUser(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
      if (event === 'SIGNED_IN' && s) void loadUser(s);
      if (event === 'SIGNED_OUT') { uidRef.current = null; setProfile(null); setFavorites(new Set()); setUserStamps(new Map()); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadUser]);

  const saveProfile = useCallback(async (patch: Parameters<typeof api.updateProfile>[1]) => {
    if (!session) return;
    setProfile(await api.updateProfile(session.user.id, patch));
  }, [session]);

  const changeAvatar = useCallback(async (file: Blob) => {
    if (!session) return;
    const jpeg = await squareJpeg(file);
    const url = await api.uploadAvatar(session.user.id, jpeg);
    setProfile(await api.updateProfile(session.user.id, { avatar_url: url }));
  }, [session]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
  }, []);

  const toggleFavorite = useCallback(async (ev: EventFeed) => {
    if (!session) return;
    const on = !favorites.has(ev.id);
    setFavorites((f) => { const n = new Set(f); if (on) n.add(ev.id); else n.delete(ev.id); return n; });
    void tap('light');
    try {
      await api.setFavorite(session.user.id, ev.id, on);
      if (on && profile?.preferences.notify_favorites) await scheduleReminder(ev, profile.preferences.reminder_minutes);
      if (!on) await cancelReminder(ev.id);
      toast(on ? 'Guardado en favoritos' : 'Quitado de favoritos');
    } catch (e) {
      setFavorites((f) => { const n = new Set(f); if (on) n.delete(ev.id); else n.add(ev.id); return n; });
      toast(humanError(e), 'error');
    }
  }, [session, favorites, profile, toast]);

  const value = useMemo<Ctx>(() => ({
    ready, session, recovery, setRecovery, profile, refreshProfile, saveProfile, changeAvatar, signOut,
    favorites, toggleFavorite, userStamps, stamps, refreshStamps, toasts, toast,
  }), [ready, session, recovery, profile, refreshProfile, saveProfile, changeAvatar, signOut, favorites, toggleFavorite, userStamps, stamps, refreshStamps, toasts, toast]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export const PENDING_AVATAR_KEY = PENDING_AVATAR;
