import type { Block } from '@/content/schema/blocks';
import { CodeBlock } from './code-block';
import { Markdown } from './markdown';
import { checkInteractive } from '@/interactives/registry';
import { InteractiveFallback, InteractiveHost } from '@/interactives/host';
import { MermaidView } from './mermaid-view';
import { StepsView } from './steps-view';

// ノートのブロックの表示（docs/content-schema.md §2.2）。
// M1 は heading・markdown・code・table・callout、M3 で steps・mermaid・interactive を追加。

const ORIGIN_LABELS: Record<string, string> = {
  ai_supplement: 'AI の補足',
  ai_correction: 'AI による訂正',
  user: '自分で書いた',
};

const CALLOUT_NOTE = { label: 'メモ', className: 'border-accent bg-accent-soft' };
const CALLOUT: Record<string, { label: string; className: string }> = {
  // 注意と誤解しやすい点は黄（アンバー）、メモとヒントはティール。色だけでなくラベルでも区別する
  note: CALLOUT_NOTE,
  tip: { label: 'ヒント', className: 'border-accent bg-accent-soft' },
  warning: { label: '注意', className: 'border-warning bg-warning-soft' },
  misconception: { label: '誤解しやすい点', className: 'border-warning bg-warning-soft' },
};

/** ノートの冒頭のリンク（「教材」）が飛ぶ先。最初の教材のブロックに付ける */
export const FIRST_INTERACTIVE_ID = 'note-interactive';

export function headingId(block: { id?: string | undefined }, index: number): string {
  return `h-${block.id ?? index}`;
}

function OriginLabel({ origin }: { origin: string | undefined }) {
  const label = origin === undefined ? undefined : ORIGIN_LABELS[origin];
  return label === undefined ? null : (
    <span className="mb-1 inline-block rounded border border-border px-1.5 text-xs text-muted">
      {label}
    </span>
  );
}

function BlockView({
  block,
  index,
  anchorId,
}: {
  block: Block;
  index: number;
  anchorId?: string | undefined;
}) {
  switch (block.type) {
    case 'heading': {
      const Tag = block.level === 3 ? 'h3' : 'h2';
      return (
        <Tag
          id={headingId(block, index)}
          className={
            block.level === 3 ? 'mt-6 text-base font-semibold' : 'mt-8 text-lg font-semibold'
          }
        >
          {block.text}
        </Tag>
      );
    }
    case 'markdown':
      return (
        <div className="my-3">
          <OriginLabel origin={block.origin} />
          <Markdown>{block.markdown}</Markdown>
        </div>
      );
    case 'code':
      return (
        <div className="wide-block my-4">
          <OriginLabel origin={block.origin} />
          <CodeBlock block={block} />
        </div>
      );
    case 'table':
      return (
        <div className="wide-block my-4">
          <OriginLabel origin={block.origin} />
          {/* 狭い画面では表の枠の中だけを横にスクロールさせる */}
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              {block.caption !== undefined ? (
                <caption className="border-b border-border px-3 py-2 text-left text-xs text-muted">
                  {block.caption}
                </caption>
              ) : null}
              <thead>
                <tr>
                  {block.columns.map((c, i) => (
                    <th
                      key={i}
                      scope="col"
                      className="min-w-32 border-b border-border bg-background px-3 py-2 text-left font-semibold"
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r} className="border-b border-border last:border-b-0">
                    {row.map((cell, c) => (
                      <td key={c} className="min-w-32 px-3 py-2 align-top">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    case 'callout': {
      const style = CALLOUT[block.variant] ?? CALLOUT_NOTE;
      const amber = block.variant === 'warning' || block.variant === 'misconception';
      return (
        <aside
          className={`my-4 rounded-r-md border-l-4 px-4 py-2 ${style.className}`}
          aria-label={style.label}
        >
          <p className={`text-xs font-semibold ${amber ? 'text-warning' : 'text-accent'}`}>
            {style.label}
            {block.origin !== undefined && ORIGIN_LABELS[block.origin] !== undefined
              ? `（${ORIGIN_LABELS[block.origin]}）`
              : ''}
          </p>
          <Markdown>{block.markdown}</Markdown>
        </aside>
      );
    }
    case 'steps':
      return (
        <div className="my-4">
          <OriginLabel origin={block.origin} />
          <StepsView block={block} />
        </div>
      );
    case 'mermaid':
      return (
        <div className="wide-block my-4">
          <OriginLabel origin={block.origin} />
          <MermaidView
            code={block.code}
            alt={block.alt}
            caption={block.caption}
            fallback={<CodeBlock block={{ type: 'code', language: 'mermaid', code: block.code }} />}
          />
        </div>
      );
    case 'interactive': {
      // 保存した後に教材の版や検証が変わることがあるので、表示の直前にもう一度確かめる
      const check = checkInteractive(block.component, block.componentVersion, block.props);
      return (
        <div id={anchorId} className="wide-block scroll-mt-4">
          <OriginLabel origin={block.origin} />
          {check.ok ? (
            <InteractiveHost
              component={block.component}
              title={block.title}
              description={block.description}
              props={check.props}
            />
          ) : (
            <InteractiveFallback
              title={block.title}
              description={block.description}
              message={
                check.reason === 'props'
                  ? `教材の設定値が正しくないため、表示しません（${check.message}）`
                  : check.message
              }
            />
          )}
        </div>
      );
    }
  }
}

export function NoteBlocks({ blocks }: { blocks: Block[] }) {
  const firstInteractive = blocks.findIndex(b => b.type === 'interactive');
  return (
    <div>
      {blocks.map((block, i) => (
        <BlockView
          key={block.id ?? i}
          block={block}
          index={i}
          anchorId={i === firstInteractive ? FIRST_INTERACTIVE_ID : undefined}
        />
      ))}
    </div>
  );
}
