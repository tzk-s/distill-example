import type { ReactNode } from 'react';

// 教材の外枠。教材であること・模型であることを、見出しのラベルと注意書きで示す。

export function InteractiveFrame({
  title,
  description,
  notes,
  children,
}: {
  title: string;
  description: string | undefined;
  notes: readonly string[];
  children: ReactNode;
}) {
  return (
    <section
      aria-label={`教材：${title}`}
      className="my-6 rounded-lg border border-border bg-surface p-4 sm:p-5"
      data-testid="interactive"
    >
      <p className="text-xs font-semibold text-accent">教材（操作できます）</p>
      <h3 className="mt-0.5 text-base font-semibold leading-snug">{title}</h3>
      {description !== undefined ? (
        <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-muted">
          この教材と実際の React の違い
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
          {notes.map(n => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** 数値の表示（レンダリングの回数など）。ボタンに見えないよう、枠を付けない */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-mono text-lg font-semibold break-all">{value}</dd>
    </div>
  );
}

export const BUTTON = 'btn btn-secondary px-3 text-left font-mono';

// live：新しい行を読み上げるか。結果を別の欄（aria-live）で伝える教材では false にして、同じ内容を 2 回読み上げないようにする
export function Log({ lines, live = true }: { lines: readonly string[]; live?: boolean }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-muted">実行ログ（新しい順）</p>
      <ol
        aria-live={live ? 'polite' : undefined}
        data-testid="interactive-log"
        className="mt-1 max-h-56 space-y-1 overflow-y-auto rounded-md bg-background p-3 font-mono text-xs leading-relaxed"
      >
        {lines.map((l, i) => (
          <li key={`${lines.length - i}-${l}`} className={i === 0 ? 'font-semibold' : 'text-muted'}>
            {l}
          </li>
        ))}
      </ol>
    </div>
  );
}
