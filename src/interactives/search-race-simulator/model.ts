// search-race-simulator の模型（docs/content-schema.md §3.3）。画面から分けた純粋関数で、ユニットテストする。
// 実際の通信はしない。2 つの検索を決まった時刻に送り、決まった時間で応答が届くとして、画面にどの結果が出るかを計算する。
// - bug：届いた応答を、届いた順にそのまま表示する（後から届いた古い応答が、新しい結果を上書きする）
// - fixed：検索語が変わると前の Effect のクリーンアップが動き、前の検索の応答を「使わない」印を付ける（React の公式ドキュメントの ignore の形）

export type RaceMode = 'bug' | 'fixed';

export type RaceRequest = {
  /** 送った順の番号（1 から） */
  id: number;
  query: string;
  /** 送った時刻（ミリ秒） */
  sentAt: number;
  /** 応答が届くまでの時間（ミリ秒） */
  delay: number;
};

export type RaceEventKind = 'send' | 'cleanup' | 'shown' | 'overwritten' | 'ignored';

export type RaceEvent = {
  at: number;
  request: number;
  query: string;
  kind: RaceEventKind;
  text: string;
};

export type RaceResult = {
  mode: RaceMode;
  /** 検索欄に入っている語（利用者が最後に入力した語） */
  input: string;
  /** 画面に表示している結果の検索語 */
  shownQuery: string;
  /** 表示している結果が、検索欄の語と一致しているか */
  matches: boolean;
  /** 起きた順の出来事 */
  events: RaceEvent[];
  /** 結果を 1 文で */
  summary: string;
};

/** 先の検索は 0ms に送って 800ms かかり、後の検索は 200ms に送って 300ms で届く（先に送った方が後に届く） */
export function raceRequests(firstQuery: string, secondQuery: string): RaceRequest[] {
  return [
    { id: 1, query: firstQuery, sentAt: 0, delay: 800 },
    { id: 2, query: secondQuery, sentAt: 200, delay: 300 },
  ];
}

const q = (s: string) => `「${s}」`;

export function runRace(requests: readonly RaceRequest[], mode: RaceMode): RaceResult {
  const events: RaceEvent[] = [];
  const sorted = [...requests].sort((a, b) => a.sentAt - b.sentAt);
  // 修正版で「使わない」印が付いた検索
  const ignored = new Set<number>();

  for (const [i, r] of sorted.entries()) {
    const prev = sorted[i - 1];
    if (mode === 'fixed' && prev !== undefined) {
      ignored.add(prev.id);
      events.push({
        at: r.sentAt,
        request: prev.id,
        query: prev.query,
        kind: 'cleanup',
        text: `検索語が変わったので、#${prev.id} ${q(prev.query)} の応答は使わない印を付ける（クリーンアップ）`,
      });
    }
    events.push({
      at: r.sentAt,
      request: r.id,
      query: r.query,
      kind: 'send',
      text: `#${r.id} ${q(r.query)} で検索を送る`,
    });
  }

  const latest = sorted.at(-1);
  if (latest === undefined) {
    throw new Error('検索が 1 つもありません');
  }

  let shown: RaceRequest | undefined;
  const arrivals = [...sorted].sort((a, b) => a.sentAt + a.delay - (b.sentAt + b.delay));
  for (const r of arrivals) {
    const at = r.sentAt + r.delay;
    if (ignored.has(r.id)) {
      events.push({
        at,
        request: r.id,
        query: r.query,
        kind: 'ignored',
        text: `#${r.id} ${q(r.query)} の応答が届く → 古い検索なので無視する`,
      });
      continue;
    }
    const kind: RaceEventKind = shown !== undefined && r.id < shown.id ? 'overwritten' : 'shown';
    events.push({
      at,
      request: r.id,
      query: r.query,
      kind,
      text:
        kind === 'overwritten'
          ? `#${r.id} ${q(r.query)} の応答が遅れて届く → 新しい結果を上書きして表示`
          : `#${r.id} ${q(r.query)} の応答が届く → 表示`,
    });
    shown = r;
  }

  if (shown === undefined) {
    throw new Error('表示する応答がありません');
  }
  const matches = shown.id === latest.id;
  const summary = matches
    ? mode === 'fixed'
      ? `古い応答を無視し、最新の${q(latest.query)}の結果を表示しました。`
      : `最新の${q(latest.query)}の結果を表示しました。`
    : `古い結果で上書きされました。検索欄は${q(latest.query)}なのに、${q(shown.query)}の結果が表示されています。`;

  return { mode, input: latest.query, shownQuery: shown.query, matches, events, summary };
}
