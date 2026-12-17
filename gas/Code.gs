// Gカード。学校アカウント所有のスプレッドシートに紐づけて使う。
// 秘密の値と名簿は、このソースではなくスクリプトプロパティとシートに保存する。
const GC_TZ = 'Asia/Tokyo';
const GC_COLLECTION_REWARDS = [[10, 100], [20, 150], [30, 200], [40, 250]];
const GC_EVENT_CARD_IDS = ['G023','C018','P019'];
const GC_HEADERS = {
  PeriodAccess: ['dateKey', 'email', 'periodKey', 'firstAccessAt'],
  Users: ['email', 'role', 'class', 'number', 'name', 'nickname', 'gPoint', 'runCount', 'totalEarned', 'loginStreak', 'lastLoginDate', 'pityCounter', 'lastDeckJson', 'welcomeGiven', 'createdAt', 'updatedAt', 'trainingPolicyJson', 'collectionJson'],
  OwnedCards: ['ownedId', 'email', 'cardId', 'trainLevel', 'source', 'acquiredAt', 'soldAt', 'trainingSpent'],
  Cards: ['cardId', 'name', 'type', 'rarity', 'text', 'effects', 'trainingMultiplier', 'image', 'shopPrice', 'inPack', 'active', 'sortOrder', 'flavor', 'trainingBonus'],
  Packs: ['packId', 'name', 'price', 'cardsPerPack', 'rarityRatesJson', 'cardPoolJson', 'pityCount', 'startAt', 'endAt', 'active', 'imageKey'],
  Decks: ['deckId', 'name', 'cardIdsJson', 'maxLife', 'rockTrainLevel'],
  Tests: ['testId', 'title', 'description', 'sectionsJson', 'settingsJson', 'published', 'createdAt', 'updatedAt'],
  Questions: ['testId', 'questionId', 'sectionId', 'order', 'qType', 'text', 'imageFileId', 'optionsJson', 'answerKeyJson', 'points', 'required', 'shuffleOptions', 'feedbackCorrect', 'feedbackWrong'],
  TestResponses: ['responseId', 'testId', 'email', 'attemptNo', 'answersJson', 'autoScore', 'manualScore', 'totalScore', 'maxScore', 'gAwarded', 'gradingStatus', 'submittedAt'],
  TestBest: ['email', 'testId', 'bestScore', 'bestG', 'perfectAwarded', 'attempts'],
  Reflections: ['reflectionId', 'title', 'prompt', 'targetClassesJson', 'startAt', 'endAt', 'gPoint', 'active'],
  ReflectionResponses: ['id', 'reflectionId', 'email', 'text', 'gAwarded', 'submittedAt'],
  PointLog: ['logId', 'email', 'delta', 'reason', 'refId', 'balanceAfter', 'createdAt'],
  Missions: ['missionId', 'period', 'condition', 'targetCount', 'reward', 'label', 'active', 'sortOrder'],
  MissionProgress: ['email', 'missionId', 'periodKey', 'progress', 'completedAt'],
  BattleLog: ['battleId', 'email', 'mode', 'deckMode', 'cpuLevel', 'result', 'opponentNickname', 'gAwarded', 'createdAt'],
  OnlineMatches: ['battleId', 'deckMode', 'emailA', 'uidA', 'emailB', 'uidB', 'resultA', 'hashA', 'resultB', 'hashB', 'createdAt', 'status', 'finishedAt', 'deckAJson', 'deckBJson', 'finishReason'],
  DailyCounters: ['email', 'dateKey', 'cpuRewards', 'onlineRewards', 'firstWinGiven', 'packsBought'],
  AdminAdjustments: ['requestId', 'adminEmail', 'targetEmail', 'delta', 'reason', 'balanceAfter', 'createdAt'],
  AdminActions: ['requestId', 'adminEmail', 'targetEmail', 'action', 'before', 'after', 'createdAt'],
  Settings: ['key', 'value', 'description'],
  EventProgress: ['eventId', 'email', 'knowledgeDone', 'reflectionDone', 'cpuWins', 'onlineWins', 'frameAwarded', 'updatedAt', 'cpuBattleIds', 'onlineBattleIds', 'secondKnowledgePassedId'],
  PlayerFrames: ['email', 'frameId', 'acquiredAt', 'equippedOwnedId', 'noticeSeen'],
};

