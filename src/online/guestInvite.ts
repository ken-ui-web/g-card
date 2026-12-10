export const pendingGuestInviteKey = 'g-card-pending-guest-invite';

export function readGuestInvite(hash: string) {
  const value = new URLSearchParams(hash.split('?')[1] ?? '').get('invite');
  const parts = /^([a-f0-9-]{36}):(\d{13}\.[A-Za-z0-9_-]{43})$/i.exec(value ?? '');
  return parts ? { roomId: parts[1], proof: parts[2] } : null;
}

export function guestInviteHash(roomId: string, proof: string) {
  return `#/online?invite=${encodeURIComponent(`${roomId}:${proof}`)}`;
}
