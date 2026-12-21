import type { DependencyKey } from './schema';

// react-effect-simulator の画面の部品。ノートの中の教材（component.tsx）と、デモの紹介ページ（src/components/landing/）で共有する

// docs/content-schema.md §3.3 の「画面に必ず表示する注意書き」
export const NOTES = [
  'これは理解のための模型で、実際の React の内部処理そのものではありません。',
  '開発時の Strict Mode では、React は Effect を 1 回余分に実行（セットアップ → クリーンアップ → セットアップ）します。模型では省略しています。',
  '同じ値で state を更新した場合（Object.is で同じ）、React は再レンダリングを省略することがあります。',
  '1 つのイベント内の複数の state 更新は、まとめて 1 回のレンダリングになります（バッチ処理）。',
  '「レンダリング（計算）」と「コミット（画面への反映）」は別の段階で、useEffect はコミットと描画の後に実行されます。',
  '依存配列の比較は値ごとの Object.is で、オブジェクトや配列は中身ではなく参照で比べます。',
];

/**
 * Effect の中身。依存配列に入れた値だけを読む形にそろえる（読む値と依存配列が食い違うと、lint の exhaustive-deps に反し、
 * 「[message] なのに count も読んでいる」という誤った例になるため）。依存配列なしは、どの値を読んでも毎回実行される
 */
const EFFECT_BODY: Record<DependencyKey, string> = {
  none: 'console.log(message, count);',
  '[]': "console.log('最初の表示');",
  '[message]': 'console.log(message);',
  '[count]': 'console.log(count);',
  '[message, count]': 'console.log(message, count);',
};

export function depsLabel(d: DependencyKey): string {
  return d === 'none' ? 'なし' : d;
}

export function EffectCode({ deps }: { deps: DependencyKey }) {
  return (
    <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed">
      <code>
        {`useEffect(() => {\n  ${EFFECT_BODY[deps]}\n}`}
        {deps === 'none' ? (
          <>
            {');'}
            <span className="ml-2 text-muted">{'// 依存配列なし'}</span>
          </>
        ) : (
          <>
            {', '}
            <mark className="rounded-sm bg-accent-soft px-0.5 font-semibold text-accent">
              {deps}
            </mark>
            {');'}
          </>
        )}
      </code>
    </pre>
  );
}
