import { RevisionItem } from '../types/study';
import { SUBJECT_MAP } from '../constants/subjects';
import { getDhakaDateKey } from '../utils/time';

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    return swRegistration;
  } catch (err) {
    console.warn('Service worker registration skipped:', err);
    return null;
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestRevisionNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    await registerNotificationServiceWorker();
    return 'granted';
  }
  const result = await Notification.requestPermission();
  if (result === 'granted') {
    await registerNotificationServiceWorker();
  }
  return result;
}

export async function sendRevisionNotification(
  revision: RevisionItem,
  chapterTitle: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const subject = SUBJECT_MAP[revision.subjectId];
  const paper = subject?.papers.find((p) => p.key === revision.paperKey);
  const paperPart = subject?.hasTwoPapers && paper ? ` · ${paper.label}` : '';
  const todayKey = getDhakaDateKey();
  const isOverdue = revision.scheduledDateKey < todayKey;
  const title = isOverdue
    ? `Overdue Revision: ${chapterTitle}`
    : `Revision Due Today: ${chapterTitle}`;
  const body = `${subject?.englishName ?? revision.subjectId}${paperPart} — Revision ${revision.revisionNumber} of ${revision.totalRevisions} (Scheduled ${revision.scheduledDateKey})`;

  try {
    const reg = swRegistration || (await registerNotificationServiceWorker());
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        tag: `tuhin-rev-${revision.id}-${todayKey}`,
        renotify: false,
      } as NotificationOptions);
      return true;
    }
    new Notification(title, {
      body,
      tag: `tuhin-rev-${revision.id}-${todayKey}`,
    });
    return true;
  } catch {
    return false;
  }
}
