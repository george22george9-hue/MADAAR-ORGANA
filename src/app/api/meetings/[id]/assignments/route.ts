import { NextRequest, NextResponse } from 'next/server';
import {
  assignServantToActivity,
  updateActivityAssignmentStatus,
  removeServantFromActivity,
} from '@/lib/services/organa-service';
import { authenticateRequest } from '@/lib/auth/server-auth';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const body = await request.json();
    const actor = auth.user;

    const assignment = assignServantToActivity(body, actor);
    return NextResponse.json({ success: true, assignment });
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
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const body = await request.json();
    const { assignmentId, updates } = body;
    const actor = auth.user;

    updateActivityAssignmentStatus(assignmentId, updates, actor);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const { searchParams } = new URL(request.url);
    const assignmentId = searchParams.get('assignmentId');
    const actor = auth.user;

    if (!assignmentId) {
      return NextResponse.json({ success: false, error: 'assignmentId required' }, { status: 400 });
    }

    removeServantFromActivity(assignmentId, actor);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

