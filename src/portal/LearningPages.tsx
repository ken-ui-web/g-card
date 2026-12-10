import { TestPaper, answerPresent, type Paper } from './TestPaper';
import { useEffect, useRef, useState } from 'react';
import { callApi, isGuest } from './api';
import { guestTestStatus, recordGuestTest } from './guest';
import { LoadingState } from '../components/LoadingState';
import { showRewardCelebration } from '../components/RewardCelebration';

type TestListItem = { testId: string; title: string; description: string; endAt: string; attempts: number; attemptsToday?: number; attemptLimit: number; dailyLimitReached?: boolean; bestScore: number | null; available: boolean; lastResponseId: string; perfect?: boolean };
type Result = { responseId: string; title: string; released: boolean; score?: number; maxScore?: number; guestPerfect?: boolean; gAwarded: number; gPoint: number; rewardBreakdown?: { participation: number; firstPerfect: number }; details?: { questionId: string; text: string; earned: number; points: number; answer?: unknown; feedback?: string }[]; completedMissions?: { label: string; reward: number }[] };
type GuestGrade = { title: string; perfect: boolean; eventId: string };
type ReflectionList = { appUrl: string; reward: number; lessons: { lessonId: string; title: string; submitted: boolean; rewarded: boolean }[] };
type ReflectionSync = { awarded: number; newSubmissions: number; gPoint: number; reflections: ReflectionList; completedMissions?: { label: string; reward: number }[] };

