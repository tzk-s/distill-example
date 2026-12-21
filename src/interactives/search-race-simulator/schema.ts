import { z } from 'zod';
import type { InteractiveDefinition } from '../types';

export const SEARCH_RACE_SIMULATOR_ID = 'search-race-simulator';

const Query = z
  .string({ error: '文字列で書いてください' })
  .trim()
  .min(1, '空にできません')
  .max(20, '20 文字以内にしてください');

export const SearchRaceSimulatorProps = z
  .object({
    firstQuery: Query.default('React'),
    secondQuery: Query.default('Next.js'),
  })
  .refine(v => v.firstQuery !== v.secondQuery, {
    message: 'firstQuery と secondQuery は別の語にしてください',
    path: ['secondQuery'],
  });
export type SearchRaceSimulatorProps = z.output<typeof SearchRaceSimulatorProps>;

export const searchRaceSimulator: InteractiveDefinition<SearchRaceSimulatorProps> = {
  id: SEARCH_RACE_SIMULATOR_ID,
  version: 1,
  title: '検索リクエストの競合（古い応答が新しい結果を上書きする）',
  summaryForPrompt:
    '入力に合わせて検索するとき、先に送った検索の応答が後から届いて、新しい検索の結果を上書きしてしまうバグ（競合状態）を再現する。「バグを再現する」と「修正版で試す」（useEffect のクリーンアップで古い応答を無視する）を、同じ通信の順番で比べる。通信は固定の見本で、実際には行わない。',
  propsForPrompt:
    'firstQuery（先に検索する語。20 文字以内。省略時「React」。この応答が遅れて届く）、secondQuery（後から検索する語。20 文字以内、firstQuery と別の語。省略時「Next.js」）',
  propsSchema: SearchRaceSimulatorProps,
  example: {
    title: '後から検索したのに、古い結果が出る',
    description: '先に送った検索の応答が遅れて届いたとき、画面にどちらの結果が出るかを確かめる',
    props: { firstQuery: 'React', secondQuery: 'Next.js' },
  },
};
