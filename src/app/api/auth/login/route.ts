// ====================================================================
// ORGANA — Secure Server-Side Authentication (/api/auth/login)
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { isNeonConfigured } from '@/lib/services/neon-service';
import { getUsers } from '@/lib/services/organa-service';
import { verifyPassword } from '@/lib/auth/password';
import { queryOnePg } from '@/lib/db/neon';
import { normalizePhone } from '@/lib/utils/phone';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const term = (body.phoneOrEmail || body.phone || '').trim();
    const password = (body.password || '').trim();

    if (!term || !password) {
      return NextResponse.json(
        { success: false, error: 'يرجى إدخال رقم الهاتف وكلمة المرور' },
        { status: 400 }
      );
    }

    let user: any = null;
    const cleanTerm = normalizePhone(term);

    if (isNeonConfigured()) {
      user = await queryOnePg(
        `SELECT u.*,
                COALESCE(u.church_id, 'church-sandbees') as church_id,
                COALESCE(u.is_super_admin, false) as is_super_admin,
                c.name_ar as church_name_ar,
                c.service_name as church_service_name,
                c.diocese as church_diocese,
                c.logo_letter as church_logo_letter,
                c.primary_color as church_primary_color
         FROM users u
         LEFT JOIN churches c ON c.id = COALESCE(u.church_id, 'church-sandbees')
         WHERE u.phone = $1 OR u.phone = $2 OR LOWER(u.email) = LOWER($1)`,
        [term, cleanTerm || term]
      );
    } else {
      user = getUsers().find(u => u.phone === term || u.phone === cleanTerm || (u.email && u.email.toLowerCase() === term.toLowerCase()));
    }

    if (user) {
      if (!user.is_active) {
        return NextResponse.json({ success: false, error: 'بيانات الدخول غير صحيحة' }, { status: 401 });
      }

      const isValid = await verifyPassword(password, user.password_hash);
      if (!isValid) {
        return NextResponse.json({ success: false, error: 'بيانات الدخول غير صحيحة' }, { status: 401 });
      }

      // Safe user object: NEVER leak password_hash to the client!
      const { password_hash, ...safeUser } = user;
      const token = createSessionToken(safeUser);
      if (!token) {
        return NextResponse.json({ success: false, error: 'إعدادات الجلسة غير مكتملة على السيرفر' }, { status: 503 });
      }
      const response = NextResponse.json({
        success: true,
        user: { ...safeUser, is_active: Boolean(safeUser.is_active) },
      });
      response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
      return response;
    }

    return NextResponse.json({ success: false, error: 'بيانات الدخول غير صحيحة' }, { status: 401 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'حدث خطأ بالاتصال بالسيرفر أثناء التحقق من الدخول' },
      { status: 500 }
    );
  }
}
