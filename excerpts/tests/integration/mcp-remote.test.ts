// 公開版の MCP（docs/adr/0009-remote-mcp-oauth.md）：OAuth の認可（ログイン → 同意 → トークン）と、/mcp の入口。
// 実際の AI（claude.ai・ChatGPT）の代わりに、テストの中で登録したクライアントで、同じ HTTP のやり取りを DB の上で確かめる。
// CIMD（client_id の URL の文書を取りに行く）は外部に通信するので、ここでは client_id の URL の許可の判定だけを確かめる。
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';
import { createAuth } from '@/server/auth-config';
import { disconnectAi, listConnectedAi } from '@/server/data/connected-ai';
import { createMcpHandler } from '@/server/mcp-http';
import { mcpResourceUrl } from '@/server/mcp-oauth';
import { createUser, db, resetDb } from './helpers';

const BASE = 'http://127.0.0.1:3000';
const env = {
  BETTER_AUTH_SECRET: 'integration-test-only-secret-0123456789',
  BETTER_AUTH_URL: BASE,
  GITHUB_CLIENT_ID: 'dummy',
  GITHUB_CLIENT_SECRET: 'dummy',
  DISTILL_ALLOWED_GITHUB_ID: '10001',
};
const auth = createAuth(db, env);
const mcp = createMcpHandler(auth, db, { ...env, DISTILL_APP_URL: BASE });
const RESOURCE = mcpResourceUrl(BASE);
const CLIENT_ID = 'https://claude.ai/oauth/test-client';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

