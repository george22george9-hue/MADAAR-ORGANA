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
    let cancelled = false;
    fetch('/api/auth/verify', { method: 'POST' })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.valid && data.user) {
          const user = data.user as ChurchUser;
          setCurrentUser(user);
          setCurrentRole(user.role);
          setIsAuthenticated(true);
          const savedChurchId = localStorage.getItem('organa_church_id');
          const isSuper = Boolean(user.is_super_admin);
          const effectiveChurch = isSuper ? (savedChurchId || user.church_id || DEFAULT_CHURCH_ID) : (user.church_id || DEFAULT_CHURCH_ID);
          setActiveChurchId(effectiveChurch);
          localStorage.setItem('organa_user', JSON.stringify(user));
          localStorage.setItem('organa_role', user.role);
          localStorage.setItem('organa_church_id', effectiveChurch);
          syncChurchCookie(effectiveChurch);
        } else {
          localStorage.removeItem('organa_role');
          localStorage.removeItem('organa_user');
          setIsAuthenticated(false);
        }
      })
      .catch(() => { if (!cancelled) setIsAuthenticated(false); })
      .finally(() => { if (!cancelled) setIsLoadingAuth(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshChurches();
    }
  }, [isAuthenticated, refreshChurches]);

  const switchRole = (_role: UserRole) => {
    // Role switching / impersonation is disabled. Identity comes from login.
  };

  const loginAs = (role: UserRole, customUser?: Partial<ChurchUser>) => {
    if (!customUser?.id) return;
    const resolvedUser = { ...customUser, role } as ChurchUser;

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
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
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
