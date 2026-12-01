import { deriveView, type OnlineRoom, type OnlineView } from './protocol';

// Presence still updates the UI and timeout checks, but is not an input to replay.
export function createViewCache(derive: (room: OnlineRoom) => Promise<OnlineView> = deriveView) {
  let key: string | undefined;
  let pending: Promise<OnlineView> | undefined;
  return (room: OnlineRoom): Promise<OnlineView> => {
    const uids = [room.meta.hostUid, room.meta.guestUid || ''];
    const next = JSON.stringify([room.meta, uids.map((uid) => room.players?.[uid]?.maxLife), room.decks, room.rounds, room.final, room.forfeit]);
    if (key === next && pending) return pending;
    key = next;
    const request = derive(room).catch((error) => {
      if (pending === request) { key = undefined; pending = undefined; }
      throw error;
    });
    pending = request;
    return request;
  };
}
