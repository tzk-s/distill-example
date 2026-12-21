import 'server-only';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { jwt } from 'better-auth/plugins/jwt';
import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { authDb } from './auth-db';
import type { Db } from './data/common';
import { isAllowedClientIdUrl, mcpResourceUrl, OAUTH_SCOPES } from './mcp-oauth';

// GitHub ログイン（Better Auth）の設定（docs/adr/0006-auth-better-auth-server-side-authorization.md）。
// 利用を許可するのは、GITHUB の変わらない数値のアカウント ID 1 つだけ。ユーザー名は変えられるので使わない。
// 許可の確認は 3 か所で重ねて行う：
//   1. user.validateUserInfo：GitHub から受け取ったプロフィールの id を確かめ、違えば利用者を作らない・ログインさせない
//   2. databaseHooks.session.create.before：許可したアカウントにつながっていない利用者には、セッションを作らない
//   3. requireUser()（src/server/auth.ts）：画面と Server Actions のたびに、セッションの利用者を確かめる
// 公開版の MCP（docs/adr/0009-remote-mcp-oauth.md）のため、Distill 自身が OAuth の認可サーバーを兼ねる（mcp・cimd・jwt）。
// 認可の画面に進めるのは、上の確認を通ってログインした本人だけなので、ほかの人にはトークンが出ない。

export const GITHUB_PROVIDER_ID = 'github';

export type GithubAuthEnv = {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  DISTILL_ALLOWED_GITHUB_ID: string;
};

/** GitHub のプロフィール（生のデータ）が、許可したアカウントのものか */
export function isAllowedGithubProfile(
  providerId: string | undefined,
  profile: Record<string, unknown> | undefined,
  allowedId: string,
): boolean {
  if (providerId !== GITHUB_PROVIDER_ID || profile === undefined) {
    return false;
  }
  const id = profile['id'];
  return (typeof id === 'number' || typeof id === 'string') && String(id) === allowedId;
}

/** 利用者が、許可した GitHub アカウントにつながっているか */
export async function hasAllowedGithubAccount(
  db: Db,
  userId: string,
  allowedId: string,
): Promise<boolean> {
  const account = await db.authAccount.findFirst({
    where: { userId, providerId: GITHUB_PROVIDER_ID, accountId: allowedId },
    select: { id: true },
  });
  return account !== null;
}

export function createAuth(db: Db, env: GithubAuthEnv) {
  const allowedId = env.DISTILL_ALLOWED_GITHUB_ID;
  return betterAuth({
    appName: 'Distill',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(authDb(db), { provider: 'postgresql' }),
    // 利用状況を外部に送らない（既定でも送らないが、明示する）
    telemetry: { enabled: false },
    // GitHub ログインだけを使う（メールとパスワードは使わない）
    emailAndPassword: { enabled: false },
    socialProviders: {
      github: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
      },
    },
    user: {
      validateUserInfo: ({ source }) => {
        if (
          source.method !== 'oauth' ||
          !isAllowedGithubProfile(source.oauth?.providerId, source.oauth?.profile, allowedId)
        ) {
          return { error: 'not_allowed', errorDescription: 'このアカウントは利用できません' };
        }
        return undefined;
      },
    },
    account: {
      modelName: 'authAccount',
      // GitHub のトークンは使わないが、保存される分は暗号化しておく
      encryptOAuthTokens: true,
      accountLinking: { enabled: false },
    },
    session: {
      modelName: 'authSession',
      // 7 日でログインが切れる。1 日ごとに延長する
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    verification: { modelName: 'authVerification' },
    databaseHooks: {
      session: {
        create: {
          before: async session => {
            const ok = await hasAllowedGithubAccount(db, session.userId, allowedId);
            return ok ? undefined : false;
          },
        },
      },
    },
    advanced: {
      // id の列は uuid 型。Better Auth の既定（ランダムな文字列）では入らないので、UUID を作って渡す
      database: { generateId: () => crypto.randomUUID() },
      // Cookie の名前の頭に付ける（ほかのアプリと区別する）
      cookiePrefix: 'distill',
    },
    // modelName は Prisma のモデル名（schema.prisma の AuthSession など）。user は既存の User をそのまま使う。
    // nextCookies は Server Actions からのログアウトで Cookie を消すため（最後に置く）
    plugins: [
      // アクセストークン（JWT、1 時間）に署名する鍵。秘密鍵は暗号化して DB に入る。
      // 画面のログイン（セッション）の応答に JWT を付ける機能は使わない
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        resource: mcpResourceUrl(env.BETTER_AUTH_URL),
        loginPage: '/login',
        consentPage: '/oauth/consent',
        scopes: [...OAUTH_SCOPES],
        accessTokenExpiresIn: 60 * 60,
        refreshTokenExpiresIn: 60 * 60 * 24 * 30,
        // 登録の窓口（DCR）は開けない。クライアントは CIMD（下）だけで受ける
        allowDynamicClientRegistration: false,
      }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: 'mcp-2026-07-28',
        // 外部の URL を取りに行くので、決まった AI（Claude・ChatGPT）だけにする
        isMetadataDocumentUrlAllowed: url => isAllowedClientIdUrl(url),
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
