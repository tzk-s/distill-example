'use client';

import { useId, useReducer } from 'react';
import { BUTTON, InteractiveFrame, Log, Stat } from '../frame';
import { type EffectAction, type EffectState, initEffect, reduceEffect } from './model';
import { depsLabel, EffectCode, NOTES } from './parts';
import { DEPENDENCY_KEYS, type ReactEffectSimulatorProps } from './schema';

export default function ReactEffectSimulator({
  title,
  description,
  props,
}: {
  title: string;
  description: string | undefined;
  props: ReactEffectSimulatorProps;
}) {
  // 同じノートに教材が複数あっても、ラジオボタンの組が混ざらないようにする
  const group = useId();
  const ctx = { initialMessage: props.initialMessage, initialCount: props.initialCount };
  const [state, dispatch] = useReducer(
    (s: EffectState, a: EffectAction) => reduceEffect(s, a, ctx),
    props.dependencies,
    d => initEffect(ctx, d),
  );

  return (
    <InteractiveFrame title={title} description={description} notes={NOTES}>
      {props.allowDependencyChange ? (
        <fieldset>
          <legend className="text-xs font-semibold text-muted">
            依存配列（変えると最初の表示からやり直します）
          </legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {DEPENDENCY_KEYS.map(d => (
              <label
                key={d}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 font-mono text-sm ${
                  state.deps === d ? 'border-accent bg-accent-soft font-semibold' : 'border-border'
                }`}
              >
                <input
                  type="radio"
                  name={group}
                  value={d}
                  checked={state.deps === d}
                  onChange={() => dispatch({ type: 'setDeps', deps: d })}
                  className="accent-[var(--accent)]"
                />
                {depsLabel(d)}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-3">
        <EffectCode deps={state.deps} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="message" value={state.message} />
        <Stat label="count" value={state.count} />
        <Stat label="レンダリング" value={`${state.renders} 回`} />
        <Stat label="Effect の実行" value={`${state.effectRuns} 回`} />
      </dl>

      {/* 直前の操作の結果。ログの 1 行より読みやすい文で、目立たせて出す。2 行分の高さ（64px）を取っておき、押しても下が動かないようにする */}
      <p
        aria-live="polite"
        data-testid="effect-result"
        className={`mt-3 min-h-16 rounded-md border-l-4 px-3 py-2 text-sm leading-relaxed ${
          state.result === null
            ? 'border-border bg-background text-muted'
            : 'border-accent bg-accent-soft font-semibold'
        }`}
      >
        {state.result ?? 'ボタンを押すと、ここに結果が出ます。'}
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={BUTTON}
          data-action="change-count"
          onClick={() => dispatch({ type: 'changeCount' })}
        >
          count を 1 増やす
        </button>
        <button
          type="button"
          className={BUTTON}
          data-action="change-message"
          onClick={() => dispatch({ type: 'changeMessage' })}
        >
          message を変える
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() => dispatch({ type: 'setSameMessage' })}
        >
          message を同じ値で更新
        </button>
        <button type="button" className={BUTTON} onClick={() => dispatch({ type: 'reset' })}>
          リセット
        </button>
      </div>

      <Log lines={state.log} live={false} />
    </InteractiveFrame>
  );
}
