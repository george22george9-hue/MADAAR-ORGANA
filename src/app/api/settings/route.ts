import { NextRequest, NextResponse } from 'next/server';
import { getSystemSettings, updateSystemSettings } from '@/lib/services/organa-service';
import { isNeonConfigured, getSystemSettingsPg, updateSystemSettingsPg } from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    if (isNeonConfigured()) {
      const settings = await getSystemSettingsPg(churchId);
      return NextResponse.json({ success: true, settings });
    }
    const settings = getSystemSettings();
    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const body = await request.json();
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });

    if (isNeonConfigured()) {
      const settings = await updateSystemSettingsPg(body, churchId);
      return NextResponse.json({ success: true, settings });
    }

    const actor = auth.user;
    const settings = updateSystemSettings(body, actor);
    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
