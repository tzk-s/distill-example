import { z } from 'zod';
import { checkInteractive } from '@/interactives/registry';
import { LIMITS } from './limits';

// ノートの本文を構成するブロック（docs/content-schema.md §2）。
// M1 で heading・markdown・code・table・callout、M3 で steps・mermaid・interactive（教材）を追加した。

/** 前後の空白を除いた文字列。空文字は許さない */
export function text(max: number) {
  return z.string().trim().min(1, '空にできません').max(max, `${max} 文字以内にしてください`);
}

/** 省略できる文字列。空白だけの文字列は省略とみなす */
export function optionalText(max: number) {
  return z.preprocess(
    v => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(max, `${max} 文字以内にしてください`).optional(),
  );
}

export const BLOCK_TYPES = [
  'heading',
  'markdown',
  'code',
  'table',
  'callout',
  'steps',
  'mermaid',
  'interactive',
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

const BlockBase = {
  // 省略時は保存時に採番する。再生成時の対応付けに使う
  id: z
    .string()
    .trim()
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, '英数字・_・- だけを使えます')
    .optional(),
  // 元の会話の説明 / AI の補足 / AI による訂正 / 自分で書いた
  origin: z.enum(['source', 'ai_supplement', 'ai_correction', 'user']).optional(),
  // 取り込み時は必ず unverified に戻す（normalize.ts）。verified は本人の操作だけで付く
  verification: z.enum(['unverified', 'verified']).optional(),
};

export const HeadingBlock = z.object({
  ...BlockBase,
  type: z.literal('heading'),
  text: text(LIMITS.headingText),
  level: z.union([z.literal(2), z.literal(3)]).default(2),
});

export const MarkdownBlock = z.object({
  ...BlockBase,
  type: z.literal('markdown'),
  markdown: text(LIMITS.markdown),
});

export const CodeBlock = z.object({
  ...BlockBase,
  type: z.literal('code'),
  language: z
    .string()
    .trim()
    .toLowerCase()
    .max(LIMITS.codeLanguage)
    .regex(/^[a-z0-9+#._-]*$/, '言語名は英数字と + # . _ - だけを使えます')
    .default('text'),
  // コードは字下げに意味があるので、前後の空白を削らない
  code: z
    .string()
    .min(1, '空にできません')
    .max(LIMITS.code, `${LIMITS.code} 文字以内にしてください`),
  filename: optionalText(LIMITS.codeFilename),
  annotations: z
    .array(
      z.object({
        lines: z
          .string()
          .trim()
          .regex(
            /^\d+(-\d+)?(,\s*\d+(-\d+)?)*$/,
            '行番号は「3」「3-5」「1,4」の形で書いてください',
          ),
        note: text(LIMITS.annotationNote),
      }),
    )
    .max(LIMITS.codeAnnotations)
    .optional(),
});

export const TableBlock = z
  .object({
    ...BlockBase,
    type: z.literal('table'),
    caption: optionalText(LIMITS.caption),
    columns: z.array(text(LIMITS.tableCell)).min(1).max(LIMITS.tableColumns),
    rows: z
      .array(z.array(z.string().trim().max(LIMITS.tableCell)).max(LIMITS.tableColumns))
      .max(LIMITS.tableRows),
  })
  .superRefine((block, ctx) => {
    block.rows.forEach((row, i) => {
      if (row.length !== block.columns.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i],
          message: `列の数が見出し（${block.columns.length} 列）と合いません（${row.length} 列）`,
        });
      }
    });
  });

export const CALLOUT_VARIANTS = ['note', 'warning', 'misconception', 'tip'] as const;

export const CalloutBlock = z.object({
  ...BlockBase,
  type: z.literal('callout'),
  variant: z.enum(CALLOUT_VARIANTS).default('note'),
  markdown: text(LIMITS.markdown),
});

