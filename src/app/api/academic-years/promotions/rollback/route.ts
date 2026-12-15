import { NextRequest, NextResponse } from 'next/server';
import {
  isNeonConfigured,
  rollbackAnnualPromotionPg,
} from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const body = await request.json();
    const { operationId } = body;
    const actorRole = auth.user.role;
    const actorName = auth.user.full_name;
    const actorId = auth.user.id;

    if (!operationId) {
      return NextResponse.json({ success: false, error: 'معرف العملية مطلوب للتراجع' }, { status: 400 });
    }

    if (isNeonConfigured()) {
      await rollbackAnnualPromotionPg(operationId, { id: actorId, name: actorName, role: actorRole });
      return NextResponse.json({ success: true, message: 'تم التراجع الآمن عن عملية الترحيل بنجاح' });
    }

    return NextResponse.json({ success: false, error: 'Neon database required' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
