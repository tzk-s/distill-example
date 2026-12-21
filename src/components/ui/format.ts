// 画面に出す日付と名前の書き方。利用者は日本にいる前提で、日本時間で表示する。

const dateTime = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDateTime(d: Date): string {
  return dateTime.format(d);
}

/** DB の date 型（UTC の 0 時として読まれる）を YYYY-MM-DD で出す */
export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const PROVIDER_LABELS: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  codex: 'Codex',
  other: 'その他の AI',
  none: '指定なし',
};

/** MCP で AI が書き写した会話であることを示す表示（貼り付けた原文と区別する） */
export const MCP_TRANSCRIPT_LABEL = 'MCP で保存（AI が書き写した会話）';
export const IMPORT_FILE_LABEL = 'エクスポートから取り込み';
