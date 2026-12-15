// ====================================================================
// ORGANA — Unified Server-Side Authentication & RBAC Engine
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest } from 'next/server';
import { ChurchUser, UserRole } from '@/types/organa';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth/session';
import { queryOnePg } from '@/lib/db/neon';
import { isNeonConfigured } from '@/lib/services/neon-service';
import { getUserById } from '@/lib/services/organa-service';

export const DEFAULT_CHURCH_ID = 'church-sandbees';

export function isSuperAdmin(user?: ChurchUser | null): boolean {
  return Boolean(user && (user.is_super_admin || user.id === 'usr-admin'));
}

/**
 * Resolves the effective church_id for the current request.
 * Non-super-admin users are STRICTLY locked to their own church_id.
 * Super-admin (usr-admin) can switch between churches via header/cookie/query.
 */
export function resolveChurchId(request: NextRequest, user?: ChurchUser | null): string {
  const { searchParams } = new URL(request.url);
  const requestedChurchId =
    request.headers.get('x-church-id') ||
    searchParams.get('churchId') ||
    request.cookies.get('organa_church_id')?.value ||
    null;

  if (user) {
    if (isSuperAdmin(user)) {
      return requestedChurchId || user.church_id || DEFAULT_CHURCH_ID;
    }
    return user.church_id || DEFAULT_CHURCH_ID;
  }
  return DEFAULT_CHURCH_ID;
}

export interface AuthResult {
  user: ChurchUser | null;
  error?: string;
  status: number;
}

/**
 * Verifies the signed HttpOnly session cookie and reloads the user from DB.
 * Client-supplied identity headers/query values are never trusted.
 */
export async function authenticateRequest(request: NextRequest): Promise<AuthResult> {
  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return { user: null, error: 'يلزم تسجيل الدخول', status: 401 };
  }

  if (!isNeonConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      return { user: null, error: 'قاعدة البيانات غير مهيأة للمصادقة', status: 503 };
    }
    const localUser = getUserById(session.sub);
    if (!localUser) return { user: null, error: 'المستخدم غير موجود', status: 401 };
    if (!localUser.is_active) return { user: null, error: 'حساب المستخدم غير نشط', status: 403 };
    const { password_hash, ...safeLocalUser } = localUser as any;
    return { user: safeLocalUser, status: 200 };
  }

  try {
    const dbUser = await queryOnePg(
      `SELECT u.id, u.email, u.full_name, u.phone, u.role, u.is_active,
              COALESCE(u.church_id, 'church-sandbees') as church_id,
              COALESCE(u.is_super_admin, false) as is_super_admin,
              c.name_ar as church_name_ar,
              c.service_name as church_service_name,
              c.diocese as church_diocese,
              c.logo_letter as church_logo_letter,
              c.primary_color as church_primary_color,
              COALESCE(u.assigned_family_id, fs.family_id) as assigned_family_id,
              COALESCE(u.assigned_stage, fs.stage, s.assigned_stage) as assigned_stage,
              u.confession_father
       FROM users u
       LEFT JOIN churches c ON c.id = COALESCE(u.church_id, 'church-sandbees')
       LEFT JOIN servants s ON (s.user_id = u.id OR s.phone = u.phone)
       LEFT JOIN family_servants fs ON fs.servant_id = s.id
       WHERE u.id = $1
       LIMIT 1`,
      [session.sub]
    );
    if (!dbUser) return { user: null, error: 'المستخدم غير موجود', status: 401 };
    if (!dbUser.is_active) return { user: null, error: 'حساب المستخدم غير نشط', status: 403 };
    return {
      user: {
        ...dbUser,
        is_active: Boolean(dbUser.is_active),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      status: 200,
    };
  } catch {
    return { user: null, error: 'تعذر التحقق من الجلسة', status: 503 };
  }
}

// ====================================================================
// RBAC Permission Helpers
// ====================================================================

/**
 * Superiors with church-wide management oversight: Admin, Priest, Secretary.
 */
export function canManageAll(user: ChurchUser): boolean {
  return user.role === 'admin' || user.role === 'priest' || user.role === 'service_secretary';
}

/**
 * Checks if user is permitted to view or manage the given family.
 */
export function canAccessFamily(user: ChurchUser, familyId?: string): boolean {
  if (canManageAll(user)) return true;
  if (!familyId) return false;
  if (!user.assigned_family_id) return false;
  return user.assigned_family_id === familyId;
}

/**
 * Checks if user is permitted to view or manage a specific follow-up task.
 */
export function canAccessTask(
  user: ChurchUser,
  task: { family_id?: string; servant_id?: string }
): boolean {
  if (canManageAll(user)) return true;
  if (user.role === 'family_leader' && user.assigned_family_id === task.family_id) {
    return true;
  }
  // Servant can only access tasks directly assigned to them
  return task.servant_id === user.id;
}

/**
 * Checks if user is permitted to resolve or dismiss an absence alert.
 * Restricted to: Admin, Priest, Secretary, and Family Leader (for their family).
 * Regular servants are STRICTLY FORBIDDEN from resolving alerts.
 */
export function canResolveAlert(user: ChurchUser, familyId?: string): boolean {
  if (canManageAll(user)) return true;
  if (user.role === 'family_leader' && user.assigned_family_id === familyId) {
    return true;
  }
  return false;
}

/**
 * Checks if user is authorized to read confidential pastoral notes.
 * Regular servants cannot see pastoral notes of members unless assigned to them.
 */
export function canViewPastoralNotes(user: ChurchUser, assignedServantId?: string): boolean {
  if (canManageAll(user)) return true;
  if (user.role === 'family_leader') return true;
  return user.id === assignedServantId;
}
