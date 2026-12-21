import { describe, expect, it } from 'vitest';
import type { DependencyKey } from './schema';
import { type EffectAction, type EffectState, initEffect, reduceEffect } from './model';

const ctx = { initialMessage: 'こんにちは', initialCount: 0 };

function run(deps: DependencyKey, actions: EffectAction['type'][]): EffectState {
  return actions.reduce(
    (s, type) => reduceEffect(s, { type } as EffectAction, ctx),
    initEffect(ctx, deps),
  );
}

describe('react-effect-simulator の模型', () => {
  it('最初の表示では、どの依存配列でも Effect を 1 回実行する', () => {
    for (const deps of ['none', '[]', '[message]'] as const) {
      expect(initEffect(ctx, deps)).toMatchObject({ renders: 1, effectRuns: 1 });
    }
  });

  it.each<[DependencyKey, number, number]>([
    // [依存配列, message を変えた後の実行回数, さらに count を変えた後の実行回数]
    ['none', 2, 3],
    ['[]', 1, 1],
    ['[message]', 2, 2],
    ['[count]', 1, 2],
    ['[message, count]', 2, 3],
  ])('依存配列 %s：message 変更で %i 回、count 変更で %i 回', (deps, afterMessage, afterCount) => {
    expect(run(deps, ['changeMessage']).effectRuns).toBe(afterMessage);
    const s = run(deps, ['changeMessage', 'changeCount']);
    expect(s.effectRuns).toBe(afterCount);
    expect(s.renders).toBe(3);
  });

  it('スキップしたときのログは、比べた依存配列と「変化なし」を書く', () => {
    const s = run('[message]', ['changeCount']);
    expect(s.log[0]).toBe(
      'レンダリング #2 → 依存配列 [message] を比較 → 変化なし → Effect をスキップ',
    );
  });

  it('実行したときのログは、変わった値とクリーンアップを書く', () => {
    expect(run('[message, count]', ['changeCount']).log[0]).toBe(
      'レンダリング #2 → 依存配列 [message, count] を比較 → count が変化 → 前回のクリーンアップ → Effect を実行（2 回目）',
    );
  });

  it('message は最初の値と「！」付きを交互にし、戻ったときも変化として扱う', () => {
    const s = run('[message]', ['changeMessage', 'changeMessage']);
    expect(s.message).toBe('こんにちは');
    expect(s.effectRuns).toBe(3);
  });

  it('同じ値での更新は、レンダリングも Effect も増やさない', () => {
    const s = run('none', ['setSameMessage']);
    expect(s).toMatchObject({ renders: 1, effectRuns: 1 });
  });

  it('依存配列を変えると、最初の表示からやり直す', () => {
    const s = reduceEffect(
      run('[]', ['changeCount', 'changeCount']),
      { type: 'setDeps', deps: '[count]' },
      ctx,
    );
    expect(s).toMatchObject({ deps: '[count]', renders: 1, effectRuns: 1, count: 0 });
  });

  it('ログは 10 件まで', () => {
    expect(run('none', Array<EffectAction['type']>(15).fill('changeCount')).log).toHaveLength(10);
  });

  it('直前の操作の結果を、ふつうの文で 1 行にする', () => {
    expect(run('[message]', []).result).toBeNull();
    expect(run('[message]', ['changeCount']).result).toBe(
      'message が変わっていないため、Effect は実行されませんでした。',
    );
    expect(run('[message]', ['changeMessage']).result).toBe(
      'message が変わったので、Effect を実行しました。',
    );
    expect(run('[message, count]', ['changeMessage']).result).toBe(
      'message が変わったので、Effect を実行しました。',
    );
    expect(run('[]', ['changeCount']).result).toBe(
      '依存配列が [] なので、最初の表示のあとは Effect を実行しません。',
    );
    expect(run('none', ['changeCount']).result).toBe(
      '依存配列がないので、レンダリングのたびに Effect を実行しました。',
    );
    expect(run('[message]', ['setSameMessage']).result).toBe(
      '同じ値での更新なので、再レンダリングも Effect も省略されました。',
    );
    expect(run('[message]', ['changeCount', 'reset']).result).toBeNull();
  });
});