export const StepsBlock = z.object({
  ...BlockBase,
  type: z.literal('steps'),
  title: optionalText(LIMITS.caption),
  steps: z
    .array(
      z.object({
        label: text(LIMITS.stepLabel),
        detail: optionalText(LIMITS.stepDetail),
        // 誰が行うか（例：ブラウザ・サーバー・React）
        actor: optionalText(LIMITS.stepActor),
      }),
    )
    .min(LIMITS.stepsMin, `${LIMITS.stepsMin} 個以上にしてください`)
    .max(LIMITS.stepsMax, `${LIMITS.stepsMax} 個以内にしてください`),
  // 横並びは広い画面だけ。狭い画面では常に縦に並べる
  direction: z.enum(['vertical', 'horizontal']).default('vertical'),
});

/**
 * 描画を許す Mermaid の図の種類（docs/content-schema.md §2.3）。
 * 1 行目（%% のコメントと空行を除く）の先頭の語で判定する。
 * 外部の画像やリンクを持ち込みやすい種類や、試験中の種類は入れない。
 */
export const MERMAID_DIAGRAMS = [
  'flowchart',
  'graph',
  'sequenceDiagram',
  'classDiagram',
  'stateDiagram',
  'stateDiagram-v2',
  'erDiagram',
  'timeline',
  'journey',
  'gantt',
  'mindmap',
] as const;

/** Mermaid のテキストから図の種類（先頭の語）を取り出す */
export function mermaidDiagramType(code: string): string {
  const first = code
    .split('\n')
    .map(l => l.trim())
    .find(l => l !== '' && !l.startsWith('%%'));
  return first?.split(/\s/)[0] ?? '';
}

/**
 * HTML のタグに見える「<」を探す（例：<img、</b、<!--）。
 * mermaid は securityLevel: 'strict' でも、フローチャートのラベルの大きさを測るときに
 * ラベルを一時的に HTML として扱うことがあり、onerror などが実行されかける（CSP で止まるが、頼らない）。
 * クラス図の <<interface>> や、矢印の <-- は対象にしない。
 */
export function mermaidHasHtmlTag(code: string): boolean {
  // <<interface>> のような注記（ステレオタイプ）を除いてから探す。<<img のような書き方は弾く
  return /<\/?[A-Za-z!]/.test(code.replace(/<<[\w -]*>>/g, ''));
}

/** mermaid ブロックの形だけの検証（保存済みのノートを読むとき用。図の中身は描く直前に確かめる） */
const MermaidBlockShape = z.object({
  ...BlockBase,
  type: z.literal('mermaid'),
  code: z
    .string()
    .trim()
    .min(1, '空にできません')
    .max(LIMITS.mermaidCode, `${LIMITS.mermaidCode} 文字以内にしてください`),
  caption: optionalText(LIMITS.caption),
  // 図が描けないとき・読み上げのときに使う。図の内容を文章で説明する
  alt: text(LIMITS.mermaidAlt),
});

