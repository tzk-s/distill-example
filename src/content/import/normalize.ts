import type { Block } from '../schema/blocks';
import type { NoteDocument } from '../schema/note-document';

// 取り込みの④正規化（docs/content-schema.md §4）。純粋関数で、id の採番だけ外から差し替えられる。

export type IdGenerator = () => string;

/** ブロックの id。英数字 10 文字（衝突は呼び出し側で確かめる） */
export function defaultBlockId(): string {
  return `b${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;
}

/**
 * タグ・検索用の正規化。全角英数字を半角に（NFKC）、小文字化、空白と記号の一部を除く。
 * 例：「Next.js」「ｎｅｘｔ．ｊｓ」「next js」→「nextjs」
 */
export function normalizeTagName(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._\-・]/g, '');
}

/**
 * 保存する前の正規化。
 * - ブロックの id を採番（なければ・重複していれば）
 * - verification を必ず unverified にする（AI が verified と書いても、確認済みとは扱わない）
 * - 参照元の checkedOn を消す（人が確認した日だけを入れる項目のため）
 * - 提案タグの重複（正規化後に同じもの）を除く
 */
export function normalizeDocument(
  doc: NoteDocument,
  newId: IdGenerator = defaultBlockId,
): NoteDocument {
  const used = new Set<string>();
  const blocks: Block[] = doc.blocks.map(block => {
    let id = block.id;
    while (id === undefined || used.has(id)) {
      id = newId();
    }
    used.add(id);
    return { ...block, id, verification: 'unverified' };
  });

  const tags = doc.suggestions?.tags;
  const uniqueTags =
    tags === undefined
      ? undefined
      : tags.filter(
          (t, i) =>
            normalizeTagName(t) !== '' &&
            tags.findIndex(u => normalizeTagName(u) === normalizeTagName(t)) === i,
        );

  return {
    ...doc,
    blocks,
    ...(doc.suggestions === undefined
      ? {}
      : {
          suggestions: {
            ...doc.suggestions,
            ...(uniqueTags === undefined ? {} : { tags: uniqueTags }),
          },
        }),
    ...(doc.references === undefined
      ? {}
      : { references: doc.references.map(r => ({ url: r.url, title: r.title })) }),
  };
}
