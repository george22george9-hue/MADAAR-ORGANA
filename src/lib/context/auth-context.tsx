'use client';

// ====================================================================
// ORGANA Auth & Role Context — Secured Multi-Church Authentication
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Church, ChurchUser, UserRole } from '@/types/organa';
import { INITIAL_PERSONAS } from '@/lib/constants/personas';
export { INITIAL_PERSONAS };

const DEFAULT_CHURCH_ID = 'church-sandbees';

// Install client-side fetch header interceptor once so every /api/* call
// automatically carries x-user-id, x-user-role, and x-church-id.
if (typeof window !== 'undefined' && !(window as any).__organaFetchPatched) {
  (window as any).__organaFetchPatched = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (urlStr && (urlStr.startsWith('/api/') || urlStr.includes('/api/'))) {
        const savedUserStr = localStorage.getItem('organa_user');
        const savedChurchId = localStorage.getItem('organa_church_id');
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));

        if (savedUserStr) {
          try {
            const parsed = JSON.parse(savedUserStr);
            if (parsed?.id && !headers.has('x-user-id')) {
              headers.set('x-user-id', parsed.id);
            }
            if (parsed?.role && !headers.has('x-user-role')) {
              headers.set('x-user-role', parsed.role);
            }
            if (parsed?.assigned_family_id && !headers.has('x-user-family-id')) {
              headers.set('x-user-family-id', parsed.assigned_family_id);
            }
            const isSuper = Boolean(parsed?.is_super_admin || parsed?.id === 'usr-admin');
            const effectiveChurch = isSuper
              ? (savedChurchId || parsed?.church_id || DEFAULT_CHURCH_ID)
              : (parsed?.church_id || DEFAULT_CHURCH_ID);
            if (!headers.has('x-church-id')) {
              headers.set('x-church-id', effectiveChurch);
            }
          } catch {
            // ignore JSON parse errors
          }
        } else if (savedChurchId && !headers.has('x-church-id')) {
          headers.set('x-church-id', savedChurchId);
        }

        return originalFetch(input, { ...init, headers });
      }
    } catch {
      // fallback to original fetch
    }
    return originalFetch(input, init);
  };
}

