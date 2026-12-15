// ====================================================================
// ORGANA — Church Notifications & Broadcast API (/api/notifications)
// The Great Martyr St. George Church – Sandbees, Egypt
// Developed by MADAAR Technologies
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import {
  isNeonConfigured,
  getNotificationsPg,
  createNotificationPg,
  markNotificationAsReadPg,
  deleteNotificationPg,
  sendTuesdayNotebookReminderPg,
  getSystemSettingsPg,
} from '@/lib/services/neon-service';
import { sendPushToAllPg, sendPushToUserPg } from '@/lib/services/push-service';
import { UserRole } from '@/types/organa';
import { authenticateRequest, canManageAll, resolveChurchId } from '@/lib/auth/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error || 'يلزم تسجيل الدخول' }, { status: auth.status });
    const churchId = resolveChurchId(request, auth.user);
    const { searchParams } = new URL(request.url);
    const userId = auth.user.id;
    const familyId = searchParams.get('familyId') || undefined;
    const history = searchParams.get('history') === 'true';

    if (isNeonConfigured()) {
      const notifications = await getNotificationsPg(userId, familyId, history, churchId);
      const unreadCount = notifications.filter(n => !n.is_read).length;
      return NextResponse.json({ success: true, notifications, unreadCount });
    }

    return NextResponse.json({ success: true, notifications: [], unreadCount: 0 });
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
    const action = body.action || 'broadcast';
    if (action !== 'mark_read' && !canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });

    // 1. Mark notification as read
    if (action === 'mark_read') {
      const { id } = body;
      if (!id) return NextResponse.json({ success: false, error: 'معرف الإشعار مطلوب' }, { status: 400 });
      if (isNeonConfigured()) {
        await markNotificationAsReadPg(id);
      }
      return NextResponse.json({ success: true });
    }

    // 1.1 Delete notification
    if (action === 'delete') {
      const { id } = body;
      if (!id) return NextResponse.json({ success: false, error: 'معرف الإشعار مطلوب' }, { status: 400 });
      if (isNeonConfigured()) {
        await deleteNotificationPg(id);
      }
      return NextResponse.json({ success: true, message: 'تم حذف الرسالة بنجاح' });
    }

    // 2. Trigger Tuesday Notebook Preparation Reminder
    if (action === 'tuesday_reminder') {
      const senderName = auth.user.full_name;
      if (isNeonConfigured()) {
        const notif = await sendTuesdayNotebookReminderPg(senderName, churchId);
        // Deliver lock-screen push notification only if fresh (created in the last 60 seconds)
        const isFresh = notif.created_at && (Date.now() - new Date(notif.created_at).getTime() < 60000);
        if (isFresh) {
          sendPushToAllPg({
            title: `📓 كشكول الخدمة`,
            body: notif.message,
            url: '/notebooks',
            tag: 'tuesday-prep',
          }, churchId).catch(console.error);
        }
        return NextResponse.json({ success: true, notification: notif });
      }
      return NextResponse.json({ success: true });
    }

    // 3. Broadcast Message with Strict Role & Sender Enforcement (محدش يقدر يبعت باسم التاني)
    const clientRole = auth.user.role;
    const message = (body.message || '').trim();

    if (!message) {
      return NextResponse.json({ success: false, error: 'يرجى كتابة نص الرسالة أولاً' }, { status: 400 });
    }

    let enforcedSenderName = 'إدارة الأبلكيشن';
    let enforcedRole: UserRole = 'admin';
    let enforcedType: 'priest_broadcast' | 'general' = 'general';
    let enforcedTitle = '📢 تنبيه من إدارة الأبلكيشن';

    if (clientRole === 'priest') {
      enforcedRole = 'priest';
      enforcedSenderName = 'قدس أبونا الكاهن';
      enforcedType = 'priest_broadcast';
      enforcedTitle = '✝️ رسالة من قدس أبونا';
    } else if (clientRole === 'service_secretary') {
      enforcedRole = 'service_secretary';
      enforcedSenderName = 'أمين الخدمة';
      enforcedType = 'general';
      enforcedTitle = '📋 تنبيه من أمين الخدمة';
    } else {
      enforcedRole = 'admin';
      enforcedSenderName = 'إدارة الأبلكيشن';
      enforcedType = 'general';
      enforcedTitle = '📢 تنبيه من إدارة الأبلكيشن';
    }

    // 3. Direct Private Notification to a Specific Servant (خاص بالخادم ده لوحده ومتروحش لأي خادم تاني نهائياً)
    if (action === 'direct_servant' || body.targetType === 'user') {
      const targetUserId = body.targetUserId || body.targetServantId;
      const targetServantName = body.targetServantName || 'الخادم';

      if (!targetUserId) {
        return NextResponse.json({ success: false, error: 'يرجى تحديد الخادم المستلم للرسالة' }, { status: 400 });
      }

      const directTitle = `🔒 رسالة خاصة من ${enforcedSenderName}`;
      if (isNeonConfigured()) {
        const notif = await createNotificationPg({
          target_type: 'user',
          target_id: targetUserId,
          sender_id: auth.user.id,
          sender_name: enforcedSenderName,
          sender_role: enforcedRole,
          title: directTitle,
          message: message,
          type: 'general',
          church_id: churchId,
        });

        // Deliver lock-screen push notification ONLY to this specific servant
        const settings = await getSystemSettingsPg(churchId);
        const churchLabel = settings?.church_name_ar || 'الكنيسة';
        sendPushToUserPg(targetUserId, {
          title: `${directTitle} — ${churchLabel}`,
          body: message,
          url: '/alerts',
          tag: `direct-servant-${targetUserId}`,
        }).catch(console.error);

        return NextResponse.json({
          success: true,
          notification: notif,
          message: `تم إرسال الرسالة الخاصة إلى الخادم (${targetServantName}) بنجاح وسرية تامة.`
        });
      }

      return NextResponse.json({ success: true });
    }

    // 4. Broadcast Message to ALL servants with Strict Role & Sender Enforcement
    if (isNeonConfigured()) {
      const notif = await createNotificationPg({
        target_type: 'all',
        sender_id: auth.user.id,
        sender_name: enforcedSenderName,
        sender_role: enforcedRole,
        title: enforcedTitle,
        message: message,
        type: enforcedType,
        church_id: churchId,
      });

      // Deliver lock-screen push notification to all servants in THIS church
      sendPushToAllPg({
        title: `${enforcedTitle}`,
        body: message,
        url: '/alerts',
        tag: 'church-broadcast',
      }, churchId).catch(console.error);

      return NextResponse.json({ success: true, notification: notif });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.user) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!canManageAll(auth.user)) return NextResponse.json({ success: false, error: 'غير مصرح' }, { status: 403 });
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, error: 'معرف الإشعار مطلوب' }, { status: 400 });
    if (isNeonConfigured()) {
      await deleteNotificationPg(id);
    }
    return NextResponse.json({ success: true, message: 'تم حذف الرسالة بنجاح' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
