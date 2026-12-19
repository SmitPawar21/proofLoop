import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // If a token is stored we don't know who the user is until /me answers.
  const [loading, setLoading] = useState(() => Boolean(api.tokenStorage.get()));

  const logout = useCallback(() => {
    api.tokenStorage.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(logout);
  }, [logout]);

  // Restore the session on page load. A 401 clears the token via the handler above.
  useEffect(() => {
    if (!api.tokenStorage.get()) return;
    api
      .getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const startSession = ({ token, user: signedInUser }) => {
    api.tokenStorage.set(token);
    setUser(signedInUser);
    return signedInUser;
  };

  const login = async (credentials) => startSession(await api.login(credentials));
  const register = async (details) => startSession(await api.register(details));

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
