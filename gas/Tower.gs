const GC_TOWER_PUBLISHED = 'GC_TOWER_PUBLISHED';

function gcTowerPublished_() {
  return PropertiesService.getScriptProperties().getProperty(GC_TOWER_PUBLISHED) === '1';
}

function gcTowerRecord_(email, create) {
  const book = gcBook_();
  let sheet = book.getSheetByName('TowerProgress');
  if (!sheet && create) sheet = book.insertSheet('TowerProgress');
  if (create && !sheet.getLastRow()) {
    sheet.getRange(1, 1, 1, 2).setValues([['email', 'progressJson']]);
    sheet.setFrozenRows(1);
  }
  const lastRow = sheet ? sheet.getLastRow() : 0;
  const cell = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 1).createTextFinder(email).matchEntireCell(true).findNext() : null;
  const row = cell ? cell.getRow() : 0;
  const json = row ? sheet.getRange(row, 2).getValue() : '';
  return { sheet: sheet, row: row, data: json ? JSON.parse(json) : null };
}

function gcTowerSummary_(email) {
  const flag = PropertiesService.getScriptProperties().getProperty(GC_TOWER_PUBLISHED);
  const data = flag ? gcTowerRecord_(email, false).data : null;
  return { published: flag === '1', badge: !!(data && data.badge) };
}

function gcTowerGet_(token, preview) {
  const identity = gcSession_(token, preview);
  if (preview) return { published: gcTowerPublished_() };
  return { published: gcTowerPublished_(), save: gcTowerRecord_(identity.email, false).data || GC_ONLINE_ENGINE.newTowerSave() };
}

function gcAdminTower_(token, payload) {
  gcSession_(token, true);
  if (typeof payload.published !== 'boolean') gcError_('BAD_REQUEST', '公開状態を指定してください');
  return gcWithLock_(function () {
    PropertiesService.getScriptProperties().setProperty(GC_TOWER_PUBLISHED, payload.published ? '1' : '0');
    return { published: payload.published };
  });
}

function gcTowerChange_(token, payload, requestId) {
  const identity = gcSession_(token, false);
  gcRequestId_(requestId);
  const command = payload.command || {};
  return gcWithLock_(function () {
    const published = gcTowerPublished_();
    if (!published && command.kind !== 'retire') gcError_('TOWER_CLOSED', 'タワーは現在公開されていません。挑戦の記録は保存されています。');
    const record = gcTowerRecord_(identity.email, command.kind === 'register');
    const save = record.data || GC_ONLINE_ENGINE.newTowerSave();
    const context = { requestId: requestId, revision: payload.revision };
    if (command.kind === 'register' || command.kind === 'start') context.owned = gcOwned_(identity.email);
    if (command.kind === 'start') {
      const settings = gcSettings_(), user = gcUserObject_(gcFindUser_(identity.email));
      context.maxLife = gcNumber_(settings, 'initialLife', 100, 1, 9999) + Number(user.runCount || 0) * gcNumber_(settings, 'lifePerRun', 5, 1, 100);
      context.seed = parseInt(Utilities.getUuid().slice(0, 8), 16);
    }
    let next;
    try { next = GC_ONLINE_ENGINE.changeTower(save, command, context); }
    catch (error) { gcError_('TOWER_PROGRESS', error.message); }
    if (next !== save) record.sheet.getRange(record.row || record.sheet.getLastRow() + 1, 1, 1, 2).setValues([[identity.email, JSON.stringify(next)]]);
    return { published: published, save: next };
  });
}

function gcTowerCheckCard_(email, ownedId) {
  return gcTowerCheckCards_(email, [ownedId]);
}

function gcTowerCheckCards_(email, ids) {
  // A stopped tower can be reopened, so its registered cards stay available for that run.
  if (!PropertiesService.getScriptProperties().getProperty(GC_TOWER_PUBLISHED)) return;
  const progress = gcTowerRecord_(email, false).data;
  if (ids.some(function (id) { return GC_ONLINE_ENGINE.towerRegistered(progress, id); })) gcError_('TOWER_CARD_IN_USE', 'タワー挑戦中のカードです。挑戦を終えると売却・合成素材に使えます。');
}
