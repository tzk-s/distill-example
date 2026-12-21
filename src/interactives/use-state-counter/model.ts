// use-state-counter の模型（docs/content-schema.md §3.3）。画面から分けた純粋関数で、ユニットテストする。
// 実際の React の useState そのものではなく、挙動を説明するための模型。

export type CounterState = {
  value: number;
  /** レンダリングの回数（最初の 1 回を含む） */
  renders: number;
  /** 直前の操作の説明。最新が先頭 */
  log: string[];
};

export type CounterAction =
  | { type: 'plusValueTwice' }
  | { type: 'plusUpdaterTwice' }
  | { type: 'setSame' }
  | { type: 'reset' };

const LOG_MAX = 8;

export function initCounter(initial: number): CounterState {
  return { value: initial, renders: 1, log: ['最初のレンダリング（#1）'] };
}

function push(log: string[], line: string): string[] {
  return [line, ...log].slice(0, LOG_MAX);
}

export function reduceCounter(
  state: CounterState,
  action: CounterAction,
  ctx: { initial: number; step: number; name: string },
): CounterState {
  const { step, name } = ctx;
  switch (action.type) {
    case 'plusValueTwice': {
      // 2 回とも、このレンダリングの時点の値（state.value）から計算する
      const next = state.value + step;
      const renders = state.renders + 1;
      return {
        value: next,
        renders,
        log: push(
          state.log,
          `${name} + ${step} を 2 回 → 2 回とも ${state.value} + ${step} = ${next} を予約 → まとめてレンダリング #${renders}（${name} = ${next}）`,
        ),
      };
    }
    case 'plusUpdaterTwice': {
      // 更新関数は、予約された順に前の結果を受け取る
      const mid = state.value + step;
      const next = mid + step;
      const renders = state.renders + 1;
      return {
        value: next,
        renders,
        log: push(
          state.log,
          `c => c + ${step} を 2 回 → ${state.value} → ${mid} → ${next} → まとめてレンダリング #${renders}（${name} = ${next}）`,
        ),
      };
    }
    case 'setSame':
      // Object.is で同じ値なら、React は再レンダリングを省略することがある
      return {
        ...state,
        log: push(state.log, `同じ値（${state.value}）で更新 → 変化なし → 再レンダリングを省略`),
      };
    case 'reset':
      return initCounter(ctx.initial);
  }
}
