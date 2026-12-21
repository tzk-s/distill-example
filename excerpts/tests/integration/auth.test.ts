// GitHub ログイン（Better Auth）の許可の確認（docs/implementation-plan.md §2.2 の 1）。
// GitHub には接続せず、Better Auth の設定（許可の判定・セッション作成時の確認）を、テスト用 DB で直接確かめる。
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { BetterAuthOptions } from 'better-auth';
import { createAuth, hasAllowedGithubAccount, isAllowedGithubProfile } from '@/server/auth-config';
import { createUser, db, resetDb } from './helpers';

const env = {
  BETTER_AUTH_SECRET: 'integration-test-only-secret-0123456789',
  BETTER_AUTH_URL: 'http://127.0.0.1:3000',
  GITHUB_CLIENT_ID: 'dummy',
  GITHUB_CLIENT_SECRET: 'dummy',
  DISTILL_ALLOWED_GITHUB_ID: '10001',
};
const auth = createAuth(db, env);

async function linkGithub(userId: string, accountId: string) {
  await db.authAccount.create({
    data: { id: randomUUID(), userId, providerId: 'github', accountId },
  });
}

/** Better Auth と同じ形の、署名付きのセッション Cookie を作る */
function sessionCookie(token: string): string {
  const signature = createHmac('sha256', env.BETTER_AUTH_SECRET).update(token).digest('base64');
  return `distill.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}

describe('GitHub ログインの許可', () => {
  beforeEach(resetDb);
  afterAll(async () => {
    await db.$disconnect();
  });

  it('許可するのは、指定した数値のアカウント ID の GitHub プロフィールだけ', () => {
    expect(isAllowedGithubProfile('github', { id: 10001, login: 'tzk' }, '10001')).toBe(true);
    expect(isAllowedGithubProfile('github', { id: '10001' }, '10001')).toBe(true);
    // ユーザー名が同じでも、ID が違えば許可しない
    expect(isAllowedGithubProfile('github', { id: 20002, login: '10001' }, '10001')).toBe(false);
    expect(isAllowedGithubProfile('google', { id: 10001 }, '10001')).toBe(false);
    expect(isAllowedGithubProfile('github', undefined, '10001')).toBe(false);
  });

  it('validateUserInfo は、許可していないアカウントの登録とログインを拒否する', async () => {
    // 型は設定から推論されて引数 1 つになるが、Better Auth は 2 つ目に処理中の情報を渡して呼ぶ
    const validate = auth.options.user.validateUserInfo as NonNullable<
      NonNullable<BetterAuthOptions['user']>['validateUserInfo']
    >;
    const call = (profile: Record<string, unknown>, action: 'create-user' | 'sign-in') =>
      validate(
        {
          user: { email: 'x@example.test' },
          source: { method: 'oauth', action, oauth: { providerId: 'github', profile } },
        },
        // GitHub ログインの処理の中から呼ばれる。この判定では使わない
        {} as never,
      );
    expect(await call({ id: 10001 }, 'create-user')).toBeUndefined();
    expect(await call({ id: 10001 }, 'sign-in')).toBeUndefined();
    expect(await call({ id: 20002 }, 'create-user')).toMatchObject({ error: 'not_allowed' });
    expect(await call({ id: 20002 }, 'sign-in')).toMatchObject({ error: 'not_allowed' });
  });

  it('許可したアカウントにつながっていない利用者には、セッションを作らない', async () => {
    const allowed = await createUser('allowed@example.test');
    const other = await createUser('other@example.test');
    await linkGithub(allowed.id, '10001');
    await linkGithub(other.id, '20002');
    expect(await hasAllowedGithubAccount(db, allowed.id, '10001')).toBe(true);
    expect(await hasAllowedGithubAccount(db, other.id, '10001')).toBe(false);

    const ctx = await auth.$context;
    const ok = await ctx.internalAdapter.createSession(allowed.id);
    expect(ok?.userId).toBe(allowed.id);
    // フックが false を返すと、セッションは作られない
    expect(await ctx.internalAdapter.createSession(other.id)).toBeNull();
    expect(await db.authSession.count({ where: { userId: other.id } })).toBe(0);
  });

  it('署名の正しいセッション Cookie だけを受け付ける', async () => {
    const user = await createUser('allowed@example.test');
    await linkGithub(user.id, '10001');
    const ctx = await auth.$context;
    const session = await ctx.internalAdapter.createSession(user.id);
    const token = session?.token ?? '';

    const ok = await auth.api.getSession({
      headers: new Headers({ cookie: sessionCookie(token) }),
    });
    expect(ok?.user.id).toBe(user.id);

    const forged = await auth.api.getSession({
      headers: new Headers({ cookie: `distill.session_token=${token}.invalid` }),
    });
    expect(forged).toBeNull();
    expect(await auth.api.getSession({ headers: new Headers() })).toBeNull();
  });

  it('メールとパスワードでの登録はできない', async () => {
    const res = await auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: env.BETTER_AUTH_URL },
        body: JSON.stringify({ email: 'a@example.test', password: 'password1234', name: 'a' }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await db.user.count()).toBe(0);
  });
});
