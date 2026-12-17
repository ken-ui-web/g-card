const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const manifest = JSON.parse(fs.readFileSync('gas/appsscript.json', 'utf8'));
assert.deepEqual(manifest.webapp, { access: 'ANYONE_ANONYMOUS', executeAs: 'USER_DEPLOYING' }, '再デプロイしても公開ウェブアプリの入口を維持する');
const trainingCaps = JSON.parse(fs.readFileSync('seed/trainingCaps.json', 'utf8'));

class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.coerceDates = false; }
  cell(value) { return this.coerceDates && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : value; }
  getName() { return this.name; }
  getLastRow() { return this.rows.length; }
  setFrozenRows() {}
  appendRow(row) { this.rows.push(row.map((value) => this.cell(value))); }
  deleteRow(row) { this.rows.splice(row - 1, 1); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.rows.length), Math.max(1, ...this.rows.map((row) => row.length))); }
  getRange(row, column, height = 1, width = 1) {
    return {
      getValues: () => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => this.rows[row + y - 1]?.[column + x - 1] ?? '')),
      getValue: () => this.rows[row - 1]?.[column - 1] ?? '',
      createTextFinder: (value) => ({ matchEntireCell: () => ({ findNext: () => {
        const index = this.rows.slice(row - 1, row - 1 + height).findIndex(line => line[column - 1] === value);
        return index < 0 ? null : { getRow: () => row + index };
      } }) }),
      setValues: (values) => { if(this.name==='OwnedCards' && context.__failEventWrite && ++context.__eventWrites===2)throw Error('Injected interrupted write'); for (let y = 0; y < height; y++) { const line = this.rows[row + y - 1] ?? []; for (let x = 0; x < width; x++) line[column + x - 1] = this.cell(values[y][x]); this.rows[row + y - 1] = line; } },
      setValue: (value) => { const line = this.rows[row - 1] ?? []; line[column - 1] = this.cell(value); this.rows[row - 1] = line; },
      clearContent: () => { for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (this.rows[row + y - 1]) this.rows[row + y - 1][column + x - 1] = ''; },
    };
  }
}