interface AuthContextType {
  currentUser: ChurchUser;
  currentRole: UserRole;
  isLoadingAuth: boolean;
  switchRole: (role: UserRole) => void;
  loginAs: (role: UserRole, customUser?: Partial<ChurchUser>) => void;
  logout: () => void;
  isAuthenticated: boolean;
  canManageAllFamilies: boolean;
  canReviewReports: boolean;
  canManageUsers: boolean;
  canEditSettings: boolean;
  isSuperAdmin: boolean;
  assignedFamilyId?: string | null;
  activeChurchId: string;
  activeChurch: Church | null;
  churches: Church[];
  switchChurch: (churchId: string) => void;
  refreshChurches: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentRole, setCurrentRole] = useState<UserRole>('servant');
  const [currentUser, setCurrentUser] = useState<ChurchUser>(INITIAL_PERSONAS.servant);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [activeChurchId, setActiveChurchId] = useState<string>(DEFAULT_CHURCH_ID);
  const [churches, setChurches] = useState<Church[]>([]);

  const userIsSuperAdmin = Boolean(
    isAuthenticated && (currentUser.is_super_admin || currentUser.id === 'usr-admin')
  );

  const syncChurchCookie = (churchId: string) => {
    if (typeof document !== 'undefined') {
      document.cookie = `organa_church_id=${encodeURIComponent(churchId)}; path=/; max-age=2592000; SameSite=Lax`;
    }
  };

  const refreshChurches = useCallback(async () => {
    try {
      const res = await fetch('/api/churches');
      const data = await res.json();
      if (data.success && Array.isArray(data.churches)) {
        setChurches(data.churches);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedRole = localStorage.getItem('organa_role') as UserRole | null;
        const savedUserStr = localStorage.getItem('organa_user');
        const savedChurchId = localStorage.getItem('organa_church_id');

        if (savedRole && savedUserStr) {
          const parsed = JSON.parse(savedUserStr);
          if (parsed && parsed.id && parsed.role) {
            setCurrentRole(parsed.role);
            setCurrentUser(parsed);
            setIsAuthenticated(true);

            const isSuper = Boolean(parsed.is_super_admin || parsed.id === 'usr-admin');
            const effectiveChurch = isSuper
              ? (savedChurchId || parsed.church_id || DEFAULT_CHURCH_ID)
              : (parsed.church_id || DEFAULT_CHURCH_ID);

            setActiveChurchId(effectiveChurch);
            localStorage.setItem('organa_church_id', effectiveChurch);
            syncChurchCookie(effectiveChurch);

            // Fast background verification with server
            if (parsed.id !== 'usr-admin') {
              fetch('/api/auth/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: parsed.id, phone: parsed.phone }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data && data.valid === false) {
                    localStorage.removeItem('organa_role');
                    localStorage.removeItem('organa_user');
                    localStorage.removeItem('organa_church_id');
                    setIsAuthenticated(false);
                    setCurrentRole('servant');
                    setCurrentUser(INITIAL_PERSONAS.servant);
                    if (window.location.pathname !== '/login') {
                      window.location.href = '/login?evicted=1';
                    }
                  }
                })
                .catch(() => {});
            }
          } else {
            setIsAuthenticated(false);
          }
        } else {
          setIsAuthenticated(false);
        }
      } catch {
        setIsAuthenticated(false);
      } finally {
        setIsLoadingAuth(false);
      }
    } else {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshChurches();
    }
  }, [isAuthenticated, refreshChurches]);

  const switchRole = (role: UserRole) => {
    if (INITIAL_PERSONAS[role]) {
      setCurrentRole(role);
      setCurrentUser(INITIAL_PERSONAS[role]);
      setIsAuthenticated(true);
      if (typeof window !== 'undefined') {
        localStorage.setItem('organa_role', role);
        localStorage.setItem('organa_user', JSON.stringify(INITIAL_PERSONAS[role]));
      }
    }
  };

  const loginAs = (role: UserRole, customUser?: Partial<ChurchUser>) => {
    const basePersona = INITIAL_PERSONAS[role] || INITIAL_PERSONAS.servant;
    const resolvedUser: ChurchUser = customUser
      ? { ...basePersona, ...customUser, role }
      : basePersona;

    const effectiveChurch = resolvedUser.church_id || DEFAULT_CHURCH_ID;
    setCurrentRole(role);
    setCurrentUser(resolvedUser);
    setIsAuthenticated(true);
    setActiveChurchId(effectiveChurch);

    if (typeof window !== 'undefined') {
      localStorage.setItem('organa_role', role);
      localStorage.setItem('organa_user', JSON.stringify(resolvedUser));
      localStorage.setItem('organa_church_id', effectiveChurch);
      syncChurchCookie(effectiveChurch);
    }
  };

  const logout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('organa_role');
      localStorage.removeItem('organa_user');
      localStorage.removeItem('organa_church_id');
      syncChurchCookie(DEFAULT_CHURCH_ID);
    }
    setCurrentRole('servant');
    setCurrentUser(INITIAL_PERSONAS.servant);
    setActiveChurchId(DEFAULT_CHURCH_ID);
    setIsAuthenticated(false);
  };

  const switchChurch = (churchId: string) => {
    if (!userIsSuperAdmin) return;
    setActiveChurchId(churchId);
    if (typeof window !== 'undefined') {
      localStorage.setItem('organa_church_id', churchId);
      syncChurchCookie(churchId);
      window.location.reload();
    }
  };

  const activeChurch =
    churches.find((c) => c.id === activeChurchId) ||
    (currentUser.church_name_ar
      ? {
          id: activeChurchId,
          name_ar: currentUser.church_name_ar,
          service_name: currentUser.church_service_name || 'خدمة مدارس الأحد',
          diocese: (currentUser as any).church_diocese || '',
          logo_letter: (currentUser as any).church_logo_letter || 'أ',
          primary_color: (currentUser as any).church_primary_color || '#702C3B',
          is_active: true,
        }
      : null);

  const canManageAllFamilies = isAuthenticated && (currentRole === 'admin' || currentRole === 'priest' || currentRole === 'service_secretary');
  const canReviewReports = isAuthenticated && (currentRole === 'admin' || currentRole === 'priest' || currentRole === 'service_secretary');
  const canManageUsers = isAuthenticated && (currentRole === 'admin' || currentRole === 'priest' || currentRole === 'service_secretary');
  const canEditSettings = isAuthenticated && currentRole === 'admin';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        currentRole,
        isLoadingAuth,
        switchRole,
        loginAs,
        logout,
        isAuthenticated,
        canManageAllFamilies,
        canReviewReports,
        canManageUsers,
        canEditSettings,
        isSuperAdmin: userIsSuperAdmin,
        assignedFamilyId: currentUser.assigned_family_id,
        activeChurchId,
        activeChurch,
        churches,
        switchChurch,
        refreshChurches,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
