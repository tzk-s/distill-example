import { describe, expect, it } from 'vitest';
import { assertAuthModeAllowed } from './auth-mode';

describe('assertAuthModeAllowed', () => {
  it('開発とテストでは local 方式を許可する', () => {
    expect(() =>
      assertAuthModeAllowed({ NODE_ENV: 'development', DISTILL_AUTH_MODE: 'local' }),
    ).not.toThrow();
    expect(() =>
      assertAuthModeAllowed({ NODE_ENV: 'test', DISTILL_AUTH_MODE: 'local' }),
    ).not.toThrow();
  });

  it('本番では local 方式を拒否する（認証なしで公開しないため）', () => {
    expect(() =>
      assertAuthModeAllowed({ NODE_ENV: 'production', DISTILL_AUTH_MODE: 'local' }),
    ).toThrow(/本番環境/);
  });
});
