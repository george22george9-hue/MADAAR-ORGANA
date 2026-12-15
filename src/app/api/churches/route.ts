// ====================================================================
// ORGANA — Multi-Church Management API (/api/churches)
// Strictly isolates each church and its service data
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { queryPg, queryOnePg, getPgPool } from '@/lib/db/neon';
import { authenticateRequest, isSuperAdmin } from '@/lib/auth/server-auth';
import { hashPassword } from '@/lib/auth/password';
import { normalizePhone } from '@/lib/utils/phone';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const isPublic = searchParams.get('public') === '1';

    if (isPublic) {
      const churches = await queryPg(`
        SELECT id, name_ar, service_name, diocese, logo_letter, primary_color, is_active
        FROM churches
        WHERE is_active = true
        ORDER BY created_at ASC
      `);
      return NextResponse.json({ success: true, churches });
    }

    const auth = await authenticateRequest(request);
    if (!auth.user) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const superAdmin = isSuperAdmin(auth.user);

    let sql = `
      SELECT c.*,
        (SELECT COUNT(*)::int FROM families f WHERE f.church_id = c.id) as families_count,
        (SELECT COUNT(*)::int FROM servants s WHERE s.church_id = c.id AND s.is_active = true) as servants_count,
        (SELECT COUNT(*)::int FROM served_members sm WHERE sm.church_id = c.id AND sm.is_active = true) as members_count,
        (SELECT COUNT(*)::int FROM users u WHERE u.church_id = c.id AND u.is_active = true) as users_count
      FROM churches c
    `;
    const params: any[] = [];

    if (!superAdmin) {
      params.push(auth.user.church_id || 'church-sandbees');
      sql += ` WHERE c.id = $1`;
    }

    sql += ` ORDER BY c.created_at ASC`;

    const churches = await queryPg(sql, params);
    return NextResponse.json({ success: true, churches });
  } catch (err: any) {
    console.error('GET /api/churches error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user || !isSuperAdmin(auth.user)) {
      return NextResponse.json(
        { success: false, error: 'هذه الصلاحية متاحة لإدارة المنظومة الرئيسية فقط' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      name_ar,
      name_en,
      service_name,
      diocese,
      address,
      logo_letter,
      primary_color,
      leader_name,
      leader_phone,
      leader_email,
      leader_password,
      leader_role,
    } = body;

    if (!name_ar || !name_ar.trim()) {
      return NextResponse.json({ success: false, error: 'اسم الكنيسة مطلوب' }, { status: 400 });
    }
    if (!service_name || !service_name.trim()) {
      return NextResponse.json({ success: false, error: 'اسم الخدمة مطلوب' }, { status: 400 });
    }

    // Validate leader phone/email uniqueness if provided
    if (leader_phone && leader_phone.trim()) {
      const cleanPhone = normalizePhone(leader_phone.trim()) || leader_phone.trim();
      const existing = await queryOnePg(
        `SELECT id FROM users WHERE phone = $1 OR phone = $2`,
        [leader_phone.trim(), cleanPhone]
      );
      if (existing) {
        return NextResponse.json(
          { success: false, error: 'رقم هاتف مسؤول الكنيسة مسجل بالفعل لمستخدم آخر في المنظومة' },
          { status: 400 }
        );
      }
    }

    const churchId = `church-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const ayId = `ay-${churchId}-2026-2027`;
    const letter = (logo_letter || name_ar.trim().charAt(0) || 'ك').trim();
    const color = primary_color || '#702C3B';

    const pool = getPgPool()!;
    const client = await pool.connect();
    let createdChurch: any;
    try {
      await client.query('BEGIN');
      // 1. Create Church
      const cRes = await client.query(
        `INSERT INTO churches (id, name_ar, name_en, service_name, diocese, address, logo_letter, primary_color, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, now(), now())
         RETURNING *`,
        [
          churchId,
          name_ar.trim(),
          name_en?.trim() || name_ar.trim(),
          service_name.trim(),
          diocese?.trim() || 'إيبارشية شبرا الخيمة',
          address?.trim() || '',
          letter,
          color,
        ]
      );

      // 2. Create independent Academic Year for this church
      await client.query(
        `INSERT INTO academic_years (id, name, start_date, end_date, is_active, is_archived, church_id, created_at, updated_at)
         VALUES ($1, '2026–2027', '2026-09-01', '2027-08-31', true, false, $2, now(), now())`,
        [ayId, churchId]
      );

      // 3. Create independent System Settings row for this church
      await client.query(
        `INSERT INTO system_settings (
           id, church_id, church_name_ar, church_name_en, consecutive_absence_threshold,
           active_academic_year_id, servant_can_view_all_family_members, allow_servant_attendance_recording,
           created_at, updated_at
         ) VALUES ($1, $1, $2, $3, 3, $4, true, true, now(), now())`,
        [churchId, name_ar.trim(), name_en?.trim() || name_ar.trim(), ayId]
      );

      // 3.5 Seed standard Sunday School families & stages for the new church
      const defaultFamilies = [
        { slug: 'nursery', name: 'حضانة', type: 'children_class', stages: ['حضانة صغرى (KG1)', 'حضانة كبرى (KG2)'], color: '#832729', day: 'Friday', time: '16:00' },
        { slug: 'pri1-2', name: 'أولى وتانية', type: 'children_class', stages: ['أولى ابتدائي', 'تانية ابتدائي'], color: '#9C344A', day: 'Friday', time: '16:00' },
        { slug: 'pri3-4', name: 'تالتة ورابعة', type: 'children_class', stages: ['تالتة ابتدائي', 'رابعة ابتدائي'], color: '#702C3B', day: 'Friday', time: '16:30' },
        { slug: 'pri5-6', name: 'خامسة وسادسة', type: 'children_class', stages: ['خامسة ابتدائي', 'سادسة ابتدائي'], color: '#5B1E2D', day: 'Friday', time: '16:30' },
        { slug: 'prep-boys', name: 'إعدادي بنين', type: 'children_class', stages: ['أولى إعدادي', 'تانية إعدادي', 'تالتة إعدادي'], color: '#421923', day: 'Friday', time: '17:00' },
        { slug: 'prep-girls', name: 'إعدادي بنات', type: 'children_class', stages: ['أولى إعدادي', 'تانية إعدادي', 'تالتة إعدادي'], color: '#A34358', day: 'Friday', time: '17:00' },
        { slug: 'sec', name: 'ثانوي', type: 'children_class', stages: ['أولى ثانوي', 'تانية ثانوي', 'تالتة ثانوي'], color: '#4C1D27', day: 'Friday', time: '18:30' },
        { slug: 'uni', name: 'جامعة', type: 'children_class', stages: ['أولى جامعة', 'تانية جامعة', 'تالتة جامعة', 'رابعة جامعة'], color: '#1E40AF', day: 'Friday', time: '19:30' },
        { slug: 'couples', name: 'أسر', type: 'family_group', stages: ['عام'], color: '#3A141D', day: 'Sunday', time: '18:00' },
        { slug: 'servant-prep', name: 'إعداد خدام', type: 'servants_group', stages: ['أولى إعداد خدام', 'تانية إعداد خدام'], color: '#B35368', day: 'Sunday', time: '19:00' },
        { slug: 'servants', name: 'خدام', type: 'servants_group', stages: ['عام'], color: '#702C3B', day: 'Sunday', time: '20:30' },
      ];
      for (const f of defaultFamilies) {
        await client.query(
          `INSERT INTO families (id, name, type, academic_year_id, meeting_day, meeting_time, color_code, stages, church_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now())`,
          [`fam-${churchId}-${f.slug}`, f.name, f.type, ayId, f.day, f.time, f.color, f.stages, churchId]
        );
      }

      // 4. Create initial manager user for this church if provided
      if (leader_name && leader_name.trim() && leader_phone && leader_phone.trim()) {
        const cleanPhone = normalizePhone(leader_phone.trim()) || leader_phone.trim();
        if (!leader_password?.trim()) throw new Error('Leader password is required');
        const rawPassword = leader_password.trim();
        const hashed = await hashPassword(rawPassword);
        const userId = `usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const role = ['admin', 'priest', 'service_secretary'].includes(leader_role)
          ? leader_role
          : 'admin';

        await client.query(
          `INSERT INTO users (
             id, email, full_name, phone, role, church_id, is_super_admin, is_active, password_hash, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, false, true, $7, now(), now())`,
          [
            userId,
            leader_email?.trim() || `${cleanPhone}@organa.eg`,
            leader_name.trim(),
            cleanPhone,
            role,
            churchId,
            hashed,
          ]
        );
      }

      await client.query('COMMIT');
      createdChurch = cRes.rows[0];
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }

    return NextResponse.json({
      success: true,
      church: createdChurch,
      message: 'تم إنشاء الكنيسة والخدمة المستقلة بنجاح',
    });
  } catch (err: any) {
    console.error('POST /api/churches error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user || !isSuperAdmin(auth.user)) {
      return NextResponse.json(
        { success: false, error: 'هذه الصلاحية متاحة لإدارة المنظومة الرئيسية فقط' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, name_ar, name_en, service_name, diocese, address, logo_letter, primary_color, is_active } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'معرف الكنيسة مطلوب' }, { status: 400 });
    }

    const updated = await queryOnePg(
      `UPDATE churches
       SET name_ar = COALESCE($1, name_ar),
           name_en = COALESCE($2, name_en),
           service_name = COALESCE($3, service_name),
           diocese = COALESCE($4, diocese),
           address = COALESCE($5, address),
           logo_letter = COALESCE($6, logo_letter),
           primary_color = COALESCE($7, primary_color),
           is_active = COALESCE($8, is_active),
           updated_at = now()
       WHERE id = $9
       RETURNING *`,
      [
        name_ar?.trim() || null,
        name_en?.trim() || null,
        service_name?.trim() || null,
        diocese?.trim() || null,
        address?.trim() || null,
        logo_letter?.trim() || null,
        primary_color || null,
        typeof is_active === 'boolean' ? is_active : null,
        id,
      ]
    );

    if (name_ar) {
      await queryPg(
        `UPDATE system_settings SET church_name_ar = $1, church_name_en = COALESCE($2, church_name_en), updated_at = now() WHERE church_id = $3`,
        [name_ar.trim(), name_en?.trim() || null, id]
      );
    }

    return NextResponse.json({ success: true, church: updated });
  } catch (err: any) {
    console.error('PUT /api/churches error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user || !isSuperAdmin(auth.user)) {
      return NextResponse.json(
        { success: false, error: 'هذه الصلاحية متاحة لإدارة المنظومة الرئيسية فقط' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'معرف الكنيسة مطلوب' }, { status: 400 });
    }

    if (id === 'church-sandbees') {
      return NextResponse.json(
        { success: false, error: 'لا يمكن حذف الكنيسة الرئيسية للنظام' },
        { status: 400 }
      );
    }

    const pool = getPgPool()!;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const scopedTables = [
        'pastoral_visitations',
        'followup_tasks',
        'absence_alerts',
        'weekly_reports',
        'servant_attendance',
        'meeting_attendance',
        'meetings',
        'member_academic_history',
        'servant_academic_assignments',
        'member_history',
        'annual_promotion_logs',
        'promotion_rules',
        'notifications',
        'join_requests',
        'audit_logs',
        'served_members',
        'servants',
        'families',
        'academic_years',
        'system_settings',
        'users',
      ];
      for (const tbl of scopedTables) {
        await client.query(`DELETE FROM ${tbl} WHERE church_id = $1`, [id]);
      }
      await client.query(`DELETE FROM churches WHERE id = $1`, [id]);
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }

    return NextResponse.json({ success: true, message: 'تم حذف الكنيسة وكافة بياناتها بنجاح' });
  } catch (err: any) {
    console.error('DELETE /api/churches error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
