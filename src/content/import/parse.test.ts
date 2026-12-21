import { describe, expect, it } from 'vitest';
import { LIMITS } from '../schema/limits';
import { lineAndColumn, parseImport, stripCodeFence } from './parse';

const note = (extra: Record<string, unknown> = {}) => ({
  title: 'useEffect の依存配列',
  summary: {
    conclusion: '依存配列の値が変わったときだけ実行される。',
    keyPoints: ['省略すると毎回'],
  },
  ...extra,
});

const wrap = (...notes: unknown[]) =>
  JSON.stringify({ format: 'distill-note', schemaVersion: 1, notes });

describe('stripCodeFence', () => {
  it('```json で囲まれた中身を取り出す', () => {
    expect(stripCodeFence('説明です\n```json\n{"a":1}\n```\n以上')).toBe('{"a":1}');
  });
  it('囲まれていなければ前後の空白だけを除く', () => {
    expect(stripCodeFence('  {"a":1}\n')).toBe('{"a":1}');
  });
});

describe('lineAndColumn', () => {
  it('1 始まりの行と列を返す', () => {
    expect(lineAndColumn('ab\ncd', 4)).toEqual({ line: 2, column: 2 });
  });
});

describe('parseImport', () => {
  it('正しい JSON を候補として返す', () => {
    const r = parseImport(wrap(note({ blocks: [{ type: 'heading', text: '見出し' }] })));
    expect(r.ok).toBe(true);
    if (!r.ok) {
      return;
    }
    expect(r.candidates).toHaveLength(1);
    expect(r.candidates[0]?.status).toBe('ok');
    expect(r.candidates[0]?.document?.blocks[0]).toMatchObject({ type: 'heading', level: 2 });
  });

  it('notes で包んでいないノート 1 件も受け付ける', () => {
    const r = parseImport(JSON.stringify(note()));
    expect(r.ok && r.candidates.length).toBe(1);
  });

  it('コードフェンス付きの出力を受け付ける', () => {
    const r = parseImport('```json\n' + wrap(note()) + '\n```');
    expect(r.ok).toBe(true);
  });

  it('壊れた JSON は行と列を示す', () => {
    const r = parseImport('{\n  "notes": [\n    { "title": "a" \n  ]\n}');
    expect(r.ok).toBe(false);
    if (r.ok) {
      return;
    }
    expect(r.stage).toBe('json');
    expect(r.issues[0]?.path).toMatch(/行目/);
  });

  it('空の入力はエラー', () => {
    const r = parseImport('   ');
    expect(r.ok === false && r.stage).toBe('empty');
  });

  it('大きすぎる入力は解析しない', () => {
    const r = parseImport('a'.repeat(LIMITS.importJsonBytes + 1));
    expect(r.ok === false && r.stage).toBe('size');
  });

  it('format が違えば取り込まない', () => {
    const r = parseImport(JSON.stringify({ format: 'other', notes: [note()] }));
    expect(r.ok === false && r.stage).toBe('format');
  });

  it('必須項目がない候補は invalid で、場所を示す', () => {
    const r = parseImport(wrap({ title: '結論なし', summary: { keyPoints: ['a'] } }));
    expect(r.ok).toBe(true);
    if (!r.ok) {
      return;
    }
    const c = r.candidates[0];
    expect(c?.status).toBe('invalid');
    expect(c?.title).toBe('結論なし');
    expect(c?.issues).toContainEqual({
      path: 'notes[0].summary.conclusion',
      message: '必須の項目がありません',
    });
  });

  it('不正なブロックだけを除いた partial を返す', () => {
    const r = parseImport(
      wrap(
        note({
          blocks: [
            { type: 'markdown', markdown: '本文' },
            { type: 'video', url: 'x' },
            { type: 'table', columns: ['a', 'b'], rows: [['1']] },
          ],
        }),
      ),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) {
      return;
    }
    const c = r.candidates[0];
    expect(c?.status).toBe('partial');
    expect(c?.document?.blocks).toHaveLength(1);
    expect(c?.invalidBlocks.map(b => b.index)).toEqual([1, 2]);
    expect(c?.invalidBlocks[0]?.issues[0]?.path).toBe('notes[0].blocks[1].type');
    expect(c?.invalidBlocks[1]?.issues[0]?.message).toMatch(/列の数/);
  });

  it('文字数の上限を超えたら日本語で理由を示す', () => {
    const r = parseImport(wrap(note({ title: 'あ'.repeat(LIMITS.title + 1) })));
    expect(r.ok && r.candidates[0]?.issues[0]).toEqual({
      path: 'notes[0].title',
      message: `${LIMITS.title} 文字以内にしてください`,
    });
  });

  it('未知の項目は取り除く', () => {
    const r = parseImport(wrap(note({ script: '<script>alert(1)</script>' })));
    expect(r.ok && r.candidates[0]?.document).not.toHaveProperty('script');
  });

  it('javascript: の参照 URL は受け付けない', () => {
    const r = parseImport(wrap(note({ references: [{ url: 'javascript:alert(1)' }] })));
    expect(r.ok && r.candidates[0]?.status).toBe('invalid');
  });

  it('存在しない日付は受け付けない', () => {
    const r = parseImport(wrap(note({ learnedOn: '2026-02-30' })));
    expect(r.ok && r.candidates[0]?.issues[0]?.message).toBe('存在しない日付です');
  });

  it('promptVersion を返す', () => {
    const r = parseImport(JSON.stringify({ promptVersion: 'note-generation.v1', notes: [note()] }));
    expect(r.ok && r.promptVersion).toBe('note-generation.v1');
  });
});
