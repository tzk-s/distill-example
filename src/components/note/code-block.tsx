import { bundledLanguages, codeToHtml } from 'shiki';
import type { CodeBlock as CodeBlockData } from '@/content/schema/blocks';

// コードの表示（Server Component）。Shiki がコードを文字としてエスケープした HTML だけを挿入する
// （docs/security.md §2.3「XSS（コード）」）。コードは表示するだけで、実行しない。

function languageFor(lang: string): string {
  return lang in bundledLanguages ? lang : 'text';
}

export async function CodeBlock({ block }: { block: CodeBlockData }) {
  const html = await codeToHtml(block.code, {
    lang: languageFor(block.language),
    themes: { light: 'github-light', dark: 'github-dark' },
  });

  return (
    <figure className="my-4">
      {block.filename !== undefined ? (
        <figcaption className="rounded-t-md border border-b-0 border-border px-3 py-1 font-mono text-xs text-muted">
          {block.filename}
        </figcaption>
      ) : null}
      <div
        className="code-block overflow-x-auto rounded-md border border-border text-sm"
        // Shiki の出力は、入力のコードをエスケープした HTML（任意の HTML は入らない）
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {block.annotations !== undefined && block.annotations.length > 0 ? (
        <dl className="mt-2 space-y-1 text-sm">
          {block.annotations.map((a, i) => (
            <div key={i} className="flex gap-2">
              <dt className="shrink-0 font-mono text-xs text-muted">{a.lines} 行目</dt>
              <dd>{a.note}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </figure>
  );
}
