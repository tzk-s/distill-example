'use client';

import { type ReactNode, useEffect, useId, useState } from 'react';
import { MERMAID_DIAGRAMS, mermaidDiagramType, mermaidHasHtmlTag } from '@/content/schema/blocks';

// Mermaid の図（docs/content-schema.md §2.2・§2.4）。必要なときだけ mermaid を読み込む。
// - 図のテキストは AI が書いたデータとして扱い、securityLevel: 'strict'（ラベルの HTML を無効にし、
//   クリック時の処理を外す。出力の SVG は mermaid の中の DOMPurify で消毒される）で描く。
// - 図の種類・設定の上書き・HTML のタグは保存時の検証（MermaidBlock）で弾いている。
//   検証より前に保存されたデータや、検証の抜けに備えて、描く直前にも同じ確認をする。
// - 描けないときは、エラーの要約・図の説明（alt）・図のテキストを出す。ノートの他の部分には影響しない。

type Props = {
  code: string;
  alt: string;
  caption: string | undefined;
  /** 描けないときに出す、図のテキストのコードブロック（Server Component で作って渡す） */
  fallback: ReactNode;
};

type State =
  { status: 'loading' } | { status: 'ok'; svg: string } | { status: 'error'; message: string };

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

let renderQueue: Promise<unknown> = Promise.resolve();

/** mermaid は同時に複数の図を描くと壊れることがあるので、1 つずつ順に描く */
async function renderMermaid(id: string, code: string, dark: boolean): Promise<string> {
  if (
    mermaidHasHtmlTag(code) ||
    /%%\s*\{/.test(code) ||
    !(MERMAID_DIAGRAMS as readonly string[]).includes(mermaidDiagramType(code))
  ) {
    throw new Error(
      '安全のため、この図は描きません（HTML のタグ・図の設定・使えない図の種類を含む）',
    );
  }
  const task = renderQueue.then(async () => {
    const mermaid = (await import('mermaid')).default;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      theme: 'base',
      darkMode: dark,
      fontFamily: 'inherit',
      themeVariables: {
        background: cssVar('--surface'),
        primaryColor: cssVar('--accent-soft'),
        primaryTextColor: cssVar('--foreground'),
        primaryBorderColor: cssVar('--accent'),
        lineColor: cssVar('--muted'),
        textColor: cssVar('--foreground'),
        secondaryColor: cssVar('--background'),
        tertiaryColor: cssVar('--surface'),
      },
    });
    await mermaid.parse(code);
    const { svg } = await mermaid.render(id, code);
    return svg;
  });
  renderQueue = task.catch(() => undefined);
  return task;
}

export function MermaidView({ code, alt, caption, fallback }: Props) {
  const id = `mermaid-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const draw = () => {
      renderMermaid(id, code, media.matches).then(
        svg => {
          if (!cancelled) {
            setState({ status: 'ok', svg });
          }
        },
        (e: unknown) => {
          const message = e instanceof Error ? e.message : String(e);
          if (!cancelled) {
            setState({ status: 'error', message: message.split('\n')[0]?.slice(0, 200) ?? '' });
          }
        },
      );
    };
    draw();
    media.addEventListener('change', draw);
    return () => {
      cancelled = true;
      media.removeEventListener('change', draw);
    };
  }, [id, code]);

  return (
    <figure className="my-4" data-testid="mermaid">
      {state.status === 'error' ? (
        <div role="note" className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-2">
          <p className="text-xs font-semibold text-warning">図を表示できませんでした</p>
          <p className="mt-1 text-sm">{state.message || '図のテキストを読み取れませんでした'}</p>
          <p className="mt-2 text-sm">
            <span className="font-semibold">図の説明：</span>
            {alt}
          </p>
          {fallback}
        </div>
      ) : (
        <div
          role="img"
          aria-label={alt}
          aria-busy={state.status === 'loading'}
          className="mermaid-diagram flex min-h-24 items-center justify-center overflow-x-auto rounded-md border border-border bg-surface p-4"
          // mermaid が securityLevel: 'strict' で作り、DOMPurify で消毒した SVG
          dangerouslySetInnerHTML={state.status === 'ok' ? { __html: state.svg } : { __html: '' }}
        />
      )}
      {state.status === 'loading' ? (
        <p className="mt-1 text-xs text-muted">図を読み込んでいます…</p>
      ) : null}
      {caption !== undefined ? (
        <figcaption className="mt-1 text-xs text-muted">{caption}</figcaption>
      ) : null}
      {state.status === 'ok' ? (
        <details className="mt-1 text-xs text-muted">
          <summary className="cursor-pointer">図の説明を読む</summary>
          <p className="mt-1 text-sm text-foreground">{alt}</p>
        </details>
      ) : null}
    </figure>
  );
}
