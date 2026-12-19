import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { apiClient, setUnauthorizedHandler } from '../api/client';
import { isTokenExpired } from '../utils/orderSyncEngine';

import { AUTH_NOTICE_KEY, SESSION_EXPIRED_MESSAGE } from './authNotice';

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: { email: string; role: string } | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** Sign out because the server (or the token's own expiry) says the session is over. */
  expireSession: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<{ email: string; role: string } | null>(null);

  const logout = useCallback(() => {
    setIsAuthenticated(false);
    setUser(null);
    localStorage.removeItem('authToken');
    // Attempt to clear cookie in case backend also uses it
    document.cookie = "access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  }, []);

  const expireSession = useCallback(() => {
    try {
      sessionStorage.setItem(AUTH_NOTICE_KEY, SESSION_EXPIRED_MESSAGE);
    } catch {
      /* private mode: the redirect to login still happens */
    }
    logout();
  }, [logout]);

  // Any 401 from the API means the token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (localStorage.getItem('authToken')) expireSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [expireSession]);

  useEffect(() => {
    const validateSession = async () => {
      const token = localStorage.getItem('authToken');
      if (!token) {
        setIsLoading(false);
        return;
      }
      if (isTokenExpired(token)) {
        expireSession();
        setIsLoading(false);
        return;
      }

      try {
        const data = await apiClient('/auth/me');
        setIsAuthenticated(true);
        setUser({ email: data?.email || 'admin', role: data?.role || 'admin' });
      } catch (error) {
        console.error('Session validation failed:', error);
        const status = (error as { status?: number }).status;
        if (status === undefined && !navigator.onLine) {
          // Offline refresh: keep the session; the first real API call after
          // the network returns will sign us out if the token is bad.
          setIsAuthenticated(true);
          setUser({ email: 'admin', role: 'admin' });
        } else {
          logout(); // Force logout on error
        }
      } finally {
        setIsLoading(false);
      }
    };

    validateSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        throw new Error('Login failed');
      }

      const data = await response.json();
      const token = data.token || data.access_token;

      if (!token) {
        throw new Error('Login response did not include an auth token');
      }

      localStorage.setItem('authToken', token);
      setIsAuthenticated(true);
      setUser({
        email: data.user?.email || email,
        role: data.user?.role || 'admin',
      });
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, isLoading, user, login, logout, expireSession }}>
      {isLoading ? (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
          <svg className="animate-spin h-10 w-10 text-blue-600 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="text-gray-500 font-medium tracking-wide animate-pulse">Authenticating...</p>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
