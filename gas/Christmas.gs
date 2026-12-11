// Event configuration is one atomic live snapshot; student progress and permanent
// rewards live separately. No test answers or Firebase credentials are stored here.
let GC_CHRISTMAS_REQUEST_CACHE;
const GC_CHRISTMAS_ID = 'christmas-2026';
const GC_EVENT_SECOND_KNOWLEDGE_COLUMN = 10;
const GC_EVENT_HEADERS = {
  EventProgress: ['eventId', 'email', 'knowledgeDone', 'reflectionDone', 'cpuWins', 'onlineWins', 'frameAwarded', 'updatedAt', 'cpuBattleIds', 'onlineBattleIds', 'secondKnowledgePassedId'],
  EventTransactions: ['transactionId','writesJson','status','createdAt'],
  CardFusions: ['requestId','email','targetId','materialId','added','refund','createdAt'],
  ChristmasPurchases: ['requestId','email','packId','acquiredJson','createdAt','guaranteedSanta'],
  PlayerFrames: ['email', 'frameId', 'acquiredAt', 'equippedOwnedId', 'noticeSeen'],
};
function gcEventSheet_(name) {
  const book = gcBook_();
  const request = gcRequest_();
  let sheet = request.sheets[name] || book.getSheetByName(name);
  if (!sheet) { try { sheet = book.insertSheet(name); } catch (error) { sheet = book.getSheetByName(name); if (!sheet) throw error; } }
  if (!sheet.getLastRow()) { sheet.getRange(1, 1, 1, GC_EVENT_HEADERS[name].length).setValues([GC_EVENT_HEADERS[name]]); sheet.setFrozenRows(1); }
  request.sheets[name] = sheet;
  return sheet;
}
function gcChristmasDefault_() {
  return { eventId: GC_CHRISTMAS_ID, title: 'Gカード クリスマスイベント', startAt: '', endAt: '', published: false,
    knowledgeTestId: '', secondKnowledgeTestId: '', cpuWins: 3, cpuLife: 160, cpuTraining: 20,
    cpuCards: ['G023','G010','G007','P010'], packPrice: 200, packSize: 3,
    rarityRates: { N: 60, R: 30, SR: 8.5, SSR: 1.5 },
    cardPool: GC_ALL_CARD_IDS.filter(function (id) { const row = GC_CARDS.find(function (card) { return card[0] === id; }); return row[3] !== 'SSR'; }).concat(GC_EVENT_CARD_IDS) };
}
function gcChristmasConfig_() {
  if (GC_CHRISTMAS_REQUEST_CACHE) return GC_CHRISTMAS_REQUEST_CACHE;
  const json = gcSettings_().christmasConfig;
  if (!json) return (GC_CHRISTMAS_REQUEST_CACHE = { draft: gcChristmasDefault_(), live: null, revision: '' });
  try {
    const config = JSON.parse(json);
    ['draft','live'].forEach(function (key) {
      const event = config[key];
      if (!event) return;
      delete event.reflectionTestId;
      if (typeof event.secondKnowledgeTestId !== 'string') event.secondKnowledgeTestId = '';
      if (!event.eventCardsRevision) {
        event.cardPool = Array.from(new Set((event.cardPool || []).concat(['C018','P019'])));
        event.eventCardsRevision = 2;
      }
    });
    return (GC_CHRISTMAS_REQUEST_CACHE = config);
  } catch (_) { gcError_('BAD_EVENT', 'イベント設定を確認してください'); }
}
function gcChristmasWrite_(config) {
  GC_CHRISTMAS_REQUEST_CACHE = undefined;
  const sheet = gcSheet_('Settings'), rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row) { return row[0] === 'christmasConfig'; });
  const values = ['christmasConfig', JSON.stringify(config), 'クリスマスイベント：準備中設定と公開中設定'];
  if (index < 0) sheet.appendRow(values); else sheet.getRange(index + 1, 1, 1, 3).setValues([values]);
}
function gcChristmasActive_(event, at) {
  const now = at === undefined ? Date.now() : Number(at);
  return Boolean(event && event.published && Date.parse(event.startAt) <= now && now <= Date.parse(event.endAt));
}
function gcChristmasPack_(event) {
  return { packId: GC_CHRISTMAS_ID, name: 'クリスマス限定パック', price: event.packPrice, cardsPerPack: event.packSize,
    rarityRates: event.rarityRates, cardPool: event.cardPool, pityCount: 0, startAt: event.startAt, endAt: event.endAt, imageKey: 'christmas', eventId: GC_CHRISTMAS_ID };
}
function gcChristmasPacks_(packs) {
  const live = gcChristmasConfig_().live;
  return gcChristmasActive_(live) ? packs.filter(function (pack) { return pack.packId !== GC_CHRISTMAS_ID; }).concat([gcChristmasPack_(live)]) : packs.filter(function (pack) { return pack.packId !== GC_CHRISTMAS_ID; });
}
function gcChristmasCards_(identity, owned) {
  if (GC_EVENT_CARD_IDS.some(function (id) { return !gcCardMaster_().some(function (card) { return card.cardId === id; }); })) gcWithLock_(function () { gcChristmasEnsureCard_(); });
  const live = gcChristmasConfig_().live;
  const disclosed = Boolean(identity && identity.admin || live && live.published || identity && (owned || gcOwned_(identity.email)).some(function (card) { return GC_EVENT_CARD_IDS.indexOf(card.cardId) >= 0; }));
  return gcCardMaster_().filter(function (card) { return GC_EVENT_CARD_IDS.indexOf(card.cardId) < 0 || disclosed; }).map(function (card) {
    return GC_EVENT_CARD_IDS.indexOf(card.cardId) >= 0 ? Object.assign({}, card, { name: card.cardId === 'G023' ? 'サンタアッパー' : card.name, active: gcChristmasActive_(live), inPack: gcChristmasActive_(live), shopPrice: null }) : card;
  });
}
function gcFrameRows_(email) {
  return gcEventSheet_('PlayerFrames').getDataRange().getValues().slice(1).map(function (row, index) { return { row: row, rowNumber: index + 2 }; })
    .filter(function (item) { return String(item.row[0]).toLowerCase() === email; });
}
function gcFrames_(email) {
  return gcFrameRows_(email).map(function (item) { return { frameId: String(item.row[1]), acquiredAt: String(item.row[2]), equippedOwnedId: String(item.row[3] || ''), noticeSeen: item.row[4] === true }; });
}
function gcFramedOwned_(email, cards, frames) {
  frames = frames || gcFrames_(email);
  return cards.map(function (card) { const frame = frames.find(function (item) { return item.equippedOwnedId === card.ownedId; }); return frame ? Object.assign({}, card, { frameId: frame.frameId }) : card; });
}
function gcChristmasProgress_(email) {
  const sheet = gcEventSheet_('EventProgress'), rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) { return i > 0 && row[0] === GC_CHRISTMAS_ID && String(row[1]).toLowerCase() === email; });
  const values = index < 0 ? [GC_CHRISTMAS_ID, email, false, false, 0, 0, false, '', '[]', '[]', ''] : rows[index].slice(0, GC_EVENT_HEADERS.EventProgress.length);
  values[GC_EVENT_SECOND_KNOWLEDGE_COLUMN] = values[GC_EVENT_SECOND_KNOWLEDGE_COLUMN] || '';
  return { sheet: sheet, rowNumber: index < 0 ? 0 : index + 1, values: values,
    needsSecondKnowledgeHeader: !rows[0][GC_EVENT_SECOND_KNOWLEDGE_COLUMN] };
}
function gcChristmasSecondKnowledgeDone_(event, row) {
  return Boolean(event.secondKnowledgeTestId && row[GC_EVENT_SECOND_KNOWLEDGE_COLUMN] === event.secondKnowledgeTestId);
}
function gcChristmasView_(email, preview) {
  const config = gcChristmasConfig_();
  const event = preview ? config.draft : config.live;
  if (!event || !preview && !event.published) return null;
  const progress = email && !preview ? gcChristmasProgress_(email).values : [null,null,false,false,0,0,false];
  const purchases = email && !preview ? gcChristmasPurchases_(email) : [];
  return Object.assign({}, event, { active: preview || gcChristmasActive_(event), preview: Boolean(preview),
    purchases: purchases.length,
    progress: { knowledgeDone: progress[2] === true, secondKnowledgeDone: gcChristmasSecondKnowledgeDone_(event, progress),
      packPurchased: gcChristmasPackPurchased_(event, purchases), cpuWins: Math.min(event.cpuWins, Number(progress[4] || 0)), frameAwarded: progress[6] === true } });
}
function gcChristmasRecord_(email, action) {
  const event = gcChristmasConfig_().live;
  if (!event || action.kind !== 'reconcile' && !gcChristmasActive_(event)) return;
  if (action.startedAt && Date.parse(action.startedAt) < Date.parse(event.startAt)) return;
  let testColumn, testValue;
  if (action.kind === 'test') {
    const perfect = action.maxScore > 0 && action.score === action.maxScore;
    if (perfect && action.testId === event.knowledgeTestId) { testColumn = 2; testValue = true; }
    else if (perfect && action.testId === event.secondKnowledgeTestId) {
      testColumn = GC_EVENT_SECOND_KNOWLEDGE_COLUMN; testValue = action.testId;
    } else return;
  } else if (action.kind !== 'santa' && action.kind !== 'reconcile') return;
  const found = gcChristmasProgress_(email), row = found.values;
  let changed = false;
  if (testColumn !== undefined && row[testColumn] !== testValue) { row[testColumn] = testValue; changed = true; }
  if (action.kind === 'santa' && action.battleId) {
    const ids = JSON.parse(row[8] || '[]');
    if (Number(row[4] || 0) < 100 && ids.indexOf(action.battleId) < 0) {
      ids.push(action.battleId); row[8] = JSON.stringify(ids); row[4] = Number(row[4] || 0) + 1; changed = true;
    }
  }
  if (row[6] !== true && row[2] === true && gcChristmasSecondKnowledgeDone_(event, row) && Number(row[4]) >= event.cpuWins &&
    gcChristmasPackPurchased_(event, gcChristmasPurchases_(email))) {
    const sheet = gcEventSheet_('PlayerFrames');
    if (!gcFrameRows_(email).some(function (item) { return item.row[1] === GC_CHRISTMAS_ID; })) sheet.appendRow([email, GC_CHRISTMAS_ID, new Date().toISOString(), '', false]);
    changed = true;
    row[6] = true;
  }
  if (!changed) return;
  row[7] = new Date().toISOString();
  if (found.needsSecondKnowledgeHeader) {
    found.sheet.getRange(1, GC_EVENT_SECOND_KNOWLEDGE_COLUMN + 1).setValue(GC_EVENT_HEADERS.EventProgress[GC_EVENT_SECOND_KNOWLEDGE_COLUMN]);
  }
  if (found.rowNumber) found.sheet.getRange(found.rowNumber, 1, 1, GC_EVENT_HEADERS.EventProgress.length).setValues([row]); else found.sheet.appendRow(row);
}
function gcEquipFrame_(token, payload) {
  const identity = gcSession_(token, false);
  return gcWithLock_(function () {
    const ownedId = String(payload.ownedId || '');
    const records = gcFrameRows_(identity.email);
    const target = records.find(function (item) { return item.row[1] === payload.frameId; });
    if (!target) gcError_('FORBIDDEN', 'まだこのフレームを獲得していません');
    if (ownedId && !gcOwned_(identity.email).some(function (card) { return card.ownedId === ownedId; })) gcError_('BAD_DECK', '所持しているカードを選んでください');
    records.forEach(function (item) {
      const next = item === target ? ownedId : ownedId ? '' : String(item.row[3] || '');
      if (String(item.row[3] || '') !== next) gcEventSheet_('PlayerFrames').getRange(item.rowNumber, 4).setValue(next);
    });
    return gcState_(identity);
  });
}
function gcAckFrame_(token, payload) {
  const identity = gcSession_(token, false);
  return gcWithLock_(function () {
    const found = gcFrameRows_(identity.email).find(function (item) { return item.row[1] === payload.frameId; });
    if (!found) gcError_('NOT_FOUND', 'フレームが見つかりません');
    gcEventSheet_('PlayerFrames').getRange(found.rowNumber, 5).setValue(true);
    return { frames: gcFrames_(identity.email) };
  });
}
function gcChristmasEnsureCard_() {
  const cards = gcSheet_('Cards');
  const rows = cards.getDataRange().getValues();
  GC_EVENT_CARD_IDS.forEach(function (cardId) {
  const index = rows.findIndex(function (row) { return row[0] === cardId; });
  if (index < 0) {
    cards.appendRow(GC_CARDS.find(function (row) { return row[0] === cardId; })); gcClearMasterCache_('Cards');
  } else if (cardId === 'G023' && rows[index][1] !== 'サンタアッパー') {
    // Rename the existing card without replacing ownership, training or teacher settings.
    cards.getRange(index + 1, 2).setValue('サンタアッパー'); gcClearMasterCache_('Cards');
  }
  });
}
function gcAdminChristmas_(token) {
  gcSession_(token, true);
  gcWithLock_(function () { gcChristmasEnsureCard_(); });
  return { config: gcChristmasConfig_(), tests: gcLearnRows_('Tests').map(function (row) { return { testId: String(row[0]), title: String(row[1]), published: row[5] === true }; }), cards: gcCardMaster_() };
}
function gcAdminChristmasProgress_(token) {
  gcSession_(token, true);
  const event = gcChristmasConfig_().live;
  const accountKey = function (email) { return String(email).trim().toLowerCase(); };
  const cards = new Map(), progress = new Map(), purchases = new Map(), frames = new Set();
  gcAdminRows_('OwnedCards').forEach(function (row) {
    if (row[2] !== 'G023') return;
    const key = accountKey(row[1]), count = cards.get(key) || { acquired: 0, owned: 0 };
    count.acquired++;
    if (!row[6]) count.owned++;
    cards.set(key, count);
  });
  gcAdminRows_('EventProgress').forEach(function (row) {
    if (row[0] === GC_CHRISTMAS_ID) progress.set(accountKey(row[1]), row);
  });
  gcAdminRows_('PlayerFrames').forEach(function (row) {
    if (row[1] === GC_CHRISTMAS_ID) frames.add(accountKey(row[0]));
  });
  const receiptSheet = gcBook_().getSheetByName('ChristmasPurchases');
  if (event && receiptSheet && receiptSheet.getLastRow() > 1) {
    receiptSheet.getRange(2, 1, receiptSheet.getLastRow() - 1, 5).getValues().forEach(function (row) {
      if (!row[0] || row[2] !== GC_CHRISTMAS_ID || !gcChristmasPackPurchased_(event, [row])) return;
      const key = accountKey(row[1]);
      purchases.set(key, (purchases.get(key) || 0) + 1);
    });
  }
  const seen = new Set();
  const players = gcAdminRows_('Users').filter(function (row) {
    const key = accountKey(row[0]);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(function (row, index) {
    const key = accountKey(row[0]), record = progress.get(key) || [];
    const santa = cards.get(key) || { acquired: 0, owned: 0 };
    const knowledgeDone = record[2] === true;
    const secondKnowledgeDone = Boolean(event && gcChristmasSecondKnowledgeDone_(event, record));
    const santaWins = Number(record[4] || 0), packsBought = purchases.get(key) || 0;
    const frameAwarded = frames.has(key);
    const complete = Boolean(event && knowledgeDone && secondKnowledgeDone && santaWins >= event.cpuWins && packsBought > 0);
    return {
      id: index, name: String(row[4] || row[5] || (row[1] === 'admin' ? '管理者' : '氏名未登録')),
      className: String(row[2] || ''), number: String(row[3] || ''), admin: row[1] === 'admin',
      santaAcquired: santa.acquired, santaOwned: santa.owned, knowledgeDone: knowledgeDone,
      secondKnowledgeDone: secondKnowledgeDone, santaWins: santaWins, packsBought: packsBought,
      complete: complete, frameAwarded: frameAwarded,
      participating: Boolean(santa.acquired || progress.has(key) || packsBought || frameAwarded),
    };
  });
  return { players: players, cpuTarget: event ? event.cpuWins : null, checkedAt: new Date().toISOString() };
}
function gcChristmasValidate_(input, publication) {
  const value = JSON.parse(JSON.stringify(input || {})), initial = gcChristmasDefault_();
  Object.keys(initial).forEach(function (key) { if (value[key] === undefined) value[key] = initial[key]; });
  delete value.onlineWins;
  delete value.reflectionTestId;
  value.rarityRates = { N: Number(value.rarityRates && value.rarityRates.N), R: Number(value.rarityRates && value.rarityRates.R), SR: Number(value.rarityRates && value.rarityRates.SR), SSR: Number(value.rarityRates && value.rarityRates.SSR) };
  value.eventId = GC_CHRISTMAS_ID; value.published = false; value.title = String(value.title || '').trim().slice(0, 100);
  ['cpuWins','cpuLife','cpuTraining','packPrice','packSize'].forEach(function (key) {
    const max = key === 'cpuLife' ? 9999 : key === 'packPrice' ? 100000 : key === 'cpuTraining' ? 20 : key === 'packSize' ? 10 : 100;
    if (!Number.isInteger(value[key]) || value[key] < (key === 'cpuTraining' ? 0 : 1) || value[key] > max) gcError_('BAD_EVENT', '必要勝利数・CPUの強さ・パックの数値を確認してください');
  });
  const master = gcCardMaster_();
  if (!Array.isArray(value.cpuCards) || value.cpuCards.length < 4 || value.cpuCards.length > GC_CARDS.length || new Set(value.cpuCards).size !== value.cpuCards.length || !value.cpuCards.every(function (id) { return master.some(function (card) { return card.cardId === id; }); })) gcError_('BAD_EVENT', 'サンタCPUの候補カードを4枚以上選んでください');
  if (!Array.isArray(value.cardPool) || !value.cardPool.includes('G023') || new Set(value.cardPool).size !== value.cardPool.length || !value.cardPool.every(function (id) { return master.some(function (card) { return card.cardId === id; }); })) gcError_('BAD_EVENT', '限定パックにはサンタアッパーを含む収録カードを選んでください');
  let sum = 0;
  ['N','R','SR','SSR'].forEach(function (rarity) { const rate = Number(value.rarityRates && value.rarityRates[rarity]); if (!Number.isFinite(rate) || rate < 0 || rate > 100 || rate > 0 && !value.cardPool.some(function (id) { return master.some(function (card) { return card.cardId === id && card.rarity === rarity; }); })) gcError_('BAD_EVENT', rarity + 'の排出率と収録カードを確認してください'); sum += rate; });
  if (Math.abs(sum - 100) > .001 || Number(value.rarityRates.SSR) <= 0) gcError_('BAD_EVENT', '排出率を合計100%にし、SSRを0%より大きくしてください');
  if (publication) {
    if (!value.title || !Number.isFinite(Date.parse(value.startAt)) || !Number.isFinite(Date.parse(value.endAt)) || Date.parse(value.startAt) >= Date.parse(value.endAt) || Date.parse(value.endAt) < Date.now()) gcError_('BAD_EVENT', '開催期間を確認してください');
    const testIds = [value.knowledgeTestId, value.secondKnowledgeTestId];
    if (testIds.some(function (id) { return typeof id !== 'string' || !id.trim(); }) || new Set(testIds).size !== 2) gcError_('BAD_EVENT', '異なる2つの知識テストを指定してください');
    const tests = testIds.map(gcLearnTestById_);
    if (tests.some(function (test) { return !test.published; })) gcError_('BAD_EVENT', '対象の2つのテストを公開してください');
    if (!tests.every(function (test) {
      return gcLearnQuestions_(test.testId, true).some(function (q) { return q.points > 0; });
    })) gcError_('BAD_EVENT', '知識テスト1・2にはそれぞれ採点する問題が必要です');
    const eligible = value.cpuCards.filter(function (id) { return master.find(function (card) { return card.cardId === id; }).rarity !== 'SSR'; });
    if (eligible.length < 3) gcError_('BAD_EVENT', 'サンタCPUがSSR1枚以下のデッキを組めるようにしてください');
  }
  return value;
}
function gcAdminSaveChristmas_(token, payload) {
  gcSession_(token, true);
  return gcWithLock_(function () {
    gcChristmasEnsureCard_();
    const current = gcChristmasConfig_();
    if (String(payload.revision || '') !== String(current.revision || '')) gcError_('CONFLICT', '設定が更新されています。読み込み直してください');
    if (payload.action === 'pause') {
      if (current.live) current.live.published = false;
    } else {
      current.draft = gcChristmasValidate_(payload.draft || current.draft, payload.action === 'publish');
      if (payload.action === 'publish') current.live = Object.assign({}, current.draft, { published: true });
      else if (payload.action !== 'save') gcError_('BAD_REQUEST', '操作を確認してください');
    }
    current.revision = Utilities.getUuid(); gcChristmasWrite_(current);
    return { config: current };
  });
}
function gcGetChristmas_(token, preview) {
  const identity = gcSession_(token, Boolean(preview));
  if (!preview) gcWithLock_(function () { gcChristmasRecord_(identity.email, { kind: 'reconcile' }); });
  return { event: gcChristmasView_(identity.email, Boolean(preview)), frames: gcFrames_(identity.email) };
}

// A durable intent is flushed before inventory/point writes. All mutations hold
// the script lock and recover pending intents before allowing another mutation.
// Reapplying absolute cell values is safe; completed receipts prevent rerolls.
function gcRecoverEventTransactions_() {
  const book = gcBook_();
  const log = book.getSheetByName('EventTransactions');
  if (!log || log.getLastRow() < 2) return;
  const rows = log.getDataRange().getValues();
  rows.forEach(function (row, index) {
    if (!index || row[2] !== 'pending') return;
    const writes = JSON.parse(row[1]);
    writes.forEach(function (write) {
      const sheet = book.getSheetByName(write.sheet);
      if (!sheet) gcError_('SAVE_FAILED', '保存先を確認できません。もう一度お試しください');
      sheet.getRange(write.row, write.column, write.values.length, write.values[0].length).setValues(write.values);
    });
    SpreadsheetApp.flush();
    // Clear private payload after completion; durable operation receipts remain.
    log.getRange(index + 1, 2, 1, 2).setValues([['','done']]);
    SpreadsheetApp.flush();
  });
}
function gcCommitEvent_(writes) {
  const log = gcEventSheet_('EventTransactions');
  const serial = writes.map(function (write) { return { sheet: write.sheet.getName(), row: write.row, column: write.column || 1, values: write.values.map(function (row) { return row.map(function (value) { return value === undefined || value === null ? '' : value instanceof Date ? value.toISOString() : value; }); }) }; });
  log.appendRow([Utilities.getUuid(), JSON.stringify(serial), 'pending', new Date().toISOString()]);
  SpreadsheetApp.flush();
  try { gcRecoverEventTransactions_(); }
  catch (_) { gcError_('SAVE_FAILED', '保存結果を確認中です。同じ操作をもう一度お試しください'); }
}
function gcEventStorageStatus_() {
  gcWithLock_(function () { gcRecoverEventTransactions_(); });
  return { ready: true, revision: 'christmas-journal-v1' };
}
function gcFusionTargets_(email) {
  return gcEventSheet_('CardFusions').getDataRange().getValues().slice(1).filter(function (row) { return String(row[1]).toLowerCase() === email; }).map(function (row) { return String(row[2]); });
}
function gcChristmasPurchases_(email) {
  return gcEventSheet_('ChristmasPurchases').getDataRange().getValues().slice(1).filter(function (row) {
    return row[2] === GC_CHRISTMAS_ID && String(row[1]).toLowerCase() === email;
  });
}
function gcChristmasPurchaseCount_(email) {
  return gcChristmasPurchases_(email).length;
}
function gcChristmasPackPurchased_(event, purchases) {
  const start = Date.parse(event.startAt), end = Date.parse(event.endAt);
  return purchases.some(function (receipt) {
    const timestamp = new Date(receipt[4]).getTime();
    return timestamp >= start && timestamp <= end;
  });
}
function gcChristmasPackResult_(identity, acquired, guaranteedSanta) {
  // The purchase receipt survives an interrupted response and can complete the mission on retry.
  try { gcChristmasRecord_(identity.email, { kind: 'reconcile' }); }
  catch (_) {
    // The purchase is complete even if the separate reward write needs recovery.
    console.warn('Christmas frame reward will be reconciled from the purchase receipt');
  }
  return gcState_(identity, { acquired: acquired, guaranteedSanta: guaranteedSanta });
}
function gcFuseCard_(token, payload, requestId) {
  const identity = gcSession_(token, false); gcEconomyAccess_(identity); gcRequestId_(requestId);
  return gcWithLock_(function () {
    const log = gcEventSheet_('CardFusions'), logs = log.getDataRange().getValues().slice(1);
    const prior = logs.find(function (row) { return row[0] === requestId && String(row[1]).toLowerCase() === identity.email; });
    if (prior) {
      if (prior[2] !== payload.ownedId || prior[3] !== payload.materialId) gcError_('BAD_REQUEST', '合成するカードを確認してください');
      return gcState_(identity, { fused: { ownedId: prior[2], added: Number(prior[4]), refund: Number(prior[5]) } });
    }
    const sheet = gcSheet_('OwnedCards'), rows = sheet.getDataRange().getValues();
    const find = function (id) { return rows.findIndex(function (row, i) { return i > 0 && row[0] === id && String(row[1]).toLowerCase() === identity.email && !row[6]; }); };
    const ti = find(payload.ownedId), mi = find(payload.materialId);
    if (ti < 1 || mi < 1 || ti === mi || rows[ti][2] !== rows[mi][2] || GC_EVENT_CARD_IDS.indexOf(rows[ti][2]) < 0) gcError_('BAD_FUSION', '同じ名前の所持カードを2枚選んでください');
    gcTowerCheckCard_(identity.email, payload.materialId);
    if (logs.some(function (row) { return row[2] === payload.ownedId; })) gcError_('ALREADY_FUSED', 'このカードは合成済みです。合成は1枚につき1回までです');
    if (gcOwned_(identity.email).length <= 4) gcError_('MIN_CARDS', '合成後もカードを4枚以上残してください');
    const target = rows[ti], material = rows[mi], santa = target[2] === 'G023';
    const before = Number(target[3] || 0), after = santa ? Math.min(gcTrainingCap_(target[2]), before + 12) : 1;
    const added = santa ? after - before : 5;
    if (added <= 0) gcError_('TRAINING_CAP', '筋トレ上限のため、合成しても強化できません');
    const refund = material[7] === '' ? (santa ? gcTrainingSpentEstimate_(Number(material[3] || 0), identity.settings) : 0) : Number(material[7] || 0);
    // Only G actually paid is refundable; free fusion levels are never monetized.
    if (target[7] === '') target[7] = santa ? gcTrainingSpentEstimate_(before, identity.settings) : 0;
    target[3] = after;
    const now = new Date().toISOString(); material[6] = now;
    const record = gcFindUser_(identity.email), user = gcUserObject_(record);
    user.gPoint = Number(user.gPoint || 0) + refund; user.totalEarned = Number(user.totalEarned || 0) + refund; user.updatedAt = now;
    const deck = user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [];
    if (deck.indexOf(payload.materialId) >= 0) user.lastDeckJson = '';
    const writes = [
      { sheet: sheet, row: ti + 1, values: [target] }, { sheet: sheet, row: mi + 1, values: [material] },
      { sheet: record.sheet, row: record.rowNumber, column: 7, values: [[user.gPoint]] },
      { sheet: record.sheet, row: record.rowNumber, column: 9, values: [[user.totalEarned]] },
      { sheet: record.sheet, row: record.rowNumber, column: 13, values: [[user.lastDeckJson || '']] },
      { sheet: record.sheet, row: record.rowNumber, column: 16, values: [[user.updatedAt]] },
      { sheet: log, row: log.getLastRow() + 1, values: [[requestId, identity.email, payload.ownedId, payload.materialId, added, refund, now]] },
    ];
    if (refund) { const pointLog = gcSheet_('PointLog'); writes.push({ sheet: pointLog, row: pointLog.getLastRow() + 1, values: [[Utilities.getUuid(), identity.email, refund, 'fusion_training_refund', requestId, user.gPoint, now]] }); }
    gcFrameRows_(identity.email).filter(function (item) { return item.row[3] === payload.materialId; }).forEach(function (item) { writes.push({ sheet: gcEventSheet_('PlayerFrames'), row: item.rowNumber, column: 4, values: [['']] }); });
    gcCommitEvent_(writes);
    return gcState_(identity, { fused: { ownedId: payload.ownedId, added: added, refund: refund } });
  });
}
function gcOpenChristmasPack_(identity, pack, requestId) {
  const log = gcEventSheet_('ChristmasPurchases'), logs = log.getDataRange().getValues().slice(1);
  const prior = logs.find(function (row) { return row[0] === requestId && String(row[1]).toLowerCase() === identity.email; });
  if (prior) return gcChristmasPackResult_(identity, JSON.parse(prior[3]), prior[5] === true);
  const now = new Date().toISOString();
  if (!gcChristmasActive_(gcChristmasConfig_().live, Date.parse(now))) gcError_('NOT_FOR_SALE', 'このパックは購入できません');
  const counter = gcCounter_(identity.email, gcToday_());
  if (Number(counter.values[5] || 0) >= gcNumber_(identity.settings, 'packDailyLimit', 10, 0, 1000)) gcError_('DAILY_LIMIT', '今日のパック購入上限に達しました');
  const record = gcFindUser_(identity.email), user = gcUserObject_(record);
  if (Number(user.gPoint || 0) < pack.price) gcError_('NOT_ENOUGH_POINTS', 'Gポイントが足りません');
  const master = gcCardMaster_(), pool = master.filter(function (card) { return pack.cardPool.indexOf(card.cardId) >= 0; });
  const rates = Object.keys(pack.rarityRates).filter(function (rarity) { return Number(pack.rarityRates[rarity]) > 0; }).map(function (rarity) { return { rate: Number(pack.rarityRates[rarity]), cards: pool.filter(function (card) { return card.rarity === rarity; }) }; });
  if (!Number.isInteger(pack.cardsPerPack) || pack.cardsPerPack < 1 || pack.cardsPerPack > 10 || !rates.length || rates.some(function (rate) { return !rate.cards.length || !Number.isFinite(rate.rate); }) || Math.abs(rates.reduce(function (sum, rate) { return sum + rate.rate; }, 0) - 100) > .001) gcError_('BAD_PACK', 'パックの設定を先生に確認してください');
  const guaranteed = logs.filter(function (row) { return row[2] === pack.packId && String(row[1]).toLowerCase() === identity.email; }).length === 2;
  const santa = pool.find(function (card) { return card.cardId === 'G023'; });
  if (!santa) gcError_('BAD_PACK', 'サンタアッパーの収録設定を確認してください');
  const acquired = [];
  for (let index = 0; index < pack.cardsPerPack; index++) {
    let selected = santa;
    if (!guaranteed || index !== 0) {
      let roll = Math.random() * 100, rate = rates[rates.length - 1];
      for (let n = 0; n < rates.length; n++) { roll -= rates[n].rate; if (roll < 0) { rate = rates[n]; break; } }
      selected = rate.cards[Math.floor(Math.random() * rate.cards.length)];
    }
    acquired.push({ ownedId: Utilities.getUuid(), cardId: selected.cardId, trainLevel: 0, trainingSpent: 0, rarity: selected.rarity });
  }
  const ownedSheet = gcSheet_('OwnedCards'), pointLog = gcSheet_('PointLog');
  user.gPoint = Number(user.gPoint || 0) - pack.price; user.updatedAt = now;
  counter.values[5] = Number(counter.values[5] || 0) + 1;
  gcCommitEvent_([
    { sheet: ownedSheet, row: ownedSheet.getLastRow() + 1, values: acquired.map(function (card) { return [card.ownedId, identity.email, card.cardId, 0, 'pack:' + requestId, now, '', 0]; }) },
    { sheet: record.sheet, row: record.rowNumber, column: 7, values: [[user.gPoint]] },
    { sheet: record.sheet, row: record.rowNumber, column: 16, values: [[user.updatedAt]] },
    { sheet: counter.sheet, row: counter.rowNumber, values: [counter.values] },
    { sheet: pointLog, row: pointLog.getLastRow() + 1, values: [[Utilities.getUuid(), identity.email, -pack.price, 'open_pack', requestId, user.gPoint, now]] },
    { sheet: log, row: log.getLastRow() + 1, values: [[requestId, identity.email, pack.packId, JSON.stringify(acquired), now, guaranteed]] },
  ]);
  return gcChristmasPackResult_(identity, acquired, guaranteed);
}
