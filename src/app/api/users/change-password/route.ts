import { NextRequest, NextResponse } from 'next/server';
import { changeUserPassword } from '@/lib/services/organa-service';
import { isNeonConfigured, changeUserPasswordPg } from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const body = await request.json();
    const { currentPassword, newPassword } = body;
    const userId = body.userId || auth.user.id;
    if (userId !== auth.user.id && !canManageAll(auth.user)) {
      return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    }
    if (userId === auth.user.id && !currentPassword) {
      return NextResponse.json({ success: false, error: 'كلمة المرور الحالية مطلوبة' }, { status: 400 });
    }
    if (!newPassword || newPassword.length < 8) {
      return NextResponse.json({ success: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف' }, { status: 400 });
    }

    if (!userId || !newPassword) {
      return NextResponse.json({ success: false, error: 'بيانات غير مكتملة' }, { status: 400 });
    }

    if (isNeonConfigured()) {
      await changeUserPasswordPg(userId, currentPassword || '', newPassword);
      return NextResponse.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح' });
    }

    const result = changeUserPassword(userId, currentPassword || '', newPassword);
    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
