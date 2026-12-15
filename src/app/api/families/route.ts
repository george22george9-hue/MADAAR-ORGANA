import { NextRequest, NextResponse } from 'next/server';
import { getFamilies, createFamily, updateFamily } from '@/lib/services/organa-service';
import { isNeonConfigured, getFamiliesPg, getFamilyByIdPg, createFamilyPg, updateFamilyPg } from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const isPublic = searchParams.get('public') === '1';

    if (isPublic) {
      const publicChurchId = searchParams.get('churchId') || 'church-sandbees';
      if (isNeonConfigured()) {
        const families = await getFamiliesPg(publicChurchId);
        return NextResponse.json({ success: true, families });
      }
      return NextResponse.json({ success: true, families: getFamilies({ userRole: 'priest' }) });
    }

    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const effectiveRole = auth.user.role;
    const isRestrictedRole = effectiveRole === 'servant' || effectiveRole === 'family_leader';

    let familyId: string | undefined = undefined;
    if (isRestrictedRole) {
      familyId = auth.user.assigned_family_id || undefined;
    } else {
      familyId = searchParams.get('familyId') || undefined;
    }

    if (isNeonConfigured()) {
      let families = await getFamiliesPg(churchId);
      if (isRestrictedRole) {
        families = families.filter(f => f.id === familyId);
      }
      return NextResponse.json({ success: true, families });
    }

    let families = getFamilies({ userRole: effectiveRole, userFamilyId: familyId });
    if (isRestrictedRole && familyId) {
      families = families.filter(f => f.id === familyId);
    }
    return NextResponse.json({ success: true, families });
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
      const family = await createFamilyPg({ ...body, church_id: churchId });
      return NextResponse.json({ success: true, family });
    }

    const family = createFamily(body, actor);
    return NextResponse.json({ success: true, family });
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
      const existing = await getFamilyByIdPg(id, churchId);
      if (!existing) {
        return NextResponse.json({ success: false, error: 'الأسرة غير موجودة في هذه الكنيسة' }, { status: 404 });
      }
      const family = await updateFamilyPg(id, data);
      return NextResponse.json({ success: true, family });
    }

    const family = updateFamily(id, data, actor);
    return NextResponse.json({ success: true, family });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
