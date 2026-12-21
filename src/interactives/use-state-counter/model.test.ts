import { describe, expect, it } from 'vitest';
import { initCounter, reduceCounter } from './model';

const ctx = { initial: 0, step: 1, name: 'count' };

describe('use-state-counter の模型', () => {
  it('setCount(count + 1) を 2 回呼んでも 1 しか増えず、レンダリングは 1 回', () => {
    const s = reduceCounter(initCounter(0), { type: 'plusValueTwice' }, ctx);
    expect(s.value).toBe(1);
    expect(s.renders).toBe(2);
    expect(s.log[0]).toContain('2 回とも 0 + 1 = 1');
  });

  it('setCount(c => c + 1) を 2 回呼ぶと 2 増え、レンダリングは 1 回', () => {
    const s = reduceCounter(initCounter(0), { type: 'plusUpdaterTwice' }, ctx);
    expect(s.value).toBe(2);
    expect(s.renders).toBe(2);
  });

  it('step の数だけ増える', () => {
    const s = reduceCounter(initCounter(10), { type: 'plusUpdaterTwice' }, { ...ctx, step: 5 });
    expect(s.value).toBe(20);
  });

  it('同じ値での更新は、レンダリングを増やさない', () => {
    const s = reduceCounter(initCounter(3), { type: 'setSame' }, ctx);
    expect(s).toMatchObject({ value: 3, renders: 1 });
  });

  it('リセットで最初の状態に戻る。ログは 8 件まで', () => {
    let s = initCounter(0);
    for (let i = 0; i < 20; i++) {
      s = reduceCounter(s, { type: 'plusValueTwice' }, ctx);
    }
    expect(s.log).toHaveLength(8);
    expect(reduceCounter(s, { type: 'reset' }, { ...ctx, initial: 7 })).toEqual(initCounter(7));
  });
});
