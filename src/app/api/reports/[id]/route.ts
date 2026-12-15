// ====================================================================
// ORGANA — Weekly Report by ID (/api/reports/[id])
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyReportById, updateWeeklyReport } from '@/lib/services/organa-service';
import { isNeonConfigured, getWeeklyReportByIdPg, updateWeeklyReportPg } from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const role = auth.user.role;
    let userFamilyId = searchParams.get('userFamilyId') || searchParams.get('familyId') || undefined;
    if ((role === 'servant' || role === 'family_leader') && !userFamilyId) {
      userFamilyId = auth.user.assigned_family_id || undefined;
    }

    if (isNeonConfigured()) {
      const report = await getWeeklyReportByIdPg(params.id, churchId);
      if (!report) {
        return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, report });
    }

    const report = getWeeklyReportById(params.id, { userRole: role, userFamilyId });
    if (!report) {
      return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const body = await request.json();
    const actor = auth.user;

    if (isNeonConfigured()) {
      const existing = await getWeeklyReportByIdPg(params.id, churchId);
      if (!existing) {
        return NextResponse.json({ success: false, error: 'التقرير غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      const report = await updateWeeklyReportPg(params.id, body);
      return NextResponse.json({ success: true, report });
    }

    const report = updateWeeklyReport(params.id, body, actor);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
