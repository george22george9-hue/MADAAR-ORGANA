import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth.user) {
    return NextResponse.json({ valid: false, reason: 'invalid_session' }, { status: auth.status });
  }
  return NextResponse.json({
    valid: true,
    user: auth.user,
    role: auth.user.role,
    church_id: auth.user.church_id || 'church-sandbees',
    is_super_admin: Boolean(auth.user.is_super_admin),
  });
}