const sheets = new Map();
const book = {
  getId: () => 'test-book',
  getSheetByName: (name) => sheets.get(name) ?? null,
  insertSheet: (name) => { const sheet = new Sheet(name); sheets.set(name, sheet); return sheet; },
};
const properties = new Map();
const cache = new Map();
let lockCalls = 0;
const base64 = (value) => Buffer.from(value).toString('base64url');
const Utilities = {
  Charset: { UTF_8: 'UTF-8' }, DigestAlgorithm: { SHA_256: 'sha256' },
  getUuid: () => crypto.randomUUID(),
  base64EncodeWebSafe: base64,
  base64DecodeWebSafe: (value) => Buffer.from(value, 'base64url'),
  computeDigest: (_algorithm, value) => [...crypto.createHash('sha256').update(value).digest()],
  computeHmacSha256Signature: (body, secret) => crypto.createHmac('sha256', secret).update(body).digest(),
  newBlob: (value) => ({ getDataAsString: () => Buffer.from(value).toString('utf8') }),
  formatDate: (date) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10),
};
const context = vm.createContext({
  Date, Math, JSON, Number, String, Array, Object, Set, Utilities,
  SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, flush: () => {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => properties.get(key), setProperty: (key, value) => properties.set(key, value) }) },
  LockService: {
    getScriptLock: () => ({ tryLock: () => { lockCalls++; return true; }, releaseLock: () => {} }),
    getUserLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
  },
  CacheService: { getScriptCache: () => ({ get: (key) => cache.get(key), put: (key, value) => cache.set(key, value), remove: (key) => cache.delete(key) }) },
});
vm.runInContext(fs.readFileSync('gas/Code.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/Learning.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/Christmas.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/Tower.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/OnlineEngine.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/OnlineSettlement.gs', 'utf8'), context);
vm.runInContext(fs.readFileSync('gas/Feedback.gs', 'utf8'), context);
const call = (name, ...args) => { context.gcBeginRequest_(); return vm.runInContext(name, context)(...args); };
call('setup');
// General economy regressions run during a teacher-authorized window, regardless
// of the wall clock. The separate school-access suite tests the locked window.
properties.set('GC_SCHOOL_ACCESS', JSON.stringify([{ start: Date.now() - 86400000, end: Date.now() + 86400000 }]));
assert.equal(sheets.get('Cards').getLastRow(), 44);
assert.equal(call('gcCardMaster_').filter((card) => !card.text || !card.image || !card.effects.length).length, 0, '40枚すべてに画像と効果を設定する');
assert.equal(call('gcCardMaster_').find((card) => card.cardId === 'C014').rarity, 'SSR');
for (const cardId of ['G007', 'G020', 'G021', 'G001']) assert.equal(call('gcTrainingCap_', cardId), trainingCaps.exceptions[cardId] ?? trainingCaps.default, '画面とGASの筋トレ上限を一致させる');
assert.equal(call('gcPackMaster_').find((pack) => pack.packId === 'first-wave').rarityRates.SSR, 1.5);
assert.equal(call('gcPackMaster_').find((pack) => pack.packId === 'all-cards').cardPool.length, 40);
// Upgrade a school sheet created by the previous version without deleting purchases or custom settings.
sheets.get('Cards').rows = sheets.get('Cards').rows.slice(0, 6).map((row) => row.slice(0, 13));
sheets.get('OwnedCards').rows[0] = sheets.get('OwnedCards').rows[0].slice(0, 7);
sheets.get('Packs').rows = sheets.get('Packs').rows.map((row) => row.slice(0, 10));
sheets.get('Packs').rows = sheets.get('Packs').rows.filter((row) => row[0] !== 'first-wave');
call('setup');
assert.equal(sheets.get('Cards').getLastRow(), 44);
assert.equal(sheets.get('Cards').rows[0][13], 'trainingBonus');
assert.equal(sheets.get('OwnedCards').rows[0][7], 'trainingSpent', '既存の学校シートに筋トレ累計列を追加する');
assert.equal(sheets.get('Packs').rows[0][10], 'imageKey', '既存の学校シートにパック画像列を追加する');
assert.equal(call('gcPackMaster_').filter((pack) => pack.packId === 'first-wave').length, 1);
assert.equal(call('gcPackMaster_').find((pack) => pack.packId === 'starter').imageKey, 'starter');
assert.equal(call('gcPackMaster_').find((pack) => pack.packId === 'first-wave').imageKey, 'first-wave');
call('setup');
assert.equal(sheets.get('Cards').getLastRow(), 44);
const defaultWinMissionRow = sheets.get('Missions').rows.findIndex((row) => row[0] === 'daily-win') + 1;
sheets.get('Missions').getRange(defaultWinMissionRow, 3).setValue('win_battle');
sheets.get('Missions').appendRow(['online-win', 'daily', 'play_online', 1, 50, 'オンライン対戦で勝つ', true, 6]);
call('setup');
assert.equal(sheets.get('Missions').getRange(defaultWinMissionRow, 3).getValues()[0][0], 'win_cpu', '既存のCPU勝利ミッション条件を更新する');
assert.equal(sheets.get('Missions').rows.find((row) => row[0] === 'online-win')[2], 'win_online', 'オンライン勝利ミッションを対戦参加条件から分ける');
const domain = 'school.example.jp';
const email = `teacher@${domain}`;
const settings = sheets.get('Settings');
settings.getRange(2, 2).setValue(domain);
settings.getRange(3, 2).setValue(email);
const today = Utilities.formatDate(new Date());
const loginOnlyEmail = `student@${domain}`;
const missingRosterEmail = `missing@${domain}`;
const originalValidateGoogle = context.gcValidateGoogle_;
sheets.get('Users').appendRow([loginOnlyEmail]);
context.gcValidateGoogle_ = () => loginOnlyEmail;
assert.throws(() => call('gcLogin_', { idToken: 'test' }), (error) => error.code === 'NAME_REQUIRED', '学校アカウントには名簿の氏名が必要');
sheets.get('Users').getRange(sheets.get('Users').getLastRow(), 5).setValue('名簿の生徒');
const firstLogin = call('gcLogin_', { idToken: 'test' });
assert.equal(firstLogin.needsNickname, false, '学校アカウントにニックネーム入力を求めない');
const firstBootstrap = call('gcBootstrap_', firstLogin.session);
assert.equal(firstBootstrap.profile.nickname, '名簿の生徒');
assert.equal(firstBootstrap.profile.gPoint, 210, '初回100G、今回のお詫び100G、ログイン10Gを付与する');
assert.equal(firstBootstrap.trainingPolicyNotice.bonus, 100, '初回に調整内容を通知する');
assert.equal(firstBootstrap.ownedCards.length, 4, '初回カードを自動で付与する');
assert.equal(call('gcBootstrap_', firstLogin.session).profile.gPoint, 210, 'ホーム再表示では初回報酬を重複付与しない');
call('gcAckTrainingPolicy_', firstLogin.session, { version: firstBootstrap.trainingPolicyNotice.version });
assert.equal(call('gcBootstrap_', firstLogin.session).trainingPolicyNotice, null, '確認後は通知を繰り返さない');
const migratedEmail = `trained@${domain}`;
sheets.get('Users').appendRow([migratedEmail, 'student', '', '', '筋トレ済み', '', 1000, 0, 1000, 1, today, 0, '', true, '', '']);
for (const cardId of ['G001', 'G002', 'C008', 'P001']) sheets.get('OwnedCards').appendRow([crypto.randomUUID(), migratedEmail, cardId, 0, 'initial', '', '', 0]);
const overCapId = crypto.randomUUID();
const leverId = crypto.randomUUID();
sheets.get('OwnedCards').appendRow([overCapId, migratedEmail, 'G007', 10, 'shop', '', '', 290]);
sheets.get('OwnedCards').appendRow([leverId, migratedEmail, 'G020', 12, 'shop', '', '', 372]);
const migratedToken = call('gcSignSession_', migratedEmail, 'student', call('gcSettings_'));
const migrated = call('gcBootstrap_', migratedToken);
assert.equal(migrated.profile.gPoint, 1322, 'お詫び100Gと上限超過分140G+82Gを返す');
assert.equal(migrated.trainingPolicyNotice.refund, 222);
assert.equal(migrated.trainingPolicyNotice.changes.length, 2);
assert.equal(call('gcOwned_', migratedEmail).find((card) => card.ownedId === overCapId).trainLevel, 6);
assert.equal(call('gcOwned_', migratedEmail).find((card) => card.ownedId === overCapId).trainingSpent, 150, '返還済みの筋トレ費用は売却額から除く');
assert.equal(call('gcOwned_', migratedEmail).find((card) => card.ownedId === leverId).trainLevel, 10);
assert.equal(call('gcOwned_', migratedEmail).find((card) => card.ownedId === leverId).trainingSpent, 290);
assert.equal(call('gcBootstrap_', migratedToken).profile.gPoint, 1322, '繰り返し開いてもお詫びと返還を再配布しない');
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === migratedEmail && row[3] === 'training_policy_bonus').length, 1);
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === migratedEmail && row[3] === 'training_cap_refund').length, 1);
const migratedRecord = call('gcFindUser_', migratedEmail);
const interruptedPolicy = JSON.parse(migratedRecord.values[16]);
interruptedPolicy.completed = false;
migratedRecord.sheet.getRange(migratedRecord.rowNumber, 17).setValue(JSON.stringify(interruptedPolicy));
assert.equal(call('gcBootstrap_', migratedToken).profile.gPoint, 1322, '中断後の再実行でも残高を二重加算しない');
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === migratedEmail && row[3] === 'training_cap_refund').length, 1, '中断後も返還ログは1行だけ');
const economySettingRow = settings.rows.findIndex((row) => row[0] === 'economyEnabled') + 1;
settings.getRange(economySettingRow, 2).setValue('1');
assert.throws(() => call('gcTrain_', migratedToken, { items: [{ kind: 'muscle', ownedId: overCapId, count: 1 }] }, crypto.randomUUID()), (error) => error.code === 'TRAINING_CAP');
assert.throws(() => call('gcTrain_', migratedToken, { items: [{ kind: 'muscle', ownedId: leverId, count: 1 }, { kind: 'muscle', ownedId: leverId, count: 1 }] }, crypto.randomUUID()), (error) => error.code === 'TRAINING_CAP', '同じカードを複数行で送っても上限を超えない');
const soldMigrated = call('gcSellCard_', migratedToken, { ownedId: overCapId }, crypto.randomUUID());
assert.equal(soldMigrated.gPoint, 1502, 'R売却30Gと未返還の筋トレ費用150Gだけを加える');
settings.getRange(economySettingRow, 2).setValue('0');
sheets.get('Users').deleteRow(sheets.get('Users').rows.findIndex((row) => row[0] === loginOnlyEmail) + 1);
context.gcValidateGoogle_ = () => missingRosterEmail;
assert.throws(() => call('gcLogin_', { idToken: 'test' }), (error) => error.code === 'NOT_IN_ROSTER' && error.publicMessage.includes(missingRosterEmail), '名簿外エラーで実際に選ばれたGoogleアドレスが分かる');
context.gcValidateGoogle_ = originalValidateGoogle;
sheets.get('Users').appendRow([email, 'admin', '', '', '', '先生', 500, 0, 500, 1, today, 0, '', true, new Date().toISOString(), new Date().toISOString()]);
for (const cardId of ['G001', 'G002', 'C008', 'P001']) sheets.get('OwnedCards').appendRow([crypto.randomUUID(), email, cardId, 0, 'initial', new Date().toISOString(), '']);
const token = call('gcSignSession_', email, 'admin', call('gcSettings_'));
const savedStarterPack = call('gcAdminGetEconomy_', token).packs.find((pack) => pack.packId === 'starter');
sheets.get('Packs').rows[0][10] = '';
call('gcAdminSavePack_', token, { ...savedStarterPack, imageKey: 'rare' });
assert.equal(sheets.get('Packs').rows[0][10], 'imageKey', '管理画面で初めて保存するときも古いシートを移行する');
assert.equal(call('gcAdminGetEconomy_', token).packs.find((pack) => pack.packId === 'starter').imageKey, 'rare', '管理画面に保存した画像を返す');
assert.equal(call('gcDispatch_', { action: 'getPublicShopConfig' }).packs.find((pack) => pack.packId === 'starter').imageKey, 'rare', 'ショップにも保存した画像を返す');
assert.throws(() => call('gcAdminSavePack_', token, { ...savedStarterPack, imageKey: 'invalid' }), (error) => error.code === 'BAD_REQUEST', '未登録の画像は保存できない');
call('gcAdminSavePack_', token, savedStarterPack);
const id = () => crypto.randomUUID();
const sample = call('gcBattleConfigRows_').find((deck) => deck.deckId === 'sample');
const inactiveCard = 'P014';
const inactiveRow = sheets.get('Cards').rows.findIndex((row) => row[0] === inactiveCard);
sheets.get('Cards').getRange(inactiveRow + 1, 11).setValue(false);
call('gcClearMasterCache_', 'Cards');
assert.equal(call('gcCardMaster_').find((card) => card.cardId === inactiveCard).active, false);
assert.equal(call('gcDispatch_', { action: 'getPublicShopConfig' }).cards.find((card) => card.cardId === inactiveCard).active, false, 'ゲストのショップ設定は管理者が保存した販売可否を返す');
assert.doesNotThrow(() => call('gcAdminSaveDeck_', token, { ...sample, cardIds: ['G001', 'G002', 'C008', inactiveCard] }), '販売停止中のカードもサンプル候補に保存できる');
assert.equal(call('gcDispatch_', { action: 'getBattleConfig', session: token }).find((deck) => deck.deckId === 'sample').cardIds.length, 4, '対戦専用APIは管理者が保存した最新の4枚を返す');
assert.deepEqual(call('gcDispatch_', { action: 'getPublicBattleConfig' }).find((deck) => deck.deckId === 'sample').cardIds, ['G001', 'G002', 'C008', inactiveCard], 'ゲスト用APIも管理者が保存した同じ4枚を返す');
call('gcAdminSaveDeck_', token, sample);
sheets.get('Cards').getRange(inactiveRow + 1, 11).setValue(true);
call('gcClearMasterCache_', 'Cards');
assert.throws(() => call('gcBuyCard_', token, { cardId: 'C014' }, id()), /購入できません/);
assert.throws(() => call('gcSellCard_', token, { ownedId: call('gcOwned_', email)[0].ownedId }, id()), /4枚以上/);

