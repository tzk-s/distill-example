// 認証方式の判定。server-only を読み込まずにテストできるよう auth.ts から分けている。
import type { Env } from './env-schema';

/**
 * local 方式（ログインなしで固定の利用者として動く）は、ローカル開発とテストでしか使えない。
 * 本番で誤って local のまま起動すると誰でもデータを読めてしまうため、ここで必ず止める。
 */
export function assertAuthModeAllowed(env: Pick<Env, 'NODE_ENV' | 'DISTILL_AUTH_MODE'>): void {
  if (env.DISTILL_AUTH_MODE === 'local' && env.NODE_ENV === 'production') {
    throw new Error('本番環境では DISTILL_AUTH_MODE=local を使えません。認証を設定してください。');
  }
}

export const LOCAL_USER_EMAIL = 'local@distill.invalid';
