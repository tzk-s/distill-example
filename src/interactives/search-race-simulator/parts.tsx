'use client';

import { type ReactNode, useState } from 'react';
import { type RaceEvent, type RaceMode, type RaceResult, raceRequests, runRace } from './model';

// search-race-simulator の画面の部品。ノートの中の教材（component.tsx）と、デモの紹介ページ（src/components/landing/）で共有する。
// 状態の計算は model.ts。ここは表示だけ。

// docs/content-schema.md §3.3 の「画面に必ず表示する注意書き」
export const NOTES = [
  'これは理解のための模型で、実際の通信はしません。応答にかかる時間は固定の見本です。',
  '実際の通信では、応答の届く順番は回線やサーバーの状態で毎回変わります。順番が入れ替わったときだけ起きるので、見つけにくいバグです。',
  '開発時の Strict Mode では、Effect がもう 1 回（セットアップ → クリーンアップ → セットアップ）実行され、同じ検索が 2 回送られることがあります。修正版の印（ignore）は、この場合も古い応答を採用しません。',
  'AbortController で前の通信を中断すると、不要になった通信を減らせます。ただし、中断は「どの応答を画面に採用するか」の判定とは別の仕組みです。中断が間に合わない処理や、中断に対応していない処理もあるため、採用の判定は残します。',
];

export const BUG_CODE = `useEffect(() => {
  fetchResults(query).then(results => {
    setResults(results); // 届いた順に表示する
  });
}, [query]);`;

export const FIXED_CODE = `useEffect(() => {
  let ignore = false; // この検索の応答を使わないか
  fetchResults(query).then(results => {
    if (!ignore) setResults(results); // 最新の検索の応答だけを表示する
  });
  return () => {
    ignore = true; // query が変わったら、前の検索の応答は使わない
  };
}, [query]);`;

export function RaceCode({ mode }: { mode: RaceMode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted">
        {mode === 'bug' ? 'バグのあるコード' : '修正版のコード'}
      </p>
      <pre className="mt-1 overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed">
        <code>{mode === 'bug' ? BUG_CODE : FIXED_CODE}</code>
      </pre>
    </div>
  );
}

const EVENT_MARK: Record<RaceEvent['kind'], { mark: string; className: string; label: string }> = {
  send: { mark: '→', className: 'text-foreground', label: '送信' },
  cleanup: { mark: '・', className: 'text-muted', label: 'クリーンアップ' },
  shown: { mark: '✓', className: 'text-accent font-semibold', label: '表示' },
  overwritten: { mark: '✕', className: 'text-danger font-semibold', label: '上書き' },
  ignored: { mark: '–', className: 'text-muted', label: '無視' },
};

/** 2 件の通信の順番（時刻の順） */
export function RaceTimeline({ result }: { result: RaceResult | null }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-muted">通信の順番</p>
      {result === null ? (
        <p className="mt-1 rounded-md bg-background p-3 text-xs text-muted">
          ボタンを押すと、2 件の検索を送った順番と、応答が届いた順番がここに出ます。
        </p>
      ) : (
        <ol
          data-testid="race-timeline"
          className="mt-1 space-y-1 rounded-md bg-background p-3 text-xs leading-relaxed"
        >
          {result.events.map(e => {
            const m = EVENT_MARK[e.kind];
            return (
              <li key={`${e.kind}-${e.request}-${e.at}`} className={`flex gap-2 ${m.className}`}>
                <span className="w-14 shrink-0 font-mono text-muted">{e.at}ms</span>
                <span aria-hidden="true" className="w-3 shrink-0">
                  {m.mark}
                </span>
                <span className="sr-only">{m.label}：</span>
                <span className="min-w-0">{e.text}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** 検索画面の見本（検索欄と表示中の結果） */
export function RaceScreen({ result }: { result: RaceResult | null }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3" data-testid="race-screen">
      <p className="text-xs text-muted">検索欄</p>
      <p className="mt-1 rounded-md border border-input-border bg-surface px-3 py-2 font-mono text-sm">
        {result?.input ?? <span className="text-muted">（未入力）</span>}
      </p>
      <p className="mt-3 text-xs text-muted">表示中の結果</p>
      <p
        className={`mt-1 text-sm font-semibold ${
          result === null ? 'text-muted' : result.matches ? 'text-accent' : 'text-danger'
        }`}
        data-testid="race-shown"
      >
        {result === null ? 'まだ検索していません' : `「${result.shownQuery}」の検索結果`}
      </p>
    </div>
  );
}

/** 直前の操作の結果。色だけに頼らず、✓・✕ と文で伝える */
export function RaceSummary({ result }: { result: RaceResult | null }) {
  const tone =
    result === null
      ? 'border-border bg-background text-muted'
      : result.matches
        ? 'border-accent bg-accent-soft font-semibold'
        : 'border-danger bg-warning-soft font-semibold';
  return (
    <p
      aria-live="polite"
      data-testid="race-result"
      className={`mt-3 min-h-16 rounded-md border-l-4 px-3 py-2 text-sm leading-relaxed ${tone}`}
    >
      {result === null ? (
        'ボタンを押すと、ここに結果が出ます。'
      ) : (
        <>
          <span aria-hidden="true">{result.matches ? '✓ ' : '✕ '}</span>
          {result.summary}
        </>
      )}
    </p>
  );
}

/** 教材の状態（どちらのボタンを押したか）と、その結果。表示の部品は呼ぶ側で並べる */
export function useSearchRace(firstQuery: string, secondQuery: string) {
  const [mode, setMode] = useState<RaceMode | null>(null);
  const result = mode === null ? null : runRace(raceRequests(firstQuery, secondQuery), mode);
  return { mode, result, run: setMode, reset: () => setMode(null) };
}

/** 主な 2 つの操作。最初に押す「バグを再現する」だけを緑の枠と薄い緑で見つけやすくする */
export function RaceButtons({
  mode,
  onRun,
  onReset,
  extra,
}: {
  mode: RaceMode | null;
  onRun: (m: RaceMode) => void;
  onReset: () => void;
  extra?: ReactNode;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={mode === 'bug'}
          data-action="run-bug"
          className="btn min-h-12 border-2 border-accent bg-accent-soft px-3 font-semibold text-foreground hover:bg-surface"
          onClick={() => onRun('bug')}
        >
          バグを再現する
        </button>
        <button
          type="button"
          aria-pressed={mode === 'fixed'}
          data-action="run-fixed"
          className="btn btn-secondary min-h-12 px-3"
          onClick={() => onRun('fixed')}
        >
          修正版で試す
        </button>
      </div>
      <div className="mt-1 flex items-center justify-end gap-2">
        {extra}
        <button
          type="button"
          className="inline-flex min-h-11 items-center px-2 text-xs text-muted underline underline-offset-4 hover:text-foreground"
          onClick={onReset}
        >
          最初に戻す
        </button>
      </div>
    </>
  );
}
