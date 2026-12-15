import { NextRequest, NextResponse } from 'next/server';
import {
  isNeonConfigured,
  executeAnnualPromotionPg,
} from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const body = await request.json();
    const { fromYearId, toYearId, customizedDecisions } = body;
    const actorRole = auth.user.role;
    const actorName = auth.user.full_name;
    const actorId = auth.user.id;

    if (!fromYearId || !toYearId) {
      return NextResponse.json({ success: false, error: 'معرفات الأعوام الكنسية مطلوبة' }, { status: 400 });
    }

    if (isNeonConfigured()) {
      const log = await executeAnnualPromotionPg(
        fromYearId,
        toYearId,
        customizedDecisions || {},
        { id: actorId, name: actorName, role: actorRole }
      );
      return NextResponse.json({ success: true, log });
    }

    return NextResponse.json({ success: false, error: 'Neon database required' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
