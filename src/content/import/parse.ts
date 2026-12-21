import { z } from 'zod';
import { BlockSchema, type Block } from '../schema/blocks';
import { LIMITS } from '../schema/limits';
import { NoteDocumentHead, type NoteDocument } from '../schema/note-document';
import { formatPath, type ImportIssue, toIssues } from './issues';

// 外部 AI が返した JSON を取り込める形にする（docs/content-schema.md §4）。
// ①コードフェンスの除去 → ②JSON の解析 → ③Zod で検証。正規化（④）は normalize.ts。
// どれも純粋関数で、DB や画面に依存しない。

export type CandidateStatus = 'ok' | 'partial' | 'invalid';

export type ImportCandidate = {
  index: number;
  /** 一覧に出す名前（不正な候補でも、読めたタイトルは出す） */
  title: string;
  /**
   * ok：そのまま保存できる。partial：不正なブロックを除けば保存できる。invalid：保存できない
   */
  status: CandidateStatus;
  /** 検証済みの内容。partial のときは不正なブロックを除いたもの。invalid のときは undefined */
  document: NoteDocument | undefined;
  /** ブロック以外の部分のエラー */
  issues: ImportIssue[];
  /** 不正なブロックの位置とエラー */
  invalidBlocks: { index: number; type: string; issues: ImportIssue[] }[];
};

export type ImportParseResult =
  | { ok: true; promptVersion: string | undefined; candidates: ImportCandidate[] }
  | { ok: false; stage: 'empty' | 'size' | 'json' | 'format'; issues: ImportIssue[] };

/** ```json … ``` で囲まれていたら中身を取り出す。前後の説明文が付いていても、最初のコードフェンスを使う */
export function stripCodeFence(input: string): string {
  const fenced = /```[A-Za-z]*[^\S\n]*\n([\s\S]*?)\n?[^\S\n]*```/.exec(input);
  if (fenced?.[1] !== undefined) {
    return fenced[1].trim();
  }
  return input.trim();
}

/** 文字位置から「何行目・何文字目」を求める（1 始まり） */
export function lineAndColumn(text: string, position: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, position));
  const lines = before.split('\n');
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function jsonErrorIssue(text: string, error: unknown): ImportIssue {
  const raw = error instanceof Error ? error.message : String(error);
  // V8 のメッセージ：「… in JSON at position 123 (line 4 column 5)」。版によって形が変わるので、位置だけを読む
  const m = /position (\d+)/.exec(raw);
  if (m?.[1] === undefined) {
    return {
      path: '(全体)',
      message: 'JSON として読めません。途中で切れていないか確かめてください',
    };
  }
  const { line, column } = lineAndColumn(text, Number(m[1]));
  const snippet = (text.split('\n')[line - 1] ?? '').trim().slice(0, 80);
  return {
    path: `${line} 行目 ${column} 文字目`,
    message: `JSON として読めません（この付近：${snippet}）。カンマや括弧の閉じ忘れがないか確かめてください`,
  };
}

const Envelope = z.object({
  // 省略は許す（AI が付け忘れることがあるため）。付いていれば "distill-note" であること
  format: z.literal('distill-note').optional(),
  schemaVersion: z.literal(1).optional(),
  promptVersion: z.string().trim().max(50).optional(),
  notes: z
    .array(z.unknown())
    .min(1, 'ノートが 1 件もありません')
    .max(LIMITS.notesPerImport, `ノートの候補は ${LIMITS.notesPerImport} 件以内にしてください`),
});

function readTitle(value: unknown, index: number): string {
  if (typeof value === 'object' && value !== null && 'title' in value) {
    const t = (value as { title: unknown }).title;
    if (typeof t === 'string' && t.trim() !== '') {
      return t.trim().slice(0, LIMITS.title);
    }
  }
  return `候補 ${index + 1}（タイトルなし）`;
}

function readType(value: unknown): string {
  if (typeof value === 'object' && value !== null && 'type' in value) {
    return String((value as { type: unknown }).type);
  }
  return '不明';
}

function validateCandidate(value: unknown, index: number): ImportCandidate {
  const prefix = ['notes', index] as const;
  const title = readTitle(value, index);
  const head = NoteDocumentHead.safeParse(value);
  if (!head.success) {
    return {
      index,
      title,
      status: 'invalid',
      document: undefined,
      issues: toIssues(head.error, prefix),
      invalidBlocks: [],
    };
  }

  const blocks: Block[] = [];
  const invalidBlocks: ImportCandidate['invalidBlocks'] = [];
  head.data.blocks.forEach((raw, i) => {
    const r = BlockSchema.safeParse(raw);
    if (r.success) {
      blocks.push(r.data);
    } else {
      invalidBlocks.push({
        index: i,
        type: readType(raw),
        issues: toIssues(r.error, [...prefix, 'blocks', i]),
      });
    }
  });

  return {
    index,
    title: head.data.title,
    status: invalidBlocks.length === 0 ? 'ok' : 'partial',
    document: { ...head.data, blocks },
    issues: [],
    invalidBlocks,
  };
}

/** 取り込み JSON を解析・検証する。例外は投げず、エラーは結果として返す */
export function parseImport(input: string): ImportParseResult {
  if (input.trim() === '') {
    return {
      ok: false,
      stage: 'empty',
      issues: [{ path: '(全体)', message: 'JSON を貼り付けてください' }],
    };
  }
  const bytes = new TextEncoder().encode(input).length;
  if (bytes > LIMITS.importJsonBytes) {
    return {
      ok: false,
      stage: 'size',
      issues: [
        {
          path: '(全体)',
          message: `大きすぎます（${Math.ceil(bytes / 1000)} KB）。${LIMITS.importJsonBytes / 1_000_000} MB 以内にしてください`,
        },
      ],
    };
  }

  const text = stripCodeFence(input);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return { ok: false, stage: 'json', issues: [jsonErrorIssue(text, e)] };
  }

  // ノート 1 件だけ（notes で包んでいない）の出力も受け付ける
  if (
    typeof json === 'object' &&
    json !== null &&
    !Array.isArray(json) &&
    !('notes' in json) &&
    'title' in json
  ) {
    json = { notes: [json] };
  }

  const envelope = Envelope.safeParse(json);
  if (!envelope.success) {
    const issues = toIssues(envelope.error);
    return {
      ok: false,
      stage: 'format',
      issues: issues.map(i => (i.path === '' ? { ...i, path: formatPath([]) || '(全体)' } : i)),
    };
  }

  return {
    ok: true,
    promptVersion: envelope.data.promptVersion,
    candidates: envelope.data.notes.map(validateCandidate),
  };
}
