// 本番の関門（Basic 認証・IP 制限、src/proxy.ts）の外に置く道（公開版の MCP、docs/adr/0009-remote-mcp-oauth.md §4）。
// AI のサービスのサーバー（claude.ai・ChatGPT）は関門を通れないので、ここに挙げた道だけを外す。
// どれも OAuth のトークンかクライアントの確認で守られ、ログインの Cookie では動かない。
// 認可の画面（/api/auth/oauth2/authorize）・同意の画面・GitHub ログインは、関門の内側のまま（開くのは本人のブラウザ）。
// 外した道には、IP ごとに 1 分あたりの回数の制限を付ける（同時に動くのは 1 台なので、アプリの中で数える）。

type PublicPath = { bucket: string; limitPerMinute: number; match: (path: string) => boolean };

const exact = (p: string) => (path: string) => path === p;
const under = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

const PUBLIC_PATHS: readonly PublicPath[] = [
  { bucket: 'mcp', limitPerMinute: 120, match: exact('/mcp') },
  {
    bucket: 'metadata',
    limitPerMinute: 60,
    match: path =>
      under('/.well-known/oauth-protected-resource')(path) ||
      under('/.well-known/oauth-authorization-server')(path),
  },
  {
    bucket: 'token',
    limitPerMinute: 30,
    match: path => path === '/api/auth/oauth2/token' || path === '/api/auth/oauth2/revoke',
  },
];

/** 関門の外に置く道なら、その回数の制限。そうでなければ null */
export function publicPathRule(path: string): { bucket: string; limitPerMinute: number } | null {
  const rule = PUBLIC_PATHS.find(p => p.match(path));
  return rule === undefined ? null : { bucket: rule.bucket, limitPerMinute: rule.limitPerMinute };
}

/** 一定の時間（既定は 1 分）ごとに数え直す、単純な回数の制限（アプリの中で数える） */
export function createRateLimiter(now: () => number = Date.now, windowMs = 60_000) {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    /** 使ってよければ true。超えたら false */
    hit(key: string, limitPerWindow: number): boolean {
      const t = now();
      const w = windows.get(key);
      if (w === undefined || t - w.start >= windowMs) {
        windows.set(key, { start: t, count: 1 });
        if (windows.size > 10_000) {
          // 古い窓を捨てる（覚える数に上限を付ける）
          for (const [k, v] of windows) {
            if (t - v.start >= windowMs) {
              windows.delete(k);
            }
          }
        }
        return true;
      }
      w.count++;
      return w.count <= limitPerWindow;
    },
  };
}
