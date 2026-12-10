export function requireMatchingOnlineMode(roomGuestBattle: boolean | undefined, guestBattle: boolean): void {
  if (Boolean(roomGuestBattle) !== guestBattle) {
    throw new Error(guestBattle ? 'この部屋は学校アカウント用です。ゲスト同士で部屋を作ってください。' : 'この部屋はゲスト用です。学校アカウント同士の部屋に参加してください。');
  }
}

export function requireRoomAccount(meta: { hostUid: string; guestInvite?: boolean; guestBattle?: boolean }, uid: string, guest: boolean, admin: boolean) {
  if (!meta.guestInvite) { requireMatchingOnlineMode(meta.guestBattle, guest); return; }
  if (uid === meta.hostUid ? !admin || guest : !guest) throw new Error('管理者と招待されたゲスト用の部屋です。');
}