const buyId = id();
const firstBuy = call('gcBuyCard_', token, { cardId: 'P003' }, buyId);
const repeatedBuy = call('gcBuyCard_', token, { cardId: 'P003' }, buyId);
assert.equal(firstBuy.gPoint, 450);
assert.equal(repeatedBuy.gPoint, firstBuy.gPoint);
assert.equal(call('gcOwned_', email).length, 5);
assert.equal(sheets.get('PointLog').rows.filter((row) => row[4] === buyId).length, 1);

const firstCard = call('gcOwned_', email).find((card) => card.cardId === 'G001');
const trainId = id();
const trained = call('gcTrain_', token, { items: [{ kind: 'muscle', ownedId: firstCard.ownedId, count: 2 }] }, trainId);
const repeatedTrain = call('gcTrain_', token, { items: [{ kind: 'muscle', ownedId: firstCard.ownedId, count: 2 }] }, trainId);
assert.equal(trained.trained, 2);
assert.equal(trained.gPoint, 450 - 20 - 22 + 10); // デイリートレーニング達成
assert.equal(repeatedTrain.gPoint, trained.gPoint);
assert.equal(call('gcOwned_', email).find((card) => card.ownedId === firstCard.ownedId).trainLevel, 2);
assert.equal(call('gcOwned_', email).find((card) => card.ownedId === firstCard.ownedId).trainingSpent, 42, '筋トレに実際に使ったGをカードに記録する');

const battleId = id();
const battle = call('gcReportBattle_', token, { battleId, mode: 'cpu', deckMode: 'owned', cpuLevel: 1, result: 'win' });
const repeatedBattle = call('gcReportBattle_', token, { battleId, mode: 'cpu', deckMode: 'owned', cpuLevel: 1, result: 'win' });
assert.equal(battle.awarded, 25); // 勝利5G＋本日の初勝利20G
assert.equal(repeatedBattle.gPoint, battle.gPoint);
assert.equal(sheets.get('BattleLog').rows.filter((row) => row[0] === battleId).length, 1);
for (let index = 0; index < 12; index++) sheets.get('BattleLog').appendRow([id(), email, 'cpu', 'sample', 2, index % 2 ? 'loss' : 'win', '', 0, new Date().toISOString()]);
sheets.get('BattleLog').appendRow([id(), 'other@school.example.jp', 'cpu', 'sample', 2, 'win', '', 0, new Date().toISOString()]);
sheets.get('BattleLog').appendRow([id(), email, 'online', 'sample', 2, 'win', '', 0, new Date().toISOString()]);
const recentCpu = call('gcDispatch_', { action: 'getCpuRecent', session: token });
assert.equal(recentCpu[1].length, 1, 'レベル別の履歴を返す');
assert.equal(recentCpu[2].length, 10, '各レベルは直近10試合だけ返す');
assert.equal(recentCpu[2].filter((match) => match.result === 'win').length, 5);
assert.equal(JSON.stringify(recentCpu).includes(email), false, '対戦履歴の応答にメールを含めない');
for (let round = 0; round < 4; round++) call('gcReportBattle_', token, { battleId: id(), mode: 'cpu', deckMode: 'sample', cpuLevel: 1, result: 'win' });
assert.equal(call('gcCounter_', email, today).values[2], 3);

