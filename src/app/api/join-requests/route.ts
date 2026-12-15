import { NextRequest, NextResponse } from 'next/server';
import { getJoinRequests, createJoinRequest } from '@/lib/services/organa-service';
import { isNeonConfigured, getJoinRequestsPg, createJoinRequestPg } from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || undefined;

    if (isNeonConfigured()) {
      let requests = await getJoinRequestsPg(churchId);
      if (status) {
        requests = requests.filter(r => r.status === status);
      }
      const pendingCount = requests.filter(r => r.status === 'pending').length;
      return NextResponse.json({ success: true, requests, pendingCount });
    }

    const requests = getJoinRequests(status);
    const pendingCount = requests.filter(r => r.status === 'pending').length;
    return NextResponse.json({ success: true, requests, pendingCount });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (isNeonConfigured()) {
      const req = await createJoinRequestPg({
        fullName: body.fullName || body.full_name,
        phone: body.phone,
        email: body.email,
        password: body.password || body.password_hash,
        requestedRole: body.requestedRole || body.requested_role,
        requestedFamilyId: body.requestedFamilyId || body.requested_family_id,
        requestedStage: body.requestedStage || body.requested_stage,
        confessionFather: body.confessionFather || body.confession_father,
        nationalId: body.nationalId || body.national_id,
        jobOrStudy: body.jobOrStudy || body.job_or_study,
        address: body.address,
        birthDate: body.birthDate || body.birth_date,
        notes: body.notes,
        churchId: body.churchId || body.church_id || 'church-sandbees',
      });
      return NextResponse.json({ success: true, request: req });
    }

    const result = createJoinRequest({
      fullName: body.fullName || body.full_name,
      phone: body.phone,
      email: body.email,
      requestedRole: body.requestedRole || body.requested_role,
      requestedFamilyId: body.requestedFamilyId || body.requested_family_id,
      notes: body.notes,
      password: body.password,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, request: result.request });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
