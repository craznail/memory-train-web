import type { MethodId } from '../data/methods';

/** Weak-point categories tracked after a test session */
export type WeakCategory = '人物' | '时间' | '地点' | '任务' | '数字';

export type QuestionCategory = WeakCategory;

export interface Question {
  id: string;
  prompt: string;
  /** Correct answer text (exact or accepted) */
  answer: string;
  /** Optional choices for multiple-choice UI; if absent, free text */
  choices?: string[];
  category: QuestionCategory;
}

export interface ChunkHint {
  label: string;
  text: string;
}

export type PaperLevel = 'easy' | 'medium' | 'hard';

export type InterferenceKind = 'math' | 'reverse' | 'parity';

export interface InterferenceTask {
  kind?: InterferenceKind;
  prompt: string;
  answer: number | string;
  /** Quick-pick choices for choice-based interference tasks (e.g. 奇偶速判). */
  choices?: string[];
}

export interface Paper {
  id: string;
  title: string;
  /** Difficulty; formal test uses only 'medium' so scores stay comparable */
  level: PaperLevel;
  /** Methods this paper suits (reserved for future method-based review) */
  methods: MethodId[];
  /** Full passage text (TTS fallback + teaching) */
  passage: string;
  /** Prefers local pre-recorded file; falls back to TTS if missing/error */
  audioUrl?: string;
  /** Chunking groups for teach mode second listen */
  chunks: ChunkHint[];
  questions: Question[];
  /** Whether this paper includes anti-interference task */
  withInterference: boolean;
  /** Anti-interference prompt (mental math, reverse-digit recall, or parity check) */
  interference?: InterferenceTask;
}

export type TrackMode = 'test' | 'teach' | 'practice';

/** Shared listen-flow states */
export type SessionPhase =
  | 'idle'
  | 'ready'
  | 'playing'
  | 'played'
  | 'coach_review'
  | 'interference'
  | 'answering'
  | 'feedback'
  | 'result'
  /** teach-only phases */
  | 'explain'
  | 'replay_ready'
  | 'replaying'
  | 'compare';

export interface AnswerRecord {
  questionId: string;
  userAnswer: string;
  correct: boolean;
  missed: boolean;
  category: QuestionCategory;
}

export interface CategoryStat {
  category: WeakCategory;
  correct: number;
  total: number;
}

export interface ScoreBreakdown {
  overall: number;
  auditory: number;
  antiInterference: number;
  weakPoints: WeakCategory[];
  date: string;
  paperId: string;
  /** Per-category correct/total for report A; optional for older saves */
  categoryStats?: CategoryStat[];
  /** Whether anti-interference math was answered correctly */
  interferencePassed?: boolean | null;
  /** True when formal test used timed silent reading fallback due to unavailable audio/TTS */
  readingModeFallback?: boolean;
}

export interface ScoreHistory {
  latest: ScoreBreakdown | null;
  history: ScoreBreakdown[];
}

export interface PracticeSummary {
  correct: number;
  wrong: number;
  missed: number;
  total: number;
  records: AnswerRecord[];
}
