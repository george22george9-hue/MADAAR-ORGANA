import { NextRequest, NextResponse } from 'next/server';
import { getUsers, createUser, updateUser, getUserById, deleteUser } from '@/lib/services/organa-service';
import {
  isNeonConfigured,
  getUsersPg,
  getUserByIdPg,
  createUserPg,
  updateUserPg,
  deleteUserPg,
} from '@/lib/services/neon-service';
import { UserRole } from '@/types/organa';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    if (isNeonConfigured()) {
      const users = await getUsersPg(churchId);
      const sanitized = users.map(({ password_hash, ...u }: any) => u);
      return NextResponse.json({ success: true, users: sanitized });
    }
    const users = getUsers();
    const sanitized = users.map(({ password_hash, ...u }: any) => u);
    return NextResponse.json({ success: true, users: sanitized });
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
    const actorRole = auth.user.role;
    const targetRole = body.role as UserRole;

    // Strict Security Rule:
    // Only Admin can create Admin, Priest, or Service Secretary accounts
    if (targetRole === 'admin' || targetRole === 'priest' || targetRole === 'service_secretary') {
      if (actorRole !== 'admin') {
        return NextResponse.json(
          {
            success: false,
            error: 'عفواً، صلاحية إضافة أو تعيين الآباء الكهنة وأمناء الخدمة مقتصرة حصراً على إدارة المنظومة.',
          },
          { status: 403 }
        );
      }
    }

    if (isNeonConfigured()) {
      const user = await createUserPg({ ...body, church_id: churchId });
      return NextResponse.json({ success: true, user });
    }

    const actor = auth.user;
    const user = createUser(body, actor);
    return NextResponse.json({ success: true, user });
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
    const { id, ...updates } = body;
    const actorRole = auth.user.role;

    if (isNeonConfigured()) {
      const existing = await getUserByIdPg(id);
      if (!existing || ((existing as any).church_id && (existing as any).church_id !== churchId)) {
        return NextResponse.json({ success: false, error: 'المستخدم غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      if (existing.role === 'admin' && actorRole !== 'admin') {
        return NextResponse.json(
          { success: false, error: 'لا يمكن تعديل حساب إدارة المنظومة إلا بواسطة مسؤول الإدارة نفسه.' },
          { status: 403 }
        );
      }
      const user = await updateUserPg(id, updates);
      return NextResponse.json({ success: true, user });
    }

    const existing = getUserById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'المستخدم غير موجود' }, { status: 404 });
    }
    if (existing.role === 'admin' && actorRole !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'لا يمكن تعديل حساب إدارة المنظومة إلا بواسطة مسؤول الإدارة نفسه.' },
        { status: 403 }
      );
    }

    const actor = auth.user;
    const user = updateUser(id, updates, actor);
    return NextResponse.json({ success: true, user });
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
    const actorRole = auth.user.role;

    if (!id) {
      return NextResponse.json({ success: false, error: 'معرّف الحساب مطلوب' }, { status: 400 });
    }

    if (actorRole !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'حذف الحسابات مقتصر حصراً على إدارة المنظومة.' },
        { status: 403 }
      );
    }

    if (isNeonConfigured()) {
      const existing = await getUserByIdPg(id);
      if (!existing || ((existing as any).church_id && (existing as any).church_id !== churchId)) {
        return NextResponse.json({ success: false, error: 'الحساب غير موجود في هذه الكنيسة' }, { status: 404 });
      }
      await deleteUserPg(id);
      return NextResponse.json({ success: true, message: 'تم حذف الحساب بنجاح' });
    }

    const actor = auth.user;
    deleteUser(id, actor);
    return NextResponse.json({ success: true, message: 'تم حذف الحساب بنجاح' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
