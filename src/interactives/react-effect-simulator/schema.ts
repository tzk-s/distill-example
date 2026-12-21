import { z } from 'zod';
import { booleanJa, intBetween, type InteractiveDefinition } from '../types';

export const REACT_EFFECT_SIMULATOR_ID = 'react-effect-simulator';

/** 依存配列の 5 パターン。画面とログでは、この文字列で表す */
export const DEPENDENCY_KEYS = ['none', '[]', '[message]', '[count]', '[message, count]'] as const;
export type DependencyKey = (typeof DEPENDENCY_KEYS)[number];

const DEPENDENCY_HELP =
  '"none"（依存配列なし）、[]、["message"]、["count"]、["message","count"] のいずれかにしてください';

/**
 * JSON の "none" や ["message"] を、DependencyKey にそろえる。
 * 保存した値（"[message]" など）を表示の直前にもう一度検証するので、DependencyKey の文字列も受け付ける。
 */
const Dependencies = z
  .union([z.enum(DEPENDENCY_KEYS), z.array(z.enum(['message', 'count'])).max(2)], {
    error: `使えない値です（${DEPENDENCY_HELP}）`,
  })
  .superRefine((v, ctx) => {
    if (Array.isArray(v) && new Set(v).size !== v.length) {
      ctx.addIssue({ code: 'custom', message: `同じ値が重なっています（${DEPENDENCY_HELP}）` });
    }
  })
  .transform((v): DependencyKey => {
    if (typeof v === 'string') {
      return v;
    }
    const has = (k: 'message' | 'count') => v.includes(k);
    if (has('message') && has('count')) {
      return '[message, count]';
    }
    if (has('message')) {
      return '[message]';
    }
    if (has('count')) {
      return '[count]';
    }
    return '[]';
  });

export const ReactEffectSimulatorProps = z.object({
  initialMessage: z
    .string({ error: '文字列で書いてください' })
    .trim()
    .min(1, '空にできません')
    .max(50, '50 文字以内にしてください')
    .default('こんにちは'),
  initialCount: intBetween(-1000, 1000).default(0),
  dependencies: Dependencies.default('[message]'),
  // 依存配列を画面で切り替えて比べられるか
  allowDependencyChange: booleanJa().default(true),
});
export type ReactEffectSimulatorProps = z.output<typeof ReactEffectSimulatorProps>;

export const reactEffectSimulator: InteractiveDefinition<ReactEffectSimulatorProps> = {
  id: REACT_EFFECT_SIMULATOR_ID,
  version: 1,
  title: 'useEffect の依存配列のシミュレーター',
  summaryForPrompt:
    'message と count の 2 つの state を変えたときに、依存配列（なし・[]・[message]・[count]・[message, count]）によって Effect が実行されるか・スキップされるかを、レンダリングの回数・Effect の実行回数・実行ログで確かめる。',
  propsForPrompt:
    'initialMessage（50 文字以内。省略時「こんにちは」）、initialCount（整数 -1000〜1000。省略時 0）、dependencies（"none"・[]・["message"]・["count"]・["message","count"] のいずれか。"none" は依存配列なし。省略時 ["message"]）、allowDependencyChange（依存配列を画面で切り替えて比べられるか。省略時 true）',
  propsSchema: ReactEffectSimulatorProps,
  example: {
    title: 'useEffect の依存配列',
    description: 'message を変えたときだけ Effect が実行されることを確かめる',
    props: {
      initialMessage: 'こんにちは',
      initialCount: 0,
      dependencies: ['message'],
      allowDependencyChange: true,
    },
  },
};
