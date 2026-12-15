import { NextRequest, NextResponse } from 'next/server';
import { getServedMembers, createServedMember, updateServedMember, getMemberHistory, deleteServedMember } from '@/lib/services/organa-service';
import {
  isNeonConfigured,
  getServedMembersPg,
  getMemberByIdPg,
  createServedMemberPg,
  updateServedMemberPg,
  deleteServedMemberPg,
} from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const memberHistoryId = searchParams.get('historyFor');

    if (memberHistoryId) {
      const history = getMemberHistory(memberHistoryId);
      return NextResponse.json({ success: true, history });
    }

    const effectiveRole = auth.user.role;
    const isRestrictedRole = effectiveRole === 'servant' || effectiveRole === 'family_leader';

    // Strict RBAC: Servants and Family Leaders only see their assigned family
    let targetFamily: string | undefined = undefined;
    if (isRestrictedRole) {
      targetFamily = (auth.user.assigned_family_id) ?? undefined;
      if (!targetFamily) {
        return NextResponse.json({ success: true, members: [] });
      }
    } else {
      targetFamily = searchParams.get('familyId') || undefined;
    }

    const servantId = searchParams.get('servantId') || undefined;
    const search = searchParams.get('search') || undefined;

    if (isNeonConfigured()) {
      const members = await getServedMembersPg(targetFamily, search, churchId);
      return NextResponse.json({ success: true, members });
    }

    const members = getServedMembers({
      familyId: targetFamily,
      servantId,
      search,
      userRole: effectiveRole,
      userFamilyId: targetFamily,
    });

    return NextResponse.json({ success: true, members });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const body = await request.json();
    const actor = auth.user;

    if (isNeonConfigured()) {
      const member = await createServedMemberPg({ ...body, church_id: churchId });
      return NextResponse.json({ success: true, member });
    }

    const member = createServedMember(body, actor);
    return NextResponse.json({ success: true, member });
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
    const { id, ...data } = body;
    const actor = auth.user;

    if (isNeonConfigured()) {
      const existing = await getMemberByIdPg(id);
      if (!existing || ((existing as any).church_id && (existing as any).church_id !== churchId)) {
        return NextResponse.json({ success: false, error: 'المخدوم غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      const member = await updateServedMemberPg(id, data);
      return NextResponse.json({ success: true, member });
    }

    const member = updateServedMember(id, data, actor);
    return NextResponse.json({ success: true, member });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'معرّف المخدوم مطلوب' }, { status: 400 });
    }

    if (isNeonConfigured()) {
      const existing = await getMemberByIdPg(id);
      if (!existing || ((existing as any).church_id && (existing as any).church_id !== churchId)) {
        return NextResponse.json({ success: false, error: 'المخدوم غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      await deleteServedMemberPg(id);
      return NextResponse.json({ success: true, message: 'تم حذف المخدوم بنجاح' });
    }

    const actor = auth.user;
    deleteServedMember(id, actor);
    return NextResponse.json({ success: true, message: 'تم حذف المخدوم بنجاح' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
