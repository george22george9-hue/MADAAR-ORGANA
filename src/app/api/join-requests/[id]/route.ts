import { NextRequest, NextResponse } from 'next/server';
import { getJoinRequestById, approveJoinRequest, rejectJoinRequest } from '@/lib/services/organa-service';
import {
  isNeonConfigured,
  getJoinRequestByIdPg,
  approveJoinRequestPg,
  rejectJoinRequestPg,
} from '@/lib/services/neon-service';
import { authenticateRequest, canManageAll, isSuperAdmin } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    if (isNeonConfigured()) {
      const reqItem = await getJoinRequestByIdPg(params.id);
      if (!reqItem) {
        return NextResponse.json({ success: false, error: 'الطلب غير موجود' }, { status: 404 });
      }
      return NextResponse.json({ success: true, request: reqItem });
    }

    const reqItem = getJoinRequestById(params.id);
    if (!reqItem) {
      return NextResponse.json({ success: false, error: 'الطلب غير موجود' }, { status: 404 });
    }
    return NextResponse.json({ success: true, request: reqItem });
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
    const body = await request.json();
    const action = body.action; // 'approve' | 'reject'
    const reviewerRole = auth.user.role;
    const reviewerName = auth.user.full_name;
    const reviewerId = auth.user.id;

    // Verify authorized role
    if (reviewerRole !== 'admin' && reviewerRole !== 'priest' && reviewerRole !== 'service_secretary') {
      return NextResponse.json(
        { success: false, error: 'غير مصرح لك باتخاذ إجراء على هذا الطلب. الصلاحية مقتصرة على الإدارة، الكاهن، أو أمين الخدمة فقط.' },
        { status: 403 }
      );
    }

    if (isNeonConfigured() && auth.user && !isSuperAdmin(auth.user)) {
      const existingReq = await getJoinRequestByIdPg(params.id);
      if (!existingReq) {
        return NextResponse.json({ success: false, error: 'الطلب غير موجود' }, { status: 404 });
      }
      const reqChurchId = (existingReq as any).church_id || 'church-sandbees';
      if (reqChurchId !== (auth.user.church_id || 'church-sandbees')) {
        return NextResponse.json(
          { success: false, error: 'غير مصرح لك بإدارة طلبات انضمام كنيسة أخرى.' },
          { status: 403 }
        );
      }
    }

    const reviewer = {
      id: reviewerId,
      full_name: reviewerName,
      role: reviewerRole,
    };

    if (action === 'approve') {
      if (isNeonConfigured()) {
        const result = await approveJoinRequestPg(params.id, reviewer);
        if (!result.success) {
          return NextResponse.json({ success: false, error: result.error }, { status: 400 });
        }
        return NextResponse.json({ success: true, user: result.user });
      }

      const result = approveJoinRequest(params.id, reviewer);
      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, user: result.user });
    } else if (action === 'reject') {
      if (isNeonConfigured()) {
        await rejectJoinRequestPg(params.id, body.reason || '', reviewer);
        return NextResponse.json({ success: true, message: 'تم رفض الطلب بنجاح' });
      }

      const result = rejectJoinRequest(params.id, reviewer, body.reason);
      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, message: 'تم رفض الطلب بنجاح' });
    } else {
      return NextResponse.json({ success: false, error: 'إجراء غير معروف. يجب أن يكون approve أو reject' }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
