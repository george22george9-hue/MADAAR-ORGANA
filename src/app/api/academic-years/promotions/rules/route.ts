import { NextRequest, NextResponse } from 'next/server';
import {
  isNeonConfigured,
  getPromotionRulesPg,
  savePromotionRulePg,
  deletePromotionRulePg,
} from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    if (isNeonConfigured()) {
      const rules = await getPromotionRulesPg(churchId);
      return NextResponse.json({ success: true, rules });
    }
    return NextResponse.json({ success: true, rules: [] });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const churchId = resolveChurchId(request, auth.user);
    const body = await request.json();
    const actor = auth.user;

    if (isNeonConfigured()) {
      const rule = await savePromotionRulePg(body, {
        id: actor.id,
        name: actor.full_name,
        role: actor.role,
      }, churchId);
      return NextResponse.json({ success: true, rule });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const actor = auth.user;

    if (!id) {
      return NextResponse.json({ success: false, error: 'معرف القاعدة مطلوب' }, { status: 400 });
    }

    if (isNeonConfigured()) {
      await deletePromotionRulePg(id, {
        id: actor.id,
        name: actor.full_name,
        role: actor.role,
      });
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
