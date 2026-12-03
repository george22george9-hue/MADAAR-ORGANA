// ====================================================================
// ORGANA — Submit Weekly Report API (/api/reports/[id]/submit)
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { submitWeeklyReport } from '@/lib/services/organa-service';
import { isNeonConfigured, getWeeklyReportByIdPg, submitWeeklyReportPg } from '@/lib/services/neon-service';
import { INITIAL_PERSONAS } from '@/lib/constants/personas';
import { UserRole } from '@/types/organa';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    const churchId = resolveChurchId(request, auth.user);
    const body = await request.json().catch(() => ({}));
    const actorRole = (body.actorRole as UserRole) || 'family_leader';
    const actor = INITIAL_PERSONAS[actorRole];

    if (isNeonConfigured()) {
      const existing = await getWeeklyReportByIdPg(params.id, churchId);
      if (!existing) {
        return NextResponse.json({ success: false, error: 'التقرير غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      const report = await submitWeeklyReportPg(params.id, body.submittedBy || actor?.full_name);
      return NextResponse.json({ success: true, report });
    }

    const report = submitWeeklyReport(params.id, actor);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
