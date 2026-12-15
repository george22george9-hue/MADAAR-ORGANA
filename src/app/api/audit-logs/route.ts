import { NextRequest, NextResponse } from 'next/server';
import { getAuditLogs } from '@/lib/services/organa-service';
import { authenticateRequest, canManageAll } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const logs = getAuditLogs(150);
    return NextResponse.json({ success: true, logs });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