const packId = id();
const pack = call('gcOpenPack_', token, { packId: 'starter' }, packId);
const repeatedPack = call('gcOpenPack_', token, { packId: 'starter' }, packId);
assert.equal(pack.acquired.length, 3);
assert.equal(repeatedPack.acquired.length, 3);
assert.equal(call('gcCounter_', email, today).values[5], 1);
assert.equal(call('gcOwned_', email).length, 8);
const soldId = id();
const sold = call('gcSellCard_', token, { ownedId: firstBuy.acquired[0].ownedId }, soldId);
assert.equal(call('gcSellCard_', token, { ownedId: firstBuy.acquired[0].ownedId }, soldId).gPoint, sold.gPoint);
assert.equal(call('gcOwned_', email).length, 7);
const cardRows = sheets.get('Cards').rows;
const formerActive = cardRows.map((row) => row[10]);
for (const row of cardRows.slice(1)) if (['R', 'SR', 'SSR'].includes(row[3])) row[10] = false;
call('gcClearMasterCache_', 'Cards');
const packWithNoSingleSale = call('gcOpenPack_', token, { packId: 'all-cards' }, id());
assert.equal(packWithNoSingleSale.acquired.length, 3, '単品販売停止中でもパック対象カードを排出できる');
cardRows.forEach((row, index) => { row[10] = formerActive[index]; });
call('gcClearMasterCache_', 'Cards');
const packLimitSetting = settings.rows.findIndex((row) => row[0] === 'packDailyLimit') + 1;
settings.getRange(packLimitSetting, 2).setValue('1');
assert.throws(() => call('gcOpenPack_', token, { packId: 'starter' }, id()), /上限/);
const student = `student@${domain}`;
sheets.get('Users').appendRow([student, 'student', '', '', '学習者', '以前のニックネーム', 0, 0, 0, 0, today, 0, '', true, '', '']);
const studentToken = call('gcSignSession_', student, 'student', call('gcSettings_'));
assert.throws(() => call('gcAdminSaveSettings_', studentToken, { key: 'muscleCostBase', value: '1' }), /管理者のみ/);
assert.throws(() => call('gcBuyCard_', studentToken, { cardId: 'P003' }, id()), /準備中/);
const returning = `returning@${domain}`;
sheets.get('Users').appendRow([returning, 'student', '', '', '利用者', '', 100, 0, 100, 0, '', 0, '', true, '', '']);
// Google Sheets は yyyy-MM-dd の書き込みを日付セルに自動変換することがある。
sheets.get('Users').coerceDates = true;
sheets.get('PointLog').coerceDates = true;
sheets.get('DailyCounters').coerceDates = true;
sheets.get('MissionProgress').coerceDates = true;
const returningToken = call('gcSignSession_', returning, 'student', call('gcSettings_'));
call('gcBootstrap_', returningToken);
const beforeSecondBootstrapLocks = lockCalls;
call('gcBootstrap_', returningToken);
assert.equal(lockCalls - beforeSecondBootstrapLocks, 0, '同日2回目のホーム表示は全体ロックを取らない');
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === returning && row[3] === 'login_bonus' && (row[4] instanceof Date ? row[4].toISOString().slice(0, 10) : row[4]) === today).length, 1, '同じ日のログインボーナスは一度だけ');
assert.equal(call('gcFindUser_', returning).values[6], 210, '二度目のホーム表示で残高が増えない');
const weeklyStudent = `weekly@${domain}`;
sheets.get('Users').appendRow([weeklyStudent, 'student', '', '', '週テスト', '', 100, 0, 100, 1, '', 0, '', true, '', '']);
const weeklyToken = call('gcSignSession_', weeklyStudent, 'student', call('gcSettings_'));
const actualToday = context.gcToday_;
for (let day = 5; day <= 8; day++) {
  context.gcToday_ = () => `2026-10-${String(day).padStart(2, '0')}`;
  const result = call('gcBootstrap_', weeklyToken);
  assert.equal(result.loginBonus.weekDays.length, day - 4, '異なるログイン日だけ数える');
  assert.equal(result.loginBonus.amount, day === 8 ? 110 : 10, '4日目だけ週100Gを追加する');
  assert.equal(call('gcBootstrap_', weeklyToken).loginBonus.awarded, false, '同じ日の開き直しで再付与しない');
}
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === weeklyStudent && row[3] === 'login_weekly').length, 1, '週4日ボーナスの履歴は1件だけ');
assert.equal(call('gcFindUser_', weeklyStudent).values[6], 340);
context.gcToday_ = () => '2026-10-12';
const nextWeek = call('gcBootstrap_', weeklyToken);
assert.equal(nextWeek.loginBonus.weekDays.length, 1, '月曜日に週の進捗をリセットする');
assert.equal(nextWeek.loginBonus.weeklyCompleted, false);
context.gcToday_ = actualToday;
assert.equal(sheets.get('DailyCounters').rows.filter((row) => row[0] === returning).length, 0, 'ホーム表示だけでは日次カウンターを書かない');
call('gcAdminSaveSettings_', token, { key: 'economyEnabled', value: '1' });
sheets.get('OwnedCards').appendRow([id(), returning, 'G001', 0, 'initial', '', '']);
const returningCard = call('gcOwned_', returning)[0];
call('gcTrain_', returningToken, { items: [{ kind: 'muscle', ownedId: returningCard.ownedId, count: 1 }] }, id());
call('gcTrain_', returningToken, { items: [{ kind: 'muscle', ownedId: returningCard.ownedId, count: 1 }] }, id());
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === returning && row[3] === 'mission' && String(row[4]).startsWith('daily-train:')).length, 1, '日次ミッションは一度だけ付与する');
assert.equal(sheets.get('DailyCounters').rows.filter((row) => row[0] === returning).length, 0, '筋トレの応答だけでは不要な日次カウンターを作らない');
assert.equal(call('gcBootstrap_', studentToken).economy.enabled, true);
call('gcAdminSaveCard_', token, { cardId: 'P003', shopPrice: 75, inPack: true, active: true });
assert.equal(call('gcCardMaster_').find((card) => card.cardId === 'P003').shopPrice, 75, 'カード変更後はマスターのキャッシュを更新する');
const testId = id();
call('gcAdminSaveSettings_', token, { key: 'learningEnabled', value: '1' });
const sectionId = id();
const singleId = id();
const shortId = id();
const testImageId = 'exam-diagram-used-in-two-questions';
const testImageUrl = 'https://drive.google.com/file/d/' + testImageId + '/view';
const testImagePng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR8sAAAAASUVORK5CYII=';
const testDefinition = { testId, title: '確認テスト', description: '', sections: [{ sectionId, title: '問題', description: '' }], settings: { startAt: '', endAt: '', targetClasses: [], attemptLimit: 0, resultRelease: 'immediate', resultDetail: 'full', pointMultiplier: 1, shuffleQuestions: false, resultsPublished: false }, published: true };
const questions = [
  { questionId: singleId, sectionId, type: 'single', text: '正しいもの', options: { choices: ['A', 'B'] }, answer: 'A', points: 5, required: true, shuffleOptions: false, feedbackCorrect: '正解', feedbackWrong: 'もう一度', imageUrl: testImageUrl },
  { questionId: shortId, sectionId, type: 'short', text: '名前', options: {}, answer: ['ABC'], points: 5, required: true, shuffleOptions: false, feedbackCorrect: '', feedbackWrong: '' },
];
const previewRequest = { action: 'adminPreviewTest', session: token, payload: { questions, answers: { [singleId]: 'B', [shortId]: 'ａｂｃ' } } };
const beforePreview = JSON.stringify(['Users', 'Tests', 'Questions', 'TestResponses', 'TestBest', 'PointLog', 'MissionProgress'].map((name) => sheets.get(name).rows));
const testPreview = call('gcDispatch_', previewRequest);
assert.equal(testPreview.score, 5);
assert.equal(testPreview.maxScore, 10);
assert.equal(testPreview.details[0].feedback, 'もう一度');
assert.throws(() => call('gcDispatch_', { ...previewRequest, session: studentToken }), /管理者のみ/);
assert.equal(JSON.stringify(['Users', 'Tests', 'Questions', 'TestResponses', 'TestBest', 'PointLog', 'MissionProgress'].map((name) => sheets.get(name).rows)), beforePreview, '未保存のテストを試し採点しても成績やGは記録しない');
call('gcAdminSaveTest_', token, { test: testDefinition, questions });
assert.equal(call('gcGetTest_', studentToken, { testId }).questions[0].imageUrl, testImageUrl, '登録画像がないテストは既存のURLで表示する');
const testImages = book.insertSheet('TestImages');
testImages.appendRow(['testId', 'driveFileId', 'mimeType', 'imagePart1', 'imagePart2']);
testImages.appendRow([id(), testImageId, 'image/png', 'YXNldC1mb3ItYW5vdGhlci10ZXN0']);
testImages.appendRow([testId, testImageId, 'image/png', testImagePng.slice(0,32), testImagePng.slice(32)]);
const studentPaper = call('gcGetTest_', studentToken, { testId });
assert.equal(studentPaper.questions[0].imageUrl, 'data:image/png;base64,' + testImagePng, '受験画面にはドライブのログインを必要としない画像を送る');
assert.throws(() => call('gcGuestTest_', { testId }, false), /ゲスト/);
call('gcAdminSaveTest_', token, { test: { ...testDefinition, settings: { ...testDefinition.settings, guestAllowed: true } }, questions });
assert.equal(call('gcGuestTest_', { testId }, false).questions[0].imageUrl, studentPaper.questions[0].imageUrl);
call('gcAdminSaveTest_', token, { test: testDefinition, questions });
assert.equal(call('gcAdminGetTest_', token, { testId }).questions[0].imageUrl, testImageUrl, '編集画面は元の画像URLを保持する');
assert.equal(JSON.stringify(studentPaper).includes('answer'), false, '受験データに正解を含めない');
assert.equal(JSON.stringify(studentPaper).includes('feedback'), false, '受験データに解説を含めない');
const firstTestId = id();
const firstTest = call('gcSubmitTest_', studentToken, { testId, answers: { [singleId]: 'A', [shortId]: 'wrong' } }, firstTestId);
assert.equal(firstTest.score, 5);
assert.equal(firstTest.gAwarded, 10);
assert.equal(sheets.get('TestResponses').rows[1][4], '', '回答本文はシートへ保存しない');
assert.equal(call('gcSubmitTest_', studentToken, { testId, answers: { [singleId]: 'A', [shortId]: 'wrong' } }, firstTestId).gAwarded, 10, '同じ送信IDは前回結果を返す');
assert.equal(sheets.get('TestResponses').rows.length, 2, '同じ送信IDで行を増やさない');
const secondTest = call('gcSubmitTest_', studentToken, { testId, answers: { [singleId]: 'A', [shortId]: 'ａｂｃ' } }, id());
assert.equal(secondTest.score, 10);
assert.equal(secondTest.gAwarded, 60, '受験10Gと初回満点50G');
assert.throws(() => call('gcSubmitTest_', studentToken, { testId, answers: { [singleId]: 'B', [shortId]: 'wrong' } }, id()), error => error.code === 'DAILY_TEST_LIMIT', '同じテストの3回目は受け付けない');
assert.equal(sheets.get('PointLog').rows.filter((row) => row[1] === student && row[3] === 'test_perfect').length, 1, '満点ボーナスは1度だけ');
assert.throws(() => call('gcAdminSaveTest_', studentToken, { test: testDefinition, questions }), /管理者のみ/);
// Required/optional changes may be applied even after submissions. They must
// affect future validation without changing past scores or question content.
const requiredEditor = call('gcAdminGetTest_', token, { testId });
const oldTestResponses = JSON.stringify(sheets.get('TestResponses').rows);
for (const required of [false, true]) {
  call('gcAdminSaveTest_', token, { test: requiredEditor.test, questions: requiredEditor.questions.map(q => ({ ...q, required })) });
  assert.ok(call('gcAdminGetTest_', token, { testId }).questions.every(q => q.required === required));
  assert.equal(JSON.stringify(sheets.get('TestResponses').rows), oldTestResponses, '必須設定の一括変更で過去の回答・得点を変更しない');
  const validate = () => call('gcAdminPreviewTest_', token, { questions: call('gcAdminGetTest_', token, { testId }).questions, answers: {} });
  if (required) assert.throws(validate, error => error.code === 'BAD_ANSWER', '必須なら未回答を送信できない');
  else assert.equal(validate().score, 0, '任意なら未回答を許容し、未回答の得点は0点');
}
for (const shuffleOptions of [true, false]) {
  const edit = call('gcAdminGetTest_', token, { testId });
  call('gcAdminSaveTest_', token, { test: edit.test, questions: edit.questions.map(q => q.type === 'single' ? { ...q, shuffleOptions } : q) });
  assert.equal(call('gcAdminGetTest_', token, { testId }).questions.find(q => q.type === 'single').shuffleOptions, shuffleOptions);
  assert.equal(JSON.stringify(sheets.get('TestResponses').rows), oldTestResponses, '選択肢の並びを変更しても過去の得点を保持する');
}
const externalRoster = book.insertSheet('名簿');
const externalTopics = book.insertSheet('題材');
const externalLessons = book.insertSheet('授業');
const externalReflections = book.insertSheet('振り返り');
externalRoster.appendRow(['生徒コード', '学年', 'クラス', '番号', '名前', 'Googleアカウント', '有効']);
externalRoster.appendRow(['S001', '3', '1', '1', '生徒', student, true]);
externalTopics.appendRow(['題材ID', '学年', '題材名', '表示順', '有効']);
externalTopics.appendRow(['T001', '3', '題材', 1, true]);
externalLessons.appendRow(['授業ID', '題材ID', '授業名', '表示順', 'サムネURL', 'PDF URL', 'テストURL', '有効']);
externalLessons.appendRow(['L001', 'T001', '授業1', 1, '', '', '', true]);
externalReflections.appendRow(['キー', '生徒コード', '授業ID', '本文', '初回送信日時', '最終更新日時', '版', '評価', '評価済み版', '評価日時', '評価者']);
externalReflections.appendRow(['S001::L001', 'S001', 'L001', 'ここに本文', new Date().toISOString(), '', 1, '', '', '', '']);
properties.set('REFLECTION_REWARD_START_AT', new Date(Date.now() - 60000).toISOString());
properties.set('REFLECTION_SOURCE_ID', 'school-owned-test-sheet');
properties.set('REFLECTION_APP_URL', 'https://script.google.com/macros/s/test/exec');
const listed = call('gcListReflections_', studentToken);
assert.equal(listed.lessons[0].submitted, true);
assert.equal(JSON.stringify(listed).includes('ここに本文'), false, '既存の振り返り本文はGカードへ返さない');
const beforeReflection = call('gcFindUser_', student).values[6];
const reflection = call('gcSyncReflections_', studentToken);
assert.equal(reflection.awarded, 20);
assert.equal(reflection.reflections.lessons[0].rewarded, true, '受領時の応答だけで振り返り一覧を更新できる');
const repeatedReflection = call('gcSyncReflections_', studentToken);
assert.equal(repeatedReflection.awarded, 0, '同じ授業の再確認では付与しない');
assert.equal(repeatedReflection.reflections.lessons[0].rewarded, true, '報酬がない場合も受領済み一覧を返す');
assert.equal(call('gcFindUser_', student).values[6], beforeReflection + 20);
assert.equal(sheets.get('ReflectionResponses').rows[1][3], '', '本文をGカードに複製しない');
const dashboard = call('gcAdminDashboard_', token);
assert.equal(dashboard.logins, dashboard.todayLoginUsers.length, '今日のログイン人数と利用者一覧を一致させる');
assert.ok(dashboard.todayLoginUsers.some((user) => user.email === student && user.name === '学習者'), 'ログインした生徒の名簿名を表示する');
assert.ok(dashboard.todayLoginUsers.some((user) => user.email === email && user.role === 'admin'), '管理者のログインも従来の人数に含める');
const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
assert.equal(dashboard.yesterday.date, yesterday, '昨日の日付は月またぎでも正しく求める');
const dashboardRows = ['Users', 'PointLog', 'TestResponses', 'ReflectionResponses'].map((name) => [name, sheets.get(name).rows.length]);
const yesterdayOnly = `yesterday@${domain}`;
sheets.get('Users').appendRow([yesterdayOnly, 'student', '3-1', '8', '昨日だけの利用者', '', 0, 0, 0, 0, yesterday]);
const yesterdayAt = new Date(`${yesterday}T03:00:00Z`);
sheets.get('PointLog').appendRow([id(), student, 10, 'login_bonus', yesterday, 0, yesterdayAt]);
sheets.get('PointLog').appendRow([id(), yesterdayOnly, 10, 'login_bonus', yesterday, 0, yesterdayAt]);
sheets.get('PointLog').appendRow([id(), student, 17, 'admin_adjust', 'test-yesterday-plus', 0, yesterdayAt]);
sheets.get('PointLog').appendRow([id(), student, -9, 'buy_card', 'test-yesterday-minus', 0, yesterdayAt]);
const yesterdayTest = Array(12).fill(''); yesterdayTest[0] = id(); yesterdayTest[11] = yesterdayAt;
sheets.get('TestResponses').appendRow(yesterdayTest);
const yesterdayReflection = Array(6).fill(''); yesterdayReflection[0] = id(); yesterdayReflection[5] = yesterdayAt;
sheets.get('ReflectionResponses').appendRow(yesterdayReflection);
const withYesterday = call('gcAdminDashboard_', token);
assert.equal(withYesterday.yesterday.logins, dashboard.yesterday.logins + 2, '今日もログインした生徒を昨日の履歴から数える');
assert.ok(withYesterday.yesterday.loginUsers.some((user) => user.email === student));
assert.ok(withYesterday.yesterday.loginUsers.some((user) => user.email === yesterdayOnly));
assert.equal(withYesterday.logins, dashboard.logins, '昨日だけのログインを今日には数えない');
assert.equal(withYesterday.yesterday.testAttempts, dashboard.yesterday.testAttempts + 1);
assert.equal(withYesterday.yesterday.reflectionSubmissions, dashboard.yesterday.reflectionSubmissions + 1);
assert.equal(withYesterday.yesterday.pointsIssued, dashboard.yesterday.pointsIssued + 37);
assert.equal(withYesterday.yesterday.pointsSpent, dashboard.yesterday.pointsSpent + 9);
dashboardRows.forEach(([name, length]) => { sheets.get(name).rows.length = length; });
assert.equal(JSON.stringify(dashboard).includes('ここに本文'), false, 'ダッシュボードに振り返り本文を返さない');
assert.throws(() => call('gcAdminDashboard_', studentToken), /管理者のみ/, 'ログイン一覧は管理者だけが取得する');
sheets.get('Users').appendRow(['not-today@school.example.jp', 'student', '3-1', '9', '未ログイン', '', 0, 0, 0, 0, '2026-01-01']);
assert.equal(call('gcAdminDashboard_', token).todayLoginUsers.some((user) => user.name === '未ログイン'), false, '前日のログイン利用者を一覧に含めない');
sheets.get('Users').deleteRow(sheets.get('Users').getLastRow());
assert.equal(dashboard.testAttempts, 2, '今日のテスト受験回数を集計する');
assert.equal(dashboard.reflectionSubmissions, 1, '振り返りの初回提出を集計する');
assert.ok(dashboard.pointsIssued > 0 && dashboard.pointsSpent > 0, '発行と消費を分けて集計する');
assert.ok(call('gcAdminListStudents_', token).some((user) => user.email === student));
assert.throws(() => call('gcAdminListStudents_', studentToken), /管理者のみ/);
const adjustmentId = id();
const beforeAdjustment = call('gcFindUser_', student).values[6];
const adjusted = call('gcAdminAdjustPoints_', token, { email: student, delta: 25, reason: '授業内の特別報酬' }, adjustmentId);
assert.equal(adjusted.gPoint, beforeAdjustment + 25);
assert.equal(call('gcAdminAdjustPoints_', token, { email: student, delta: 25, reason: '授業内の特別報酬' }, adjustmentId).alreadyApplied, true);
assert.equal(call('gcFindUser_', student).values[6], beforeAdjustment + 25, '同じIDの再送で二重加算しない');
assert.equal(sheets.get('PointLog').rows.filter((row) => row[4] === adjustmentId).length, 1);
assert.equal(sheets.get('AdminAdjustments').rows[1][4], '授業内の特別報酬', '調整理由を監査行に残す');
assert.throws(() => call('gcAdminAdjustPoints_', studentToken, { email: student, delta: 1, reason: '権限のない調整' }, id()), /管理者のみ/);
assert.throws(() => call('gcAdminAdjustPoints_', token, { email: student, delta: -100000, reason: '残高を超える調整' }, id()), /0G未満/);
const detail = call('gcAdminStudentDetail_', token, { email: student });
assert.ok(detail.pointHistory.some((entry) => entry.reason === 'admin_adjust' && entry.note === '授業内の特別報酬'));
const exported = call('gcAdminExportData_', token, { table: 'TestResponses', cursor: 0 });
assert.equal(exported.total, 2);
assert.equal(exported.rows[0][4], '', 'CSVにもテスト回答本文を含めない');
assert.throws(() => call('gcAdminExportData_', studentToken, { table: 'Users' }), /管理者のみ/);
assert.throws(() => call('gcAdminExportData_', token, { table: 'Unknown' }), /書き出すデータ/);
call('gcAdminSaveSettings_', token, { key: 'onlineEnabled', value: '1' });
const onlineBattle = id();
const onlineDeck = ['G001', 'G002', 'C008', 'P001'].map((cardId) => ({ cardId, trainLevel: 0 }));
assert.throws(() => call('gcOnlineJoin_', studentToken, { battleId: onlineBattle, uid: 'studentfirebaseuid123', deckMode: 'sample' }), /自分のカード/, '新しいサンプル対戦を作れない');
assert.equal(sheets.get('OnlineMatches').rows.some((row) => row[0] === onlineBattle), false, '拒否したサンプル対戦を記録しない');
const ownedBattle = id();
assert.equal(call('gcOnlineJoin_', studentToken, { battleId: ownedBattle, uid: 'studentfirebaseuid123', deckMode: 'owned' }).status, 'waiting', '新しい所持カード対戦は作れる');
sheets.get('OnlineMatches').appendRow([onlineBattle, 'sample', student, 'studentfirebaseuid123', '', '', '', '', '', '', new Date().toISOString(), 'waiting', '']);
assert.equal(call('gcOnlineJoin_', studentToken, { battleId: onlineBattle, uid: 'studentfirebaseuid123', deckMode: 'sample' }).status, 'waiting');
assert.equal(call('gcOnlineJoin_', token, { battleId: onlineBattle, uid: 'teacherfirebaseuid123', deckMode: 'sample' }).status, 'active');
assert.throws(() => call('gcOnlineJoin_', token, { battleId: onlineBattle, uid: 'differentfirebaseuid', deckMode: 'sample' }), /参加できません/);
const onlineHash = 'a'.repeat(64);
assert.throws(() => call('gcOnlineReport_', studentToken, { battleId: onlineBattle, result: 'win', stateHash: onlineHash, deck: onlineDeck.map((card) => ({ ...card, trainLevel: 99 })) }), /サンプルカード/);
assert.equal(call('gcOnlineReport_', studentToken, { battleId: onlineBattle, result: 'win', stateHash: onlineHash, deck: onlineDeck }).status, 'active');
const onlineComplete = call('gcOnlineReport_', token, { battleId: onlineBattle, result: 'loss', stateHash: onlineHash, deck: onlineDeck });
assert.equal(onlineComplete.status, 'complete');
assert.equal(sheets.get('MissionProgress').rows.filter((row) => row[0] === student && row[1] === 'daily-win').length, 0, 'オンライン勝利をCPU勝利ミッションとして記録しない');
assert.equal(sheets.get('MissionProgress').rows.filter((row) => row[0] === student && row[1] === 'online-win').length, 1, 'オンライン勝利ミッションを進める');
assert.equal(sheets.get('MissionProgress').rows.filter((row) => row[0] === email && row[1] === 'online-win').length, 0, 'オンライン敗北では勝利ミッションを進めない');
call('gcReportBattle_', studentToken, { battleId: id(), mode: 'cpu', deckMode: 'owned', cpuLevel: 1, result: 'win' });
assert.equal(sheets.get('MissionProgress').rows.filter((row) => row[0] === student && row[1] === 'daily-win').length, 1, 'CPU勝利だけがCPU勝利ミッションを進める');
assert.equal(call('gcOnlineResult_', studentToken, { battleId: onlineBattle }).awarded, 30, '勝利10Gと初勝利20G');
assert.equal(call('gcOnlineResult_', token, { battleId: onlineBattle }).awarded, 3, '敗北でも3G');
call('gcOnlineReport_', studentToken, { battleId: onlineBattle, result: 'win', stateHash: onlineHash, deck: onlineDeck });
assert.equal(sheets.get('BattleLog').rows.filter((row) => row[0] === onlineBattle).length, 2, '結果再送で二重記録しない');
const ranking = call('gcGetRanking_', studentToken);
assert.equal(ranking.sample[0].wins, 1);
assert.equal(ranking.sample[0].nickname, '学習者', 'ランキングでは名簿の氏名を表示する');
assert.equal(JSON.stringify(ranking).includes(student), false, 'ランキングに学校メールを返さない');
// A previous month's last day can still belong to this week at a month boundary.
// Put this historical fixture outside both periods, regardless of today's date.
const previousMonthDay = new Date(Math.min(Date.parse(ranking.monthStart + 'T00:00:00Z'), Date.parse(ranking.weekStart + 'T00:00:00Z')) - 86400000).toISOString();
sheets.get('BattleLog').appendRow([id(), student, 'online', 'sample', '', 'win', '', 0, previousMonthDay]);
sheets.get('BattleLog').appendRow([id(), student, 'online', 'owned', '', 'win', '', 0, today + 'T12:00:00Z']);
const expandedRanking = call('gcGetRanking_', studentToken);
assert.equal(expandedRanking.periods.weekly.sample[0].wins, 1, '週間は今週の勝利だけを数える');
assert.equal(expandedRanking.periods.monthly.sample[0].wins, 1, '月間は前月の勝利を含めない');
assert.equal(expandedRanking.periods.overall.sample[0].wins, 2, '総合は過去の勝利も数える');
assert.equal(expandedRanking.periods.weekly.owned[0].wins, 1, '自分のカード部門を分ける');
assert.equal(expandedRanking.periods.overall.self.sample.rank, 1, '本人の順位を返す');
assert.equal(JSON.stringify(expandedRanking).includes(student), false, 'どの期間でも学校メールを返さない');
assert.throws(() => call('gcAdminSetRankingExcluded_', studentToken, { email: student, excluded: true }), /管理者のみ/, '生徒は除外設定を変更できない');
assert.throws(() => call('gcAdminSetRankingExcluded_', token, { email: 'unknown@school.example.jp', excluded: true }), /利用者が見つかりません/);
sheets.get('BattleLog').appendRow([id(), email, 'online', 'sample', '', 'win', '', 0, today + 'T12:00:00Z']);
assert.equal(call('gcAdminSetRankingExcluded_', token, { email: student.toUpperCase(), excluded: true }).rankingExcluded, true);
assert.equal(call('gcAdminListStudents_', token).find((user) => user.email === student).rankingExcluded, true, '管理画面に除外状態を返す');
const hiddenRanking = call('gcGetRanking_', studentToken);
for (const period of ['weekly', 'monthly', 'overall']) {
  assert.equal(hiddenRanking.periods[period].sample.length, 1, `${period}でテスト用アカウントを除外する`);
  assert.equal(hiddenRanking.periods[period].sample[0].rank, 1, '残る利用者の順位を詰める');
  assert.equal(hiddenRanking.periods[period].self.sample, null, '除外された本人にも順位を返さない');
  assert.equal(hiddenRanking.periods[period].self.owned, null, '自分のカード部門からも除外する');
}
assert.equal(sheets.get('BattleLog').rows.filter((row) => row[1] === student && row[2] === 'online').length, 3, '除外しても過去の対戦記録を消さない');
assert.equal(call('gcAdminSetRankingExcluded_', token, { email: student, excluded: false }).rankingExcluded, false);
assert.equal(call('gcGetRanking_', studentToken).periods.overall.sample[0].nickname, '学習者', '表示を戻すと過去の成績も復活する');
const invalidBattle = id();
sheets.get('OnlineMatches').appendRow([invalidBattle, 'sample', student, 'studentfirebaseuid123', '', '', '', '', '', '', new Date().toISOString(), 'waiting', '']);
call('gcOnlineJoin_', studentToken, { battleId: invalidBattle, uid: 'studentfirebaseuid123', deckMode: 'sample' });
call('gcOnlineJoin_', token, { battleId: invalidBattle, uid: 'teacherfirebaseuid123', deckMode: 'sample' });
call('gcOnlineReport_', studentToken, { battleId: invalidBattle, result: 'win', stateHash: onlineHash, deck: onlineDeck });
assert.equal(call('gcOnlineReport_', token, { battleId: invalidBattle, result: 'loss', stateHash: 'b'.repeat(64), deck: onlineDeck }).status, 'invalid');
assert.equal(sheets.get('BattleLog').rows.filter((row) => row[0] === invalidBattle).length, 0, '状態不一致の試合に報酬を付けない');
const ssrOwned = [id(), id()];
ssrOwned.forEach((ownedId) => sheets.get('OwnedCards').appendRow([ownedId, email, 'C014', 0, 'pack', new Date().toISOString(), '']));
assert.throws(() => call('gcSaveDeck_', token, { ownedIds: [ssrOwned[0], ssrOwned[1], firstCard.ownedId, call('gcOwned_', email).find((card) => card.cardId === 'G002').ownedId] }), /SSRはデッキに1枚まで/);
assert.throws(() => call('gcOnlineValidateDeck_', call('gcSession_', token, false), 'sample', ['C014', 'C014', 'G001', 'P001'].map((cardId) => ({ cardId, trainLevel: 0 }))), /SSRはデッキに1枚まで/);
const beforeTrainedSale = call('gcState_', call('gcSession_', token, false)).gPoint;
const trainedSale = call('gcSellCard_', token, { ownedId: firstCard.ownedId }, id());
assert.equal(trainedSale.gPoint, beforeTrainedSale + 10 + 42, '筋トレ費用を売却額に加える');
assert.equal(call('gcOwned_', email).some((card) => card.ownedId === firstCard.ownedId), false);
const legacyOwnedId = id();
sheets.get('OwnedCards').appendRow([legacyOwnedId, email, 'G002', 2, 'initial', new Date().toISOString(), '']);
const beforeLegacySale = call('gcState_', call('gcSession_', token, false)).gPoint;
assert.equal(call('gcSellCard_', token, { ownedId: legacyOwnedId }, id()).gPoint, beforeLegacySale + 52, '以前から筋トレしたカードも売却額に反映する');
assert.throws(() => call('gcAdminSetPlayLimited_', studentToken, { email: student, limited: true }), /管理者のみ/);
assert.throws(() => call('gcAdminSetPlayLimited_', token, { email, limited: true }), /管理者アカウント/);
assert.equal(call('gcAdminSetPlayLimited_', token, { email: student, limited: true }).playLimited, true);
assert.equal(call('gcAdminListStudents_', token).find((user) => user.email === student).playLimited, true);
const validateBeforeLimit = context.gcValidateGoogle_;
context.gcValidateGoogle_ = () => student;
const firstLimitedLogin = call('gcLogin_', { idToken: 'test' });
assert.equal(firstLimitedLogin.playLimit.firstLoginToday, true, '制限対象の初回ログインだけ注意を出す');
assert.equal(Date.parse(firstLimitedLogin.playLimit.expiresAt) - Date.parse(firstLimitedLogin.playLimit.serverNow), 600000, '最初の利用から10分');
const secondLimitedLogin = call('gcLogin_', { idToken: 'test' });
assert.equal(secondLimitedLogin.playLimit.firstLoginToday, false, '再ログインで注意を繰り返さない');
assert.equal(secondLimitedLogin.playLimit.expiresAt, firstLimitedLogin.playLimit.expiresAt, '再ログインで期限を延ばさない');
assert.equal(call('gcGetPlayLimit_', studentToken).expiresAt, firstLimitedLogin.playLimit.expiresAt);
assert.equal(call('gcBootstrap_', studentToken).playLimit.expiresAt, firstLimitedLogin.playLimit.expiresAt, 'ホームの再表示でも同じ期限を返す');
const realNow = Date.now;
const todayBeforeLimit = context.gcToday_;
try {
  Date.now = () => Date.parse(firstLimitedLogin.playLimit.expiresAt) + 1;
  assert.throws(() => call('gcGetRanking_', studentToken), (error) => error.code === 'PLAY_TIME_EXPIRED', '期限後はAPIも利用できない');
  assert.equal(call('gcLogin_', { idToken: 'test' }).playLimit.expiresAt, firstLimitedLogin.playLimit.expiresAt, '期限後の再ログインでも復活しない');
  call('gcAdminSetPlayLimited_', token, { email: student, limited: false });
  assert.doesNotThrow(() => call('gcGetRanking_', studentToken), '先生の解除後は利用できる');
  call('gcAdminSetPlayLimited_', token, { email: student, limited: true });
  assert.throws(() => call('gcGetRanking_', studentToken), (error) => error.code === 'PLAY_TIME_EXPIRED', '同日に再設定しても10分をやり直せない');
  const nextDay = new Date(Date.parse(today + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  context.gcToday_ = () => nextDay;
  assert.equal(call('gcLogin_', { idToken: 'test' }).playLimit.firstLoginToday, true, '翌日は新しい10分を開始する');
} finally {
  Date.now = realNow;
  context.gcToday_ = todayBeforeLimit;
  context.gcValidateGoogle_ = validateBeforeLimit;
  call('gcAdminSetPlayLimited_', token, { email: student, limited: false });
}
const runnerEmail = `runner@${domain}`;
sheets.get('Users').appendRow([runnerEmail, 'student', '', '', '走る人', '', 500, 0, 500, 0, '', 0, '', true, new Date().toISOString(), new Date().toISOString()]);
const runnerToken = call('gcSignSession_', runnerEmail, 'student', call('gcSettings_'));
const beforeRuns = call('gcBootstrap_', runnerToken);
const runRequestId = id();
const runResult = call('gcTrain_', runnerToken, { items: [{ kind: 'run', count: 3 }] }, runRequestId);
assert.equal(runResult.trained, 3, '走り込み3回を一度に記録する');
assert.equal(runResult.runCount, 3);
assert.equal(runResult.maxLife, beforeRuns.profile.maxLife + 3 * beforeRuns.economy.lifePerRun);
assert.equal(sheets.get('PointLog').rows.find((row) => row[4] === runRequestId)[2], -(60 + 66 + 72), '走り込みの費用上昇をまとめて計算する');
assert.equal(call('gcTrain_', runnerToken, { items: [{ kind: 'run', count: 3 }] }, runRequestId).runCount, 3, '再送しても走り込みを二重に記録しない');
require('./test-online-settlement.cjs')({ call, context, sheets, token, studentToken, email, student, id });
console.log('GAS economy and admin: rewards, duplicate requests, access, audit, export, authoritative online settlement OK');
{
  const battleId = id(), hostUid = 'guest-invite-host', expiresAt = Date.now() + 60_000;
  const payload = { battleId, firebaseToken: 'invite-host-fixture' };
  const room = { meta: { battleId, hostUid, deckMode: 'owned', guestInvite: true, expiresAt } };
  context.UrlFetchApp = {
    fetch: url => ({
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify(url.includes('accounts:lookup') ? { users: [{ localId: hostUid }] } : room),
    }),
  };
  assert.throws(() => call('gcCreateGuestInvite_', studentToken, payload), /管理者のみ/);
  const { proof } = call('gcCreateGuestInvite_', token, payload);
  assert.equal(call('gcVerifyGuestInvite_', { battleId, proof }).verified, true);
  assert.throws(() => call('gcVerifyGuestInvite_', { battleId: id(), proof }), /無効か期限切れ/);
  const expiredAt = String(Date.now() - 1);
  const expired = expiredAt + '.' + call('gcGuestInviteSignature_', battleId, expiredAt);
  assert.throws(() => call('gcVerifyGuestInvite_', { battleId, proof: expired }), /無効か期限切れ/);
  assert.throws(() => call('gcOnlineEvidence_', payload), /学校アカウントの対戦記録/);
  delete context.UrlFetchApp;
}
require('./test-christmas.cjs')({ call, context, sheets, token, studentToken, email, student, id });
assert.equal(call('gcDispatch_', { action: 'getPublicTower' }).published, false);
assert.throws(() => call('gcTowerGet_', studentToken, true), /管理者のみ/);
assert.throws(() => call('gcAdminTower_', studentToken, { published: true }), /管理者のみ/);
assert.throws(() => call('gcTowerChange_', studentToken, { command: { kind: 'register' }, revision: 0 }, id()), /現在公開されていません/);
call('gcAdminTower_', token, { published: true });
assert.equal(call('gcDispatch_', { action: 'getPublicTower' }).published, true);
const towerDecks = [[], [], []];
for (let index = 0; index < 12; index++) {
  const ownedId = id();
  sheets.get('OwnedCards').appendRow([ownedId, student, 'G001', index, 'qa', new Date().toISOString(), '', 0]);
  towerDecks[Math.floor(index / 4)].push(ownedId);
}
let tower = call('gcTowerChange_', studentToken, { command: { kind: 'register', decks: towerDecks }, revision: 0 }, id()).save;
assert.equal(tower.run.decks.length, 3);
assert.throws(() => call('gcTowerCheckCard_', student, towerDecks[0][0]), /タワー挑戦中/);
const device = 'gas-test-tower-device';
tower = call('gcTowerChange_', studentToken, { command: { kind: 'start', deck: 1, device }, revision: tower.revision }, id()).save;
assert.equal(tower.run.battle.player[0].trainLevel, 4);
assert.throws(() => call('gcTowerChange_', studentToken, { command: { kind: 'finish', battleId: tower.run.battle.id, device, rounds: [] }, revision: tower.revision }, id()), /最後のラウンド/);
call('gcAdminTower_', token, { published: false });

{
  const roster = Array.from({ length: 32 }, (_, i) => ['student'+i+'@school.test', '', '2A', i+1, '生徒'+i]);
  const log = roster.flatMap(row => [[row[0], 10, 'login_bonus', '2026-12-11'], [row[0], 10, 'login_bonus', '2026-12-11']]);
  log.push([roster[0][0], 10, 'login_bonus', '2026-11-12'], [roster[0][0], 10, 'login_bonus', '2026-11-11']);
  log.push([roster[1][0], 10, 'battle', '2026-12-10']);
  const ranking = call('gcFeedbackRank_', '2026-12-11', roster, [roster[2][0]], log);
  assert.equal(ranking.start, '2026-11-12');
  assert.equal(ranking.ranked.length, 30);
  assert.equal(ranking.ranked[0].days, 2);
  assert.equal(ranking.ranked[1].days, 1);
  assert.ok(!ranking.ranked.some(item => item.email === roster[2][0]));
  assert.throws(() => call('gcAdminFeedback_', studentToken), /管理者のみ/);
  const eligibility = call('gcFeedbackEligibility_', studentToken);
  assert.equal(eligibility.eligible, true);
  assert.deepEqual(Object.keys(eligibility), ['eligible']);
  const feedbackId = id();
  assert.throws(() => call('gcSendFeedback_', token, { message: '対象外' }, id()), /送信できません/);
  for (const _ of [0,1]) assert.equal(call('gcSendFeedback_', studentToken, { message: 'カードの説明が見やすかった！' }, feedbackId).sent, true);
  const received = call('gcAdminFeedback_', token);
  assert.equal(received.messages.length, 1);
  assert.equal(received.messages[0].message, 'カードの説明が見やすかった！');
  assert.ok(!JSON.stringify(received).includes(student));
}
assert.equal(call('gcTowerGet_', studentToken, false).published, false);
assert.equal(call('gcTowerGet_', studentToken, false).save.run.battle.id, tower.run.battle.id);
call('gcAdminTower_', token, { published: true });
assert.equal(call('gcTowerGet_', studentToken, false).save.run.battle.id, tower.run.battle.id);
assert.equal(call('gcTowerChange_', studentToken, { command: { kind: 'retire' }, revision: tower.revision }, id()).save.highestFloor, 1);
assert.doesNotThrow(() => call('gcTowerCheckCard_', student, towerDecks[0][0]));
call('gcAdminTower_', token, { published: false });

{
  const learner = `collection@${domain}`;
  const starterDeck = Array.from({ length: 4 }, () => id());
  const kinds = call('gcCardMaster_').filter(card => !['G023','C018','P019'].includes(card.cardId)).slice(0, 20);
  const rows = kinds.map(({ cardId }, index) => [starterDeck[index] ?? id(), learner, cardId, 0, 'shop', '', index === 19 ? 'sold-before-upgrade' : '', 0]);
  rows[0][7] = 42;
  sheets.get('Users').appendRow([learner, 'student', '', '', '図鑑の確認', '', 500, 0, 500, 1, today, 0, JSON.stringify(starterDeck), true, '', '']);
  rows.forEach(row => sheets.get('OwnedCards').appendRow(row));
  sheets.get('OwnedCards').appendRow([id(), learner, 'G023', 0, 'shop', '', '', 0]);
  const learnerToken = call('gcSignSession_', learner, 'student', call('gcSettings_'));
  const balanceBefore = call('gcBootstrap_', learnerToken).profile.gPoint;
  const boot = call('gcBootstrap_', learnerToken);
  assert.deepEqual([...boot.deckPresets[0].slots], starterDeck, '既存デッキをプリセット1に引き継ぐ');
  assert.ok(boot.acquiredCardIds.includes(kinds[19].cardId), '以前売ったカードも図鑑に残る');
  assert.equal(boot.collectionCount, 20, '限定カードは通常図鑑ボーナスの対象外');
  assert.throws(() => call('gcSaveDeckPreset_', learnerToken, { index: 1, name: '無効', slots: [starterDeck[0], starterDeck[0], null, null] }), /所持カード/);
  const slots = [starterDeck[0], rows[5][0], null, rows[6][0]];
  const saved = call('gcSaveDeckPreset_', learnerToken, { index: 1, name: '組み直し中', slots });
  assert.deepEqual([...saved.deckPresets[1].slots], slots);
  assert.deepEqual([...saved.lastDeck], starterDeck, '未完成のプリセットは最後の対戦デッキを上書きしない');
  const ownedIds = [starterDeck[0], rows[5][0]];
  assert.throws(() => call('gcSellCard_', learnerToken, { ownedIds: [ownedIds[0], id()] }, id()), (error) => error.code === 'NOT_OWNED');
  assert.throws(() => call('gcSellCard_', learnerToken, { ownedIds: boot.ownedCards.slice(0, -3).map(card => card.ownedId) }, id()), (error) => error.code === 'MIN_CARDS');
  assert.equal(call('gcOwned_', learner).length, boot.ownedCards.length, '一部が無効な売却は全件保留');
  const requestId = id();
  context.__failEventWrite = true; context.__eventWrites = 0;
  assert.throws(() => call('gcSellCard_', learnerToken, { ownedIds }, requestId), (error) => error.code === 'SAVE_FAILED');
  context.__failEventWrite = false;
  const sold = call('gcSellCard_', learnerToken, { ownedIds }, requestId);
  assert.equal(sold.soldCount, 2);
  assert.equal(sold.ownedCards.length, boot.ownedCards.length - 2);
  assert.equal(sold.gPoint, balanceBefore + sold.saleProceeds);
  assert.ok(sold.saleProceeds > 42, '有償筋トレ分を合計に上乗せ');
  assert.equal(sold.collectionCount, 20);
  assert.deepEqual([...sold.deckPresets[0].slots], [null, ...starterDeck.slice(1)]);
  assert.deepEqual([...sold.deckPresets[1].slots], [null, null, null, rows[6][0]]);
  assert.equal(sheets.get('PointLog').rows.filter(row => row[4] === requestId).length, 1);
  const claimId = id();
  const reward = call('gcClaimCollectionRewards_', learnerToken, claimId);
  assert.equal(reward.awarded, 250);
  assert.equal(reward.gPoint, sold.gPoint + 250);
  assert.deepEqual([...reward.collectionRewards.map(tier => tier.claimed)], [true, true, false, false]);
  assert.equal(call('gcClaimCollectionRewards_', learnerToken, claimId).awarded, 250, '通信再送時も同じ受取結果を返す');
  assert.equal(call('gcClaimCollectionRewards_', learnerToken, id()).awarded, 0);
  assert.equal(call('gcBootstrap_', learnerToken).profile.gPoint, reward.gPoint);
  assert.equal(sheets.get('PointLog').rows.filter(row => row[1] === learner && row[3] === 'collection_reward').length, 2);
  console.log('Collection: sold history, preset migration, atomic batch-sale recovery, and one-time tier rewards OK');
}