const GC_CARDS = [
  ["G001", "パンチ", "rock", "N", "20ダメージ", "[{\"type\":\"damage\",\"amount\":20}]", 1, "G001-front.webp", 50, true, true, 1, "", 0],
  ["G002", "キック", "rock", "N", "20ダメージ", "[{\"type\":\"damage\",\"amount\":20}]", 1, "G002-front.webp", 50, true, true, 2, "", 0],
  ["G018", "人力発電", "rock", "N", "15ダメージ＋10回復", "[{\"type\":\"damage\",\"amount\":15},{\"type\":\"heal\",\"amount\":10}]", 1, "G018-front.webp", 50, true, true, 3, "", 0],
  ["G019", "歯車", "rock", "N", "10ダメージ＋次のラウンドの自分のダメージ＋10", "[{\"type\":\"damage\",\"amount\":10},{\"type\":\"nextRoundModifier\",\"target\":\"self\",\"add\":10}]", 1, "G019-front.webp", 50, true, true, 4, "", 0],
  ["G006", "正拳突き", "rock", "R", "30ダメージ", "[{\"type\":\"damage\",\"amount\":30}]", 1, "G006-front.webp", 150, true, true, 5, "", 0],
  ["G007", "連続パンチ", "rock", "R", "10ダメージ×3回", "[{\"type\":\"damage\",\"amount\":10,\"hits\":3}]", 1, "G007-front.webp", 150, true, true, 6, "", 0],
  ["G020", "てこの原理", "rock", "R", "15ダメージ。自分のライフが少なければ2倍", "[{\"type\":\"damage\",\"amount\":15,\"condition\":\"selfLifeLower\",\"multiplierIfCondition\":2}]", 1, "G020-front.webp", 150, true, true, 7, "", 0],
  ["G017", "受け身", "rock", "R", "15ダメージ＋次の被ダメージを10減らす", "[{\"type\":\"damage\",\"amount\":15},{\"type\":\"shield\",\"mode\":\"reduce\",\"amount\":10}]", 1, "G017-front.webp", 150, true, true, 8, "", 0],
  ["G021", "電動アシスト", "rock", "R", "15ダメージ。筋トレ効果2倍", "[{\"type\":\"damage\",\"amount\":15}]", 2, "G021-front.webp", 150, true, true, 9, "", 0],
  ["G009", "ぶち切れパンチ", "rock", "SR", "40ダメージ", "[{\"type\":\"damage\",\"amount\":40}]", 1, "G009-front.webp", 400, true, true, 10, "", 0],
  ["G010", "捨て身タックル", "rock", "SR", "60ダメージ。自分も25ダメージ", "[{\"type\":\"damage\",\"amount\":60},{\"type\":\"selfDamage\",\"amount\":25}]", 1, "G010-front.webp", 400, true, true, 11, "", 0],
  ["G012", "ベアハッグ", "rock", "SR", "25ダメージ＋相手の残りカード1枚を効果なしにする", "[{\"type\":\"damage\",\"amount\":25},{\"type\":\"nullifyOpponentCard\",\"count\":1}]", 1, "G012-front.webp", 400, true, true, 12, "", 0],
  ["G022", "パワードスーツ", "rock", "SSR", "30ダメージ。筋トレ値を＋20して計算", "[{\"type\":\"damage\",\"amount\":30}]", 1, "G022-front.webp", "", true, true, 13, "", 20],
  ["G015", "ジャイアントスイング", "rock", "SSR", "30ダメージ＋相手は残りカードをランダムに出す", "[{\"type\":\"damage\",\"amount\":30},{\"type\":\"blindOpponent\"}]", 1, "G015-front.webp", "", true, true, 14, "", 0],
  ["C002", "のこぎり", "scissors", "N", "30ダメージ", "[{\"type\":\"damage\",\"amount\":30}]", 0, "C002-front.webp", 50, true, true, 15, "", 0],
  ["C003", "げんのう", "scissors", "N", "25ダメージ", "[{\"type\":\"damage\",\"amount\":25}]", 0, "C003-front.webp", 50, true, true, 16, "", 0],
  ["C016", "くぎ", "scissors", "N", "15ダメージ。デッキにげんのうがあれば＋15", "[{\"type\":\"damage\",\"amount\":15,\"comboBonus\":{\"requiresCardInDeck\":\"C003\",\"add\":15}}]", 0, "C016-front.webp", 50, true, true, 17, "", 0],
  ["C004", "手裏剣", "scissors", "N", "15ダメージ×2回", "[{\"type\":\"damage\",\"amount\":15,\"hits\":2}]", 0, "C004-front.webp", 50, true, true, 18, "", 0],
  ["C008", "火縄銃", "scissors", "R", "50ダメージ", "[{\"type\":\"damage\",\"amount\":50}]", 0, "C008-front.webp", 150, true, true, 19, "", 0],
  ["C006", "刀", "scissors", "R", "40ダメージ", "[{\"type\":\"damage\",\"amount\":40}]", 0, "C006-front.webp", 150, true, true, 20, "", 0],
  ["C007", "毒矢", "scissors", "R", "10ダメージ＋毎ラウンド終了時に毒10ダメージ", "[{\"type\":\"damage\",\"amount\":10},{\"type\":\"poison\",\"amount\":10}]", 0, "C007-front.webp", 150, true, true, 21, "", 0],
  ["C017", "ドローン", "scissors", "R", "20ダメージ＋相手の残りカード1枚を見る", "[{\"type\":\"damage\",\"amount\":20},{\"type\":\"revealOpponent\",\"count\":1}]", 0, "C017-front.webp", 150, true, true, 22, "", 0],
  ["C010", "電動ドリル", "scissors", "SR", "40ダメージ。シールド貫通", "[{\"type\":\"damage\",\"amount\":40,\"pierce\":true}]", 0, "C010-front.webp", 400, true, true, 23, "", 0],
  ["C011", "チェーンソー", "scissors", "SR", "55ダメージ", "[{\"type\":\"damage\",\"amount\":55}]", 0, "C011-front.webp", 400, true, true, 24, "", 0],
  ["C013", "投石器", "scissors", "SR", "次のラウンド終了時に60ダメージ", "[{\"type\":\"delayedDamage\",\"amount\":60,\"afterRounds\":1}]", 0, "C013-front.webp", "", true, true, 25, "", 0],
  ["C014", "レーザーカッター", "scissors", "SSR", "60ダメージ", "[{\"type\":\"damage\",\"amount\":60}]", 0, "C014-front.webp", "", true, true, 26, "", 0],
  ["C015", "ロボットアーム", "scissors", "SSR", "相手の残りカードの枚数×20ダメージ", "[{\"type\":\"damagePerOpponentRemaining\",\"per\":20}]", 0, "C015-front.webp", "", true, true, 27, "", 0],
  ["P001", "手品", "paper", "N", "相手の残りカード1枚をグーに変える", "[{\"type\":\"changeOpponentType\",\"to\":\"rock\",\"count\":1}]", 0, "P001-front.webp", 50, true, true, 28, "", 0],
  ["P002", "催眠術", "paper", "N", "相手の残りカード1枚をチョキに変える", "[{\"type\":\"changeOpponentType\",\"to\":\"scissors\",\"count\":1}]", 0, "P002-front.webp", 50, true, true, 29, "", 0],
  ["P017", "おりがみ", "paper", "N", "相手の残りカード1枚をパーに変える", "[{\"type\":\"changeOpponentType\",\"to\":\"paper\",\"count\":1}]", 0, "P017-front.webp", 50, true, true, 30, "", 0],
  ["P003", "救急箱", "paper", "N", "30回復", "[{\"type\":\"heal\",\"amount\":30}]", 0, "P003-front.webp", 50, true, true, 31, "", 0],
  ["P005", "バリア", "paper", "R", "次に受けるダメージを半分にする", "[{\"type\":\"shield\",\"mode\":\"half\"}]", 0, "P005-front.webp", 150, true, true, 32, "", 0],
  ["P007", "封印", "paper", "R", "相手の残りカード1枚を効果なしにする", "[{\"type\":\"nullifyOpponentCard\",\"count\":1}]", 0, "P007-front.webp", 150, true, true, 33, "", 0],
  ["P004", "変身", "paper", "R", "自分の残りカード1枚を好きな種類に変える", "[{\"type\":\"changeOwnType\",\"count\":1}]", 0, "P004-front.webp", 150, true, true, 34, "", 0],
  ["P008", "吸収", "paper", "R", "20ダメージを与え、与えた分だけ回復", "[{\"type\":\"drain\",\"amount\":20}]", 0, "P008-front.webp", 150, true, true, 35, "", 0],
  ["P010", "鏡", "paper", "SR", "次に受けるダメージを相手に返す", "[{\"type\":\"shield\",\"mode\":\"reflect\"}]", 0, "P010-front.webp", "", true, true, 36, "", 0],
  ["P009", "入れ替え", "paper", "SR", "自分と相手の残りカードを1枚ずつ交換", "[{\"type\":\"swapCards\"}]", 0, "P009-front.webp", 400, true, true, 37, "", 0],
  ["P018", "暗号化", "paper", "SR", "残りカードの種類を隠し、1枚をこっそり変えられる", "[{\"type\":\"encrypt\",\"secretTypeChange\":1}]", 0, "P018-front.webp", "", true, true, 38, "", 0],
  ["P015", "ハッキング", "paper", "SSR", "相手の残りカードをすべてパーに変える", "[{\"type\":\"changeAllOpponentType\",\"to\":\"paper\"}]", 0, "P015-front.webp", "", true, true, 39, "", 0],
  ["P014", "プログラミング", "paper", "SSR", "相手の次のカードを指定する", "[{\"type\":\"forceOpponentNext\"}]", 0, "P014-front.webp", "", true, true, 40, "", 0],
  ["G023","サンタアッパー","rock","SSR","30ダメージ＋10回復","[{\"type\":\"damage\",\"amount\":30},{\"type\":\"heal\",\"amount\":10}]",1,"G023-front.webp","",false,false,41,"",0],
  ["C018","スノーブレード","scissors","SR","40ダメージ＋相手の残りカード1枚を効果なしにする","[{\"type\":\"damage\",\"amount\":40},{\"type\":\"nullifyOpponentCard\",\"count\":1}]",0,"C018-front.webp","",false,false,42,"",0],
  ["P019","聖夜のプレゼント","paper","SR","HP35回復＋次に受けるダメージを10減らす","[{\"type\":\"heal\",\"amount\":35},{\"type\":\"shield\",\"mode\":\"reduce\",\"amount\":10}]",0,"P019-front.webp","",false,false,43,"",0],
];
const GC_INITIAL_CARDS = ['G001', 'G002', 'C008', 'P001'];
const GC_TRAINING_POLICY_VERSION = '2026-11-10-v1';
const GC_TRAINING_POLICY_BONUS = 100;
const GC_TRAINING_CAPS = { G007: 6, G020: 10, G021: 15 };
function gcTrainingCap_(cardId) { return GC_TRAINING_CAPS[cardId] || 20; }
const GC_ECONOMY_SETTINGS = [
  ['loginBonus', '10', '1日1回のログインボーナス'],
  ['loginStreakBonus', '100', '週4日ログイン達成時のボーナス'],
  ['economyEnabled', '0', '生徒にGポイント機能を公開（0=停止、1=公開）'],
  ['learningEnabled', '0', '生徒にテストと振り返り連携を公開（0=停止、1=公開）'],
  ['muscleCostBase', '20', '筋トレの基本価格'], ['muscleCostStep', '2', '筋トレ値ごとの価格上昇'],
  ['runCostBase', '60', '走り込みの基本価格'], ['runCostStep', '6', '走り込み回数ごとの価格上昇'],
  ['lifePerRun', '5', '走り込み1回の最大ライフ増加'], ['maxLifeCap', '', '最大ライフの上限。空欄なら無制限'],
  ['cpuRewardLv1', '5', 'CPU Lv1勝利報酬'], ['cpuRewardLv2', '10', 'CPU Lv2勝利報酬'],
  ['cpuRewardLv3', '20', 'CPU Lv3勝利報酬'], ['cpuRewardDailyCap', '3', 'CPU対戦報酬の1日上限'],
  ['onlineEnabled', '0', 'オンライン対戦を受付（0=停止、1=公開）'], ['rankingEnabled', '1', 'ランキングを表示'],
  ['onlineRewardWin', '10', 'オンライン勝利報酬'], ['onlineRewardDraw', '5', 'オンライン引き分け報酬'], ['onlineRewardLoss', '3', 'オンライン敗北報酬'],
  ['onlineRewardDailyCap', '3', 'オンライン対戦報酬の1日上限'],
  ['firstWinBonus', '20', '本日の初勝利報酬'], ['packDailyLimit', '10', 'パックの1日購入上限'],
  ['sellN', '10', 'N売却価格'], ['sellR', '30', 'R売却価格'], ['sellSR', '100', 'SR売却価格'], ['sellSSR', '300', 'SSR売却価格'],
  ['perfectBonus', '50', 'テストで初めて満点を取ったときのボーナス'],
  ['defaultReflectionPoint', '20', '振り返りのお題の標準Gポイント'],
];
const GC_STARTER_PACK = ['starter', 'スタートパック', 200, 3, '{"N":70,"R":30}', '["G001","G002","C008","P001","P003"]', 0, '', '', true, 'starter'];
const GC_FIRST_WAVE_PACK = ['first-wave', '第1弾パック', 200, 3, '{"N":68.5,"R":30,"SSR":1.5}', '["G001","G002","C008","P001","P003","G006","C002","P002","P017","C014"]', 0, '', '', true, 'first-wave'];
const GC_ALL_CARD_IDS = GC_CARDS.filter(function (card) { return GC_EVENT_CARD_IDS.indexOf(card[0]) < 0; }).map(function (card) { return card[0]; });
const GC_ALL_CARDS_PACK = ['all-cards', '全カードパック', 200, 3, '{"N":60,"R":30,"SR":8.5,"SSR":1.5}', JSON.stringify(GC_ALL_CARD_IDS), 10, '', '', true, 'all-cards'];
const GC_PACK_IMAGE_KEYS = ['starter', 'first-wave', 'all-cards', 'limited', 'rare', 'ssr-guaranteed', 'christmas'];
const GC_STARTER_DECKS = [
  ['sample', 'サンプルカードセット', JSON.stringify(GC_ALL_CARD_IDS), 100, 0],
  ['cpu-1', 'CPU Lv1の候補', JSON.stringify(GC_ALL_CARD_IDS), 100, 0],
  ['cpu-2', 'CPU Lv2の候補', JSON.stringify(GC_ALL_CARD_IDS), 110, 5],
  ['cpu-3', 'CPU Lv3の候補', JSON.stringify(GC_ALL_CARD_IDS), 130, 10],
];
const GC_STARTER_MISSIONS = [
  ['daily-test', 'daily', 'submit_test', 1, 30, 'テストを1回受ける', true, 1],
  ['daily-win', 'daily', 'win_cpu', 1, 20, 'CPU対戦で1回勝つ', true, 2],
  ['daily-train', 'daily', 'train', 1, 10, 'トレーニングを1回する', true, 3],
  ['weekly-test', 'weekly', 'submit_test', 3, 100, '今週テストを3回受ける', true, 4],
  ['weekly-reflection', 'weekly', 'submit_reflection', 2, 100, '今週振り返りを2回提出する', true, 5],
];

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error('Gカード用スプレッドシートから Apps Script を開いてください');
  const properties = PropertiesService.getScriptProperties();
  properties.setProperty('SPREADSHEET_ID', book.getId());
  Object.keys(GC_HEADERS).forEach(function (name) {
    let sheet = book.getSheetByName(name);
    if (!sheet) sheet = book.insertSheet(name);
    const headers = GC_HEADERS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
      if (name === 'OnlineMatches' && actual.slice(0, 13).join('|') === headers.slice(0, 13).join('|') && actual.slice(13).every(function (value) { return value === ''; })) {
        sheet.getRange(1, 14, 1, 3).setValues([headers.slice(13)]);
        for (let i = 13; i < headers.length; i++) actual[i] = headers[i];
      }
      if (name === 'Users') {
        for (let i = 16; i < headers.length; i++) {
          if (actual[i] === '' && actual.slice(0, i).join('|') === headers.slice(0, i).join('|')) {
            sheet.getRange(1, i + 1).setValue(headers[i]);
            actual[i] = headers[i];
          }
        }
      }
      if (name === 'OwnedCards' && actual.slice(0, -1).join('|') === headers.slice(0, -1).join('|') && actual[headers.length - 1] === '') {
        sheet.getRange(1, headers.length).setValue('trainingSpent');
        actual[headers.length - 1] = 'trainingSpent';
      }
      if (name === 'Cards' && actual.slice(0, -1).join('|') === headers.slice(0, -1).join('|') && actual[headers.length - 1] === '') {
        sheet.getRange(1, headers.length).setValue('trainingBonus');
        actual[headers.length - 1] = 'trainingBonus';
      }
      if (name === 'Packs' && actual.slice(0, -1).join('|') === headers.slice(0, -1).join('|') && actual[headers.length - 1] === '') {
        sheet.getRange(1, headers.length).setValue('imageKey');
        actual[headers.length - 1] = 'imageKey';
      }
      if (actual.join('|') !== headers.join('|')) throw new Error(name + ' シートの見出しが異なります');
    }
  });
  const cards = gcSheet_('Cards');
  if (cards.getLastRow() === 1) cards.getRange(2, 1, GC_CARDS.length, GC_HEADERS.Cards.length).setValues(GC_CARDS);
  // 既存の学校用シートでは、先生が変更した価格を上書きしない。
  if (cards.getLastRow() > 1) {
    const values = cards.getRange(2, 1, cards.getLastRow() - 1, GC_HEADERS.Cards.length).getValues();
    values.forEach(function (row, index) {
      const seed = GC_CARDS.find(function (card) { return card[0] === row[0]; });
      if (seed && row[8] === '') cards.getRange(index + 2, 9).setValue(seed[8]);
      if (row[3] === 'UR') cards.getRange(index + 2, 4).setValue('SSR');
    });
    const existingIds = values.map(function (row) { return row[0]; });
    const missingCards = GC_CARDS.filter(function (row) { return existingIds.indexOf(row[0]) < 0; });
    if (missingCards.length) cards.getRange(cards.getLastRow() + 1, 1, missingCards.length, GC_HEADERS.Cards.length).setValues(missingCards);
  }
  const settings = gcSheet_('Settings');
  if (settings.getLastRow() === 1) {
    settings.getRange(2, 1, 7, 3).setValues([
      ['schoolDomain', '', '学校メールの@より後。例: school.example.jp'],
      ['adminEmails', '', '管理者の学校メール。複数ならカンマ区切り'],
      ['sessionDays', '7', 'セッション有効日数'],
      ['welcomeBonus', '100', '初回設定時のGポイント'],
      ['loginBonus', '10', '1日1回のGポイント'],
      ['loginStreakBonus', '100', '週4日ログイン達成時の追加Gポイント'],
      ['initialLife', '100', '初期ライフ'],
    ]);
  }
  // 以前の設定手順で使った一時行を先に処理する。学校の値を公開ソースに残さない。
  const pending = settings.getRange(9, 1, 1, 2).getValues()[0];
  if (pending[0] === 'googleClientIdSetup') {
    const clientId = String(pending[1] || '').trim();
    if (!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('Settings!B9 のGoogleクライアントIDを確認してください');
    properties.setProperty('GOOGLE_CLIENT_ID', clientId);
    settings.getRange(9, 1, 1, 3).clearContent();
  }
  const existingSettings = settings.getDataRange().getValues().map(function (row) { return String(row[0]); });
  const missingSettings = GC_ECONOMY_SETTINGS.filter(function (row) { return existingSettings.indexOf(row[0]) < 0; });
  const oldSell = settings.getDataRange().getValues().find(function (row) { return row[0] === 'sellUR'; });
  if (oldSell) missingSettings.forEach(function (row) { if (row[0] === 'sellSSR') row[1] = String(oldSell[1] || '300'); });
  if (missingSettings.length) settings.getRange(settings.getLastRow() + 1, 1, missingSettings.length, 3).setValues(missingSettings);
  const packs = gcSheet_('Packs');
  if (packs.getLastRow() === 1) packs.appendRow(GC_STARTER_PACK);
  const packRows = packs.getDataRange().getValues();
  const packIds = packRows.map(function (row) { return row[0]; });
  packRows.forEach(function (row, index) {
    if (index > 0 && row[0] && String(row[4]).indexOf('"UR"') >= 0) packs.getRange(index + 1, 5).setValue(JSON.stringify(gcRarityRates_(row[4])));
  });
  if (packIds.indexOf(GC_FIRST_WAVE_PACK[0]) < 0) packs.appendRow(GC_FIRST_WAVE_PACK);
  if (packIds.indexOf(GC_ALL_CARDS_PACK[0]) < 0) packs.appendRow(GC_ALL_CARDS_PACK);
  const decks = gcSheet_('Decks');
  if (decks.getLastRow() === 1) decks.getRange(2, 1, GC_STARTER_DECKS.length, GC_HEADERS.Decks.length).setValues(GC_STARTER_DECKS);
  else {
    const rows = decks.getDataRange().getValues();
    rows.forEach(function (row, index) {
      const seed = GC_STARTER_DECKS.find(function (item) { return item[0] === row[0]; });
      if (!seed || index === 0) return;
      const current = JSON.parse(row[2] || '[]');
      const added = JSON.parse(seed[2]).filter(function (id) { return current.indexOf(id) < 0; });
      if (added.length) decks.getRange(index + 1, 3).setValue(JSON.stringify(current.concat(added)));
    });
  }
  const missions = gcSheet_('Missions');
  if (missions.getLastRow() === 1) missions.getRange(2, 1, GC_STARTER_MISSIONS.length, GC_HEADERS.Missions.length).setValues(GC_STARTER_MISSIONS);
  else {
    const missionRows = missions.getDataRange().getValues();
    missionRows.forEach(function (row, index) {
      if (index > 0 && row[0] === 'daily-win' && row[2] === 'win_battle' && row[5] === 'CPU対戦で1回勝つ') {
        missions.getRange(index + 1, 3).setValue('win_cpu');
      }
      if (index > 0 && row[2] === 'play_online' && row[5] === 'オンライン対戦で勝つ') {
        missions.getRange(index + 1, 3).setValue('win_online');
      }
    });
  }
  if (!properties.getProperty('SESSION_SECRET')) {
    properties.setProperty('SESSION_SECRET', [Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid()].join('-'));
  }
  if (!properties.getProperty('REFLECTION_REWARD_START_AT')) properties.setProperty('REFLECTION_REWARD_START_AT', new Date().toISOString());
  ['Cards', 'Packs', 'Decks', 'Missions'].forEach(gcClearMasterCache_);
  return 'Gカードの設定が完了しました。Settings の schoolDomain と adminEmails、スクリプトプロパティの GOOGLE_CLIENT_ID を確認してください。';
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Bridge')
    .setTitle('Gカード API')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// HTML Service 内の google.script.run から呼ぶ。認証と権限検査は gcDispatch_ が行う。
function bridgeRequest(request) {
  GC_CHRISTMAS_REQUEST_CACHE = undefined;
  try { return { ok: true, data: gcDispatch_(request) }; }
  catch (error) { return { ok: false, error: { code: error.code || 'SERVER_ERROR', message: error.publicMessage || '処理できませんでした。先生に伝えてください' } }; }
}

function doPost(event) {
  gcBeginRequest_();
  let response;
  try {
    if (!event || !event.postData || !event.postData.contents) gcError_('BAD_REQUEST', 'リクエストがありません');
    const request = JSON.parse(event.postData.contents);
    response = { ok: true, data: gcDispatch_(request) };
  } catch (error) {
    response = { ok: false, error: { code: error.code || 'SERVER_ERROR', message: error.publicMessage || '処理できませんでした。先生に伝えてください' } };
  }
  return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(ContentService.MimeType.JSON);
}

function gcDispatch_(request) {
  if (!request || typeof request.action !== 'string') gcError_('BAD_REQUEST', '操作が指定されていません');
  gcSchoolGuard_(request);
  switch (request.action) {
    case 'getSchoolAccess': return gcSchoolAccess_();
    case 'adminSetSchoolAccess': return gcAdminSetSchoolAccess_(request.session, request.payload || {});
    case 'login': return gcLogin_(request.payload || {});
    case 'bootstrap': return gcBootstrap_(request.session);
    case 'recordPeriodAccess': return { periodAccess: gcRecordPeriodAccess_(gcSession_(request.session, false, true)) };
    case 'ackTrainingPolicy': return gcAckTrainingPolicy_(request.session, request.payload || {});
    case 'getPlayLimit': return gcGetPlayLimit_(request.session);
    case 'adminImportRoster': return gcImportRoster_(request.session, request.payload || {});
    case 'buyCard': return gcBuyCard_(request.session, request.payload || {}, request.requestId);
    case 'sellCard': return gcSellCard_(request.session, request.payload || {}, request.requestId);
    case 'openPack': return gcOpenPack_(request.session, request.payload || {}, request.requestId);
    case 'fuseCard': return gcFuseCard_(request.session, request.payload || {}, request.requestId);
    case 'getEventStorageStatus': return gcEventStorageStatus_();
    case 'train': return gcTrain_(request.session, request.payload || {}, request.requestId);
    case 'saveDeck': return gcSaveDeck_(request.session, request.payload || {});
    case 'saveDeckPreset': return gcSaveDeckPreset_(request.session, request.payload || {});
    case 'claimCollectionRewards': return gcClaimCollectionRewards_(request.session, request.requestId);
    case 'reportBattle': return gcReportBattle_(request.session, request.payload || {});
    case 'getCpuRecent': return gcGetCpuRecent_(request.session);
    case 'getBattleMenu': return gcBattleMenu_(request.session);
    case 'onlineJoin': return gcOnlineJoin_(request.session, request.payload || {});
    case 'createGuestInvite': return gcCreateGuestInvite_(request.session, request.payload || {});
    case 'verifyGuestInvite': return gcVerifyGuestInvite_(request.payload || {});
    case 'adminGetChristmas': return gcAdminChristmas_(request.session);
    case 'adminChristmasProgress': return gcAdminChristmasProgress_(request.session);
    case 'feedbackEligibility': return gcFeedbackEligibility_(request.session);
    case 'sendFeedback': return gcSendFeedback_(request.session, request.payload || {}, request.requestId);
    case 'adminFeedback': return gcAdminFeedback_(request.session);
    case 'adminSaveChristmas': return gcAdminSaveChristmas_(request.session, request.payload || {});
    case 'getChristmas': return gcGetChristmas_(request.session, false);
    case 'previewChristmas': return gcGetChristmas_(request.session, true);
    case 'getPublicChristmas': return { event: gcChristmasView_('', false) };
    case 'getPublicTower': return { published: gcTowerPublished_() };
    case 'getTower': return gcTowerGet_(request.session, false);
    case 'previewTower': return gcTowerGet_(request.session, true);
    case 'adminSetTower': return gcAdminTower_(request.session, request.payload || {});
    case 'changeTower': return gcTowerChange_(request.session, request.payload || {}, request.requestId);
    case 'equipFrame': return gcEquipFrame_(request.session, request.payload || {});
    case 'ackFrame': return gcAckFrame_(request.session, request.payload || {});
    case 'onlineDeck': return gcOnlineDeck_(request.session, request.payload || {});
    case 'onlineSettle': return gcOnlineSettle_(request.session, request.payload || {});
    case 'onlineReport': return gcOnlineReport_(request.session, request.payload || {});
    case 'onlineResult': return gcOnlineResult_(request.session, request.payload || {});
    case 'getRanking': return gcGetRanking_(request.session);
    case 'adminSaveSettings': return gcAdminSaveSettings_(request.session, request.payload || {});
    case 'adminSaveCard': return gcAdminSaveCard_(request.session, request.payload || {});
    case 'adminSavePack': return gcAdminSavePack_(request.session, request.payload || {});
    case 'adminSaveMission': return gcAdminSaveMission_(request.session, request.payload || {});
    case 'adminGetEconomy': return gcAdminGetEconomy_(request.session);
    case 'adminSaveDeck': return gcAdminSaveDeck_(request.session, request.payload || {});
    case 'getBattleConfig': return gcBattleConfig_(request.session);
    case 'getPublicBattleConfig': return gcPublicBattleConfig_();
    case 'getPublicShopConfig': return gcPublicShopConfig_();
    case 'listTests': return gcListTests_(request.session);
    case 'getTest': return gcGetTest_(request.session, request.payload || {});
    case 'listGuestTests': return gcListGuestTests_();
    case 'getGuestTest': return gcGuestTest_(request.payload || {}, false);
    case 'gradeGuestTest': return gcGuestTest_(request.payload || {}, true);
    case 'submitTest': return gcSubmitTest_(request.session, request.payload || {}, request.requestId);
    case 'getTestResult': return gcGetTestResult_(request.session, request.payload || {});
    case 'listReflections': return gcListReflections_(request.session);
    case 'syncReflections': return gcSyncReflections_(request.session);
    case 'adminListTests': return gcAdminListTests_(request.session);
    case 'adminGetTest': return gcAdminGetTest_(request.session, request.payload || {});
    case 'adminSaveTest': return gcAdminSaveTest_(request.session, request.payload || {});
    case 'adminPublishTest': return gcAdminPublishTest_(request.session, request.payload || {});
    case 'adminSetTestArchived': return gcAdminSetTestArchived_(request.session, request.payload || {});
    case 'adminPreviewTest': return gcAdminPreviewTest_(request.session, request.payload || {});
    case 'adminDeleteTest': return gcAdminDeleteTest_(request.session, request.payload || {});
    case 'adminTestResponses': return gcAdminTestResponses_(request.session, request.payload || {});
    case 'adminDashboard': return gcAdminDashboard_(request.session);
    case 'adminListStudents': return gcAdminListStudents_(request.session);
    case 'adminSetRankingExcluded': return gcAdminSetRankingExcluded_(request.session, request.payload || {});
    case 'adminSetPlayLimited': return gcAdminSetPlayLimited_(request.session, request.payload || {});
    case 'adminStudentDetail': return gcAdminStudentDetail_(request.session, request.payload || {});
    case 'adminAdjustPoints': return gcAdminAdjustPoints_(request.session, request.payload || {}, request.requestId);
    case 'adminExportData': return gcAdminExportData_(request.session, request.payload || {});
    default: gcError_('NOT_IMPLEMENTED', 'この機能はまだ利用できません');
  }
}

// Global school-time authorization lives in Script Properties. Public checks do
// not read Sheets, acquire a lock or reveal roster data.
const GC_SCHOOL_BLOCKED_ACTIONS = ['buyCard','sellCard','openPack','fuseCard','train','saveDeck','saveDeckPreset','claimCollectionRewards','reportBattle','getCpuRecent','getBattleMenu','onlineJoin','onlineDeck','getRanking','getBattleConfig','getPublicBattleConfig','getPublicShopConfig','getChristmas','previewChristmas','getPublicChristmas','verifyGuestInvite','equipFrame','getTower','changeTower','sendFeedback'];
function gcSchoolWindow_(time) {
  const japan = new Date(time + 9 * 3600000), day = japan.getUTCDay();
  const minute = japan.getUTCHours() * 60 + japan.getUTCMinutes();
  return day >= 1 && day <= 5 && minute >= 480 && minute < 960;
}
function gcSchoolGrants_() {
  try { const data = JSON.parse(PropertiesService.getScriptProperties().getProperty('GC_SCHOOL_ACCESS') || '[]'); return Array.isArray(data) ? data : []; }
  catch (_) { return []; }
}
function gcSchoolAccess_() {
  const now = Date.now();
  const enabled = PropertiesService.getScriptProperties().getProperty('GC_SCHOOL_ACCESS_ENABLED') === '1';
  const end = gcSchoolGrants_().reduce(function (value, grant) { return Number(grant.start) <= now && Number(grant.end) > now ? Math.max(value, Number(grant.end)) : value; }, 0);
  // Older clients understand only overrideUntil. Keep those clients usable
  // while OFF until they reload; this is not a stored timed permission.
  return { enabled: enabled, serverNow: new Date(now).toISOString(), overrideUntil: !enabled ? new Date(now + 86400000).toISOString() : end ? new Date(end).toISOString() : null };
}
function gcSchoolGuard_(request) {
  if (GC_SCHOOL_BLOCKED_ACTIONS.indexOf(request.action) < 0 || !gcSchoolWindow_(Date.now())) return;
  const access = gcSchoolAccess_();
  if (!access.enabled || access.overrideUntil) return;
  if (request.session && gcSession_(request.session, false).admin) return;
  gcError_('SCHOOL_TIME_RESTRICTED', '利用時間外です。利用禁止時間：平日8:00〜16:00（日本時間）。ログイン・ログインボーナス・テスト・振り返り報酬は利用できます。');
}
function gcAdminSetSchoolAccess_(token, payload) {
  gcSession_(token, true);
  const toggle = Object.prototype.hasOwnProperty.call(payload, 'enabled');
  if (toggle ? typeof payload.enabled !== 'boolean' || Object.prototype.hasOwnProperty.call(payload, 'minutes') : [0,15,30,60].indexOf(payload.minutes) < 0) gcError_('BAD_REQUEST', '制限のON／OFF、または許可する時間を選んでください');
  // A separate short lock avoids unrelated event-recovery/Sheets work.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) gcError_('BUSY', '混み合っています。もう一度試してください');
  try {
    const now = Date.now();
    const properties = PropertiesService.getScriptProperties();
    const enabled = properties.getProperty('GC_SCHOOL_ACCESS_ENABLED') === '1';
    if (toggle && enabled === payload.enabled) return gcSchoolAccess_();
    if (!toggle && !enabled && payload.minutes) gcError_('BAD_REQUEST', '時間制限をONにしてから、一時許可を設定してください');
    const grants = gcSchoolGrants_().filter(function (grant) { return Number(grant.end) >= now - 7 * 86400000; });
    grants.forEach(function (grant) { if (Number(grant.end) > now) grant.end = now; });
    if (!toggle && payload.minutes) grants.push({ start: now, end: now + payload.minutes * 60000 });
    properties.setProperty('GC_SCHOOL_ACCESS', JSON.stringify(grants.slice(-100)));
    if (toggle) {
      properties.setProperty('GC_SCHOOL_ACCESS_ENABLED', payload.enabled ? '1' : '0');
      properties.setProperty('GC_SCHOOL_ACCESS_ENABLED_SINCE', String(now));
    }
    return gcSchoolAccess_();
  } finally { lock.releaseLock(); }
}

// Find a school-policy closure during this match. Such a closure must not turn
// into a disconnect win. Normal, already-decided results still take priority.
function gcSchoolMatchClosed_(startedAt, now) {
  if (!Number.isFinite(startedAt) || now < startedAt) return false;
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('GC_SCHOOL_ACCESS_ENABLED') !== '1') return false;
  const enabledSince = Number(properties.getProperty('GC_SCHOOL_ACCESS_ENABLED_SINCE') || 0);
  const grants = gcSchoolGrants_();
  const candidates = grants.map(function (grant) { return Number(grant.end); });
  candidates.push(enabledSince);
  const japanStart = new Date(startedAt + 9 * 3600000);
  const first = Date.UTC(japanStart.getUTCFullYear(), japanStart.getUTCMonth(), japanStart.getUTCDate(), -1);
  for (let time = first; time <= now && time <= first + 8 * 86400000; time += 86400000) candidates.push(time);
  return candidates.some(function (time) {
    return time >= enabledSince && time > startedAt && time <= now && gcSchoolWindow_(time) && !grants.some(function (grant) { return Number(grant.start) <= time && Number(grant.end) > time; });
  });
}