function sessionCookie(token: string): string {
  const signature = createHmac('sha256', env.BETTER_AUTH_SECRET).update(token).digest('base64');
  return `distill.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}

/** 許可した GitHub アカウントでログインした本人（セッションの Cookie） */
async function signedInOwner(githubId = '10001') {
  const user = await createUser(`owner-${githubId}@example.test`);
  await db.authAccount.create({
    data: { id: randomUUID(), userId: user.id, providerId: 'github', accountId: githubId },
  });
  const token = randomBytes(24).toString('hex');
  await db.authSession.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  return { user, cookie: sessionCookie(token) };
}

/** CIMD で登録されたのと同じ形の、公開クライアント（秘密の値を持たない AI のアプリ） */
async function registerClient(clientId = CLIENT_ID) {
  await db.oauthClient.create({
    data: {
      id: randomUUID(),
      clientId,
      name: 'Claude',
      redirectUris: [REDIRECT],
      tokenEndpointAuthMethod: 'none',
      grantTypes: ['authorization_code', 'refresh_token'],
      responseTypes: ['code'],
      requirePKCE: true,
      scopes: ['offline_access', 'distill:save', 'distill:read'],
    },
  });
  // CIMD で作られたクライアントには、/mcp への宛先が自動で付く。ここでは同じものを足す
  await auth.$context;
  await db.oauthResource.upsert({
    where: { identifier: RESOURCE },
    create: { id: randomUUID(), identifier: RESOURCE, name: RESOURCE, policyVersion: 1 },
    update: {},
  });
  await db.oauthClientResource.create({
    data: { id: randomUUID(), clientId, resourceId: RESOURCE },
  });
}

async function call(path: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set('Origin', BASE);
  if (init.cookie !== undefined) {
    headers.set('Cookie', init.cookie);
  }
  return auth.handler(new Request(`${BASE}${path}`, { ...init, headers, redirect: 'manual' }));
}

function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

/** 認可 → 同意 → トークン。返すのはトークンの応答 */
async function authorize(cookie: string, scope: string) {
  const { verifier, challenge } = pkce();
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    scope,
    state: 'state-123',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: RESOURCE,
  });
  const res = await call(`/api/auth/oauth2/authorize?${params}`, { cookie });
  const consentUrl = new URL(res.headers.get('location') ?? '', BASE);
  return { res, consentUrl, verifier };
}

/** 認可 → 同意 → トークンまで進めて、トークンの応答を返す */
async function connect(cookie: string, scope = 'offline_access distill:save distill:read') {
  const { res, consentUrl, verifier } = await authorize(cookie, scope);
  expect(res.status).toBe(302);
  expect(consentUrl.pathname).toBe('/oauth/consent');
  const consent = await call('/api/auth/oauth2/consent', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accept: true, oauth_query: consentUrl.search.slice(1) }),
  });
  expect(consent.status).toBe(200);
  const back = new URL(((await consent.json()) as { url: string }).url);
  expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
  expect(back.searchParams.get('state')).toBe('state-123');
  // ChatGPT は、認可の応答に iss が付いているかで戻り先の決まりを変える
  expect(back.searchParams.get('iss')).toBe(`${BASE}/api/auth`);
  const token = await call('/api/auth/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: back.searchParams.get('code') ?? '',
      redirect_uri: REDIRECT,
      client_id: CLIENT_ID,
      code_verifier: verifier,
      resource: RESOURCE,
    }).toString(),
  });
  expect(token.status).toBe(200);
  return (await token.json()) as Record<string, string | number>;
}

let rpcId = 0;
async function rpc(accessToken: string | null, method: string, params: unknown = {}) {
  rpcId++;
  return mcp(
    new Request(RESOURCE, {
      method: 'POST',
      headers: {
        ...(accessToken !== null ? { Authorization: `Bearer ${accessToken}` } : {}),
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: rpcId, method, params }),
    }),
  );
}

async function toolNames(accessToken: string): Promise<string[]> {
  const res = await rpc(accessToken, 'tools/list');
  expect(res.status).toBe(200);
  const body = (await res.json()) as { result: { tools: { name: string }[] } };
  return body.result.tools.map(t => t.name).sort();
}

describe('公開版の MCP', () => {
  beforeEach(resetDb);
  afterAll(async () => {
    await db.$disconnect();
  });

  it('情報の入口：保護されたリソースと認可サーバーの情報を、ログインなしで返す', async () => {
    const prm = await call('/.well-known/oauth-protected-resource/mcp');
    expect(prm.status).toBe(200);
    expect(await prm.json()).toMatchObject({
      resource: RESOURCE,
      authorization_servers: [`${BASE}/api/auth`],
      scopes_supported: ['distill:save', 'distill:read'],
    });
    const as = await oauthProviderAuthServerMetadata(auth)(
      new Request(`${BASE}/.well-known/oauth-authorization-server/api/auth`),
    );
    expect(as.status).toBe(200);
    const meta = (await as.json()) as Record<string, unknown>;
    expect(meta).toMatchObject({
      issuer: `${BASE}/api/auth`,
      authorization_endpoint: `${BASE}/api/auth/oauth2/authorize`,
      token_endpoint: `${BASE}/api/auth/oauth2/token`,
      code_challenge_methods_supported: ['S256'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    });
    // Claude は、秘密の値を持たないクライアント（none）を受け付ける認可サーバーにだけ CIMD を使う
    expect(meta['token_endpoint_auth_methods_supported']).toContain('none');
    // 登録の窓口（DCR）は開けない
    expect(meta['registration_endpoint']).toBeUndefined();
  });

  it('トークンがなければ 401 と、OAuth の情報のありかを返す', async () => {
    const res = await rpc(null, 'tools/list');
    expect(res.status).toBe(401);
    const challenge = res.headers.get('www-authenticate') ?? '';
    expect(challenge).toContain(
      `resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`,
    );
    expect(challenge).toContain('scope="offline_access distill:save distill:read"');
    expect((await rpc('not-a-token', 'tools/list')).status).toBe(401);
  });

  it('ログインしていなければ、認可の前にログインの画面へ移る', async () => {
    await registerClient();
    const { res, consentUrl } = await authorize('', 'distill:save');
    expect(res.status).toBe(302);
    expect(consentUrl.pathname).toBe('/login');
    expect(consentUrl.searchParams.get('sig')).not.toBeNull();
  });

  it('許可すると、会話を保存でき、保存したものは「届いた会話」に入る', async () => {
    const { user, cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie);
    expect(token['token_type']).toBe('Bearer');
    expect(token['refresh_token']).toBeTruthy();
    const access = String(token['access_token']);
    expect(await toolNames(access)).toEqual([
      'get_note',
      'get_note_format',
      'save_conversation',
      'search_notes',
    ]);

    const save = await rpc(access, 'tools/call', {
      name: 'save_conversation',
      arguments: { transcript: '利用者：useMemo とは\nAI：計算の結果を覚えておくフックです。' },
    });
    expect(save.status).toBe(200);
    const saved = (await save.json()) as {
      result: { content: { text: string }[]; isError?: boolean };
    };
    expect(saved.result.isError).not.toBe(true);
    const sources = await db.source.findMany({ where: { userId: user.id } });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ kind: 'mcp_transcript', provider: 'claude' });

    // 設定の「つないだ AI」に出る
    const connected = await listConnectedAi(db, user.id);
    expect(connected).toHaveLength(1);
    expect(connected[0]).toMatchObject({ clientId: CLIENT_ID, name: 'Claude' });
    expect(connected[0]?.scopes.sort()).toEqual(['distill:read', 'distill:save', 'offline_access']);
  });

  it('許したスコープのツールだけを出す', async () => {
    const { cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie, 'distill:save');
    expect(token['refresh_token']).toBeUndefined();
    expect(await toolNames(String(token['access_token']))).toEqual([
      'get_note_format',
      'save_conversation',
    ]);
  });

  it('リフレッシュトークンで、新しいアクセストークンを受け取れる（古いリフレッシュトークンは替わる）', async () => {
    const { cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie);
    const refresh = await call('/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: String(token['refresh_token']),
        client_id: CLIENT_ID,
        resource: RESOURCE,
      }).toString(),
    });
    expect(refresh.status).toBe(200);
    const next = (await refresh.json()) as Record<string, string>;
    expect(next['refresh_token']).not.toBe(token['refresh_token']);
    expect(await toolNames(String(next['access_token']))).toHaveLength(4);
  });

  it('接続を解除すると、まだ期限の切れていないアクセストークンも、すぐに使えなくなる', async () => {
    const { user, cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie);
    const access = String(token['access_token']);
    expect((await rpc(access, 'tools/list')).status).toBe(200);

    expect(await disconnectAi(db, user.id, CLIENT_ID)).toBe(true);
    const res = await rpc(access, 'tools/list');
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('resource_metadata=');
    expect(await listConnectedAi(db, user.id)).toEqual([]);
    // リフレッシュトークンも使えない
    const refresh = await call('/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: String(token['refresh_token']),
        client_id: CLIENT_ID,
      }).toString(),
    });
    expect(refresh.status).toBeGreaterThanOrEqual(400);
    // 2 回目の解除は「もうない」
    expect(await disconnectAi(db, user.id, CLIENT_ID)).toBe(false);
  });

  it('ほかの利用者の接続は解除できない', async () => {
    const { user, cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie);
    const other = await createUser('other@example.test');
    expect(await disconnectAi(db, other.id, CLIENT_ID)).toBe(false);
    expect((await rpc(String(token['access_token']), 'tools/list')).status).toBe(200);
    expect(await listConnectedAi(db, user.id)).toHaveLength(1);
  });

  it('許可した GitHub アカウントから外れた利用者のトークンは使えない', async () => {
    const { user, cookie } = await signedInOwner();
    await registerClient();
    const token = await connect(cookie);
    await db.authAccount.updateMany({ where: { userId: user.id }, data: { accountId: '20002' } });
    expect((await rpc(String(token['access_token']), 'tools/list')).status).toBe(401);
  });

  it('ほかの宛先のトークンは使えない', async () => {
    const { cookie } = await signedInOwner();
    await registerClient();
    // resource を付けずに受け取ったトークン（/mcp あてではない）
    const { consentUrl, verifier } = await authorize(cookie, 'distill:save');
    const consent = await call('/api/auth/oauth2/consent', {
      method: 'POST',
      cookie,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept: true, oauth_query: consentUrl.search.slice(1) }),
    });
    const code = new URL(((await consent.json()) as { url: string }).url).searchParams.get('code');
    const token = await call('/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code ?? '',
        redirect_uri: REDIRECT,
        client_id: CLIENT_ID,
        code_verifier: verifier,
        resource: `${BASE}/api/auth`,
      }).toString(),
    });
    const body = (await token.json()) as Record<string, string>;
    if (token.status === 200) {
      expect((await rpc(body['access_token'] ?? '', 'tools/list')).status).toBe(401);
    } else {
      expect(token.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('許可しないと、AI にはエラーが返り、トークンは出ない', async () => {
    const { user, cookie } = await signedInOwner();
    await registerClient();
    const { consentUrl } = await authorize(cookie, 'distill:save');
    const consent = await call('/api/auth/oauth2/consent', {
      method: 'POST',
      cookie,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept: false, oauth_query: consentUrl.search.slice(1) }),
    });
    const back = new URL(((await consent.json()) as { url: string }).url);
    expect(back.searchParams.get('error')).toBe('access_denied');
    expect(back.searchParams.get('code')).toBeNull();
    expect(await listConnectedAi(db, user.id)).toEqual([]);
  });

  it('同意の画面の値を書き換えると、署名の確認で断る', async () => {
    const { cookie } = await signedInOwner();
    await registerClient();
    const { consentUrl } = await authorize(cookie, 'distill:save');
    consentUrl.searchParams.set('scope', 'distill:save distill:read');
    const consent = await call('/api/auth/oauth2/consent', {
      method: 'POST',
      cookie,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept: true, oauth_query: consentUrl.search.slice(1) }),
    });
    expect(consent.status).toBe(400);
  });
});
