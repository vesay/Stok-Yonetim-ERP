import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AUTH_EVENTS, authApi, getToken, setToken } from '../services/api';
import { UserDto } from '../types/api';
import { hasPermission, Permission } from './permissions';

interface AuthContextValue {
  user: UserDto | null;
  /** Kayıtlı token doğrulanırken true. */
  initializing: boolean;
  login: (userName: string, password: string) => Promise<void>;
  logout: () => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserDto | null>(null);
  const [initializing, setInitializing] = useState(true);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // Sayfa yenilendiğinde kayıtlı token ile oturumu geri yükle.
  useEffect(() => {
    if (!getToken()) {
      setInitializing(false);
      return;
    }
    authApi
      .me()
      .then(setUser)
      .catch(() => logout())
      .finally(() => setInitializing(false));
  }, [logout]);

  // API katmanından gelen oturum olayları.
  useEffect(() => {
    const onUnauthorized = () => logout();
    const onPasswordChange = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener(AUTH_EVENTS.unauthorized, onUnauthorized);
    window.addEventListener(AUTH_EVENTS.passwordChangeRequired, onPasswordChange);
    return () => {
      window.removeEventListener(AUTH_EVENTS.unauthorized, onUnauthorized);
      window.removeEventListener(AUTH_EVENTS.passwordChangeRequired, onPasswordChange);
    };
  }, [logout]);

  const login = useCallback(async (userName: string, password: string) => {
    const result = await authApi.login(userName, password);
    setToken(result.token);
    setUser(result.user);
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const result = await authApi.changePassword(currentPassword, newPassword);
    setToken(result.token);
    setUser(result.user);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      login,
      logout,
      changePassword,
      can: (permission) => hasPermission(user?.role, permission),
    }),
    [user, initializing, login, logout, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return ctx;
}