export function LearningPages({ page, session, onPoints }: { page: 'tests' | 'reflections'; session: string; onPoints: (gPoint: number, kind: 'test' | 'reflection') => void }) {
  const guest = isGuest(session);
  const [tests, setTests] = useState<TestListItem[] | null>(null);
  const [paper, setPaper] = useState<(Paper & { revision?: string }) | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [section, setSection] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [reflections, setReflections] = useState<ReflectionList | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const submitId = useRef<string | null>(null);
  const sending = useRef(false);
  const reflectionRequest = useRef<Promise<ReflectionSync> | null>(null);
  const loadTests = async (): Promise<TestListItem[]> => {
    if (!guest) return callApi<TestListItem[]>('listTests', session);
    const papers = await callApi<Pick<TestListItem, 'testId' | 'title' | 'description' | 'endAt'>[]>('listGuestTests', null);
    return papers.map(item => {
      const status = guestTestStatus(item.testId);
      return { ...item, ...status, attemptLimit: 2, available: status.attemptsToday < 2, dailyLimitReached: status.attemptsToday >= 2, bestScore: null, lastResponseId: '' };
    });
  };
  const checkReflections = () => {
    if (reflectionRequest.current) return reflectionRequest.current;
    const request = callApi<ReflectionSync>('syncReflections', session);
    reflectionRequest.current = request;
    void request.then(() => { if (reflectionRequest.current === request) reflectionRequest.current = null; }, () => { if (reflectionRequest.current === request) reflectionRequest.current = null; });
    return request;
  };
  const applyReflectionResult = (outcome: ReflectionSync) => {
    onPoints(outcome.gPoint, 'reflection');
    setReflections(outcome.reflections);
    if (outcome.completedMissions?.length) showRewardCelebration({ kind: 'mission', title: 'ミッション達成！', amount: outcome.completedMissions.reduce((sum, item) => sum + item.reward, 0), items: outcome.completedMissions });
    setNote(outcome.newSubmissions ? `${outcome.newSubmissions}件の新しい提出を確認し、${outcome.awarded}Gを受け取りました。` : '新しく受け取れる報酬はありません。提出直後は少し待ってから再確認してください。');
  };
  useEffect(() => {
    let active = true;
    if (page === 'reflections') {
      setBusy(true); setError(''); setNote(''); setReflections(null);
      void checkReflections().then((outcome) => { if (active) applyReflectionResult(outcome); })
        .catch((failure: Error & { code?: string }) => { if (active) setError(failure.code === 'NOT_IMPLEMENTED' ? '先生によるサーバー更新後に使えます。' : failure.message); })
        .finally(() => { if (active) setBusy(false); });
    } else {
      loadTests().then((data) => { if (active) setTests(data); }).catch((failure: Error & { code?: string }) => { if (active) setError(failure.code === 'NOT_IMPLEMENTED' ? '先生によるサーバー更新後に使えます。' : failure.message); });
    }
    return () => { active = false; };
  }, [page, session]);
  useEffect(() => {
    if (page !== 'tests') return;
    const testId = new URLSearchParams(window.location.hash.split('?')[1] || '').get('testId');
    if (testId) void openTest(testId);
  }, [page, session]);
  useEffect(() => {
    if (!paper || guest) return;
    try { localStorage.setItem(`g-card-draft-${paper.testId}`, JSON.stringify({ answers, section })); } catch { /* 端末が保存を拒否しても受験は続けられる。 */ }
  }, [answers, paper, section, guest]);
  const openTest = async (testId: string) => {
    setBusy(true); setError(''); setResult(null);
    try {
      if (guest) {
        const status = guestTestStatus(testId);
        if (status.attemptsToday >= 2) throw new Error('このテストは今日は2回受験済みです。');
        const data = await callApi<Paper & { revision: string }>('getGuestTest', null, { testId });
        setPaper({ ...data, attemptNo: status.attempts + 1, attemptToday: status.attemptsToday + 1 });
        setAnswers({}); setSection(0); submitId.current = null;
        return;
      }
      const data = await callApi<Paper>('getTest', session, { testId });
      let draft: { answers?: Record<string, unknown>; section?: number } = {};
      try { draft = JSON.parse(localStorage.getItem(`g-card-draft-${testId}`) || '{}'); } catch { /* 保存された下書きが読めなくても開始できる。 */ }
      setPaper(data); setAnswers(draft.answers ?? {}); setSection(Math.min(data.sections.length - 1, Math.max(0, draft.section ?? 0))); submitId.current = null;
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const submit = async () => {
    const firstMissing = paper?.questions.find((question) => question.required && !answerPresent(question, answers[question.questionId]));
    if (firstMissing && paper) {
      setSection(Math.max(0, paper.sections.findIndex((item) => item.sectionId === firstMissing.sectionId)));
      setError('必須の問題に回答してください。');
      return;
    }
    if (!paper || sending.current || !window.confirm('この回答を送信しますか？ 送信後は修正できません。')) return;
    sending.current = true; setBusy(true); setError('');
    if (!submitId.current) submitId.current = crypto.randomUUID();
    try {
      let response: Result;
      if (guest) {
        const grade = await callApi<GuestGrade>('gradeGuestTest', null, { testId: paper.testId, revision: paper.revision, answers }, submitId.current);
        const balance = recordGuestTest(paper.testId, grade.perfect, grade.eventId, submitId.current);
        response = { ...balance, title: grade.title, released: true, guestPerfect: grade.perfect, responseId: submitId.current };
        setAnswers({});
        void callApi('bootstrap', session).catch(() => {});
      } else {
        response = await callApi<Result>('submitTest', session, { testId: paper.testId, answers }, submitId.current);
        localStorage.removeItem(`g-card-draft-${paper.testId}`);
      }
      setResult(response); setPaper(null); onPoints(response.gPoint, 'test');
      if (response.completedMissions?.length) showRewardCelebration({ kind: 'mission', title: 'ミッション達成！', amount: response.completedMissions.reduce((sum, item) => sum + item.reward, 0), items: response.completedMissions });
      setTests(await loadTests());
    } catch (failure) { setError((failure as Error).message); }
    finally { sending.current = false; setBusy(false); }
  };
  const viewResult = async (responseId: string) => {
    setBusy(true); setError('');
    try { setResult(await callApi<Result>('getTestResult', session, { responseId })); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const refreshTests = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { setTests(await loadTests()); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const sync = async () => {
    setBusy(true); setError(''); setNote('');
    try {
      applyReflectionResult(await checkReflections());
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="learning-page panel"><p className="eyebrow">{page === 'tests' ? 'LEARNING TEST' : 'LESSON REFLECTION'}</p>
    {page === 'reflections' ? <>
      <h1>振り返り報酬</h1>
      <p>提出と修正は、これまで使っている「振り返りアプリ」で行います。Gカードに本文は保存しません。</p>
      {reflections?.appUrl ? <a className="button button--primary" href={reflections.appUrl} target="_blank" rel="noopener noreferrer">振り返りアプリを開く</a> : reflections ? <p>振り返りアプリのリンクは準備中です。</p> : null}
      <p>この画面を開くと提出を確認し、初めて提出した授業の報酬を自動で受け取ります。1授業につき{reflections ? `${reflections.reward}G` : '設定されたGポイント'}で、修正による追加報酬はありません。</p>
      <button className="button button--ghost" disabled={busy} onClick={() => { void sync(); }}>{busy ? '提出を確認中…' : 'もう一度確認する'}</button>
      {reflections && <div className="learning-list">{reflections.lessons.map((item) => <article key={item.lessonId}><strong>{item.title}</strong><span>{item.submitted ? item.rewarded ? '提出済み・G受取済み' : '提出済み' : '未提出'}</span></article>)}</div>}
    </>
      : result ? <><h1>{result.released ? 'テスト結果' : '回答を受け付けました'}</h1><p>{result.title}</p>{guest ? <div className="learning-score">{result.guestPerfect ? '満点！' : '受験済み'}</div> : result.released ? <div className="learning-score">{result.score} / {result.maxScore} 点</div> : <p>先生が結果を公開すると、得点を見られます。</p>}<p className="learning-reward">今回獲得したGポイント：+{result.gAwarded}G</p>{result.rewardBreakdown && <p>受験報酬 +{result.rewardBreakdown.participation}G{result.rewardBreakdown.firstPerfect > 0 && ` ＋ 初回満点ボーナス +${result.rewardBreakdown.firstPerfect}G`}</p>}{result.completedMissions?.map((mission) => <p key={mission.label}>ミッション達成：{mission.label} +{mission.reward}G</p>)}{result.details?.map((detail) => <article className="learning-result-question" key={detail.questionId}><strong>{detail.text}</strong><p>{detail.earned} / {detail.points} 点</p>{detail.answer !== undefined && <p>正解：{Array.isArray(detail.answer) ? detail.answer.join('、') : typeof detail.answer === 'object' ? JSON.stringify(detail.answer) : String(detail.answer)}</p>}{detail.feedback && <p>{detail.feedback}</p>}</article>)}<button className="button button--ghost" onClick={() => setResult(null)}>テスト一覧へ</button></>
      : paper ? <TestPaper {...{ paper, answers, section, setSection, setAnswers, busy }} onSubmit={() => { void submit(); }} />
      : <><h1>テストを受ける</h1><p className="test-reward-rules">同じテストは1日2回まで。提出ごとに10G、初めて満点を取ると追加50G！ {!guest && ' デイリー・ウィークリーミッションの報酬も受け取れます。'}</p><p>受験回数は日本時間の0時にリセットされます。</p><button type="button" className="button button--ghost" disabled={busy} onClick={() => { void refreshTests(); }}>一覧を更新</button><p>{guest ? '先生がゲストに公開したテストを受けられます。受験回数と満点の記録はこのブラウザーに保存します。' : '回答は採点時にだけ送信され、学校のシートには得点と獲得Gだけを記録します。'}</p>{!tests && !error && <LoadingState text="テストを読み込み中" />}<div className="learning-list">{tests?.map((item) => <article key={item.testId}><div><h2>{item.title}</h2><p>{item.description}</p><small>{item.endAt ? `期限：${new Date(item.endAt).toLocaleString('ja-JP')}` : '期限なし'} · {item.attempts ? guest ? item.perfect ? '満点達成' : '受験済み' : `受験済み・ベスト${item.bestScore}点` : '未受験'}</small>{item.attemptsToday !== undefined && <p className={item.dailyLimitReached ? 'test-daily-limit is-complete' : 'test-daily-limit'}>今日 {item.attemptsToday} / 2 回{item.dailyLimitReached ? ' · 明日また挑戦できます' : ` · あと${Math.max(0, 2-item.attemptsToday)}回受けられます`}</p>}</div><div className="learning-actions"><button className="button button--primary" disabled={!item.available || busy} onClick={() => { void openTest(item.testId); }}>{item.available ? item.attempts ? 'もう一度受ける' : '受ける' : item.dailyLimitReached ? '今日は2回受験済み' : '受験できません'}</button>{item.lastResponseId && <button className="button button--ghost" disabled={busy} onClick={() => { void viewResult(item.lastResponseId); }}>結果を見る</button>}</div></article>)}</div>{tests?.length === 0 && <p>現在受けられるテストはありません。</p>}</>}
    {busy && <LoadingState text={page === 'tests' ? 'テストの情報を確認中' : '提出記録を確認中'} />}
    {note && <p role="status" className="economy-message">{note}</p>}{error && <p role="alert" className="portal-error">{error}</p>}<a className="button button--ghost" href="#/home">ホームへ戻る</a>
  </section>;
}