function gcError_(code, message) {
  const error = new Error(message);
  error.code = code;
  error.publicMessage = message;
  throw error;
}

let GC_REQUEST;
function gcBeginRequest_() {
  GC_REQUEST = { book: null, sheets: {}, settings: null, inLock: false };
  GC_CHRISTMAS_REQUEST_CACHE = undefined;
}
function gcRequest_() {
  if (!GC_REQUEST) gcBeginRequest_();
  return GC_REQUEST;
}
function gcBook_() {
  const request = gcRequest_();
  if (!request.book) request.book = SpreadsheetApp.openById(gcProperty_('SPREADSHEET_ID'));
  return request.book;
}
function gcSheet_(name) {
  const request = gcRequest_();
  const sheet = request.sheets[name] || gcBook_().getSheetByName(name);
  if (!sheet) gcError_('NOT_SETUP', '先生による初期設定が必要です');
  request.sheets[name] = sheet;
  return sheet;
}

function gcMasterRows_(name) {
  const key = 'gc-master:' + name;
  try {
    const cached = CacheService.getScriptCache().get(key);
    if (cached) return JSON.parse(cached);
  } catch (_) { /* キャッシュを読めない場合はシートから読む。 */ }
  const rows = gcSheet_(name).getDataRange().getValues().slice(1);
  try { CacheService.getScriptCache().put(key, JSON.stringify(rows), 60); }
  catch (_) { /* キャッシュ容量を超えても処理は続ける。 */ }
  return rows;
}

function gcClearMasterCache_(name) {
  try { CacheService.getScriptCache().remove('gc-master:' + name); }
  catch (_) { /* キャッシュが使えなくてもシートの更新は有効。 */ }
}

function gcSettings_() {
  const request = gcRequest_();
  if (!request.inLock && request.settings) return request.settings;
  const values = gcSheet_('Settings').getDataRange().getValues();
  const settings = {};
  values.slice(1).forEach(function (row) { if (row[0]) settings[String(row[0])] = String(row[1]).trim(); });
  if (!request.inLock) request.settings = settings;
  return settings;
}

function gcProperty_(key) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) gcError_('NOT_SETUP', '先生による初期設定が必要です');
  return value;
}

function gcAdminEmails_(settings) {
  return String(settings.adminEmails || '').split(',').map(function (email) { return email.trim().toLowerCase(); }).filter(Boolean);
}

function gcFindUser_(email) {
  const sheet = gcSheet_('Users');
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const emails = sheet.getRange(2, 1, last - 1, 1).getValues();
  const index = emails.findIndex(function (row) { return String(row[0]).trim().toLowerCase() === email; });
  if (index < 0) return null;
  const rowNumber = index + 2;
  return { sheet: sheet, rowNumber: rowNumber, values: sheet.getRange(rowNumber, 1, 1, GC_HEADERS.Users.length).getValues()[0] };
}

function gcUserObject_(record) {
  const user = {};
  GC_HEADERS.Users.forEach(function (key, index) { user[key] = record.values[index]; });
  return user;
}

function gcWriteUser_(record, user) {
  record.sheet.getRange(record.rowNumber, 1, 1, GC_HEADERS.Users.length).setValues([gcUserValues_(user)]);
}

function gcUserValues_(user) {
  return GC_HEADERS.Users.map(function (key) { return user[key] === undefined ? '' : user[key]; });
}

function gcValidateGoogle_(idToken, settings) {
  if (typeof idToken !== 'string' || idToken.length < 100 || idToken.length > 8192) gcError_('INVALID_LOGIN', 'Googleログインをやり直してください');
  const domain = String(settings.schoolDomain || '').replace(/^@/, '').toLowerCase();
  if (!domain) gcError_('NOT_SETUP', '学校ドメインの設定が必要です');
  const response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) gcError_('INVALID_LOGIN', 'Googleログインをやり直してください');
  const info = JSON.parse(response.getContentText());
  const clientId = gcProperty_('GOOGLE_CLIENT_ID');
  const email = String(info.email || '').toLowerCase();
  const validIssuer = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
  if (info.aud !== clientId || !validIssuer || Number(info.exp) * 1000 <= Date.now() ||
      info.email_verified !== 'true' && info.email_verified !== true ||
      String(info.hd || '').toLowerCase() !== domain || !email.endsWith('@' + domain)) {
    gcError_('INVALID_LOGIN', '学校のGoogleアカウントでログインしてください');
  }
  return email;
}

function gcSignSession_(email, role, settings) {
  const days = Math.max(1, Math.min(30, Number(settings.sessionDays) || 7));
  const data = { email: email, role: role, exp: Date.now() + days * 86400000 };
  const body = 'v1.' + Utilities.base64EncodeWebSafe(JSON.stringify(data), Utilities.Charset.UTF_8).replace(/=+$/, '');
  const signature = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, gcProperty_('SESSION_SECRET'))).replace(/=+$/, '');
  return body + '.' + signature;
}

function gcSession_(token, requireAdmin, accessRecordOnly) {
  if (typeof token !== 'string' || token.length > 8192) gcError_('LOGIN_REQUIRED', 'ログインしてください');
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') gcError_('LOGIN_REQUIRED', 'ログインしてください');
  const body = parts[0] + '.' + parts[1];
  const expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, gcProperty_('SESSION_SECRET'))).replace(/=+$/, '');
  if (!gcEqual_(parts[2], expected)) gcError_('LOGIN_REQUIRED', 'ログインしてください');
  let claims;
  try { claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString('UTF-8')); }
  catch (_) { gcError_('LOGIN_REQUIRED', 'ログインしてください'); }
  if (!claims || typeof claims.email !== 'string' || Number(claims.exp) <= Date.now()) gcError_('LOGIN_REQUIRED', 'ログインしてください');
  const settings = gcSettings_();
  const domain = String(settings.schoolDomain || '').replace(/^@/, '').toLowerCase();
  const email = claims.email.toLowerCase();
  if (!domain || !email.endsWith('@' + domain)) gcError_('LOGIN_REQUIRED', 'ログインしてください');
  const admin = gcAdminEmails_(settings).indexOf(email) >= 0;
  if (requireAdmin && !admin) gcError_('FORBIDDEN', '管理者のみ利用できます');
  const record = gcFindUser_(email);
  if (!record) gcError_('LOGIN_REQUIRED', 'ログインしてください');
  if (!admin && !String(record.values[4] || '').trim()) gcError_('NAME_REQUIRED', '名簿の氏名が未登録です。先生に伝えてください');
  // Access telemetry must not start or extend a student's personal play timer.
  // Only recordPeriodAccess opts out; every game/learning action keeps its check.
  const playLimit = admin || accessRecordOnly === true ? null : gcPlayLimit_(email, settings);
  if (playLimit && Date.now() >= Date.parse(playLimit.expiresAt)) gcError_('PLAY_TIME_EXPIRED', '本日の利用時間は終了しました。明日また利用できます。');
  return { email: email, admin: admin, record: record, settings: settings, playLimit: playLimit };
}

function gcEqual_(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function gcWithLock_(callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) gcError_('BUSY', '混み合っています。もう一度試してください');
  const request = gcRequest_();
  request.inLock = true;
  request.settings = null;
  GC_CHRISTMAS_REQUEST_CACHE = undefined;
  try { gcRecoverEventTransactions_(); const result = callback(); SpreadsheetApp.flush(); return result; }
  finally {
    request.inLock = false;
    request.settings = null;
    GC_CHRISTMAS_REQUEST_CACHE = undefined;
    lock.releaseLock();
  }
}

function gcLogin_(payload) {
  const settings = gcSettings_();
  const email = gcValidateGoogle_(payload.idToken, settings);
  const admin = gcAdminEmails_(settings).indexOf(email) >= 0;
  let record = gcFindUser_(email);
  if (!record && !admin) gcError_('NOT_IN_ROSTER', 'Googleで選択された ' + email + ' は名簿に登録されていません。先生に伝えてください');
  if (!record && admin) {
    record = gcWithLock_(function () {
      const existing = gcFindUser_(email);
      if (existing) return existing;
      const now = new Date().toISOString();
      gcSheet_('Users').appendRow([email, 'admin', '', '', '', '', 0, 0, 0, 0, '', 0, '', false, now, now, '', '']);
      return gcFindUser_(email);
    });
  }
  if (!admin && !String(record.values[4] || '').trim()) gcError_('NAME_REQUIRED', '名簿の氏名が未登録です。先生に伝えてください');
  return { session: gcSignSession_(email, admin ? 'admin' : 'student', settings), needsNickname: false, role: admin ? 'admin' : 'student', schoolAccess: gcSchoolAccess_(), playLimit: admin ? null : gcPlayLimit_(email, settings), periodAccess: gcRecordPeriodAccess_({ email: email, admin: admin }) };
}

function gcPointLog_(email, delta, reason, refId, balance) {
  gcSheet_('PointLog').appendRow([Utilities.getUuid(), email, delta, reason, refId, balance, new Date().toISOString()]);
}

function gcPointLogEntry_(email, reason, refId) {
  const sheet = gcSheet_('PointLog');
  if (sheet.getLastRow() < 2) return null;
  const rows = sheet.getRange(2, 2, sheet.getLastRow() - 1, 5).getValues();
  return rows.find(function (row) { return String(row[0]).toLowerCase() === email && row[2] === reason && gcDateKey_(row[3]) === refId; }) || null;
}

function gcEnsureWelcome_(identity, user) {
  if (user.welcomeGiven === true) return;
  const owned = gcSheet_('OwnedCards');
  const now = new Date().toISOString();
  const existing = gcOwned_(identity.email).map(function (card) { return card.cardId; });
  const rows = GC_INITIAL_CARDS.filter(function (cardId) { return existing.indexOf(cardId) < 0; }).map(function (cardId) { return [Utilities.getUuid(), identity.email, cardId, 0, 'initial', now, '', 0]; });
  if (rows.length) owned.getRange(owned.getLastRow() + 1, 1, rows.length, GC_HEADERS.OwnedCards.length).setValues(rows);
  const prior = gcPointLogEntry_(identity.email, 'welcome', 'initial');
  if (!prior) {
    const bonus = Number(identity.settings.welcomeBonus) || 100;
    user.gPoint = Number(user.gPoint || 0) + bonus;
    user.totalEarned = Number(user.totalEarned || 0) + bonus;
    gcPointLog_(identity.email, bonus, 'welcome', 'initial', user.gPoint);
  }
  user.welcomeGiven = true;
  user.updatedAt = now;
}

function gcToday_() { return Utilities.formatDate(new Date(), GC_TZ, 'yyyy-MM-dd'); }
function gcDateKey_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, GC_TZ, 'yyyy-MM-dd');
  const text = String(value || '');
  // Durable event writes serialize Sheet date cells as ISO timestamps.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(text) && Number.isFinite(Date.parse(text))) {
    return Utilities.formatDate(new Date(text), GC_TZ, 'yyyy-MM-dd');
  }
  return text;
}
function gcDayNumber_(dateText) { return Date.parse(dateText + 'T00:00:00Z') / 86400000; }

function gcCardMaster_() {
  return gcMasterRows_('Cards').filter(function (row) { return row[0]; }).map(function (row) {
    return { cardId: row[0], name: row[1], type: row[2], rarity: row[3] === 'UR' ? 'SSR' : row[3], text: row[4], effects: JSON.parse(row[5] || '[]'), trainingMultiplier: Number(row[6] || 0), trainingBonus: Number(row[13] || 0), image: row[7], shopPrice: row[8] === '' ? null : Number(row[8]), inPack: row[9] === true, active: row[10] === true };
  });
}

function gcRarityRates_(json) {
  const rates = JSON.parse(json || '{}');
  if (rates.UR !== undefined) {
    rates.SSR = Number(rates.SSR || 0) + Number(rates.UR || 0);
    delete rates.UR;
  }
  return rates;
}

function gcInventory_(email, frames) {
  const rows = gcSheet_('OwnedCards').getDataRange().getValues().slice(1).filter(function (row) { return String(row[1]).toLowerCase() === email; });
  const ownedCards = rows.filter(function (row) { return !row[6]; }).map(function (row) {
    return { ownedId: row[0], cardId: row[2], trainLevel: Number(row[3] || 0), source: row[4], trainingSpent: row[7] === '' ? null : Number(row[7] || 0) };
  });
  const fused = gcFusionTargets_(email);
  ownedCards.forEach(function (card) { card.fusionUsed = fused.indexOf(card.ownedId) >= 0; });
  return { ownedCards: gcFramedOwned_(email, ownedCards, frames), acquiredCardIds: Array.from(new Set(rows.map(function (row) { return row[2]; }).filter(Boolean))) };
}

function gcOwned_(email, frames) {
  return gcInventory_(email, frames).ownedCards;
}

function gcPlayerCollection_(user, defaultSlots) {
  const collection = user.collectionJson ? JSON.parse(user.collectionJson) : {};
  return {
    presets: collection.presets || [
      { name: 'デッキ1', slots: user.lastDeckJson ? JSON.parse(user.lastDeckJson) : defaultSlots || [] },
      { name: 'デッキ2', slots: [] }, { name: 'デッキ3', slots: [] },
    ],
    claimed: collection.claimed || [],
    claimReceipt: collection.claimReceipt,
  };
}

function gcStarterDeckSlots_(ownedCards) {
  return GC_INITIAL_CARDS.map(function (id) {
    const owned = ownedCards.find(function (card) { return card.cardId === id; });
    return owned ? owned.ownedId : null;
  });
}

function gcCollectionState_(user, inventory) {
  const collection = gcPlayerCollection_(user, gcStarterDeckSlots_(inventory.ownedCards));
  const available = new Set(inventory.ownedCards.map(function (card) { return card.ownedId; }));
  const regular = new Set(GC_ALL_CARD_IDS);
  return {
    deckPresets: collection.presets.map(function (preset) {
      return { name: preset.name, slots: [0, 1, 2, 3].map(function (index) { return available.has(preset.slots[index]) ? preset.slots[index] : null; }) };
    }),
    acquiredCardIds: inventory.acquiredCardIds,
    collectionCount: inventory.acquiredCardIds.filter(function (id) { return regular.has(id); }).length,
    collectionRewards: GC_COLLECTION_REWARDS.map(function (tier) { return { count: tier[0], reward: tier[1], claimed: collection.claimed.indexOf(tier[0]) >= 0 }; }),
  };
}

function gcEnsureCollectionColumn_(sheet) {
  const column = GC_HEADERS.Users.indexOf('collectionJson') + 1;
  const cell = sheet.getRange(1, column);
  const header = cell.getValue();
  if (header === '') cell.setValue('collectionJson');
  else if (header !== 'collectionJson') gcError_('NOT_SETUP', '利用者シートの見出しを確認してください');
}

function gcPackImageKey_(value, packId) {
  const key = String(value || '').trim();
  if (GC_PACK_IMAGE_KEYS.indexOf(key) >= 0) return key;
  return GC_PACK_IMAGE_KEYS.indexOf(String(packId)) >= 0 ? String(packId) : 'starter';
}

function gcPackMaster_() {
  return gcMasterRows_('Packs').filter(function (row) { return row[0] && row[9] === true; }).map(function (row) {
    return { packId: String(row[0]), name: String(row[1]), price: Number(row[2]), cardsPerPack: Number(row[3]), rarityRates: gcRarityRates_(row[4]), cardPool: JSON.parse(row[5] || '[]'), pityCount: Number(row[6] || 0), startAt: row[7] ? gcDateKey_(row[7]) : '', endAt: row[8] ? gcDateKey_(row[8]) : '', imageKey: gcPackImageKey_(row[10], row[0]) };
  });
}

function gcCounter_(email, today, create) {
  const sheet = gcSheet_('DailyCounters');
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) { return i > 0 && String(row[0]).toLowerCase() === email && gcDateKey_(row[1]) === today; });
  if (index >= 0) return { sheet: sheet, rowNumber: index + 1, values: rows[index] };
  const values = [email, today, 0, 0, false, 0];
  if (create === false) return { sheet: sheet, rowNumber: 0, values: values };
  sheet.appendRow(values);
  return { sheet: sheet, rowNumber: sheet.getLastRow(), values: values };
}

