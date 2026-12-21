import type { z } from 'zod';

/** 取り込みの検証エラー。場所（path）と理由（message）を日本語で示す */
export type ImportIssue = { path: string; message: string };

/** ["notes", 0, "blocks", 3, "text"] → "notes[0].blocks[3].text" */
export function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const key of path) {
    if (typeof key === 'number') {
      out += `[${key}]`;
    } else {
      const name = String(key);
      out += out === '' ? name : `.${name}`;
    }
  }
  return out;
}

const TYPE_NAMES: Record<string, string> = {
  string: '文字列',
  number: '数値',
  int: '整数',
  boolean: 'true / false',
  array: '配列',
  object: 'オブジェクト',
};

/** Zod のエラーを、取り込み画面に出す日本語に直す。自前の message を付けたものはそのまま使う */
export function issueMessage(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case 'invalid_type': {
      if (issue.input === undefined) {
        return '必須の項目がありません';
      }
      const expected = TYPE_NAMES[issue.expected] ?? issue.expected;
      return `${expected}で書いてください`;
    }
    case 'invalid_value':
      return `使えない値です（${issue.values.map(v => JSON.stringify(v)).join('・')} のいずれか）`;
    case 'too_small':
      if (issue.origin === 'array') {
        return issue.message.includes('個')
          ? issue.message
          : `${String(issue.minimum)} 個以上必要です`;
      }
      return issue.message.includes('空')
        ? issue.message
        : `${String(issue.minimum)} 以上にしてください`;
    case 'too_big':
      if (issue.origin === 'array') {
        return issue.message.includes('個')
          ? issue.message
          : `${String(issue.maximum)} 個以内にしてください`;
      }
      if (issue.origin === 'string') {
        return `${String(issue.maximum)} 文字以内にしてください`;
      }
      return `${String(issue.maximum)} 以下にしてください`;
    default:
      return issue.message;
  }
}

export function toIssues(error: z.ZodError, prefix: readonly PropertyKey[] = []): ImportIssue[] {
  return error.issues.map(issue => ({
    path: formatPath([...prefix, ...issue.path]),
    message: issueMessage(issue),
  }));
}
