import { z } from 'zod';

// 教材の定義（docs/content-schema.md §3.2、ADR 0004）。
// 画面の部品（React コンポーネント）は client 側の components.tsx に分け、ここは検証とプロンプト用の情報だけにする。
// そうすることで、サーバー（取り込みの検証）と外部 AI 用プロンプトから、部品を読み込まずに使える。

export type InteractiveDefinition<P = unknown> = {
  /** 教材の種類（例："react-effect-simulator"） */
  id: string;
  /** props の形を変えたら上げる */
  version: number;
  title: string;
  /** 外部 AI 用プロンプトに埋め込む、教材の説明（いつ使うか） */
  summaryForPrompt: string;
  /** 外部 AI 用プロンプトに埋め込む、props の説明 */
  propsForPrompt: string;
  /** props の検証。未知の項目は取り除く */
  propsSchema: z.ZodType<P>;
  /** 外部 AI 用プロンプトに埋め込む例。props は AI が書く形（検証の前の形）で書く */
  example: { title: string; description?: string; props: Record<string, unknown> };
};

/** 整数の範囲。エラーは日本語で、場所と一緒に取り込み画面に出す */
export function intBetween(min: number, max: number) {
  return z
    .number({ error: '数値で書いてください' })
    .int('整数にしてください')
    .min(min, `${min} 以上にしてください`)
    .max(max, `${max} 以下にしてください`);
}

export const booleanJa = () => z.boolean({ error: 'true か false にしてください' });