function gcMissionPeriod_(period, today) {
  if (period === 'daily') return today;
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

function gcLoginWeek_(email, today, dailyAmount, weeklyAmount) {
  const start = gcMissionPeriod_('weekly', today);
  const sheet = gcSheet_('PointLog');
  const days = {};
  let completed = false;
  if (sheet.getLastRow() >= 2) {
    sheet.getRange(2, 2, sheet.getLastRow() - 1, 4).getValues().forEach(function (row) {
      if (String(row[0]).toLowerCase() !== email) return;
      const key = gcDateKey_(row[3]);
      if (row[2] === 'login_bonus' && key >= start && key <= today) {
        days[key] = true;
        // 旧版は7日連続の100Gをその日のlogin_bonus行に合算していた。
        if (weeklyAmount > 0 && Number(row[1]) >= dailyAmount + weeklyAmount) completed = true;
      }
      if (row[2] === 'login_weekly' && key === start) completed = true;
    });
  }
  return { start: start, days: Object.keys(days).sort(), completed: completed };
}

function gcMissionState_(email, today) {
  const progress = gcSheet_('MissionProgress').getDataRange().getValues();
  return gcMasterRows_('Missions').filter(function (row) { return row[0] && row[6] === true; }).map(function (row) {
    const periodKey = gcMissionPeriod_(String(row[1]), today);
    const found = progress.find(function (entry, index) { return index > 0 && String(entry[0]).toLowerCase() === email && entry[1] === row[0] && gcDateKey_(entry[2]) === periodKey; });
    return { missionId: String(row[0]), period: String(row[1]), condition: String(row[2]), targetCount: Number(row[3]), reward: Number(row[4]), label: String(row[5]), progress: found ? Number(found[3] || 0) : 0, completed: Boolean(found && found[4]) };
  });
}

function gcBattleConfig_(token) {
  gcSession_(token, false);
  return gcBattleConfigRows_();
}

function gcPublicBattleConfig_() {
  const deckIds = ['sample', 'cpu-1', 'cpu-2', 'cpu-3'];
  return gcBattleConfigRows_().filter(function (deck) { return deckIds.indexOf(deck.deckId) !== -1; });
}

function gcPublicShopConfig_() {
  const settings = gcSettings_();
  const today = gcToday_();
  return {
    cards: gcChristmasCards_(null).map(function (card) { return { cardId: card.cardId, shopPrice: card.shopPrice, active: card.active, inPack: card.inPack }; }),
    packs: gcChristmasPacks_(gcPackMaster_()).filter(function (pack) { return pack.eventId || (!pack.startAt || pack.startAt <= today) && (!pack.endAt || pack.endAt >= today); }),
    christmas: gcChristmasView_('', false),
    packDailyLimit: gcNumber_(settings, 'packDailyLimit', 10, 0, 1000),
    sellPrices: { N: gcNumber_(settings, 'sellN', 10, 0, 100000), R: gcNumber_(settings, 'sellR', 30, 0, 100000), SR: gcNumber_(settings, 'sellSR', 100, 0, 100000), SSR: gcNumber_(settings, 'sellSSR', 300, 0, 100000) },
  };
}

function gcBattleConfigRows_() {
  return gcMasterRows_('Decks').filter(function (row) { return row[0]; }).map(function (row) {
    return { deckId: String(row[0]), name: String(row[1]), cardIds: JSON.parse(row[2] || '[]'), maxLife: Number(row[3] || 100), rockTrainLevel: Number(row[4] || 0) };
  });
}

function gcBootstrap_(token) {
  const identity = gcSession_(token, false);
  const today = gcToday_();
  let user = gcUserObject_(identity.record);
  const dailyAmount = gcNumber_(identity.settings, 'loginBonus', 10, 0, 100000);
  const weeklyAmount = gcNumber_(identity.settings, 'loginStreakBonus', 100, 0, 100000);
  const week = gcLoginWeek_(identity.email, today, dailyAmount, weeklyAmount);
  const priorPolicy = user.trainingPolicyJson ? JSON.parse(user.trainingPolicyJson) : null;
  let bonus = { awarded: false, amount: 0, weeklyAwarded: false, weekDays: week.days, weekStart: week.start, weeklyCompleted: week.completed, completedMissions: [] };
  if (user.welcomeGiven !== true || gcDateKey_(user.lastLoginDate) !== today || (week.days.length >= 4 && !week.completed) || !priorPolicy || priorPolicy.version !== GC_TRAINING_POLICY_VERSION || !priorPolicy.completed) {
    bonus = gcWithLock_(function () {
      const record = gcFindUser_(identity.email);
      const user = gcUserObject_(record);
      const outcome = { awarded: false, amount: 0, weeklyAwarded: false, weekDays: [], weekStart: '', weeklyCompleted: false, completedMissions: [] };
      gcEnsureWelcome_(identity, user);
      gcTrainingPolicy_(identity, record, user);
      const previous = gcDateKey_(user.lastLoginDate);
      if (previous !== today) {
        const consecutive = previous && gcDayNumber_(today) - gcDayNumber_(previous) === 1;
        const streak = consecutive ? Number(user.loginStreak || 0) + 1 : 1;
        const award = dailyAmount;
        const prior = gcPointLogEntry_(identity.email, 'login_bonus', today);
        if (!prior) {
          user.gPoint = Number(user.gPoint || 0) + award;
          user.totalEarned = Number(user.totalEarned || 0) + award;
          gcPointLog_(identity.email, award, 'login_bonus', today, user.gPoint);
        }
        user.loginStreak = streak;
        user.lastLoginDate = today;
        user.updatedAt = new Date().toISOString();
        outcome.completedMissions = gcAwardMissions_(identity, user, { login: 1 });
        outcome.awarded = !prior;
        outcome.amount = prior ? 0 : award;
      }
      const currentWeek = gcLoginWeek_(identity.email, today, dailyAmount, weeklyAmount);
      if (currentWeek.days.length >= 4 && !currentWeek.completed) {
        const weeklyAward = weeklyAmount;
        user.gPoint = Number(user.gPoint || 0) + weeklyAward;
        user.totalEarned = Number(user.totalEarned || 0) + weeklyAward;
        user.updatedAt = new Date().toISOString();
        gcPointLog_(identity.email, weeklyAward, 'login_weekly', currentWeek.start, user.gPoint);
        outcome.awarded = true;
        outcome.weeklyAwarded = true;
        outcome.amount += weeklyAward;
      }
      outcome.weekDays = currentWeek.days;
      outcome.weekStart = currentWeek.start;
      outcome.weeklyCompleted = currentWeek.completed || outcome.weeklyAwarded;
      gcWriteUser_(record, user);
      return outcome;
    });
    user = gcUserObject_(gcFindUser_(identity.email));
  }
  const policy = user.trainingPolicyJson ? JSON.parse(user.trainingPolicyJson) : null;
  const frames = gcFrames_(identity.email);
  const inventory = gcInventory_(identity.email, frames);
  const owned = inventory.ownedCards;
  const christmas = gcChristmasView_(identity.email, false);
  return Object.assign({
      profile: { nickname: String(user.name || (identity.admin ? user.nickname || '先生' : '')).trim(), role: identity.admin ? 'admin' : 'student', gPoint: Number(user.gPoint || 0), maxLife: gcNumber_(identity.settings, 'initialLife', 100, 1, 9999) + Number(user.runCount || 0) * gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100), runCount: Number(user.runCount || 0), pityCounter: Number(user.pityCounter || 0) },
      needsNickname: false,
      playLimit: identity.playLimit,
      schoolAccess: gcSchoolAccess_(),
      periodAccess: gcRecordPeriodAccess_(identity),
      loginBonus: Object.assign({}, bonus, { dailyAmount: dailyAmount, weeklyBonus: weeklyAmount }),
      trainingPolicyNotice: policy && policy.version === GC_TRAINING_POLICY_VERSION && policy.completed && !policy.acknowledged ? {
        version: policy.version, bonus: policy.bonus, refund: policy.refund,
        changes: policy.changes.map(function (change) { return { cardId: change.cardId, name: change.name, from: change.from, to: change.to, refund: change.refund }; }),
      } : null,
      ownedCards: owned,
      cardMaster: gcChristmasCards_(identity, owned, inventory.acquiredCardIds),
      lastDeck: user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [],
      packs: gcChristmasPacks_(gcPackMaster_()),
      frames: frames, christmas: christmas, christmasPurchases: christmas ? christmas.purchases : gcChristmasPurchaseCount_(identity.email),
      tower: gcTowerSummary_(identity.email),
      battleConfig: gcBattleConfigRows_(),
      missions: gcMissionState_(identity.email, today),
      daily: (function () { const counter = gcCounter_(identity.email, today, false).values; return { cpuRewards: Number(counter[2] || 0), onlineRewards: Number(counter[3] || 0), packsBought: Number(counter[5] || 0) }; })(),
      economy: { enabled: identity.admin || identity.settings.economyEnabled === '1', muscleCostBase: gcNumber_(identity.settings, 'muscleCostBase', 20, 0, 100000), muscleCostStep: gcNumber_(identity.settings, 'muscleCostStep', 2, 0, 100000), runCostBase: gcNumber_(identity.settings, 'runCostBase', 60, 0, 100000), runCostStep: gcNumber_(identity.settings, 'runCostStep', 6, 0, 100000), lifePerRun: gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100), cpuRewardDailyCap: gcNumber_(identity.settings, 'cpuRewardDailyCap', 3, 0, 100), packDailyLimit: gcNumber_(identity.settings, 'packDailyLimit', 10, 0, 1000), sellPrices: { N: gcNumber_(identity.settings, 'sellN', 10, 0, 100000), R: gcNumber_(identity.settings, 'sellR', 30, 0, 100000), SR: gcNumber_(identity.settings, 'sellSR', 100, 0, 100000), SSR: gcNumber_(identity.settings, 'sellSSR', gcNumber_(identity.settings, 'sellUR', 300, 0, 100000), 0, 100000) } },
      // ホーム表示のたびに受験履歴を全件走査しない。件数はテスト一覧を開いた時に取得する。
      unreadTests: 0, pendingReflections: 0,
      learning: { enabled: identity.admin || identity.settings.learningEnabled === '1' },
      online: { enabled: identity.settings.onlineEnabled === '1', rankingEnabled: identity.settings.rankingEnabled !== '0', rewardDailyCap: gcNumber_(identity.settings, 'onlineRewardDailyCap', 3, 0, 100) },
    }, gcCollectionState_(user, inventory));
}

function gcImportRoster_(token, payload) {
  const identity = gcSession_(token, true);
  if (typeof payload.csv !== 'string' || payload.csv.length > 2000000) gcError_('BAD_CSV', 'CSVファイルを確認してください');
  const rows = Utilities.parseCsv(payload.csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'));
  if (rows.length < 2 || rows[0].map(function (value) { return String(value).trim().toLowerCase(); }).join(',') !== 'email,class,number,name') {
    gcError_('BAD_CSV', 'CSVの先頭行は email,class,number,name にしてください');
  }
  const domain = String(identity.settings.schoolDomain || '').replace(/^@/, '').toLowerCase();
  const seen = {};
  const entries = rows.slice(1).filter(function (row) { return row.some(Boolean); }).map(function (row) {
    const email = String(row[0] || '').trim().toLowerCase();
    if (row.length !== 4 || !email.endsWith('@' + domain) || seen[email] || !String(row[3] || '').trim() ||
        row.slice(1).some(function (value) { return /^[=+\-@]/.test(String(value).trim()); })) gcError_('BAD_CSV', 'CSVのメールアドレス・氏名・重複を確認してください');
    seen[email] = true;
    return [email, String(row[1] || '').trim(), String(row[2] || '').trim(), String(row[3] || '').trim()];
  });
  if (!entries.length) gcError_('BAD_CSV', '名簿の行がありません');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Users');
    const current = sheet.getDataRange().getValues();
    const byEmail = {};
    current.slice(1).forEach(function (row, index) { byEmail[String(row[0]).toLowerCase()] = index + 2; });
    const additions = [];
    let updated = 0;
    const now = new Date().toISOString();
    entries.forEach(function (entry) {
      const rowNumber = byEmail[entry[0]];
      if (rowNumber) {
        sheet.getRange(rowNumber, 3, 1, 3).setValues([[entry[1], entry[2], entry[3]]]);
        updated++;
      } else {
        additions.push([entry[0], 'student', entry[1], entry[2], entry[3], '', 0, 0, 0, 0, '', 0, '', false, now, now, '', '']);
      }
    });
    if (additions.length) sheet.getRange(sheet.getLastRow() + 1, 1, additions.length, GC_HEADERS.Users.length).setValues(additions);
    return { added: additions.length, updated: updated, total: entries.length };
  });
}

function gcRequestId_(requestId) {
  if (typeof requestId !== 'string' || !/^[a-f0-9-]{20,64}$/i.test(requestId)) gcError_('BAD_REQUEST', '操作をやり直してください');
  return requestId;
}

function gcNumber_(settings, key, fallback, min, max) {
  const value = settings[key] === '' || settings[key] === undefined ? fallback : Number(settings[key]);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function gcTrainingSpentEstimate_(level, settings) {
  const count = Number(level || 0);
  return gcNumber_(settings, 'muscleCostBase', 20, 0, 100000) * count + gcNumber_(settings, 'muscleCostStep', 2, 0, 100000) * count * (count - 1) / 2;
}

function gcEnsureTrainingPolicyColumn_() {
  const sheet = gcSheet_('Users');
  const column = GC_HEADERS.Users.indexOf('trainingPolicyJson') + 1;
  const header = sheet.getRange(1, column).getValues()[0][0];
  if (header === '') sheet.getRange(1, column).setValue('trainingPolicyJson');
  else if (header !== 'trainingPolicyJson') gcError_('NOT_SETUP', '利用者シートの見出しを確認してください');
}

function gcTrainingPolicy_(identity, record, user) {
  gcEnsureTrainingPolicyColumn_();
  let policy = user.trainingPolicyJson ? JSON.parse(user.trainingPolicyJson) : null;
  if (!policy || policy.version !== GC_TRAINING_POLICY_VERSION) {
    const sheet = gcSheet_('OwnedCards');
    const rows = sheet.getDataRange().getValues();
    const cards = gcCardMaster_();
    const changes = [];
    rows.slice(1).forEach(function (row) {
      if (String(row[1]).toLowerCase() !== identity.email || row[6]) return;
      const card = cards.find(function (item) { return item.cardId === row[2] && item.type === 'rock'; });
      if (!card) return;
      const from = Number(row[3] || 0);
      const to = gcTrainingCap_(card.cardId);
      if (from <= to) return;
      const refund = gcTrainingSpentEstimate_(from, identity.settings) - gcTrainingSpentEstimate_(to, identity.settings);
      const spent = row[7] === '' ? gcTrainingSpentEstimate_(from, identity.settings) : Number(row[7] || 0);
      changes.push({ ownedId: String(row[0]), cardId: card.cardId, name: card.name, from: from, to: to, refund: refund, trainingSpentAfter: Math.max(0, spent - refund) });
    });
    const refund = changes.reduce(function (sum, change) { return sum + change.refund; }, 0);
    const before = Number(user.gPoint || 0);
    policy = { version: GC_TRAINING_POLICY_VERSION, bonus: GC_TRAINING_POLICY_BONUS, refund: refund, changes: changes, balanceBefore: before, completed: false, acknowledged: false };
    user.gPoint = before + GC_TRAINING_POLICY_BONUS + refund;
    user.totalEarned = Number(user.totalEarned || 0) + GC_TRAINING_POLICY_BONUS + refund;
    user.trainingPolicyJson = JSON.stringify(policy);
    user.updatedAt = new Date().toISOString();
    // 残高と移行計画を同じ利用者行に保存し、中断後も二重付与せず再開する。
    gcWriteUser_(record, user);
  }
  if (!policy.completed) {
    const sheet = gcSheet_('OwnedCards');
    const rows = sheet.getDataRange().getValues();
    policy.changes.forEach(function (change) {
      const index = rows.findIndex(function (row, i) { return i > 0 && row[0] === change.ownedId && String(row[1]).toLowerCase() === identity.email && !row[6]; });
      if (index < 1 || Number(rows[index][3] || 0) <= change.to) return;
      sheet.getRange(index + 1, 4, 1, 5).setValues([[change.to, rows[index][4], rows[index][5], rows[index][6], change.trainingSpentAfter]]);
    });
    if (!gcPointLogEntry_(identity.email, 'training_policy_bonus', GC_TRAINING_POLICY_VERSION)) {
      gcPointLog_(identity.email, policy.bonus, 'training_policy_bonus', GC_TRAINING_POLICY_VERSION, policy.balanceBefore + policy.bonus);
    }
    if (policy.refund && !gcPointLogEntry_(identity.email, 'training_cap_refund', GC_TRAINING_POLICY_VERSION)) {
      gcPointLog_(identity.email, policy.refund, 'training_cap_refund', GC_TRAINING_POLICY_VERSION, policy.balanceBefore + policy.bonus + policy.refund);
    }
    policy.completed = true;
    user.trainingPolicyJson = JSON.stringify(policy);
    gcWriteUser_(record, user);
  }
  return policy;
}

function gcAckTrainingPolicy_(token, payload) {
  const identity = gcSession_(token, false);
  if (payload.version !== GC_TRAINING_POLICY_VERSION) gcError_('BAD_REQUEST', 'お知らせの版を確認してください');
  return gcWithLock_(function () {
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    const policy = user.trainingPolicyJson ? JSON.parse(user.trainingPolicyJson) : null;
    if (!policy || policy.version !== GC_TRAINING_POLICY_VERSION || !policy.completed) gcError_('BAD_REQUEST', 'お知らせを確認できません');
    if (!policy.acknowledged) {
      policy.acknowledged = true;
      user.trainingPolicyJson = JSON.stringify(policy);
      gcWriteUser_(record, user);
    }
    return { acknowledged: true };
  });
}

function gcEconomyAccess_(identity) {
  if (!identity.admin && identity.settings.economyEnabled !== '1') gcError_('NOT_READY', 'この機能は準備中です');
}

function gcState_(identity, extra, snapshot) {
  snapshot = snapshot || {};
  const user = snapshot.user || gcUserObject_(gcFindUser_(identity.email));
  const counter = snapshot.counter || gcCounter_(identity.email, gcToday_(), false).values;
  const frames = snapshot.frames || gcFrames_(identity.email);
  const christmas = gcChristmasView_(identity.email, false);
  const inventory = snapshot.inventory || gcInventory_(identity.email, frames);
  return Object.assign({
    gPoint: Number(user.gPoint || 0), runCount: Number(user.runCount || 0), pityCounter: Number(user.pityCounter || 0),
    maxLife: gcNumber_(identity.settings, 'initialLife', 100, 1, 9999) + Number(user.runCount || 0) * gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100),
    ownedCards: inventory.ownedCards, lastDeck: user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [],
    frames: frames, christmas: christmas, christmasPurchases: christmas ? christmas.purchases : gcChristmasPurchaseCount_(identity.email),
    missions: gcMissionState_(identity.email, gcToday_()),
    daily: { cpuRewards: Number(counter[2] || 0), onlineRewards: Number(counter[3] || 0), packsBought: Number(counter[5] || 0) },
  }, gcCollectionState_(user, inventory), extra || {});
}

