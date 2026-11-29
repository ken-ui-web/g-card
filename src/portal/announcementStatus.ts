export type AnnouncementEvent = { published: boolean; startAt: string; endAt: string };
const key = 'g-card-christmas-announcement-v1';

export function readAnnouncementEvent(): AnnouncementEvent | null {
  try {
    const event = JSON.parse(localStorage.getItem(key) || 'null') as AnnouncementEvent | null;
    return event && typeof event.published === 'boolean' && typeof event.startAt === 'string' && typeof event.endAt === 'string' ? event : null;
  } catch { return null; }
}
export function rememberAnnouncementEvent(event: AnnouncementEvent | null) {
  try { localStorage.setItem(key, JSON.stringify(event ? { published: event.published, startAt: event.startAt, endAt: event.endAt } : null)); } catch { /* The notice still works when storage is unavailable. */ }
}
export function announcementStatus(event: AnnouncementEvent | null, now = Date.now()) {
  if (!event?.published) return { label: '近日公開', headline: 'クリスマスイベント、近日公開！', canOpenEvent: false };
  if (Date.parse(event.endAt) < now) return { label: '開催終了', headline: 'クリスマスイベントのお知らせ', canOpenEvent: true };
  if (Date.parse(event.startAt) > now) return { label: '近日開催', headline: 'クリスマスイベントのお知らせ', canOpenEvent: true };
  return { label: '開催中', headline: 'クリスマスイベント開催中！', canOpenEvent: true };
}
