import { reactEffectSimulator } from './react-effect-simulator/schema';
import { searchRaceSimulator } from './search-race-simulator/schema';
import type { InteractiveDefinition } from './types';
import { useStateCounter } from './use-state-counter/schema';

// 教材のレジストリ（docs/content-schema.md §3.2、ADR 0004）。
// ここに登録した教材だけを取り込み・表示できる。外部 AI 用プロンプトの教材一覧も、ここから作る。
// 教材を追加する手順は docs/content-schema.md §3.6。

export const INTERACTIVES: readonly InteractiveDefinition<unknown>[] = [
  useStateCounter as InteractiveDefinition<unknown>,
  reactEffectSimulator as InteractiveDefinition<unknown>,
  searchRaceSimulator as InteractiveDefinition<unknown>,
];

export function findInteractive(id: string): InteractiveDefinition<unknown> | undefined {
  return INTERACTIVES.find(d => d.id === id);
}

export type InteractiveCheck =
  | { ok: true; definition: InteractiveDefinition<unknown>; props: unknown }
  | {
      ok: false;
      reason: 'unknown' | 'version' | 'props';
      message: string;
      path?: (string | number)[];
    };

/** 教材の種類・版・props を確かめる。取り込みの検証と、表示の直前の両方で使う */
export function checkInteractive(
  component: string,
  componentVersion: number,
  props: unknown,
): InteractiveCheck {
  const definition = findInteractive(component);
  if (definition === undefined) {
    return {
      ok: false,
      reason: 'unknown',
      message: `未対応の教材です（${component}）。${INTERACTIVES.map(d => d.id).join('・')} のいずれかにしてください`,
    };
  }
  if (componentVersion !== definition.version) {
    return {
      ok: false,
      reason: 'version',
      message: `教材 ${component} の版 ${componentVersion} には対応していません（今の版は ${definition.version}）`,
    };
  }
  const r = definition.propsSchema.safeParse(props ?? {});
  if (!r.success) {
    const issue = r.error.issues[0];
    return {
      ok: false,
      reason: 'props',
      message: issue?.message ?? '設定値が正しくありません',
      path: (issue?.path ?? []).map(p => (typeof p === 'symbol' ? String(p) : p)),
    };
  }
  return { ok: true, definition, props: r.data };
}
