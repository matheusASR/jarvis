import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { clearAccountQueue } from '../../services/workspace';
import { disablePush } from '../notifications/push';
import { supabase } from '../../services/supabase';

type AuthState = {
  session: Session | null;
  loading: boolean;
  localOnly: boolean;
  recovery: boolean;
  exit: () => Promise<void>;
  finishRecovery: () => void;
};
const AuthContext = createContext<AuthState | null>(null);
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('Authentication is unavailable.');
  return context;
}
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recovery, setRecovery] = useState(false);
  const previous = useRef<string | null>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, value) => {
      const id = value?.user.id ?? null;
      if (previous.current && previous.current !== id) {
        clearAccountQueue(previous.current);
        queryClient.removeQueries({ queryKey: ['workspace', previous.current] });
      }
      previous.current = id;
      setSession(value);
      setLoading(false);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);
  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        localOnly: !supabase,
        recovery,
        exit: async () => {
          if (!supabase) return;
          try {
            await disablePush(true);
          } catch {
            /* Signing out remains available if the device cannot unregister. */
          }
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) throw new Error('Jarvis could not sign you out. Please try again.');
        },
        finishRecovery: () => setRecovery(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
