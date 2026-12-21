import { z } from 'zod';
import { type Block, optionalText, StoredBlockSchema, text } from './blocks';
import { LIMITS } from './limits';

// 学習ノートの構造化データ（docs/content-schema.md §1）。スキーマ版 1。
// notes.document（JSONB）に保存する形で、外部 AI の取り込みと API 生成（M8）で同じものを使う。

export const SCHEMA_VERSION = 1;

const textList = (maxItems: number, maxLength: number) =>
  z.array(text(maxLength)).max(maxItems, `${maxItems} 個以内にしてください`);

/** YYYY-MM-DD の実在する日付 */
export const IsoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, '日付は YYYY-MM-DD の形で書いてください')
  .refine(s => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, '存在しない日付です');

/** http・https の URL だけを許す（javascript: などを保存しない） */
export const HttpUrl = z
  .string()
  .trim()
  .max(LIMITS.url)
  .refine(s => {
    try {
      const u = new URL(s);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'http または https の URL を書いてください');

export const LearningTrace = z.object({
  originalQuestion: optionalText(LIMITS.traceText), // 当初の疑問
  background: optionalText(LIMITS.traceText), // 疑問が生じた背景
  initialUnderstanding: optionalText(LIMITS.traceText), // 当初の理解
  misconceptions: textList(LIMITS.traceItems, LIMITS.traceItem).optional(), // 誤解していた内容
  turningPoint: optionalText(LIMITS.traceText), // 理解が変化したきっかけ
  revisedUnderstanding: optionalText(LIMITS.traceText), // 修正後の理解
  openQuestions: textList(LIMITS.traceItems, LIMITS.traceItem).optional(), // まだ理解できていない部分
});
export type LearningTrace = z.output<typeof LearningTrace>;

export const ReviewQuestion = z.object({
  kind: z.enum(['recall', 'predict_output', 'fix_code', 'explain']).default('recall'),
  prompt: text(LIMITS.reviewText),
  answer: optionalText(LIMITS.reviewText),
  explanation: optionalText(LIMITS.reviewText),
});

/**
 * ブロック以外の部分。ブロックは 1 つずつ検証したいので、ここでは配列であることだけを確かめる
 * （一部のブロックだけが不正なとき、そのブロックを除いて取り込めるようにするため）。
 */
export const NoteDocumentHead = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  title: text(LIMITS.title),
  learnedOn: IsoDate.optional(),
  summary: z.object({
    conclusion: text(LIMITS.conclusion),
    keyPoints: z
      .array(text(LIMITS.keyPoint))
      .min(LIMITS.keyPointsMin, `${LIMITS.keyPointsMin} 個以上書いてください`)
      .max(LIMITS.keyPointsMax, `${LIMITS.keyPointsMax} 個以内にしてください`),
  }),
  learningTrace: LearningTrace.optional(),
  blocks: z
    .array(z.unknown())
    .max(LIMITS.blocks, `${LIMITS.blocks} 個以内にしてください`)
    .default([]),
  suggestions: z
    .object({
      categories: textList(LIMITS.suggestions, LIMITS.suggestionText).optional(),
      tags: textList(LIMITS.suggestions, LIMITS.suggestionText).optional(),
      relatedTopics: textList(LIMITS.suggestions, LIMITS.suggestionText).optional(),
    })
    .optional(),
  techVersions: z
    .array(
      z.object({
        name: text(LIMITS.techText),
        version: text(LIMITS.techText),
        note: optionalText(LIMITS.traceItem),
      }),
    )
    .max(LIMITS.techVersions)
    .optional(),
  references: z
    .array(
      z.object({
        url: HttpUrl,
        title: optionalText(LIMITS.caption),
        // 人が確認した日だけを入れる。AI の出力では無視する（normalize.ts）
        checkedOn: IsoDate.optional(),
      }),
    )
    .max(LIMITS.references)
    .optional(),
  reviewQuestions: z.array(ReviewQuestion).max(LIMITS.reviewQuestions).optional(),
});

/** 保存した形を読むときの検証（ブロックも含む。図と教材の中身は表示の直前に確かめる） */
export const NoteDocument = NoteDocumentHead.extend({
  blocks: z.array(StoredBlockSchema).max(LIMITS.blocks).default([]),
});

export type NoteDocument = Omit<z.output<typeof NoteDocumentHead>, 'blocks'> & { blocks: Block[] };