function gcCachedResult_(email, action, requestId) {
  const key = 'gc:' + action + ':' + email + ':' + requestId;
  try {
    const value = CacheService.getScriptCache().get(Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key)).slice(0, 160));
    return value ? JSON.parse(value) : null;
  } catch (_) { return null; }
}

function gcRememberResult_(email, action, requestId, result) {
  const key = 'gc:' + action + ':' + email + ':' + requestId;
  try { CacheService.getScriptCache().put(Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key)).slice(0, 160), JSON.stringify(result), 21600); }
  catch (_) { /* PointLogとBattleLogでも重複を防ぐ。 */ }
  return result;
}

function gcAwardMissions_(identity, user, conditions) {
  const today = gcToday_();
  const sheet = gcSheet_('MissionProgress');
  const rows = sheet.getDataRange().getValues();
  const completed = [];
  gcMasterRows_('Missions').forEach(function (mission) {
    if (!mission[0] || mission[6] !== true || !conditions[mission[2]]) return;
    const periodKey = gcMissionPeriod_(String(mission[1]), today);
    let rowNumber = rows.findIndex(function (entry, index) { return index > 0 && String(entry[0]).toLowerCase() === identity.email && entry[1] === mission[0] && gcDateKey_(entry[2]) === periodKey; }) + 1;
    const current = rowNumber ? Number(rows[rowNumber - 1][3] || 0) : 0;
    const done = rowNumber && rows[rowNumber - 1][4];
    if (done) return;
    const next = Math.min(Number(mission[3]), current + Number(conditions[mission[2]]));
    const nowComplete = next >= Number(mission[3]);
    if (rowNumber) sheet.getRange(rowNumber, 4, 1, 2).setValues([[next, nowComplete ? new Date().toISOString() : '']]);
    else {
      sheet.appendRow([identity.email, mission[0], periodKey, next, nowComplete ? new Date().toISOString() : '']);
      rowNumber = sheet.getLastRow();
      rows.push([identity.email, mission[0], periodKey, next, nowComplete ? new Date().toISOString() : '']);
    }
    if (nowComplete) {
      const reward = Number(mission[4] || 0);
      user.gPoint = Number(user.gPoint || 0) + reward;
      user.totalEarned = Number(user.totalEarned || 0) + reward;
      gcPointLog_(identity.email, reward, 'mission', String(mission[0]) + ':' + periodKey, user.gPoint);
      completed.push({ label: String(mission[5]), reward: reward });
    }
  });
  return completed;
}

function gcBuyCard_(token, payload, requestId) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  gcRequestId_(requestId);
  return gcWithLock_(function () {
    if (gcPointLogEntry_(identity.email, 'buy_card', requestId)) return gcCachedResult_(identity.email, 'buy_card', requestId) || gcState_(identity);
    const card = gcCardMaster_().find(function (item) { return item.cardId === payload.cardId; });
    if (!card || !card.active || card.rarity === 'SSR' || card.shopPrice === null || card.shopPrice < 0) gcError_('NOT_FOR_SALE', 'このカードは購入できません');
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    if (Number(user.gPoint || 0) < card.shopPrice) gcError_('NOT_ENOUGH_POINTS', 'Gポイントが足りません');
    const ownedId = Utilities.getUuid();
    gcSheet_('OwnedCards').appendRow([ownedId, identity.email, card.cardId, 0, 'shop', new Date().toISOString(), '', 0]);
    user.gPoint = Number(user.gPoint || 0) - card.shopPrice;
    user.updatedAt = new Date().toISOString();
    gcWriteUser_(record, user);
    gcPointLog_(identity.email, -card.shopPrice, 'buy_card', requestId, user.gPoint);
    return gcRememberResult_(identity.email, 'buy_card', requestId, gcState_(identity, { acquired: [{ ownedId: ownedId, cardId: card.cardId, trainLevel: 0 }] }));
  });
}

function gcSellCard_(token, payload, requestId) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  gcRequestId_(requestId);
  const ids = payload.ownedIds === undefined ? [payload.ownedId] : payload.ownedIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 || new Set(ids).size !== ids.length || ids.some(function (id) { return typeof id !== 'string' || !id; })) gcError_('BAD_REQUEST', '売却するカードを確認してください（1〜50枚）');
  return gcWithLock_(function () {
    const receipt = gcPointLogEntry_(identity.email, 'sell_card', requestId);
    if (receipt) return gcState_(identity, { soldCount: ids.length, saleProceeds: Number(receipt[1]) });
    const sheet = gcSheet_('OwnedCards');
    const inventory = new Map();
    sheet.getDataRange().getValues().forEach(function (row, index) {
      if (index && String(row[1]).toLowerCase() === identity.email && !row[6]) inventory.set(row[0], { row: row, number: index + 1 });
    });
    if (ids.some(function (id) { return !inventory.has(id); })) gcError_('NOT_OWNED', '所持していないカードは売却できません');
    if (inventory.size - ids.length < 4) gcError_('MIN_CARDS', 'カードは4枚以上残してください');
    gcTowerCheckCards_(identity.email, ids);
    const master = new Map(gcCardMaster_().map(function (card) { return [card.cardId, card]; }));
    const price = ids.reduce(function (sum, id) {
      const row = inventory.get(id).row;
      const card = master.get(row[2]);
      if (!card) gcError_('NOT_OWNED', 'カード情報を確認できません');
      const training = row[7] === '' ? gcTrainingSpentEstimate_(Number(row[3] || 0), identity.settings) : Number(row[7] || 0);
      return sum + gcNumber_(identity.settings, 'sell' + card.rarity, 10, 0, 100000) + training;
    }, 0);
    const now = new Date().toISOString();
    const sold = new Set(ids);
    const writes = ids.map(function (id) { return { sheet: sheet, row: inventory.get(id).number, column: 7, values: [[now]] }; });
    gcFrameRows_(identity.email).filter(function (item) { return sold.has(item.row[3]); }).forEach(function (item) {
      writes.push({ sheet: gcEventSheet_('PlayerFrames'), row: item.rowNumber, column: 4, values: [['']] });
    });
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    const previousCollection = user.collectionJson;
    gcRemoveDeckCards_(user, sold);
    if (user.collectionJson !== previousCollection) gcEnsureCollectionColumn_(record.sheet);
    user.gPoint = Number(user.gPoint || 0) + price;
    user.totalEarned = Number(user.totalEarned || 0) + price;
    user.updatedAt = now;
    const pointLog = gcSheet_('PointLog');
    writes.push({ sheet: record.sheet, row: record.rowNumber, values: [gcUserValues_(user)] },
      { sheet: pointLog, row: pointLog.getLastRow() + 1, values: [[Utilities.getUuid(), identity.email, price, 'sell_card', requestId, user.gPoint, now]] });
    gcCommitEvent_(writes);
    return gcState_(identity, { soldCount: ids.length, saleProceeds: price }, { user: user });
  });
}

function gcRemoveDeckCards_(user, removed) {
  const collection = gcPlayerCollection_(user);
  let changed = false;
  collection.presets.forEach(function (preset) {
    if (preset.slots.some(function (id) { return removed.has(id); })) {
      preset.slots = preset.slots.map(function (id) { return removed.has(id) ? null : id; });
      changed = true;
    }
  });
  if (changed) user.collectionJson = JSON.stringify(collection);
  const deck = user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [];
  if (deck.some(function (id) { return removed.has(id); })) user.lastDeckJson = '';
}

function gcTrain_(token, payload, requestId) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  gcRequestId_(requestId);
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 20) gcError_('BAD_REQUEST', 'トレーニングを選んでください');
  return gcWithLock_(function () {
    if (gcPointLogEntry_(identity.email, 'train', requestId)) return gcCachedResult_(identity.email, 'train', requestId) || gcState_(identity);
    const sheet = gcSheet_('OwnedCards');
    const rows = sheet.getDataRange().getValues();
    const cards = gcCardMaster_();
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    if (payload.items.reduce(function (sum, item) { return sum + Number(item.count || 0); }, 0) > 100) gcError_('BAD_REQUEST', '一度に100回までにしてください');
    const requestedMuscle = {};
    payload.items.forEach(function (item) {
      if (!Number.isInteger(Number(item.count)) || Number(item.count) < 1 || Number(item.count) > 100) gcError_('BAD_REQUEST', '回数を確認してください');
      if (item.kind !== 'muscle' && item.kind !== 'run') gcError_('BAD_REQUEST', 'トレーニングを選んでください');
      if (item.kind === 'muscle' && !rows.some(function (row, i) { return i > 0 && row[0] === item.ownedId && String(row[1]).toLowerCase() === identity.email && !row[6] && cards.some(function (card) { return card.cardId === row[2] && card.type === 'rock'; }); })) gcError_('BAD_REQUEST', '筋トレできるカードを選んでください');
      if (item.kind === 'muscle') requestedMuscle[item.ownedId] = (requestedMuscle[item.ownedId] || 0) + Number(item.count);
    });
    Object.keys(requestedMuscle).forEach(function (ownedId) {
      const owned = rows.find(function (row, i) { return i > 0 && row[0] === ownedId && String(row[1]).toLowerCase() === identity.email && !row[6]; });
      if (Number(owned[3] || 0) + requestedMuscle[ownedId] > gcTrainingCap_(owned[2])) gcError_('TRAINING_CAP', 'このカードは筋トレの上限に達しています');
    });
    let spent = 0;
    let trained = 0;
    payload.items.forEach(function (item) {
      const count = Number(item.count);
      if (!Number.isInteger(count) || count < 1 || count > 100) gcError_('BAD_REQUEST', '回数を確認してください');
      if (item.kind === 'muscle') {
        const index = rows.findIndex(function (row, i) { return i > 0 && row[0] === item.ownedId && String(row[1]).toLowerCase() === identity.email && !row[6]; });
        if (index < 1 || !cards.some(function (card) { return card.cardId === rows[index][2] && card.type === 'rock'; })) gcError_('BAD_REQUEST', '筋トレできるカードを選んでください');
        if (rows[index][7] === '') rows[index][7] = gcTrainingSpentEstimate_(rows[index][3], identity.settings);
        for (let n = 0; n < count; n++) {
          const price = gcNumber_(identity.settings, 'muscleCostBase', 20, 0, 100000) + gcNumber_(identity.settings, 'muscleCostStep', 2, 0, 100000) * Number(rows[index][3] || 0);
          if (Number(user.gPoint || 0) < price) break;
          user.gPoint = Number(user.gPoint || 0) - price;
          rows[index][3] = Number(rows[index][3] || 0) + 1;
          rows[index][7] = Number(rows[index][7] || 0) + price;
          spent += price; trained++;
        }
        sheet.getRange(index + 1, 4).setValue(rows[index][3]);
        sheet.getRange(index + 1, 8).setValue(rows[index][7]);
      } else if (item.kind === 'run') {
        for (let n = 0; n < count; n++) {
          const price = gcNumber_(identity.settings, 'runCostBase', 60, 0, 100000) + gcNumber_(identity.settings, 'runCostStep', 6, 0, 100000) * Number(user.runCount || 0);
          const nextLife = gcNumber_(identity.settings, 'initialLife', 100, 1, 9999) + (Number(user.runCount || 0) + 1) * gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100);
          if (Number(user.gPoint || 0) < price || (identity.settings.maxLifeCap && nextLife > Number(identity.settings.maxLifeCap))) break;
          user.gPoint = Number(user.gPoint || 0) - price;
          user.runCount = Number(user.runCount || 0) + 1;
          spent += price; trained++;
        }
      } else gcError_('BAD_REQUEST', 'トレーニングを選んでください');
    });
    if (!trained) gcError_('NOT_ENOUGH_POINTS', 'Gポイントが足りないか、ライフの上限に達しています');
    user.updatedAt = new Date().toISOString();
    gcWriteUser_(record, user);
    gcPointLog_(identity.email, -spent, 'train', requestId, user.gPoint);
    const completedMissions = gcAwardMissions_(identity, user, { train: trained });
    gcWriteUser_(record, user);
    return gcRememberResult_(identity.email, 'train', requestId, gcState_(identity, { trained: trained, completedMissions: completedMissions }));
  });
}

function gcValidateDeckSlots_(slots, owned, allowEmpty) {
  if (!Array.isArray(slots) || slots.length !== 4 || slots.some(function (id) { return typeof id !== 'string' && !(allowEmpty && id === null); })) gcError_('BAD_DECK', '異なる所持カードを選んでください');
  const ids = slots.filter(function (id) { return id !== null; });
  const cards = new Map(owned.map(function (card) { return [card.ownedId, card.cardId]; }));
  if (new Set(ids).size !== ids.length || ids.some(function (id) { return !cards.has(id); })) gcError_('BAD_DECK', '異なる所持カードを選んでください');
  const ssrIds = new Set(gcCardMaster_().filter(function (card) { return card.rarity === 'SSR'; }).map(function (card) { return card.cardId; }));
  if (ids.filter(function (id) { return ssrIds.has(cards.get(id)); }).length > 1) gcError_('BAD_DECK', 'SSRはデッキに1枚までです');
}

function gcSaveDeck_(token, payload) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  const previous = gcUserObject_(identity.record);
  if (previous.lastDeckJson === JSON.stringify(payload.ownedIds)) {
    const frames = gcFrames_(identity.email);
    const inventory = gcInventory_(identity.email, frames);
    gcValidateDeckSlots_(payload.ownedIds, inventory.ownedCards, false);
    return gcState_(identity, null, { user: previous, inventory: inventory, frames: frames });
  }
  const snapshot = gcWithLock_(function () {
    const frames = gcFrames_(identity.email);
    const inventory = gcInventory_(identity.email, frames);
    gcValidateDeckSlots_(payload.ownedIds, inventory.ownedCards, false);
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    if (!user.collectionJson && user.lastDeckJson) {
      gcEnsureCollectionColumn_(record.sheet);
      user.collectionJson = JSON.stringify(gcPlayerCollection_(user));
    }
    user.lastDeckJson = JSON.stringify(payload.ownedIds);
    user.updatedAt = new Date().toISOString();
    gcWriteUser_(record, user);
    return { user: user, inventory: inventory, frames: frames };
  });
  return gcState_(identity, null, snapshot);
}

function gcSaveDeckPreset_(token, payload) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (![0, 1, 2].includes(payload.index) || !name || name.length > 16) gcError_('BAD_DECK', 'デッキ名は1〜16文字で入力してください');
  const snapshot = gcWithLock_(function () {
    const frames = gcFrames_(identity.email);
    const inventory = gcInventory_(identity.email, frames);
    gcValidateDeckSlots_(payload.slots, inventory.ownedCards, true);
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    const collection = gcPlayerCollection_(user, gcStarterDeckSlots_(inventory.ownedCards));
    collection.presets[payload.index] = { name: name, slots: payload.slots };
    user.collectionJson = JSON.stringify(collection);
    if (payload.slots.every(Boolean)) user.lastDeckJson = JSON.stringify(payload.slots);
    user.updatedAt = new Date().toISOString();
    gcEnsureCollectionColumn_(record.sheet);
    gcWriteUser_(record, user);
    return { user: user, inventory: inventory, frames: frames };
  });
  return gcState_(identity, null, snapshot);
}

function gcClaimCollectionRewards_(token, requestId) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  gcRequestId_(requestId);
  const snapshot = gcWithLock_(function () {
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    const frames = gcFrames_(identity.email);
    const inventory = gcInventory_(identity.email, frames);
    const collection = gcPlayerCollection_(user, gcStarterDeckSlots_(inventory.ownedCards));
    if (collection.claimReceipt && collection.claimReceipt.id === requestId) return { user: user, inventory: inventory, frames: frames, awarded: collection.claimReceipt.awarded };
    const progress = gcCollectionState_(user, inventory);
    const rewards = progress.collectionRewards.filter(function (tier) { return !tier.claimed && tier.count <= progress.collectionCount; });
    if (!rewards.length) return { user: user, inventory: inventory, frames: frames, awarded: 0 };
    const now = new Date().toISOString();
    let awarded = 0;
    const entries = rewards.map(function (tier) {
      awarded += tier.reward;
      user.gPoint = Number(user.gPoint || 0) + tier.reward;
      collection.claimed.push(tier.count);
      return [Utilities.getUuid(), identity.email, tier.reward, 'collection_reward', 'cards:' + tier.count, user.gPoint, now];
    });
    user.totalEarned = Number(user.totalEarned || 0) + awarded;
    user.updatedAt = now;
    collection.claimReceipt = { id: requestId, awarded: awarded };
    user.collectionJson = JSON.stringify(collection);
    gcEnsureCollectionColumn_(record.sheet);
    const pointLog = gcSheet_('PointLog');
    gcCommitEvent_([{ sheet: record.sheet, row: record.rowNumber, values: [gcUserValues_(user)] },
      { sheet: pointLog, row: pointLog.getLastRow() + 1, values: entries }]);
    return { user: user, inventory: inventory, frames: frames, awarded: awarded };
  });
  return gcState_(identity, { awarded: snapshot.awarded }, snapshot);
}

