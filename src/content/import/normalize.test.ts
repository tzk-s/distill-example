import { describe, expect, it } from 'vitest';
import type { NoteDocument } from '../schema/note-document';
import { normalizeDocument, normalizeTagName } from './normalize';

const base: NoteDocument = {
  schemaVersion: 1,
  title: 't',
  summary: { conclusion: 'c', keyPoints: ['k'] },
  blocks: [
    { type: 'markdown', markdown: 'a', verification: 'verified' },
    { type: 'markdown', markdown: 'b', id: 'x' },
    { type: 'markdown', markdown: 'c', id: 'x' },
  ],
};

describe('normalizeTagName', () => {
  it.each([
    ['Next.js', 'nextjs'],
    ['ｎｅｘｔ．ｊｓ', 'nextjs'],
    ['next js', 'nextjs'],
    ['useEffect', 'useeffect'],
    ['Server Components', 'servercomponents'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeTagName(input)).toBe(expected);
  });
});

describe('normalizeDocument', () => {
  let n = 0;
  const ids = () => `id${++n}`;

  it('AI が付けた verified を unverified に戻す', () => {
    const doc = normalizeDocument(base, ids);
    expect(doc.blocks.every(b => b.verification === 'unverified')).toBe(true);
  });

  it('id がない・重複しているブロックに採番する', () => {
    const doc = normalizeDocument(base, ids);
    const blockIds = doc.blocks.map(b => b.id);
    expect(new Set(blockIds).size).toBe(3);
    expect(blockIds[1]).toBe('x');
  });

  it('参照元の checkedOn を消す', () => {
    const doc = normalizeDocument(
      { ...base, references: [{ url: 'https://react.dev', checkedOn: '2026-11-01' }] },
      ids,
    );
    expect(doc.references?.[0]).toEqual({ url: 'https://react.dev' });
  });

  it('正規化後に同じになるタグを 1 つにする', () => {
    const doc = normalizeDocument(
      { ...base, suggestions: { tags: ['Next.js', 'nextjs', 'React'] } },
      ids,
    );
    expect(doc.suggestions?.tags).toEqual(['Next.js', 'React']);
  });
});
