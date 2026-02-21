import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User } from '../types';
import { api } from '../services/api';
import { socketService } from '../services/socket';

interface AuthContextType {
     user: User | null;
     token: string | null;
     loading: boolean;
     login: (data: { phone?: string; email?: string; password: string }) => Promise<void>;
     register: (data: { name: string; phone: string; email?: string; password: string }) => Promise<void>;
     logout: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: React.ReactNode }) {
     const [user, setUser] = useState<User | null>(null);
     const [token, setToken] = useState<string | null>(null);
     const [loading, setLoading] = useState(true);

     const initSocket = useCallback((uid: string) => {
          const sock = socketService.connect('http://localhost:3001');
          sock.on('connect', () => socketService.authenticate(uid));
          if (sock.connected) socketService.authenticate(uid);
     }, []);

     useEffect(() => {
          const storedToken = localStorage.getItem('chat_token');
          const storedUser = localStorage.getItem('chat_user');
          if (storedToken && storedUser) {
               try {
                    const u = JSON.parse(storedUser) as User;
                    setUser(u);
                    setToken(storedToken);
                    initSocket(u.id);
               } catch (_) { }
          }
          setLoading(false);
     }, [initSocket]);

     const login = async (data: { phone?: string; email?: string; password: string }) => {
          const res = await api.login(data);
          localStorage.setItem('chat_token', res.token);
          localStorage.setItem('chat_user', JSON.stringify(res.user));
          setUser(res.user);
          setToken(res.token);
          initSocket(res.user.id);
     };

     const register = async (data: { name: string; phone: string; email?: string; password: string }) => {
          const res = await api.register(data);
          localStorage.setItem('chat_token', res.token);
          localStorage.setItem('chat_user', JSON.stringify(res.user));
          setUser(res.user);
          setToken(res.token);
          initSocket(res.user.id);
     };

     const logout = () => {
          localStorage.removeItem('chat_token');
          localStorage.removeItem('chat_user');
          socketService.disconnect();
          setUser(null);
          setToken(null);
     };

     return (
          <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
               {children}
          </AuthContext.Provider>
     );
}

export const useAuth = () => useContext(AuthContext);