function gcOpenPack_(token, payload, requestId) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  gcRequestId_(requestId);
  return gcWithLock_(function () {
    if (gcPointLogEntry_(identity.email, 'open_pack', requestId)) {
      const cached = gcCachedResult_(identity.email, 'open_pack', requestId);
      if (cached) return cached;
      const eventReceipt = gcEventSheet_('ChristmasPurchases').getDataRange().getValues().slice(1).find(function (row) { return row[0] === requestId && String(row[1]).toLowerCase() === identity.email; });
      if (eventReceipt) return gcChristmasPackResult_(identity, JSON.parse(eventReceipt[3]), eventReceipt[5] === true);
      const acquired = gcOwned_(identity.email).filter(function (card) { return card.source === 'pack:' + requestId; });
      return gcState_(identity, { acquired: acquired });
    }
    const pack = gcChristmasPacks_(gcPackMaster_()).find(function (item) { return item.packId === payload.packId; });
    if (pack && pack.eventId === GC_CHRISTMAS_ID) return gcOpenChristmasPack_(identity, pack, requestId);
    const today = gcToday_();
    if (!pack || pack.startAt && pack.startAt.slice(0, 10) > today || pack && pack.endAt && pack.endAt.slice(0, 10) < today) gcError_('NOT_FOR_SALE', 'このパックは購入できません');
    const counter = gcCounter_(identity.email, today);
    if (Number(counter.values[5] || 0) >= gcNumber_(identity.settings, 'packDailyLimit', 10, 0, 1000)) gcError_('DAILY_LIMIT', '今日のパック購入上限に達しました');
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    if (Number(user.gPoint || 0) < pack.price) gcError_('NOT_ENOUGH_POINTS', 'Gポイントが足りません');
    const master = gcCardMaster_();
    const pool = master.filter(function (card) { return (pack.eventId === GC_CHRISTMAS_ID || GC_EVENT_CARD_IDS.indexOf(card.cardId) < 0 && card.inPack) && pack.cardPool.indexOf(card.cardId) >= 0; });
    const rates = Object.keys(pack.rarityRates).filter(function (rarity) { return Number(pack.rarityRates[rarity]) > 0; }).map(function (rarity) { return { rarity: rarity, rate: Number(pack.rarityRates[rarity]), cards: pool.filter(function (card) { return card.rarity === rarity; }) }; });
    if (!Number.isInteger(pack.cardsPerPack) || pack.cardsPerPack < 1 || pack.cardsPerPack > 10 ||
        !rates.length || rates.some(function (item) { return !item.cards.length || !Number.isFinite(item.rate) || item.rate <= 0; }) ||
        Math.abs(rates.reduce(function (sum, item) { return sum + item.rate; }, 0) - 100) > .001 ||
        pack.pityCount > 0 && !pool.some(function (card) { return card.rarity === 'SR' || card.rarity === 'SSR'; })) gcError_('BAD_PACK', 'パックの設定を先生に確認してください');
    const drawn = [];
    let pity = Number(user.pityCounter || 0);
    for (let index = 0; index < pack.cardsPerPack; index++) {
      const guaranteed = index === 0 && pack.pityCount > 0 && pity >= pack.pityCount;
      const choices = guaranteed ? rates.filter(function (item) { return item.rarity === 'SR' || item.rarity === 'SSR'; }) : rates;
      const total = choices.reduce(function (sum, item) { return sum + item.rate; }, 0);
      let roll = Math.random() * total;
      let picked = choices[choices.length - 1];
      for (let n = 0; n < choices.length; n++) { roll -= choices[n].rate; if (roll < 0) { picked = choices[n]; break; } }
      drawn.push(picked.cards[Math.floor(Math.random() * picked.cards.length)]);
    }
    if (drawn.some(function (card) { return card.rarity === 'SR' || card.rarity === 'SSR'; })) pity = 0;
    else pity++;
    const acquired = drawn.map(function (card) { return { ownedId: Utilities.getUuid(), cardId: card.cardId, trainLevel: 0, rarity: card.rarity }; });
    const now = new Date().toISOString();
    const ownedSheet = gcSheet_('OwnedCards');
    ownedSheet.getRange(ownedSheet.getLastRow() + 1, 1, acquired.length, GC_HEADERS.OwnedCards.length).setValues(acquired.map(function (card) { return [card.ownedId, identity.email, card.cardId, 0, 'pack:' + requestId, now, '', 0]; }));
    user.gPoint = Number(user.gPoint || 0) - pack.price;
    user.pityCounter = pity;
    user.updatedAt = now;
    gcWriteUser_(record, user);
    counter.values[5] = Number(counter.values[5] || 0) + 1;
    counter.sheet.getRange(counter.rowNumber, 1, 1, GC_HEADERS.DailyCounters.length).setValues([counter.values]);
    gcPointLog_(identity.email, -pack.price, 'open_pack', requestId, user.gPoint);
    const completedMissions = gcAwardMissions_(identity, user, { open_pack: 1 });
    gcWriteUser_(record, user);
    return gcRememberResult_(identity.email, 'open_pack', requestId, gcState_(identity, { acquired: acquired, completedMissions: completedMissions, pityRemaining: pack.pityCount ? Math.max(0, pack.pityCount - pity) : null }));
  });
}

function gcGetCpuRecent_(token) {
  const identity = gcSession_(token, false);
  return gcCpuRecent_(identity.email);
}

function gcBattleMenu_(token) {
  const identity = gcSession_(token, false);
  const user = gcUserObject_(identity.record);
  return { decks: gcBattleConfigRows_(), recent: gcCpuRecent_(identity.email), lastDeck: user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [], playLimit: identity.playLimit };
}

function gcCpuRecent_(email) {
  const key = gcCpuRecentKey_(email);
  try { const cached = CacheService.getScriptCache().get(key); if (cached) return JSON.parse(cached); } catch (_) { /* Sheets is authoritative. */ }
  const recent = { 1: [], 2: [], 3: [] };
  const sheet = gcSheet_('BattleLog');
  // Read recent rows first and only the six columns used by this view.
  for (let end = sheet.getLastRow(), window = 1200; end >= 2;) {
    const start = Math.max(2, end - window + 1);
    const rows = sheet.getRange(start, 1, end - start + 1, 6).getValues();
    for (let index = rows.length - 1; index >= 0; index--) {
      const row = rows[index], level = Number(row[4]);
      if (String(row[1]).toLowerCase() !== email || row[2] !== 'cpu' ||
          !recent[level] || recent[level].length >= 10 || ['win', 'loss', 'draw'].indexOf(row[5]) < 0) continue;
      recent[level].push({ battleId: String(row[0]), result: String(row[5]) });
    }
    if (recent[1].length === 10 && recent[2].length === 10 && recent[3].length === 10) break;
    // An infrequent player may have no Lv2/Lv3 history. Fall back once rather
    // than issuing hundreds of small reads to prove those histories are empty.
    end = start - 1;
    window = end - 1;
  }
  try { CacheService.getScriptCache().put(key, JSON.stringify(recent), 600); } catch (_) { /* Optional display cache. */ }
  return recent;
}

function gcCpuRecentKey_(email) {
  return 'gc-cpu-recent-v1:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email));
}

function gcAddCpuRecent_(email, level, battleId, result) {
  if ([1, 2, 3].indexOf(level) < 0) return;
  const key = gcCpuRecentKey_(email);
  try {
    const cached = CacheService.getScriptCache().get(key);
    if (!cached) return;
    const recent = JSON.parse(cached);
    recent[level] = [{ battleId: battleId, result: result }].concat(recent[level].filter(function (match) { return match.battleId !== battleId; })).slice(0, 10);
    CacheService.getScriptCache().put(key, JSON.stringify(recent), 600);
  } catch (_) { CacheService.getScriptCache().remove(key); }
}

function gcBattleLogEntry_(battleId, email) {
  const sheet = gcSheet_('BattleLog'), last = sheet.getLastRow();
  if (last < 2) return null;
  // Avoid transferring every result, opponent name and timestamp just to find an ID.
  const keys = sheet.getRange(2, 1, last - 1, 2).getValues();
  const index = keys.findIndex(function (row) { return row[0] === battleId && String(row[1]).toLowerCase() === email; });
  return index < 0 ? null : sheet.getRange(index + 2, 1, 1, GC_HEADERS.BattleLog.length).getValues()[0];
}

function gcBattleReward_(identity, user, counter, extra, santa) {
  user = user || gcUserObject_(gcFindUser_(identity.email));
  counter = counter || gcCounter_(identity.email, gcToday_(), false).values;
  const state = {
    gPoint: Number(user.gPoint || 0), runCount: Number(user.runCount || 0), pityCounter: Number(user.pityCounter || 0),
    maxLife: gcNumber_(identity.settings, 'initialLife', 100, 1, 9999) + Number(user.runCount || 0) * gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100),
    lastDeck: user.lastDeckJson ? JSON.parse(user.lastDeckJson) : [],
    missions: gcMissionState_(identity.email, gcToday_()),
    daily: { cpuRewards: Number(counter[2] || 0), onlineRewards: Number(counter[3] || 0), packsBought: Number(counter[5] || 0) },
  };
  if (santa) { state.frames = gcFrames_(identity.email); state.christmas = gcChristmasView_(identity.email, false); }
  return Object.assign(state, extra || {});
}

function gcReportBattle_(token, payload) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity);
  if (typeof payload.battleId !== 'string' || !/^[a-f0-9-]{20,64}$/i.test(payload.battleId) || payload.mode !== 'cpu' ||
      ![1, 2, 3, 4].includes(Number(payload.cpuLevel)) || ['win', 'draw', 'loss'].indexOf(payload.result) < 0 ||
      ['sample', 'owned'].indexOf(payload.deckMode) < 0) gcError_('BAD_REQUEST', '対戦結果を確認できません');
  const response = function (user, counter, extra, santa) {
    return payload.compactResult === true ? gcBattleReward_(identity, user, counter, extra, santa) : gcState_(identity, extra, { user: user, counter: counter });
  };
  return gcWithLock_(function () {
    const log = gcSheet_('BattleLog');
    const old = gcBattleLogEntry_(payload.battleId, identity.email);
    if (old) {
      if (Number(old[4]) === 4 && old[5] === 'win') { gcChristmasRecord_(identity.email, { kind: 'santa', battleId: String(old[0]), startedAt: String(old[8]) }); return response(null, null, { awarded: Number(old[7] || 0), duplicate: true }, true); }
      const cached = gcCachedResult_(identity.email, 'battle', payload.battleId);
      if (cached && (payload.compactResult === true || Array.isArray(cached.ownedCards))) return cached;
      return response(null, null, { awarded: Number(old[7] || 0), duplicate: true }, Number(old[4]) === 4);
    }
    if (Number(payload.cpuLevel) === 4 && (!gcChristmasActive_(gcChristmasConfig_().live) || payload.eventId !== GC_CHRISTMAS_ID || payload.deckMode !== 'owned')) gcError_('NOT_AVAILABLE', 'サンタCPUの開催期間を確認してください');
    const today = gcToday_();
    const counter = gcCounter_(identity.email, today);
    const record = gcFindUser_(identity.email);
    const user = gcUserObject_(record);
    const remaining = gcNumber_(identity.settings, 'cpuRewardDailyCap', 3, 0, 100) - Number(counter.values[2] || 0);
    let award = 0;
    if (remaining > 0 && payload.result === 'win') {
      award += gcNumber_(identity.settings, 'cpuRewardLv' + Math.min(3, Number(payload.cpuLevel)), [0, 5, 10, 20][Math.min(3, Number(payload.cpuLevel))], 0, 10000);
      counter.values[2] = Number(counter.values[2] || 0) + 1;
    }
    if (payload.result === 'win' && counter.values[4] !== true) {
      award += gcNumber_(identity.settings, 'firstWinBonus', 20, 0, 10000);
      counter.values[4] = true;
    }
    user.gPoint = Number(user.gPoint || 0) + award;
    user.totalEarned = Number(user.totalEarned || 0) + award;
    user.updatedAt = new Date().toISOString();
    gcWriteUser_(record, user);
    counter.sheet.getRange(counter.rowNumber, 1, 1, GC_HEADERS.DailyCounters.length).setValues([counter.values]);
    if (award) gcPointLog_(identity.email, award, 'battle', payload.battleId, user.gPoint);
    const completedMissions = gcAwardMissions_(identity, user, { play_cpu: 1, win_cpu: payload.result === 'win' ? 1 : 0, win_battle: payload.result === 'win' ? 1 : 0 });
    gcWriteUser_(record, user);
    log.appendRow([payload.battleId, identity.email, 'cpu', payload.deckMode, Number(payload.cpuLevel), payload.result, '', award, new Date().toISOString()]);
    gcAddCpuRecent_(identity.email, Number(payload.cpuLevel), payload.battleId, payload.result);
    if (Number(payload.cpuLevel) === 4 && payload.result === 'win') gcChristmasRecord_(identity.email, { kind: 'santa', battleId: payload.battleId });
    return gcRememberResult_(identity.email, 'battle', payload.battleId, response(user, counter.values, { awarded: award, completedMissions: completedMissions }, Number(payload.cpuLevel) === 4));
  });
}

function gcAdminGetEconomy_(token) {
  gcSession_(token, true);
  const settings = gcSettings_();
  return {
    settings: GC_ECONOMY_SETTINGS.map(function (row) { return { key: row[0], value: settings[row[0]] === undefined ? row[1] : settings[row[0]], description: row[2] }; }),
    cards: gcCardMaster_().filter(function (card) { return card.cardId !== 'G023'; }),
    packs: gcMasterRows_('Packs').filter(function (row) { return row[0]; }).map(function (row) { return { packId: row[0], name: row[1], price: Number(row[2]), cardsPerPack: Number(row[3]), rarityRates: gcRarityRates_(row[4]), cardPool: JSON.parse(row[5] || '[]'), pityCount: Number(row[6] || 0), active: row[9] === true, imageKey: gcPackImageKey_(row[10], row[0]) }; }),
    missions: gcMasterRows_('Missions').filter(function (row) { return row[0]; }).map(function (row) { return { missionId: row[0], period: row[1], condition: row[2], targetCount: Number(row[3]), reward: Number(row[4]), label: row[5], active: row[6] === true }; }),
    decks: gcBattleConfigRows_(),
  };
}

function gcAdminSaveDeck_(token, payload) {
  gcSession_(token, true);
  if (['sample', 'cpu-1', 'cpu-2', 'cpu-3'].indexOf(payload.deckId) < 0 || !Array.isArray(payload.cardIds) || payload.cardIds.length < 4 || payload.cardIds.length > 40 || new Set(payload.cardIds).size !== payload.cardIds.length ||
      !Number.isInteger(Number(payload.maxLife)) || Number(payload.maxLife) < 1 || Number(payload.maxLife) > 9999 ||
      !Number.isInteger(Number(payload.rockTrainLevel)) || Number(payload.rockTrainLevel) < 0 || Number(payload.rockTrainLevel) > 99) gcError_('BAD_DECK', 'デッキの設定を確認してください');
  const master = gcCardMaster_();
  if (!payload.cardIds.every(function (id) { return master.some(function (card) { return card.cardId === id; }); })) gcError_('BAD_DECK', '登録済みのカードから選んでください');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Decks');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === payload.deckId; });
    if (index < 1) gcError_('NOT_SETUP', 'デッキを初期化してください');
    sheet.getRange(index + 1, 3, 1, 3).setValues([[JSON.stringify(payload.cardIds), Number(payload.maxLife), Number(payload.rockTrainLevel)]]);
    gcClearMasterCache_('Decks');
    return { deckId: payload.deckId };
  });
}

function gcAdminSaveSettings_(token, payload) {
  gcSession_(token, true);
  const definition = GC_ECONOMY_SETTINGS.find(function (row) { return row[0] === payload.key; });
  if (!definition) gcError_('BAD_REQUEST', '変更できない設定です');
  const value = String(payload.value === undefined ? '' : payload.value).trim();
  if (value !== '' && (!/^\d+$/.test(value) || Number(value) > 100000)) gcError_('BAD_REQUEST', '0以上の整数を入力してください');
  if (value === '' && payload.key !== 'maxLifeCap') gcError_('BAD_REQUEST', '数値を入力してください');
  if (['economyEnabled', 'learningEnabled', 'onlineEnabled', 'rankingEnabled'].indexOf(payload.key) >= 0 && value !== '0' && value !== '1') gcError_('BAD_REQUEST', '公開設定は0か1にしてください');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Settings');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === payload.key; });
    if (index < 1) gcError_('NOT_SETUP', '設定を初期化してください');
    sheet.getRange(index + 1, 2).setValue(value);
    return { key: payload.key, value: value };
  });
}

function gcAdminSaveCard_(token, payload) {
  gcSession_(token, true);
  const price = payload.shopPrice === '' || payload.shopPrice === null ? '' : Number(payload.shopPrice);
  if (price !== '' && (!Number.isInteger(price) || price < 0 || price > 100000) || typeof payload.active !== 'boolean' || typeof payload.inPack !== 'boolean') gcError_('BAD_REQUEST', 'カードの価格と設定を確認してください');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Cards');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === payload.cardId; });
    if (index < 1) gcError_('BAD_REQUEST', 'カードが見つかりません');
    if (rows[index][3] === 'SSR' && price !== '') gcError_('BAD_REQUEST', 'SSRはパック限定です');
    sheet.getRange(index + 1, 9, 1, 3).setValues([[price, payload.inPack, payload.active]]);
    gcClearMasterCache_('Cards');
    return { cardId: payload.cardId, shopPrice: price, inPack: payload.inPack, active: payload.active };
  });
}

function gcAdminSavePack_(token, payload) {
  gcSession_(token, true);
  if (payload.packId === GC_CHRISTMAS_ID) gcError_('BAD_PACK', 'クリスマス限定パックはイベントの設定から変更してください');
  const rawRates = payload.rarityRates;
  const rates = rawRates && typeof rawRates === 'object' ? Object.fromEntries(Object.entries(rawRates).filter(function (entry) { return Number(entry[1]) > 0; })) : null;
  const pool = payload.cardPool;
  if (typeof payload.packId !== 'string' || !/^[a-z0-9-]{1,32}$/.test(payload.packId) || typeof payload.name !== 'string' || !payload.name.trim() || payload.name.length > 40 ||
      !Number.isInteger(Number(payload.price)) || Number(payload.price) < 0 || Number(payload.price) > 100000 ||
      !Number.isInteger(Number(payload.cardsPerPack)) || Number(payload.cardsPerPack) < 1 || Number(payload.cardsPerPack) > 10 ||
      !Number.isInteger(Number(payload.pityCount)) || Number(payload.pityCount) < 0 || Number(payload.pityCount) > 100 ||
      typeof payload.active !== 'boolean' || payload.imageKey && GC_PACK_IMAGE_KEYS.indexOf(payload.imageKey) < 0 || !Array.isArray(pool) || !pool.length || !rates || !Object.values(rawRates).every(function (value) { return Number.isFinite(Number(value)) && Number(value) >= 0; })) gcError_('BAD_REQUEST', 'パックの設定を確認してください');
  const master = gcCardMaster_();
  const keys = Object.keys(rates);
  if (!keys.length || keys.some(function (rarity) { return ['N', 'R', 'SR', 'SSR'].indexOf(rarity) < 0 || !Number.isFinite(Number(rates[rarity])) || Number(rates[rarity]) <= 0 || !pool.some(function (id) { return master.some(function (card) { return card.cardId === id && card.rarity === rarity && card.inPack; }); }); }) ||
      Math.abs(keys.reduce(function (sum, key) { return sum + Number(rates[key]); }, 0) - 100) > .001 ||
      pool.some(function (id) { return !master.some(function (card) { return card.cardId === id && card.inPack; }); }) ||
      Number(payload.pityCount) > 0 && !keys.some(function (key) { return key === 'SR' || key === 'SSR'; })) gcError_('BAD_PACK', '排出率と収録カードのレア度を確認してください');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Packs');
    const currentHeader = sheet.getRange(1, 1, 1, GC_HEADERS.Packs.length).getValues()[0];
    if (currentHeader.slice(0, -1).join('|') === GC_HEADERS.Packs.slice(0, -1).join('|') && currentHeader[GC_HEADERS.Packs.length - 1] === '') {
      sheet.getRange(1, GC_HEADERS.Packs.length).setValue('imageKey');
    } else if (currentHeader.join('|') !== GC_HEADERS.Packs.join('|')) {
      gcError_('BAD_SCHEMA', 'Packsシートの見出しを確認してください');
    }
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === payload.packId; });
    const existing = index >= 1 ? rows[index] : [];
    const values = [payload.packId, payload.name.trim(), Number(payload.price), Number(payload.cardsPerPack), JSON.stringify(rates), JSON.stringify(pool), Number(payload.pityCount), existing[7] || '', existing[8] || '', payload.active, gcPackImageKey_(payload.imageKey, payload.packId)];
    if (index >= 1) sheet.getRange(index + 1, 1, 1, GC_HEADERS.Packs.length).setValues([values]);
    else sheet.appendRow(values);
    gcClearMasterCache_('Packs');
    return { packId: payload.packId };
  });
}

