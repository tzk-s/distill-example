import type { StepsBlock } from '@/content/schema/blocks';

// 処理の順序のカード図（docs/content-schema.md §2.2 の steps）。Server Component で、HTML と CSS だけで描く。
// 狭い画面では常に縦に並べ、direction が horizontal のときだけ広い画面で横に並べる。
// 順序は番号付きリスト（ol）で表すので、読み上げでも順番が伝わる。矢印は飾りとして読み上げない。

export function StepsView({ block }: { block: StepsBlock }) {
  const horizontal = block.direction === 'horizontal';
  return (
    <figure className="my-4">
      {block.title !== undefined ? (
        <figcaption className="mb-2 text-sm font-semibold">{block.title}</figcaption>
      ) : null}
      <ol
        className={
          horizontal
            ? 'flex flex-col gap-1 md:flex-row md:items-stretch md:gap-0 md:overflow-x-auto'
            : 'flex flex-col gap-1'
        }
      >
        {block.steps.map((step, i) => (
          <li
            key={i}
            className={
              horizontal
                ? 'flex flex-col items-stretch md:min-w-40 md:flex-1 md:flex-row md:items-center'
                : 'flex flex-col items-stretch'
            }
          >
            <div className="flex-1 rounded-md border border-border bg-surface px-4 py-3">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xs font-semibold text-accent">{i + 1}</span>
                {step.actor !== undefined ? (
                  <span className="text-xs text-muted">{step.actor}</span>
                ) : null}
              </p>
              <p className="mt-0.5 font-semibold leading-snug">{step.label}</p>
              {step.detail !== undefined ? (
                <p className="mt-1 text-sm leading-relaxed text-muted">{step.detail}</p>
              ) : null}
            </div>
            {i < block.steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={
                  horizontal
                    ? 'py-0.5 text-center text-muted md:px-1.5 md:py-0'
                    : 'py-0.5 text-center text-muted'
                }
              >
                <span className={horizontal ? 'md:hidden' : ''}>↓</span>
                {horizontal ? <span className="hidden md:inline">→</span> : null}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </figure>
  );
}
