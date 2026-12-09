import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';

export type Role = 'student' | 'staff' | 'admin';
export interface Me { id: string; role: Role; fullName: string }

const Ctx = createContext<{ me: Me | null; loading: boolean; signOut: () => Promise<void> }>({
  me: null, loading: true, signOut: async () => {},
});
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { setMe(null); setLoading(false); return; }
      try { setMe(await api<Me>('/me')); } catch { setMe(null); }
      setLoading(false);
    };
    load();
    const { data: sub } = supabase.auth.onAuthStateChange(() => { load(); });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <Ctx.Provider value={{ me, loading, signOut: async () => { await supabase.auth.signOut(); setMe(null); } }}>
      {children}
    </Ctx.Provider>
  );
}