export const MermaidBlock = MermaidBlockShape.superRefine((block, ctx) => {
  const kind = mermaidDiagramType(block.code);
  if (!(MERMAID_DIAGRAMS as readonly string[]).includes(kind)) {
    ctx.addIssue({
      code: 'custom',
      path: ['code'],
      message: `使えない図の種類です（${kind || '空'}）。${MERMAID_DIAGRAMS.join('・')} のいずれかで始めてください`,
    });
  }
  if (mermaidHasHtmlTag(block.code)) {
    ctx.addIssue({
      code: 'custom',
      path: ['code'],
      message: 'HTML のタグは使えません。文字として「<」を書くときは #lt; と書いてください',
    });
  }
  // 設定の上書き（%%{init: ...}%%）は、安全設定を変えられるので受け付けない
  if (/%%\s*\{/.test(block.code) || /^\s*---\s*$/m.test(block.code)) {
    ctx.addIssue({
      code: 'custom',
      path: ['code'],
      message:
        '図の設定（%%{init}%% や --- で囲んだ設定）は使えません。図の本体だけを書いてください',
    });
  }
});

/**
 * 教材（docs/content-schema.md §3）。AI は教材の種類と設定値だけを書き、レジストリの検証を通ったものだけを保存する。
 * props は教材ごとのスキーマで検証し、未知の項目を取り除いた値を保存する。
 */
/**
 * interactive ブロックの形だけの検証（保存済みのノートを読むとき用）。
 * 教材の版や検証が後から変わっても、ノート全体が読めなくならないよう、レジストリの確認は表示の直前に行う。
 */
const InteractiveBlockShape = z.object({
  ...BlockBase,
  type: z.literal('interactive'),
  component: z.string().trim().min(1, '空にできません').max(64),
  componentVersion: z
    .number({ error: '数値で書いてください' })
    .int('整数にしてください')
    .min(1, '1 以上にしてください')
    .default(1),
  title: text(LIMITS.interactiveTitle),
  description: optionalText(LIMITS.interactiveDescription),
  props: z.record(z.string(), z.unknown()).default({}),
});

export const InteractiveBlock = InteractiveBlockShape.transform((block, ctx) => {
  const r = checkInteractive(block.component, block.componentVersion, block.props);
  if (!r.ok) {
    ctx.addIssue({
      code: 'custom',
      path: r.reason === 'props' ? ['props', ...(r.path ?? [])] : ['component'],
      message: r.message,
    });
    return z.NEVER;
  }
  return { ...block, props: r.props as Record<string, unknown> };
});

const BLOCK_SCHEMAS = {
  heading: HeadingBlock,
  markdown: MarkdownBlock,
  code: CodeBlock,
  table: TableBlock,
  callout: CalloutBlock,
  steps: StepsBlock,
  mermaid: MermaidBlock,
  interactive: InteractiveBlock,
} as const;

export type HeadingBlock = z.output<typeof HeadingBlock>;
export type MarkdownBlock = z.output<typeof MarkdownBlock>;
export type CodeBlock = z.output<typeof CodeBlock>;
export type TableBlock = z.output<typeof TableBlock>;
export type CalloutBlock = z.output<typeof CalloutBlock>;
export type StepsBlock = z.output<typeof StepsBlock>;
export type MermaidBlock = z.output<typeof MermaidBlock>;
export type InteractiveBlock = z.output<typeof InteractiveBlock>;
export type Block =
  | HeadingBlock
  | MarkdownBlock
  | CodeBlock
  | TableBlock
  | CalloutBlock
  | StepsBlock
  | MermaidBlock
  | InteractiveBlock;

/**
 * 1 つのブロックを検証する。種類ごとのスキーマを選んでから検証するので、
 * 「種類が使えない」ことと「中身が不正」なことを分けて伝えられる。
 */
function makeBlockSchema(schemas: Record<BlockType, z.ZodType<Block>>) {
  return z.unknown().transform((value, ctx): Block => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      ctx.addIssue({ code: 'custom', message: 'ブロックはオブジェクトで書いてください' });
      return z.NEVER;
    }
    const type = (value as { type?: unknown }).type;
    if (typeof type !== 'string' || !(type in schemas)) {
      ctx.addIssue({
        code: 'custom',
        path: ['type'],
        message: `使えないブロックの種類です（${String(type)}）。${BLOCK_TYPES.join('・')} のいずれかにしてください`,
      });
      return z.NEVER;
    }
    const result = schemas[type as BlockType].safeParse(value);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      }
      return z.NEVER;
    }
    return result.data;
  });
}

/** 取り込みのときの検証。図の種類・教材の設定値まで確かめる */
export const BlockSchema = makeBlockSchema(BLOCK_SCHEMAS);

/**
 * 保存済みのノートを読むときの検証。mermaid と interactive は形だけを確かめ、中身は表示の直前に確かめる。
 * 図や教材の決まりを後から厳しくしても、既存のノート全体が読めなくならないようにするため。
 */
export const StoredBlockSchema = makeBlockSchema({
  ...BLOCK_SCHEMAS,
  mermaid: MermaidBlockShape,
  interactive: InteractiveBlockShape,
});
