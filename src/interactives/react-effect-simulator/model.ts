import type { DependencyKey } from './schema';

// react-effect-simulator の模型（docs/content-schema.md §3.3）。画面から分けた純粋関数で、ユニットテストする。
// 実際の React の useEffect で動かすのではなく、依存配列の比べ方を説明するための模型。
// Strict Mode の 2 回目の実行・同時に起きる更新のまとめ（バッチ処理）などは省略する（画面の注意書きに明記）。

export type EffectState = {
  message: string;
  count: number;
  deps: DependencyKey;
  renders: number;
  effectRuns: number;
  /** 前回 Effect を比べたときの値 */
  prev: { message: string; count: number };
  /** 実行ログ。最新が先頭 */
  log: string[];
  /** 直前の操作の結果を、ふつうの文で 1 行にしたもの（画面で目立たせて出す）。最初の表示とやり直しの直後は null */
  result: string | null;
};

export type EffectAction =
  | { type: 'changeMessage' }
  | { type: 'changeCount' }
  | { type: 'setSameMessage' }
  | { type: 'setDeps'; deps: DependencyKey }
  | { type: 'reset' };

export type EffectContext = { initialMessage: string; initialCount: number };

const LOG_MAX = 10;

function push(log: string[], line: string): string[] {
  return [line, ...log].slice(0, LOG_MAX);
}

export function initEffect(ctx: EffectContext, deps: DependencyKey): EffectState {
  return {
    message: ctx.initialMessage,
    count: ctx.initialCount,
    deps,
    renders: 1,
    effectRuns: 1,
    prev: { message: ctx.initialMessage, count: ctx.initialCount },
    log: ['レンダリング #1 → 最初の表示 → Effect を実行（1 回目）'],
    result: null,
  };
}

/** 依存配列に入っている値の名前（[message, count] → message・count） */
function depNames(deps: DependencyKey): string {
  return deps.replace(/[[\]]/g, '').split(', ').join('・');
}

/** 依存配列のうち、前回から変わった値の名前。依存配列なし（none）は null */
export function changedDeps(
  deps: DependencyKey,
  prev: { message: string; count: number },
  next: { message: string; count: number },
): string[] | null {
  if (deps === 'none') {
    return null;
  }
  const names: ('message' | 'count')[] =
    deps === '[]'
      ? []
      : deps === '[message]'
        ? ['message']
        : deps === '[count]'
          ? ['count']
          : ['message', 'count'];
  return names.filter(n => !Object.is(prev[n], next[n]));
}

function rerender(state: EffectState, next: { message: string; count: number }): EffectState {
  const renders = state.renders + 1;
  const changed = changedDeps(state.deps, state.prev, next);
  const head = `レンダリング #${renders}`;
  if (changed === null || changed.length > 0) {
    const effectRuns = state.effectRuns + 1;
    const why =
      changed === null
        ? '依存配列なし → 毎回実行'
        : `依存配列 ${state.deps} を比較 → ${changed.join('・')} が変化`;
    return {
      ...state,
      ...next,
      renders,
      effectRuns,
      prev: next,
      log: push(
        state.log,
        `${head} → ${why} → 前回のクリーンアップ → Effect を実行（${effectRuns} 回目）`,
      ),
      result:
        changed === null
          ? '依存配列がないので、レンダリングのたびに Effect を実行しました。'
          : `${changed.join('・')} が変わったので、Effect を実行しました。`,
    };
  }
  return {
    ...state,
    ...next,
    renders,
    prev: next,
    log: push(state.log, `${head} → 依存配列 ${state.deps} を比較 → 変化なし → Effect をスキップ`),
    result:
      state.deps === '[]'
        ? '依存配列が [] なので、最初の表示のあとは Effect を実行しません。'
        : `${depNames(state.deps)} が変わっていないため、Effect は実行されませんでした。`,
  };
}

/** message を変える。最初の値と「！」を付けた値を交互にする */
function nextMessage(current: string, initial: string): string {
  return current === initial ? `${initial}！` : initial;
}

export function reduceEffect(
  state: EffectState,
  action: EffectAction,
  ctx: EffectContext,
): EffectState {
  switch (action.type) {
    case 'changeMessage':
      return rerender(state, {
        message: nextMessage(state.message, ctx.initialMessage),
        count: state.count,
      });
    case 'changeCount':
      return rerender(state, { message: state.message, count: state.count + 1 });
    case 'setSameMessage':
      return {
        ...state,
        log: push(
          state.log,
          `message を同じ値（${state.message}）で更新 → Object.is で同じ → 再レンダリングを省略（Effect も実行しない）`,
        ),
        result: '同じ値での更新なので、再レンダリングも Effect も省略されました。',
      };
    case 'setDeps': {
      const s = initEffect(ctx, action.deps);
      return {
        ...s,
        log: [
          `依存配列を ${action.deps === 'none' ? 'なし' : action.deps} に変えて、最初から表示 → Effect を実行（1 回目）`,
        ],
      };
    }
    case 'reset':
      return initEffect(ctx, state.deps);
  }
}
