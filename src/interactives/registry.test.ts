import { describe, expect, it } from 'vitest';
import { BlockSchema } from '@/content/schema/blocks';
import { checkInteractive, INTERACTIVES } from './registry';

describe('教材のレジストリ', () => {
  it.each(INTERACTIVES.map(d => [d.id, d] as const))('%s の例は検証を通る', (_, d) => {
    expect(checkInteractive(d.id, d.version, d.example.props).ok).toBe(true);
  });

  it('検証した後の値をもう一度検証しても同じ値になる（保存した値を表示の直前に確かめるため）', () => {
    for (const d of INTERACTIVES) {
      const first = checkInteractive(d.id, d.version, d.example.props);
      const second = first.ok ? checkInteractive(d.id, d.version, first.props) : first;
      expect(second.ok && second.props).toEqual(first.ok && first.props);
    }
  });

  it('未対応の教材・版・不正な props を、理由を分けて返す', () => {
    expect(checkInteractive('react-xxx', 1, {})).toMatchObject({ ok: false, reason: 'unknown' });
    expect(checkInteractive('use-state-counter', 2, {})).toMatchObject({
      ok: false,
      reason: 'version',
    });
    expect(checkInteractive('use-state-counter', 1, { step: 0 })).toMatchObject({
      ok: false,
      reason: 'props',
      path: ['step'],
    });
  });
});

describe('interactive ブロック', () => {
  const base = {
    type: 'interactive',
    component: 'react-effect-simulator',
    componentVersion: 1,
    title: 'useEffect の依存配列',
  };

  it('依存配列の書き方をそろえ、未知の項目を取り除き、省略した値に既定値を入れる', () => {
    const r = BlockSchema.safeParse({
      ...base,
      props: { dependencies: ['count', 'message'], script: '<script>' },
    });
    expect(r.success && r.data.type === 'interactive' && r.data.props).toEqual({
      initialMessage: 'こんにちは',
      initialCount: 0,
      dependencies: '[message, count]',
      allowDependencyChange: true,
    });
  });

  it.each([
    ['"none"', 'none', 'none'],
    ['[]', [], '[]'],
  ])('dependencies %s は %s になる', (_, input, expected) => {
    const r = BlockSchema.safeParse({ ...base, props: { dependencies: input } });
    expect(r.success && r.data.type === 'interactive' && r.data.props.dependencies).toBe(expected);
  });

  it('使えない依存配列は、場所と選べる値を示して弾く', () => {
    const r = BlockSchema.safeParse({ ...base, props: { dependencies: ['other'] } });
    expect(r.success).toBe(false);
    const issue = r.success ? undefined : r.error.issues[0];
    expect(issue?.path).toEqual(['props', 'dependencies']);
    expect(issue?.message).toMatch(/"none"/);
  });

  it('未対応の教材は component の場所で弾く', () => {
    const r = BlockSchema.safeParse({ ...base, component: 'react-xxx', props: {} });
    expect(r.success ? undefined : r.error.issues[0]?.path).toEqual(['component']);
  });

  it('initialMessage は 50 文字まで', () => {
    const r = BlockSchema.safeParse({ ...base, props: { initialMessage: 'あ'.repeat(51) } });
    expect(r.success).toBe(false);
  });
});
