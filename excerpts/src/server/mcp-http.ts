import 'server-only';
import { requireMcpAuth } from '@better-auth/mcp';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createDistillMcpServer } from '@/mcp/server';
import type { Auth, GithubAuthEnv } from './auth-config';
import { hasAllowedGithubAccount } from './auth-config';
import type { Db } from './data/common';
import { mcpResourceUrl, OAUTH_SCOPES, protectedResourceMetadataUrl } from './mcp-oauth';

// 公開版の MCP の入口（POST /mcp、docs/adr/0009-remote-mcp-oauth.md）。
// 1. Better Auth の requireMcpAuth で、アクセストークン（JWT）の署名・発行元・宛先（/mcp）・期限を確かめる。
//    トークンがないか正しくなければ、401 と WWW-Authenticate（OAuth の情報のありか）を返す
// 2. 同意がまだ残っていること（「接続を解除」で消える）と、許可した GitHub アカウントの本人であることを確かめる
// 3. リクエストごとに MCP サーバーを作り、許されたスコープのツールだけを出す（セッションを持たない）
// ログには、会話の本文・ノート・トークンを出さない。

type McpEnv = Pick<GithubAuthEnv, 'BETTER_AUTH_URL' | 'DISTILL_ALLOWED_GITHUB_ID'> & {
  DISTILL_APP_URL: string;
};

/** トークンは正しい形だが、もう使えない（同意を解除した・許可を外した）ときの 401 */
function revoked(baseUrl: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'この接続は解除されています。もう一度つないでください。' },
      id: null,
    }),
    {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${protectedResourceMetadataUrl(baseUrl)}"`,
      },
    },
  );
}

function scopesOf(claims: Record<string, unknown>): Set<string> {
  const scope = claims['scope'];
  return new Set(typeof scope === 'string' ? scope.split(' ').filter(s => s !== '') : []);
}

export function createMcpHandler(auth: Auth, db: Db, env: McpEnv) {
  const resource = mcpResourceUrl(env.BETTER_AUTH_URL);
  return requireMcpAuth(
    // 型の上では Better Auth の設定（verification の modelName）が合わないと出るが、使うのは baseURL と鍵だけ
    auth as unknown as Parameters<typeof requireMcpAuth>[0],
    async (request, claims) => {
      const userId = typeof claims.sub === 'string' ? claims.sub : '';
      const clientId = typeof claims['azp'] === 'string' ? claims['azp'] : '';
      if (userId === '' || clientId === '') {
        return revoked(env.BETTER_AUTH_URL);
      }
      const [consent, allowed] = await Promise.all([
        db.oauthConsent.findFirst({ where: { userId, clientId }, select: { id: true } }),
        hasAllowedGithubAccount(db, userId, env.DISTILL_ALLOWED_GITHUB_ID),
      ]);
      if (consent === null || !allowed) {
        return revoked(env.BETTER_AUTH_URL);
      }

      const server = createDistillMcpServer({
        db,
        userId,
        appUrl: env.DISTILL_APP_URL,
        remote: { scopes: scopesOf(claims), clientId },
      });
      const transport = new WebStandardStreamableHTTPServerTransport({
        // セッションを持たない（Cloud Run は止まったり入れ替わったりするため）。応答は JSON で返す
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      try {
        return await transport.handleRequest(request);
      } finally {
        await server.close();
      }
    },
    {
      resource,
      // 認証が要るときに、AI に求めてほしいスコープを伝える（MCP の仕様：401 の scope を優先して使う）
      challengeScopes: [...OAUTH_SCOPES],
    },
  );
}
