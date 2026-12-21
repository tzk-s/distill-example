import { z } from 'zod';
import { intBetween, type InteractiveDefinition } from '../types';

export const USE_STATE_COUNTER_ID = 'use-state-counter';

export const UseStateCounterProps = z.object({
  initialCount: intBetween(-1000, 1000).default(0),
  step: intBetween(1, 100).default(1),
  labels: z
    .object({
      // 画面とコードに出す state の名前（例：count・likes）。英字で始まる 20 文字以内
      value: z
        .string()
        .trim()
        .regex(/^[A-Za-z][A-Za-z0-9]{0,19}$/, '英字で始まる 20 文字以内の英数字にしてください')
        .optional(),
    })
    .optional(),
});
export type UseStateCounterProps = z.output<typeof UseStateCounterProps>;

export const useStateCounter: InteractiveDefinition<UseStateCounterProps> = {
  id: USE_STATE_COUNTER_ID,
  version: 1,
  title: 'useState のカウンター',
  summaryForPrompt:
    'useState の更新が次のレンダリングで反映されること、1 つのイベント内の更新はまとめて 1 回のレンダリングになること（バッチ処理）、setCount(count + 1) を 2 回呼ぶのと setCount(c => c + 1) を 2 回呼ぶのとの違いを、ボタンで確かめる。',
  propsForPrompt:
    'initialCount（整数 -1000〜1000。省略時 0）、step（1 回に増やす数。整数 1〜100。省略時 1）、labels.value（state の名前。英字で始まる 20 文字以内。省略時 count）',
  propsSchema: UseStateCounterProps,
  example: {
    title: '更新関数を使うと、2 回とも反映される',
    props: { initialCount: 0, step: 1 },
  },
};