function gcAdminSaveMission_(token, payload) {
  gcSession_(token, true);
  const conditions = ['submit_test', 'perfect_test', 'submit_reflection', 'win_battle', 'win_cpu', 'win_online', 'play_online', 'play_cpu', 'train', 'open_pack', 'login'];
  if (typeof payload.missionId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(payload.missionId) || ['daily', 'weekly'].indexOf(payload.period) < 0 ||
      conditions.indexOf(payload.condition) < 0 || !Number.isInteger(Number(payload.targetCount)) || Number(payload.targetCount) < 1 || Number(payload.targetCount) > 1000 ||
      !Number.isInteger(Number(payload.reward)) || Number(payload.reward) < 0 || Number(payload.reward) > 100000 ||
      typeof payload.label !== 'string' || !payload.label.trim() || payload.label.length > 80 || typeof payload.active !== 'boolean') gcError_('BAD_REQUEST', 'ミッションの設定を確認してください');
  return gcWithLock_(function () {
    const sheet = gcSheet_('Missions');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === payload.missionId; });
    const values = [payload.missionId, payload.period, payload.condition, Number(payload.targetCount), Number(payload.reward), payload.label.trim(), payload.active, index >= 1 ? rows[index][7] : sheet.getLastRow()];
    if (index >= 1) sheet.getRange(index + 1, 1, 1, GC_HEADERS.Missions.length).setValues([values]);
    else sheet.appendRow(values);
    gcClearMasterCache_('Missions');
    return { missionId: payload.missionId };
  });
}

function gcAdminRows_(name) {
  const sheet = gcSheet_(name);
  const count = sheet.getLastRow() - 1;
  return count > 0 ? sheet.getRange(2, 1, count, GC_HEADERS[name].length).getValues().filter(function (row) { return row[0]; }) : [];
}

function gcAdminDay_(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  // All game records use modern Japan time (UTC+9, no DST). Keep this hot
  // aggregation loop in JavaScript instead of invoking Utilities per row.
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function gcAdminDateKey_(value) {
  if (value instanceof Date) return gcAdminDay_(value);
  const text = String(value || '');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(text) && Number.isFinite(Date.parse(text)) ? gcAdminDay_(text) : text;
}

// A dashboard only needs IDs and dates, never historical answer/reflection text.
function gcAdminDatedRows_(name, dateColumn) {
  const sheet = gcSheet_(name), count = sheet.getLastRow() - 1;
  if (count <= 0) return [];
  const ids = sheet.getRange(2, 1, count, 1).getValues();
  const dates = sheet.getRange(2, dateColumn, count, 1).getValues();
  const rows = [];
  ids.forEach(function (id, index) {
    if (!id[0]) return;
    const row = []; row[0] = id[0]; row[dateColumn - 1] = dates[index][0]; rows.push(row);
  });
  return rows;
}

// Keep this timetable in sync with src/portal/schoolTime.ts (parity-tested).
function gcSchoolPeriods_(date) {
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  if (weekday === 0 || weekday === 6) return [];
  const periods = [
    { label: '朝の学活', start: '08:15', end: '08:30' },
    { label: '1時間目', start: '08:40', end: '09:30' },
    { label: '2時間目', start: '09:40', end: '10:30' },
    { label: '3時間目', start: '10:40', end: '11:30' },
    { label: '4時間目', start: '11:40', end: '12:30' },
  ];
  return periods.concat(weekday === 1 ? [
    { label: '5時間目', start: '13:35', end: '14:25' },
    { label: '帰りの学活', start: '14:30', end: '14:40' },
  ] : [
    { label: '5時間目', start: '13:45', end: '14:35' },
    { label: '6時間目', start: '14:45', end: '15:35' },
    { label: '帰りの学活', start: '15:40', end: '15:50' },
  ]).map(function (period) { return Object.assign({ key: date + ':' + period.start }, period); });
}

function gcPeriodAccessIndex_() {
  const raw = PropertiesService.getScriptProperties().getProperty('GC_PERIOD_ACCESS_INDEX');
  return raw ? JSON.parse(raw) : { startedAt: null, days: [] };
}

function gcPeriodAccessRows_(sheet, index, date) {
  if (!sheet) return [];
  const position = index.days.findIndex(function (day) { return day.date === date; });
  if (position < 0) return [];
  const start = index.days[position].start;
  const end = position + 1 < index.days.length ? index.days[position + 1].start - 1 : sheet.getLastRow();
  return end >= start ? sheet.getRange(start, 1, end - start + 1, 4).getValues() : [];
}

function gcRecordPeriodAccess_(identity) {
  if (identity.admin) return null;
  // Fail-safe telemetry: an unavailable log must never prevent login or play.
  // The client retries quietly; identities and timestamps always come from GAS.
  let locked = false;
  const lock = LockService.getScriptLock();
  try {
    const now = Date.now();
    const local = new Date(now + 9 * 3600000).toISOString();
    const date = local.slice(0, 10), clock = local.slice(11, 16);
    const period = gcSchoolPeriods_(date).find(function (item) { return clock >= item.start && clock < item.end; });
    if (!period) return null;
    const cached = gcCachedResult_(identity.email, 'period-access', period.key);
    if (cached) return cached;
    // Use only a short append lock, without the economy transaction/recovery path.
    if (!lock.tryLock(1000)) return null;
    locked = true;
    const repeated = gcCachedResult_(identity.email, 'period-access', period.key);
    if (repeated) return repeated;
    let sheet = gcBook_().getSheetByName('PeriodAccess');
    if (!sheet) {
      sheet = gcBook_().insertSheet('PeriodAccess');
      sheet.getRange(1, 1, 1, 4).setValues([GC_HEADERS.PeriodAccess]);
      sheet.setFrozenRows(1);
    }
    const index = gcPeriodAccessIndex_();
    let day = index.days.find(function (item) { return item.date === date; });
    if (!day) {
      // Append-only day boundaries make today's/yesterday's reads independent
      // of years of history. The small index retains the latest 14 access days.
      day = { date: date, start: sheet.getLastRow() + 1 };
      index.days.push(day);
      index.days = index.days.slice(-14);
      if (!index.startedAt) index.startedAt = new Date(now).toISOString();
      PropertiesService.getScriptProperties().setProperty('GC_PERIOD_ACCESS_INDEX', JSON.stringify(index));
    }
    const existing = gcPeriodAccessRows_(sheet, index, date).find(function (row) {
      return row[1] === identity.email && row[2] === period.key;
    });
    const at = existing ? new Date(existing[3]).toISOString() : new Date(now).toISOString();
    if (!existing) {
      sheet.appendRow([date, identity.email, period.key, at]);
      SpreadsheetApp.flush();
    }
    return gcRememberResult_(identity.email, 'period-access', period.key, { key: period.key, firstAccessAt: at });
  } catch (_) { return null; }
  finally { if (locked) lock.releaseLock(); }
}

function gcAdminPeriodAccess_(date, users, adminEmails, sheet, index) {
  const periods = gcSchoolPeriods_(date).map(function (period) { return Object.assign({ users: [] }, period); });
  const students = {};
  users.forEach(function (row) {
    const email = String(row[0]).trim().toLowerCase();
    if (row[1] !== 'admin' && adminEmails.indexOf(email) < 0) students[email] = {
      email: email, name: String(row[4] || row[5] || '未登録'), className: String(row[2] || ''), number: String(row[3] || ''),
    };
  });
  const seen = {};
  gcPeriodAccessRows_(sheet, index, date).forEach(function (row) {
    const period = periods.find(function (item) { return item.key === row[2]; });
    const student = students[row[1]], at = Date.parse(row[3]);
    if (!period || !student || !Number.isFinite(at)) return;
    const key = period.key + ':' + row[1];
    if (seen[key]) { if (at < Date.parse(seen[key].firstAccessAt)) seen[key].firstAccessAt = new Date(at).toISOString(); return; }
    const entry = Object.assign({ firstAccessAt: new Date(at).toISOString() }, student);
    seen[key] = entry;
    period.users.push(entry);
  });
  periods.forEach(function (period) {
    period.users.sort(function (a, b) { return a.firstAccessAt.localeCompare(b.firstAccessAt) || a.name.localeCompare(b.name, 'ja'); });
  });
  return periods;
}

function gcAdminDashboard_(token) {
  const identity = gcSession_(token, true);
  const today = gcToday_();
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  const users = gcAdminRows_('Users');
  const tests = gcAdminDatedRows_('TestResponses', 12);
  const reflections = gcAdminDatedRows_('ReflectionResponses', 6);
  const logs = gcAdminRows_('PointLog');
  const accessSheet = gcBook_().getSheetByName('PeriodAccess');
  const accessIndex = gcPeriodAccessIndex_();
  const adminEmails = gcAdminEmails_(identity.settings);
  const yesterdayLogins = new Set(logs.filter(function (row) {
    return row[3] === 'login_bonus' && gcAdminDateKey_(row[4]) === yesterday;
  }).map(function (row) { return String(row[1]).trim().toLowerCase(); }));
  const studentCount = users.filter(function (row) { return row[1] !== 'admin'; }).length;
  const summarize = function (date) {
    const dayLogs = logs.filter(function (row) { return gcAdminDay_(row[6]) === date; });
    const loginUsers = users.filter(function (row) {
      const email = String(row[0]).trim().toLowerCase();
      return gcAdminDateKey_(row[10]) === date || (date === yesterday && yesterdayLogins.has(email));
    }).map(function (row) {
      return {
        email: String(row[0]).trim().toLowerCase(), role: String(row[1] || ''),
        className: String(row[2] || ''), number: String(row[3] || ''),
        name: String(row[4] || row[5] || (row[1] === 'admin' ? '管理者' : '未登録')),
      };
    });
    return {
      date: date,
      students: studentCount,
      logins: loginUsers.length,
      loginUsers: loginUsers,
      periodAccess: gcAdminPeriodAccess_(date, users, adminEmails, accessSheet, accessIndex),
      accessTrackingStartedAt: accessIndex.startedAt,
      testAttempts: tests.filter(function (row) { return gcAdminDay_(row[11]) === date; }).length,
      reflectionSubmissions: reflections.filter(function (row) { return gcAdminDay_(row[5]) === date; }).length,
      pointsIssued: dayLogs.reduce(function (sum, row) { return sum + Math.max(0, Number(row[2] || 0)); }, 0),
      pointsSpent: dayLogs.reduce(function (sum, row) { return sum + Math.max(0, -Number(row[2] || 0)); }, 0),
    };
  };
  const current = summarize(today);
  return {
    date: current.date,
    students: current.students,
    logins: current.logins,
    todayLoginUsers: current.loginUsers,
    periodAccess: current.periodAccess,
    accessTrackingStartedAt: current.accessTrackingStartedAt,
    testAttempts: current.testAttempts,
    reflectionSubmissions: current.reflectionSubmissions,
    pointsIssued: current.pointsIssued,
    pointsSpent: current.pointsSpent,
    yesterday: summarize(yesterday),
  };
}

function gcAdminStudent_(row, identity, ownedCounts) {
  const email = String(row[0]).trim().toLowerCase();
  return {
    email: email, role: String(row[1]), className: String(row[2] || ''), number: String(row[3] || ''),
    name: String(row[4] || ''), nickname: String(row[5] || ''), gPoint: Number(row[6] || 0),
    maxLife: gcNumber_(identity.settings, 'initialLife', 100, 1, 9999) + Number(row[7] || 0) * gcNumber_(identity.settings, 'lifePerRun', 5, 1, 100),
    ownedCount: ownedCounts[email] || 0,
    rankingExcluded: gcRankingExcludedEmails_(identity.settings).indexOf(email) >= 0,
    playLimited: gcPlayLimitedEmails_(identity.settings).indexOf(email) >= 0,
  };
}

function gcRankingExcludedEmails_(settings) {
  const value = String(settings.rankingExcludedEmails || '').trim();
  if (!value) return [];
  let emails;
  try { emails = JSON.parse(value); }
  catch (_) { gcError_('BAD_SETTING', 'ランキング除外設定を確認してください'); }
  if (!Array.isArray(emails) || emails.some(function (email) { return typeof email !== 'string'; })) gcError_('BAD_SETTING', 'ランキング除外設定を確認してください');
  return emails.map(function (email) { return email.trim().toLowerCase(); });
}

function gcPlayLimitedEmails_(settings) {
  const value = String(settings.playLimitedEmails || '').trim();
  if (!value) return [];
  let emails;
  try { emails = JSON.parse(value); }
  catch (_) { gcError_('BAD_SETTING', '利用時間の設定を確認してください'); }
  if (!Array.isArray(emails) || emails.some(function (email) { return typeof email !== 'string'; })) gcError_('BAD_SETTING', '利用時間の設定を確認してください');
  return emails.map(function (email) { return email.trim().toLowerCase(); });
}

function gcPlayLimitToday_(settings, email, today) {
  const value = String(settings.playLimitToday || '').trim();
  if (!value) return null;
  let state;
  try { state = JSON.parse(value); }
  catch (_) { gcError_('BAD_SETTING', '利用時間の記録を確認してください'); }
  if (!state || typeof state !== 'object' || typeof state.dateKey !== 'string' || !state.expiresByEmail || typeof state.expiresByEmail !== 'object') gcError_('BAD_SETTING', '利用時間の記録を確認してください');
  if (state.dateKey !== today || !state.expiresByEmail[email]) return null;
  const expiresAt = String(state.expiresByEmail[email]);
  if (!Number.isFinite(Date.parse(expiresAt))) gcError_('BAD_SETTING', '利用時間の記録を確認してください');
  return { dateKey: today, expiresAt: expiresAt, firstLoginToday: false, serverNow: new Date().toISOString() };
}

function gcPlayLimit_(email, settings) {
  if (gcPlayLimitedEmails_(settings).indexOf(email) < 0) return null;
  const today = gcToday_();
  const existing = gcPlayLimitToday_(settings, email, today);
  if (existing) return existing;
  return gcWithLock_(function () {
    const current = gcSettings_();
    if (gcPlayLimitedEmails_(current).indexOf(email) < 0) return null;
    const started = gcPlayLimitToday_(current, email, today);
    if (started) return started;
    let state = { dateKey: today, expiresByEmail: {} };
    if (current.playLimitToday) {
      const previous = JSON.parse(current.playLimitToday);
      if (previous.dateKey === today) state = previous;
    }
    const now = Date.now();
    const expiresAt = new Date(now + 10 * 60 * 1000).toISOString();
    state.expiresByEmail[email] = expiresAt;
    const value = JSON.stringify(state);
    if (value.length > 45000) gcError_('BAD_SETTING', '利用時間の記録が多すぎます');
    const sheet = gcSheet_('Settings');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === 'playLimitToday'; });
    if (index < 1) sheet.appendRow(['playLimitToday', value, '利用制限対象者の当日の利用期限。管理画面から設定']);
    else sheet.getRange(index + 1, 2).setValue(value);
    return { dateKey: today, expiresAt: expiresAt, firstLoginToday: true, serverNow: new Date(now).toISOString() };
  });
}

function gcGetPlayLimit_(token) {
  return gcSession_(token, false).playLimit;
}

function gcAdminSetPlayLimited_(token, payload) {
  const identity = gcSession_(token, true);
  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || typeof payload.limited !== 'boolean') gcError_('BAD_REQUEST', '利用時間の設定を確認してください');
  if (gcAdminEmails_(identity.settings).indexOf(email) >= 0) gcError_('BAD_REQUEST', '管理者アカウントには設定できません');
  return gcWithLock_(function () {
    if (!gcFindUser_(email)) gcError_('NOT_FOUND', '利用者が見つかりません');
    const limited = new Set(gcPlayLimitedEmails_(gcSettings_()));
    if (payload.limited) limited.add(email);
    else limited.delete(email);
    const value = JSON.stringify(Array.from(limited).sort());
    if (value.length > 45000) gcError_('BAD_REQUEST', '利用制限の登録件数が多すぎます');
    const sheet = gcSheet_('Settings');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === 'playLimitedEmails'; });
    if (index < 1) sheet.appendRow(['playLimitedEmails', value, '1日10分の利用制限対象。管理画面から設定']);
    else sheet.getRange(index + 1, 2).setValue(value);
    return { email: email, playLimited: payload.limited };
  });
}

function gcAdminSetRankingExcluded_(token, payload) {
  gcSession_(token, true);
  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || typeof payload.excluded !== 'boolean') gcError_('BAD_REQUEST', 'ランキングの設定を確認してください');
  return gcWithLock_(function () {
    if (!gcFindUser_(email)) gcError_('NOT_FOUND', '利用者が見つかりません');
    const excluded = new Set(gcRankingExcludedEmails_(gcSettings_()));
    if (payload.excluded) excluded.add(email);
    else excluded.delete(email);
    const value = JSON.stringify(Array.from(excluded).sort());
    if (value.length > 45000) gcError_('BAD_REQUEST', 'ランキング除外の登録件数が多すぎます');
    const sheet = gcSheet_('Settings');
    const rows = sheet.getDataRange().getValues();
    const index = rows.findIndex(function (row) { return row[0] === 'rankingExcludedEmails'; });
    if (index < 1) sheet.appendRow(['rankingExcludedEmails', value, 'ランキングから除外する学校メールの配列。管理画面で変更']);
    else sheet.getRange(index + 1, 2).setValue(value);
    return { email: email, rankingExcluded: payload.excluded };
  });
}

