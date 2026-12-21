'use client';

import { useReducer } from 'react';
import { BUTTON, InteractiveFrame, Log, Stat } from '../frame';
import { initCounter, reduceCounter } from './model';
import type { UseStateCounterProps } from './schema';

const NOTES = [
  'これは理解のための模型で、実際の React の内部処理そのものではありません。',
  '1 つのイベント内の複数の state 更新は、まとめて 1 回のレンダリングになります（バッチ処理）。',
  '同じ値で state を更新した場合（Object.is で同じ）、React は再レンダリングを省略することがあります。',
  '開発時の Strict Mode では、React はコンポーネントの関数を 2 回呼ぶことがあります。模型では省略しています。',
];

export default function UseStateCounter({
  title,
  description,
  props,
}: {
  title: string;
  description: string | undefined;
  props: UseStateCounterProps;
}) {
  const name = props.labels?.value ?? 'count';
  const setter = `set${name[0]?.toUpperCase() ?? ''}${name.slice(1)}`;
  const ctx = { initial: props.initialCount, step: props.step, name };
  const [state, dispatch] = useReducer(
    (s: ReturnType<typeof initCounter>, a: Parameters<typeof reduceCounter>[1]) =>
      reduceCounter(s, a, ctx),
    props.initialCount,
    initCounter,
  );
  const n = props.step;

  return (
    <InteractiveFrame title={title} description={description} notes={NOTES}>
      <dl className="grid grid-cols-2 gap-4">
        <Stat label={`${name} の値`} value={state.value} />
        <Stat label="レンダリングの回数" value={state.renders} />
      </dl>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={BUTTON}
          onClick={() => dispatch({ type: 'plusValueTwice' })}
        >
          {setter}({name} + {n}) を 2 回
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() => dispatch({ type: 'plusUpdaterTwice' })}
        >
          {setter}(c =&gt; c + {n}) を 2 回
        </button>
        <button type="button" className={BUTTON} onClick={() => dispatch({ type: 'setSame' })}>
          {setter}({name})（同じ値）
        </button>
        <button type="button" className={BUTTON} onClick={() => dispatch({ type: 'reset' })}>
          リセット
        </button>
      </div>
      <Log lines={state.log} />
    </InteractiveFrame>
  );
}
