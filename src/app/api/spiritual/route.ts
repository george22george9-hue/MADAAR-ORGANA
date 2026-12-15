import { NextRequest, NextResponse } from 'next/server';
import { getSpiritualFollowups, recordSpiritualFollowup } from '@/lib/services/organa-service';
import { authenticateRequest, canManageAll } from '@/lib/auth/server-auth';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const { searchParams } = new URL(request.url);
    const requestedFamilyId = searchParams.get('familyId') || undefined;
    const familyId = canManageAll(auth.user) ? requestedFamilyId : auth.user.assigned_family_id || undefined;
    if (!canManageAll(auth.user) && !familyId) return NextResponse.json({ success: true, followups: [] });
    const memberId = searchParams.get('memberId') || undefined;
    const date = searchParams.get('date') || undefined;
    const followups = getSpiritualFollowups({ familyId, memberId, date, userRole: auth.user.role, userFamilyId: familyId });
    return NextResponse.json({ success: true, followups });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const body = await request.json();
    const { memberId, date, data } = body;
    recordSpiritualFollowup(memberId, date, data, auth.user);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
