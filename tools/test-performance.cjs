// Exercise the real GAS handlers with the existing in-memory Sheets fixture.
// Counts are service-method calls, not network round trips or elapsed time.
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const fixture = fs.readFileSync('tools/test-gas-economy.cjs', 'utf8').split("call('setup');")[0];
const probe = String.raw`
call('setup');
const settings = sheets.get('Settings');
for (const [key, value] of Object.entries({ schoolDomain: 'performance.example', adminEmails: 'teacher@performance.example', economyEnabled: '1' })) {
  settings.rows.find(row => row[0] === key)[1] = value;
}
const student = 'student@performance.example';
const headers = vm.runInContext('GC_HEADERS.Users', context);
const values = { email: student, role: 'student', name: 'Synthetic student', gPoint: 10000 };
sheets.get('Users').rows.push(headers.map(key => values[key] ?? ''));
const session = call('gcSignSession_', student, 'student', call('gcSettings_'));
call('gcBootstrap_', session);
const deck = call('gcOwned_', student).slice(0, 4).map(card => card.ownedId);
call('gcSaveDeck_', session, { ownedIds: deck });
// A read-only deck response must not create a daily counter outside the lock.
sheets.get('DailyCounters').rows = sheets.get('DailyCounters').rows.filter((row, index) => !index || row[0] !== student);
let metrics;
const originalRange = Sheet.prototype.getRange;
Sheet.prototype.getRange = function (...args) {
  const range = originalRange.apply(this, args), name = this.name;
  const read = range.getValues;
  range.getValues = () => {
    if (metrics) { metrics.reads++; metrics.bySheet[name] = (metrics.bySheet[name] || 0) + 1; }
    return read();
  };
  for (const method of ['setValues', 'setValue']) {
    const write = range[method];
    range[method] = (...args) => { if (metrics) metrics.writes++; return write(...args); };
  }
  return range;
};
const originalAppend = Sheet.prototype.appendRow;
Sheet.prototype.appendRow = function (...args) { if (metrics) metrics.writes++; return originalAppend.apply(this, args); };
function measure(action, fn) {
  metrics = { reads: 0, writes: 0, bySheet: {} };
  const before = lockCalls;
  const data = fn();
  const result = { action, ...metrics, locks: lockCalls - before };
  metrics = null;
  console.log(JSON.stringify(result));
  return { data, ...result };
}
const saved = measure('save unchanged deck', () => call('gcSaveDeck_', session, { ownedIds: deck }));
const home = measure('warm same-day bootstrap', () => call('gcBootstrap_', session));
if (!process.argv.includes('--baseline')) {
  assert.equal(saved.locks, 0, 'an unchanged deck must not queue behind other students');
  assert.equal(saved.writes, 0, 'an unchanged deck must not write to Sheets');
  assert.ok(home.reads <= 10, 'a warm home request must reuse inventory/settings/frame reads');
  const menu = measure('battle menu', () => call('gcBattleMenu_', session));
  assert.equal(menu.data.decks.length, 4);
  assert.deepEqual(Object.keys(menu.data.recent), ['1', '2', '3']);
  assert.equal(menu.bySheet.Settings, 1, 'combined menu must authenticate/read settings once');
  assert.equal(menu.locks, 0);
  const changed = [...deck].reverse();
  const changedSave = measure('changed deck', () => call('gcSaveDeck_', session, { ownedIds: changed }));
  assert.equal(changedSave.locks, 1, 'changed decks still require ownership-checked serialization');
  assert.deepEqual(Array.from(changedSave.data.lastDeck), changed);
  const next = measure('next request', () => call('gcBootstrap_', session));
  assert.ok(next.bySheet.Settings >= 1, 'request cache cannot leak into a later request');
  const id = crypto.randomUUID();
  const payload = { battleId: id, mode: 'cpu', deckMode: 'owned', cpuLevel: 1, result: 'win', compactResult: true };
  const reward = measure('compact CPU reward', () => call('gcReportBattle_', session, payload));
  assert.equal(reward.bySheet.OwnedCards || 0, 0, 'CPU rewards must not reread unchanged inventory inside the shared lock');
  assert.equal(reward.bySheet.PlayerFrames || 0, 0, 'ordinary CPU rewards do not change frames');
  const oldClient = call('gcReportBattle_', session, { ...payload, compactResult: false });
  assert.equal(oldClient.ownedCards.length, 4, 'old clients still receive their full inventory, including after a compact result was cached');
  assert.equal(oldClient.gPoint, reward.data.gPoint, 'format fallback does not award points twice');
  assert.equal(sheets.get('DailyCounters').rows.filter(row => row[0] === student).length, 1, 'the first capped operation creates exactly one counter under the lock');
  assert.equal(call('gcCpuRecent_', student)[1][0].battleId, id, 'recent-match cache is updated by the confirmed result');
  for (let index = 0; index < 1800; index++) sheets.get('BattleLog').appendRow([crypto.randomUUID(), 'other@performance.example', 'cpu', 'owned', 1, 'win', '', 0, '']);
  cache.delete(call('gcCpuRecentKey_', student));
  const coldHistory = measure('infrequent CPU player', () => call('gcGetCpuRecent_', session));
  assert.equal(coldHistory.data[1][0].battleId, id);
  assert.ok(coldHistory.bySheet.BattleLog <= 2, 'missing levels cannot cause unbounded paginated service calls');
  const cachedHistory = measure('cached CPU history', () => call('gcGetCpuRecent_', session));
  assert.equal(cachedHistory.bySheet.BattleLog || 0, 0);
}
`;
const runner = new Module(path.resolve('tools/.performance-fixture.cjs'));
runner.filename = path.resolve('tools/.performance-fixture.cjs');
runner.paths = module.paths;
runner._compile(fixture + probe, runner.filename);
