import { Link, useLocation, Navigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { CategoryIcon } from '../components/v2/ReportParts';
import { PassageTranscript } from '../components/v2/PassageTranscript';
import { WrongBookEntry } from '../components/v2/WrongBookEntry';
import { Chevron } from '../components/v2/V2';
import type { AnswerRecord, PracticeSummary } from '../types';
import { getPaperById, LEVEL_LABEL, papersByLevelForAudience } from '../data/papers';
import { loadAudiencePack } from '../lib/audiencePrefs';
import { loadPracticedPaperIds, pickNextPracticePaper } from '../lib/practiceProgress';
import { createVariantSeed, isVariantPaperId } from '../lib/variantPaper';
import { wrongBookCount } from '../lib/wrongBook';
import hero1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import hero2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';

interface LocState {
  summary: PracticeSummary;
  paperId: string;
  records: AnswerRecord[];
  replayCount?: number;
}

const MARK = {
  correct: 'M5 12l5 5 9-10',
  wrong: 'M7 7l10 10M17 7L7 17',
  missed: 'M7 12h10',
} as const;

export function PracticeEnd() {
  const loc = useLocation();
  const state = loc.state as LocState | null;
  if (!state?.summary) return <Navigate to="/practice" replace />;

  const { summary, records, paperId } = state;
  const replayCount = state.replayCount ?? 0;
  const paper = getPaperById(paperId);
  const audience = loadAudiencePack();
  const levelPapers = paper ? papersByLevelForAudience(paper.level, audience) : [];
  const nextPaper = paper
    ? pickNextPracticePaper(levelPapers, paper.id, loadPracticedPaperIds())
    : undefined;
  const wrongCount = wrongBookCount();

  const missedOrWrongAnswers = paper
    ? records
        .filter((r) => !r.correct)
        .map((r) => paper.questions.find((q) => q.id === r.questionId)?.answer ?? '')
        .filter(Boolean)
    : [];
  const transcriptHighlights =
    missedOrWrongAnswers.length > 0
      ? missedOrWrongAnswers
      : (paper?.questions.map((q) => q.answer).filter(Boolean) ?? []);

  const isVariant = isVariantPaperId(paperId);
  const nextVariantSeed = createVariantSeed();
  const nextTo =
    paper && isVariant
      ? `/practice?level=${paper.level}&mode=variant&seed=${nextVariantSeed}`
      : paper && nextPaper
        ? `/practice?level=${paper.level}&paper=${encodeURIComponent(nextPaper.id)}`
        : '/practice';
  const retryTo =
    paper && isVariant
      ? `/practice?level=${paper.level}&mode=variant&seed=${paper.id.split('-').pop() ?? nextVariantSeed}`
      : paper
        ? `/practice?level=${paper.level}&paper=${encodeURIComponent(paper.id)}`
        : '/practice';
  const nextLabel = isVariant
    ? '再练一道随机变式'
    : nextPaper && nextPaper.id !== paper?.id
      ? '练下一套'
      : '再练一次';

  return (
    <Layout title="练习结束">
      <section className="card report-banner res-banner enter" aria-label="练习完成" data-testid="practice-end-banner">
        <img src={hero1x} srcSet={`${hero1x} 1x, ${hero2x} 2x`} alt="" aria-hidden="true" />
        <div className="inner">
          <h2>练习完成</h2>
          <div className="muted">
            {paper ? `${LEVEL_LABEL[paper.level]} · ${paper.title}` : '本次练习'}（不计分）
          </div>
          <div className="total" data-testid="practice-end-score">
            <strong>{summary.correct}</strong>
            <span>/ {summary.total}</span>
          </div>
          <div className="sub">
            {summary.wrong === 0 && summary.missed === 0
              ? '全部答对，继续保持！'
              : `错 ${summary.wrong} 题${summary.missed > 0 ? ` · 未答 ${summary.missed} 题` : ''}`}
          </div>
          {replayCount > 0 && (
            <div className="practice-replay-note" data-testid="practice-replay-note">
              本轮共重听 {replayCount} 次（建议逐步减少重听，向一次听懂靠拢）
            </div>
          )}
        </div>
      </section>

      <ul className="stack" style={{ gap: 10 }}>
        {records.map((r, i) => {
          const q = paper?.questions.find((x) => x.id === r.questionId);
          const res = r.missed ? 'missed' : r.correct ? 'correct' : 'wrong';
          return (
            <li key={r.questionId} className="card res-row" data-testid="practice-result-row" style={{ listStyle: 'none' }}>
              <div className="res-cat">
                <CategoryIcon category={r.category} size={40} />
                <div>
                  <small>第 {i + 1} 题</small>
                  <b>{r.category}</b>
                </div>
              </div>
              <div className="res-ans" data-result={res}>
                <span className="mark" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24">
                    <path d={MARK[res]} fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {res === 'missed' ? (
                  <span>未作答</span>
                ) : res === 'correct' ? (
                  <span>正确：{r.userAnswer}</span>
                ) : (
                  <span>
                    你的答案：{r.userAnswer}
                    <small>（应为 {q?.answer ?? '—'}）</small>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {paper && (
        <PassageTranscript
          passage={paper.passage}
          highlights={transcriptHighlights}
          label="核对听力原文"
        />
      )}

      {wrongCount > 0 && <WrongBookEntry count={wrongCount} />}

      <Link to={nextTo} className="btn-gradient btn-cta press" data-testid="practice-next-btn">
        {nextLabel}
        <Chevron />
      </Link>
      <div className="btn-pair">
        <Link to={retryTo} className="btn-soft press">
          再练本套
        </Link>
        <Link to="/" className="btn-soft press">
          返回首页
        </Link>
      </div>
    </Layout>
  );
}