function gcAdminListStudents_(token) {
  const identity = gcSession_(token, true);
  const counts = {};
  gcAdminRows_('OwnedCards').forEach(function (row) {
    if (!row[6]) { const email = String(row[1]).toLowerCase(); counts[email] = (counts[email] || 0) + 1; }
  });
  return gcAdminRows_('Users').map(function (row) { return gcAdminStudent_(row, identity, counts); });
}

function gcAdminStudentDetail_(token, payload) {
  const identity = gcSession_(token, true);
  const email = String(payload.email || '').trim().toLowerCase();
  const record = gcFindUser_(email);
  if (!record) gcError_('NOT_FOUND', '利用者が見つかりません');
  const cards = gcCardMaster_();
  const owned = gcAdminRows_('OwnedCards').filter(function (row) { return String(row[1]).toLowerCase() === email && !row[6]; }).map(function (row) {
    const card = cards.find(function (item) { return item.cardId === row[2]; });
    return { ownedId: String(row[0]), cardId: String(row[2]), name: card ? card.name : String(row[2]), trainLevel: Number(row[3] || 0), source: String(row[4] || '') };
  });
  const adjustments = gcAdminRows_('AdminAdjustments');
  const history = gcAdminRows_('PointLog').filter(function (row) { return String(row[1]).toLowerCase() === email; }).slice(-20).reverse().map(function (row) {
    const adjustment = row[3] === 'admin_adjust' ? adjustments.find(function (item) { return item[0] === row[4]; }) : null;
    return { delta: Number(row[2] || 0), reason: String(row[3]), note: adjustment ? String(adjustment[4]) : '', balanceAfter: Number(row[5] || 0), at: row[6] instanceof Date ? row[6].toISOString() : String(row[6] || '') };
  });
  return { student: gcAdminStudent_(record.values, identity, { [email]: owned.length }), ownedCards: owned, pointHistory: history };
}

function gcAdminAdjustPoints_(token, payload, requestId) {
  const identity = gcSession_(token, true);
  const id = gcRequestId_(requestId);
  const email = String(payload.email || '').trim().toLowerCase();
  const delta = Number(payload.delta);
  const reason = String(payload.reason || '').trim();
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000 || reason.length < 5 || reason.length > 200) gcError_('BAD_REQUEST', '増減額と5文字以上の理由を入力してください');
  return gcWithLock_(function () {
    const record = gcFindUser_(email);
    if (!record) gcError_('NOT_FOUND', '利用者が見つかりません');
    const user = gcUserObject_(record);
    const audit = gcSheet_('AdminAdjustments');
    const priorAudit = gcAdminRows_('AdminAdjustments').find(function (row) { return row[0] === id; });
    if (priorAudit) {
      if (String(priorAudit[2]).toLowerCase() !== email || Number(priorAudit[3]) !== delta || String(priorAudit[4]) !== reason) gcError_('BAD_REQUEST', '送信IDの内容が一致しません');
      return { email: email, delta: delta, gPoint: Number(user.gPoint || 0), reason: reason, alreadyApplied: true };
    }
    const priorLog = gcAdminRows_('PointLog').find(function (row) { return row[3] === 'admin_adjust' && row[4] === id; });
    if (priorLog) {
      if (String(priorLog[1]).toLowerCase() !== email || Number(priorLog[2]) !== delta) gcError_('BAD_REQUEST', '送信IDの内容が一致しません');
      const balanceAfter = Number(priorLog[5]);
      if (Number(user.gPoint || 0) === balanceAfter - delta) {
        user.gPoint = balanceAfter;
        if (delta > 0) user.totalEarned = Number(user.totalEarned || 0) + delta;
        user.updatedAt = new Date().toISOString();
        gcWriteUser_(record, user);
      }
      audit.appendRow([id, identity.email, email, delta, reason, balanceAfter, priorLog[6]]);
      return { email: email, delta: delta, gPoint: Number(user.gPoint || 0), reason: reason, alreadyApplied: true };
    }
    const balanceAfter = Number(user.gPoint || 0) + delta;
    if (balanceAfter < 0) gcError_('NOT_ENOUGH_POINTS', '残高を0G未満にはできません');
    const at = new Date().toISOString();
    gcPointLog_(email, delta, 'admin_adjust', id, balanceAfter);
    user.gPoint = balanceAfter;
    if (delta > 0) user.totalEarned = Number(user.totalEarned || 0) + delta;
    user.updatedAt = at;
    gcWriteUser_(record, user);
    audit.appendRow([id, identity.email, email, delta, reason, balanceAfter, at]);
    return { email: email, delta: delta, gPoint: balanceAfter, reason: reason, alreadyApplied: false };
  });
}

function gcAdminExportData_(token, payload) {
  gcSession_(token, true);
  const table = String(payload.table || '');
  if (!Object.prototype.hasOwnProperty.call(GC_HEADERS, table)) gcError_('BAD_REQUEST', '書き出すデータを選んでください');
  const cursor = Number(payload.cursor || 0);
  if (!Number.isInteger(cursor) || cursor < 0) gcError_('BAD_REQUEST', '書き出し位置を確認してください');
  const sheet = gcSheet_(table);
  const total = Math.max(0, sheet.getLastRow() - 1);
  const count = Math.min(300, Math.max(0, total - cursor));
  const rows = count ? sheet.getRange(cursor + 2, 1, count, GC_HEADERS[table].length).getValues().map(function (row) {
    return row.map(function (value) { return value instanceof Date ? value.toISOString() : value; });
  }) : [];
  return { table: table, headers: GC_HEADERS[table], rows: rows, total: total, nextCursor: cursor + count < total ? cursor + count : null };
}

function gcOnlineAccess_(identity) {
  if (!identity.admin && identity.settings.onlineEnabled !== '1') gcError_('NOT_READY', 'オンライン対戦は準備中です');
}

function gcOnlineMatch_(battleId) {
  const sheet = gcSheet_('OnlineMatches');
  if (sheet.getRange(1, 14).getValues()[0][0] === '') sheet.getRange(1, 14, 1, 3).setValues([GC_HEADERS.OnlineMatches.slice(13)]);
  if (sheet.getLastRow() < 2) return null;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  const index = ids.findIndex(function (row) { return row[0] === battleId; });
  return index < 0 ? null : { sheet: sheet, rowNumber: index + 2, values: sheet.getRange(index + 2, 1, 1, GC_HEADERS.OnlineMatches.length).getValues()[0] };
}

function gcOnlineJoin_(token, payload) {
  const identity = gcSession_(token, false);
  gcEconomyAccess_(identity); gcOnlineAccess_(identity);
  const battleId = gcRequestId_(payload.battleId);
  const uid = String(payload.uid || '');
  const mode = String(payload.deckMode || '');
  if (!/^[a-zA-Z0-9]{10,128}$/.test(uid) || ['sample', 'owned'].indexOf(mode) < 0) gcError_('BAD_REQUEST', '対戦への参加情報を確認してください');
  if (payload.firebaseToken && gcOnlineEvidence_(payload).uid !== uid) gcError_('FORBIDDEN', '対戦への参加情報が一致しません');
  return gcWithLock_(function () {
    const found = gcOnlineMatch_(battleId);
    if (!found) {
      if (mode !== 'owned') gcError_('BAD_REQUEST', 'オンライン対戦は自分のカードで参加してください');
      gcSheet_('OnlineMatches').appendRow([battleId, mode, identity.email, uid, '', '', '', '', '', '', new Date().toISOString(), 'waiting', '']);
      return { status: 'waiting' };
    }
    const row = found.values;
    if (row[1] !== mode || row[11] === 'invalid' || row[11] === 'complete') gcError_('BAD_REQUEST', 'この対戦には参加できません');
    if (row[2] === identity.email) {
      if (row[3] !== uid) gcError_('BAD_REQUEST', '参加端末が一致しません');
      return { status: String(row[11]) };
    }
    if (row[4] && row[4] !== identity.email || row[5] && row[5] !== uid || row[3] === uid) gcError_('BAD_REQUEST', 'この対戦には参加できません');
    row[4] = identity.email; row[5] = uid; row[11] = 'active';
    found.sheet.getRange(found.rowNumber, 1, 1, GC_HEADERS.OnlineMatches.length).setValues([row]);
    return { status: 'active' };
  });
}

function gcOnlineAwardOne_(row, side, noReward) {
  const email = String(row[side === 0 ? 2 : 4]);
  const opponent = String(row[side === 0 ? 4 : 2]);
  const result = String(row[side === 0 ? 6 : 8]);
  const battleId = String(row[0]);
  const log = gcSheet_('BattleLog');
  const existing = gcBattleLogEntry_(battleId, email);
  if (existing) return;
  if (noReward) {
    const other = gcFindUser_(opponent);
    log.appendRow([battleId, email, 'online', row[1], '', result, other ? String(other.values[4] || other.values[5] || '') : '', 0, new Date().toISOString()]);
    return;
  }
  const record = gcFindUser_(email);
  const user = gcUserObject_(record);
  const identity = { email: email, settings: gcSettings_() };
  const counter = gcCounter_(email, gcToday_());
  const cap = gcNumber_(identity.settings, 'onlineRewardDailyCap', 3, 0, 100);
  let award = 0;
  if (Number(counter.values[3] || 0) < cap) {
    award += gcNumber_(identity.settings, result === 'win' ? 'onlineRewardWin' : result === 'draw' ? 'onlineRewardDraw' : 'onlineRewardLoss', result === 'win' ? 10 : result === 'draw' ? 5 : 3, 0, 10000);
    counter.values[3] = Number(counter.values[3] || 0) + 1;
  }
  if (result === 'win' && counter.values[4] !== true) {
    award += gcNumber_(identity.settings, 'firstWinBonus', 20, 0, 10000);
    counter.values[4] = true;
  }
  user.gPoint = Number(user.gPoint || 0) + award;
  user.totalEarned = Number(user.totalEarned || 0) + award;
  user.updatedAt = new Date().toISOString();
  gcWriteUser_(record, user);
  counter.sheet.getRange(counter.rowNumber, 1, 1, GC_HEADERS.DailyCounters.length).setValues([counter.values]);
  if (award) gcPointLog_(email, award, 'battle', battleId, user.gPoint);
  gcAwardMissions_(identity, user, { play_online: 1, win_online: result === 'win' ? 1 : 0, win_battle: result === 'win' ? 1 : 0 });
  gcWriteUser_(record, user);
  const opponentRecord = gcFindUser_(opponent);
  const opponentName = opponentRecord ? String(opponentRecord.values[5] || '') : '';
  log.appendRow([battleId, email, 'online', row[1], '', result, opponentName, award, new Date().toISOString()]);
}

function gcOnlineValidateDeck_(identity, mode, deck) {
  if (!Array.isArray(deck) || deck.length !== 4) gcError_('BAD_DECK', 'オンライン対戦のカードを確認できません');
  const master = gcCardMaster_();
  if (deck.filter(function (entry) { return master.some(function (card) { return card.cardId === entry.cardId && card.rarity === 'SSR'; }); }).length > 1) gcError_('BAD_DECK', 'SSRはデッキに1枚までです');
  if (mode === 'sample') {
    const sample = gcBattleConfigRows_().find(function (item) { return item.deckId === 'sample'; });
    const ids = deck.map(function (entry) { return String(entry.cardId || ''); });
    if (!sample || new Set(ids).size !== 4 || !ids.every(function (id) { return sample.cardIds.indexOf(id) >= 0; }) ||
        !deck.every(function (entry) { return Number(entry.trainLevel) === 0 && !entry.ownedId && !entry.frameId; })) gcError_('BAD_DECK', 'サンプルカードを確認できません');
    return;
  }
  const owned = gcOwned_(identity.email);
  if (deck.filter(function (entry) { return entry.frameId; }).length > 1) gcError_('BAD_DECK', 'フレームはデッキに1枚までです');
  const ids = deck.map(function (entry) { return String(entry.ownedId || ''); });
  if (new Set(ids).size !== 4 || !deck.every(function (entry) {
    return owned.some(function (card) { return card.ownedId === entry.ownedId && card.cardId === entry.cardId && Number(card.trainLevel) === Number(entry.trainLevel) && String(card.frameId || '') === String(entry.frameId || ''); });
  })) gcError_('BAD_DECK', '所持カードと筋トレ値を確認できません');
}

function gcOnlineReport_(token, payload) {
  if (payload.firebaseToken) return gcOnlineSettle_(token, payload);
  const identity = gcSession_(token, false);
  const battleId = gcRequestId_(payload.battleId);
  const result = String(payload.result || '');
  const hash = String(payload.stateHash || '');
  if (['win', 'draw', 'loss'].indexOf(result) < 0 || !/^[a-f0-9]{64}$/.test(hash)) gcError_('BAD_REQUEST', '対戦結果を確認できません');
  return gcWithLock_(function () {
    const found = gcOnlineMatch_(battleId);
    if (!found) gcError_('NOT_FOUND', '対戦が見つかりません');
    const row = found.values;
    const side = row[2] === identity.email ? 0 : row[4] === identity.email ? 1 : -1;
    if (side < 0) gcError_('FORBIDDEN', 'この対戦には参加していません');
    if (row[11] === 'complete' || row[11] === 'invalid') return gcOnlineResult_(token, { battleId: battleId });
    if (row[11] !== 'active') gcError_('BAD_REQUEST', '相手の参加を待ってください');
    if (row[13] || row[14]) gcError_('UPDATE_REQUIRED', '対戦画面を開き直して結果を記録してください');
    if (payload.suspicious === true) {
      row[11] = 'invalid'; row[12] = new Date().toISOString();
      found.sheet.getRange(found.rowNumber, 1, 1, GC_HEADERS.OnlineMatches.length).setValues([row]);
      return gcOnlineResult_(token, { battleId: battleId });
    }
    gcOnlineValidateDeck_(identity, String(row[1]), payload.deck);
    const resultIndex = side === 0 ? 6 : 8;
    const hashIndex = side === 0 ? 7 : 9;
    if (row[resultIndex] && (row[resultIndex] !== result || row[hashIndex] !== hash)) gcError_('BAD_REQUEST', '送信済みの結果と一致しません');
    row[resultIndex] = result; row[hashIndex] = hash;
    if (row[6] && row[8]) {
      const compatible = row[6] === 'draw' && row[8] === 'draw' || row[6] === 'win' && row[8] === 'loss' || row[6] === 'loss' && row[8] === 'win';
      if (!compatible || row[7] !== row[9]) row[11] = 'invalid';
      else {
        gcOnlineAwardOne_(row, 0);
        gcOnlineAwardOne_(row, 1);
        row[11] = 'complete';
      }
      row[12] = new Date().toISOString();
    }
    found.sheet.getRange(found.rowNumber, 1, 1, GC_HEADERS.OnlineMatches.length).setValues([row]);
    return gcOnlineResult_(token, { battleId: battleId });
  });
}

function gcOnlineResult_(token, payload) {
  const identity = gcSession_(token, false);
  const battleId = gcRequestId_(payload.battleId);
  const found = gcOnlineMatch_(battleId);
  if (!found) gcError_('NOT_FOUND', '対戦が見つかりません');
  const row = found.values;
  const side = row[2] === identity.email ? 0 : row[4] === identity.email ? 1 : -1;
  if (side < 0) gcError_('FORBIDDEN', 'この対戦には参加していません');
  const ownResult = row[side === 0 ? 6 : 8];
  const log = gcBattleLogEntry_(battleId, identity.email);
  return { status: String(row[11]), reason: String(row[15] || ''), result: ownResult || '', awarded: log ? Number(log[7] || 0) : 0, gPoint: Number(gcFindUser_(identity.email).values[6] || 0), onlineRewards: Number(gcCounter_(identity.email, gcToday_(), false).values[3] || 0), frames: gcFrames_(identity.email), christmas: gcChristmasView_(identity.email, false) };
}

function gcGetRanking_(token) {
  const identity = gcSession_(token, false);
  if (identity.settings.rankingEnabled === '0') return { enabled: false };
  const excluded = new Set(gcRankingExcludedEmails_(identity.settings));
  const today = gcToday_();
  const weekStart = gcMissionPeriod_('weekly', today);
  const monthStart = today.slice(0, 7) + '-01';
  const counts = {
    weekly: { sample: {}, owned: {} },
    monthly: { sample: {}, owned: {} },
    overall: { sample: {}, owned: {} },
  };
  gcAdminRows_('BattleLog').forEach(function (row) {
    if (row[2] !== 'online' || row[5] !== 'win' || !counts.overall[row[3]]) return;
    const day = gcAdminDay_(row[8]);
    if (!day || day > today) return;
    const email = String(row[1]).toLowerCase();
    if (excluded.has(email)) return;
    ['overall', ...(day >= monthStart ? ['monthly'] : []), ...(day >= weekStart ? ['weekly'] : [])].forEach(function (period) {
      const modeCounts = counts[period][row[3]];
      modeCounts[email] = (modeCounts[email] || 0) + 1;
    });
  });
  const nicknames = {};
  gcAdminRows_('Users').forEach(function (row) { nicknames[String(row[0]).toLowerCase()] = String(row[4] || (row[1] === 'admin' ? row[5] || '先生' : 'プレイヤー')).trim(); });
  const ranking = function (modeCounts) {
    return Object.keys(modeCounts).map(function (email) { return { email: email, nickname: nicknames[email] || 'プレイヤー', wins: modeCounts[email] }; })
      .sort(function (a, b) { return b.wins - a.wins || a.nickname.localeCompare(b.nickname) || a.email.localeCompare(b.email); })
      .map(function (entry, index) { return { rank: index + 1, email: entry.email, nickname: entry.nickname, wins: entry.wins }; });
  };
  const publicRows = function (rows) { return rows.slice(0, 20).map(function (item) { return { rank: item.rank, nickname: item.nickname, wins: item.wins, isSelf: item.email === identity.email }; }); };
  const own = function (rows) { const row = rows.find(function (item) { return item.email === identity.email; }); return row ? { rank: row.rank, nickname: row.nickname, wins: row.wins } : null; };
  const periods = {};
  ['weekly', 'monthly', 'overall'].forEach(function (period) {
    const sample = ranking(counts[period].sample);
    const owned = ranking(counts[period].owned);
    periods[period] = { sample: publicRows(sample), owned: publicRows(owned), self: { sample: own(sample), owned: own(owned) } };
  });
  return { enabled: true, weekStart: weekStart, monthStart: monthStart, periods: periods,
    sample: periods.weekly.sample, owned: periods.weekly.owned, self: periods.weekly.self };
}
