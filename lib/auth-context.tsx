import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  configureAuth,
  getCurrentUserOrNull,
  signIn as doSignIn,
  signOut as doSignOut,
} from "./auth";

configureAuth();

type AuthState = {
  loading: boolean;
  userId: string | null;
  email: string | null;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const user = await getCurrentUserOrNull();
    setUserId(user?.userId ?? null);
    setEmail(user?.signInDetails?.loginId ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (e: string, password: string) => {
      await doSignIn(e, password);
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await doSignOut();
    setUserId(null);
    setEmail(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ loading, userId, email, refresh, signIn, signOut }),
    [loading, userId, email, refresh, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
