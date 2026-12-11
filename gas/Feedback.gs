const GC_FEEDBACK_SHEET = 'PlayerFeedback';
const GC_FEEDBACK_COLUMNS = ['requestId', 'email', 'message', 'receivedAt'];
const GC_FEEDBACK_LIMIT = 30;
const GC_FEEDBACK_DAYS = 30;

function gcFeedbackEmail_(value) {
  return String(value || '').trim().toLowerCase();
}

function gcFeedbackName_(row) {
  return String(row && (row[4] || row[5]) || '').trim();
}

function gcFeedbackRank_(today, users, admins, logRows) {
  const start = new Date((gcDayNumber_(today) - GC_FEEDBACK_DAYS + 1) * 86400000).toISOString().slice(0, 10);
  const students = new Map();
  users.forEach(function (row) {
    const email = gcFeedbackEmail_(row[0]), name = gcFeedbackName_(row);
    if (email && name && row[1] !== 'admin' && !admins.includes(email) && !students.has(email)) {
      students.set(email, { email: email, name: name, className: String(row[2] || ''), number: String(row[3] || ''), days: new Set() });
    }
  });
  logRows.forEach(function (row) {
    if (row[2] !== 'login_bonus') return;
    const student = students.get(gcFeedbackEmail_(row[0]));
    if (!student) return;
    const date = gcAdminDateKey_(row[3]);
    if (date >= start && date <= today && /^\d{4}-\d{2}-\d{2}$/.test(date)) student.days.add(date);
  });
  const collator = new Intl.Collator('ja', { numeric: true });
  const ranks = Array.from(students.values()).filter(function (student) { return student.days.size > 0; }).map(function (student) {
    return { email: student.email, name: student.name, className: student.className, number: student.number,
      days: student.days.size, last: Array.from(student.days).sort().pop() };
  }).sort(function (a, b) {
    return b.days - a.days || b.last.localeCompare(a.last) || collator.compare(a.className, b.className) ||
      collator.compare(a.number, b.number) || collator.compare(a.name, b.name) || a.email.localeCompare(b.email);
  });
  return { start: start, end: today, ranked: ranks.slice(0, GC_FEEDBACK_LIMIT) };
}

function gcFeedbackRanking_(settings, refresh) {
  const today = gcToday_(), key = 'gc-feedback-rank:' + today, cache = CacheService.getScriptCache();
  const cached = cache.get(key);
  if (!refresh && cached) return JSON.parse(cached);
  const lock = LockService.getUserLock();
  if (!lock.tryLock(4000)) {
    const recent = cache.get(key);
    if (recent) return JSON.parse(recent);
    gcError_('BUSY', '利用頻度を集計中です。時間をおいて開き直してください');
  }
  try {
    const shared = cache.get(key);
    if (!refresh && shared) return JSON.parse(shared);
    const sheet = gcSheet_('PointLog'), count = sheet.getLastRow() - 1;
    const logs = count > 0 ? sheet.getRange(2, 2, count, 4).getValues() : [];
    const result = gcFeedbackRank_(today, gcAdminRows_('Users'), gcAdminEmails_(settings), logs);
    cache.put(key, JSON.stringify(result), 300);
    return result;
  } finally { lock.releaseLock(); }
}

function gcFeedbackEligibility_(token) {
  const identity = gcSession_(token, false);
  return { eligible: !identity.admin && gcFeedbackRanking_(identity.settings, false).ranked.some(function (row) {
    return row.email === identity.email;
  }) };
}

function gcSendFeedback_(token, payload, requestId) {
  const identity = gcSession_(token, false), id = gcRequestId_(requestId);
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (!message || message.length > 1000) gcError_('BAD_REQUEST', '意見は1〜1000文字で入力してください');
  const eligible = !identity.admin && gcFeedbackRanking_(identity.settings, false).ranked.some(function (row) { return row.email === identity.email; });
  return gcWithLock_(function () {
    const book = gcBook_();
    let sheet = book.getSheetByName(GC_FEEDBACK_SHEET);
    const previous = sheet && sheet.getDataRange().getValues().slice(1).find(function (row) { return row[0] === id && row[1] === identity.email; });
    if (previous) return { sent: true };
    if (!eligible) gcError_('FORBIDDEN', '現在は意見を送信できません');
    if (!sheet) sheet = book.insertSheet(GC_FEEDBACK_SHEET);
    if (!sheet.getLastRow()) { sheet.appendRow(GC_FEEDBACK_COLUMNS); sheet.setFrozenRows(1); }
    sheet.appendRow([id, identity.email, gcLearnSafeCell_(message), new Date().toISOString()]);
    return { sent: true };
  });
}

function gcAdminFeedback_(token) {
  const identity = gcSession_(token, true);
  const report = gcFeedbackRanking_(identity.settings, true);
  const sheet = gcBook_().getSheetByName(GC_FEEDBACK_SHEET);
  const roster = new Map(gcAdminRows_('Users').map(function (row) { return [gcFeedbackEmail_(row[0]), row]; }));
  const messages = sheet ? sheet.getDataRange().getValues().slice(1).reverse().map(function (row) {
    return { id: String(row[0]), name: gcFeedbackName_(roster.get(row[1])) || '名簿にないアカウント', message: String(row[2]), receivedAt: new Date(row[3]).toISOString() };
  }) : [];
  return { start: report.start, end: report.end, messages: messages, ranked: report.ranked.map(function (row) {
    return { name: row.name, className: row.className, number: row.number, days: row.days };
  }) };
}
