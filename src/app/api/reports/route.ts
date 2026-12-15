// ====================================================================
// ORGANA — Weekly Reports API (/api/reports)
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyReports, updateWeeklyReport } from '@/lib/services/organa-service';
import { isNeonConfigured, getWeeklyReportsPg, updateWeeklyReportPg } from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || undefined;
    const effectiveRole = auth.user.role;
    const isRestrictedRole = effectiveRole === 'servant' || effectiveRole === 'family_leader';

    let targetFamily: string | undefined = undefined;
    if (isRestrictedRole) {
      targetFamily = (auth.user.assigned_family_id) ?? undefined;
      if (!targetFamily) {
        return NextResponse.json({ success: true, reports: [] });
      }
    } else {
      targetFamily = searchParams.get('familyId') || undefined;
    }

    if (isNeonConfigured()) {
      const reports = await getWeeklyReportsPg({ familyId: targetFamily, status, churchId });
      return NextResponse.json({ success: true, reports });
    }

    const reports = getWeeklyReports({ familyId: targetFamily, status, userRole: effectiveRole, userFamilyId: targetFamily });
    return NextResponse.json({ success: true, reports });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const body = await request.json();
    const { id, ...data } = body;
    const actor = auth.user;

    if (isNeonConfigured()) {
      const report = await updateWeeklyReportPg(id, data);
      return NextResponse.json({ success: true, report });
    }

    const report = updateWeeklyReport(id, data, actor);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
