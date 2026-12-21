import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { hasAllowedGithubAccount } from './auth-config';
import { assertAuthModeAllowed } from './auth-mode';
import { getDemoAuth, getGithubAuth } from './better-auth';
import { getDb } from './db';
import { getEnv } from './env';
import { ensureLocalUser } from './local-user';

export type CurrentUser = { id: string; email: string };

/**
 * ログインと利用許可を確認し、現在の利用者を返す（docs/security.md §2.1 の 1）。
 * ログインしていない・許可していないアカウントなら、ログイン画面へ移る（この関数からは戻らない）。
 * 所有権の確認（個々の取得・更新・削除をこの id で絞る）は、各データ取得・更新の処理で別に行う。
 *
 * - local 方式：ローカル開発用の固定ユーザー（本番では起動を拒否する）
 * - github 方式：Better Auth のセッションを確かめ、許可した GitHub アカウントにつながっているかも毎回確かめる
 * - demo 方式：Better Auth のセッションを確かめる（ゲストか登録した利用者。docs/adr/0010-demo-environment.md）
 *
 * React の cache() で、1 リクエスト内の重複呼び出しをまとめる（リクエストをまたいでは共有しない）。
 */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const env = getEnv();
  assertAuthModeAllowed(env);

  // demo 方式：ゲストか登録した利用者。誰でも使えるが、データは本人の分だけ（所有権の確認は各処理で行う）
  const demo = getDemoAuth();
  if (demo !== null) {
    const session = await demo.api.getSession({ headers: await headers() });
    if (session === null) {
      redirect('/login');
    }
    return { id: session.user.id, email: session.user.email };
  }

  const auth = getGithubAuth();
  if (auth === null) {
    return ensureLocalUser(getDb());
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (session === null) {
    redirect('/login');
  }
  const allowedId = env.DISTILL_ALLOWED_GITHUB_ID ?? '';
  if (!(await hasAllowedGithubAccount(getDb(), session.user.id, allowedId))) {
    redirect('/login?error=not_allowed');
  }
  return { id: session.user.id, email: session.user.email };
});

export type SignedIn = { label: string; guest: boolean };

/** 画面の上部に出す、ログイン中の人（github・demo 方式でだけ意味がある）。確認だけで、移動はしない */
export async function getSignedIn(): Promise<SignedIn | null> {
  const demo = getDemoAuth();
  if (demo !== null) {
    const session = await demo.api.getSession({ headers: await headers() });
    if (session === null) {
      return null;
    }
    const guest = session.user.isAnonymous === true;
    return { label: guest ? 'ゲスト' : session.user.email, guest };
  }
  const auth = getGithubAuth();
  if (auth === null) {
    return null;
  }
  const session = await auth.api.getSession({ headers: await headers() });
  return session === null ? null : { label: session.user.name || session.user.email, guest: false };
}
