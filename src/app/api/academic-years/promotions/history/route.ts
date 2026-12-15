import { NextRequest, NextResponse } from 'next/server';
import { getAnnualPromotionLogsPg } from '@/lib/services/neon-service';
import { authenticateRequest, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const logs = await getAnnualPromotionLogsPg(churchId);
    return NextResponse.json({ success: true, logs });
  } catch (error: any) {
    console.error('Error fetching promotion history:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch promotion history' },
      { status: 500 }
    );
  }
}
