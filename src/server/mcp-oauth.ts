// 公開版の MCP（docs/adr/0009-remote-mcp-oauth.md）で使う、OAuth の決まり。
// Better Auth の設定（src/server/auth-config.ts）・/mcp（src/app/mcp/route.ts）・関門（src/proxy.ts）から使う。

import { SCOPE_READ, SCOPE_SAVE } from '@/mcp/scopes';

export { SCOPE_READ, SCOPE_SAVE };

/** Distill が出すスコープ。offline_access はリフレッシュトークン（30 日、ログインし直さずに使い続ける）のため */
export const OAUTH_SCOPES = ['offline_access', SCOPE_SAVE, SCOPE_READ] as const;

/** 同意の画面に出す、スコープごとの説明 */
export const SCOPE_LABELS: Record<string, { title: string; detail: string }> = {
  [SCOPE_SAVE]: {
    title: '会話とノートの候補を「届いた会話」に保存する',
    detail: 'ノートの確定・編集・削除はできません。確定は、あなたが Distill の画面で行います。',
  },
  [SCOPE_READ]: {
    title: '自分のノートを探して読む',
    detail:
      '読んだノートの中身は、その AI のサービスに送られます。NDA（秘密保持契約）等により外部に出せない内容が入ったノートがあるときは、許可しないでください。',
  },
  offline_access: {
    title: 'ログインし直さずに使い続ける（30 日）',
    detail: '「設定」の「つないだ AI」で、いつでも解除できます。',
  },
};

/**
 * CIMD で受け付ける client_id の URL。サーバーが外部の URL を取りに行くので、決まった AI だけにする（SSRF への対策）。
 * - Claude（Web・Desktop・スマートフォン）と Claude Code：https://claude.ai/oauth/…
 * - ChatGPT：https://chatgpt.com/oauth/…
 */
const ALLOWED_CLIENT_ID_PREFIXES = ['https://claude.ai/oauth/', 'https://chatgpt.com/oauth/'];

export function isAllowedClientIdUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username !== '' || parsed.password !== '' || parsed.port !== '') {
    return false;
  }
  const normalized = `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  return ALLOWED_CLIENT_ID_PREFIXES.some(prefix => normalized.startsWith(prefix));
}

/** /mcp の URL（トークンの宛先）。BETTER_AUTH_URL の最後の / は付けない */
export function mcpResourceUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/mcp`;
}

/** 認証が要るときに返す WWW-Authenticate（RFC 9728）。AI はここから OAuth の情報を探す */
export function protectedResourceMetadataUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/.well-known/oauth-protected-resource/mcp`;
}

/** client_id の URL から、同意の画面と設定の画面に大きく出すホスト名を取る（名前は相手が自分で書けるため） */
export function clientHost(clientId: string): string {
  try {
    return new URL(clientId).host;
  } catch {
    return clientId;
  }
}
