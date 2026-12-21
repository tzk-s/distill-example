import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { checkPublicPath } from '../proxy';
import { createRateLimiter, publicPathRule } from './public-paths';

const req = (path: string, ip = '203.0.113.9') =>
  new NextRequest(new URL(path, 'https://distill.example'), {
    headers: { 'x-forwarded-for': ip },
  });

describe('関門の外に置く道（公開版の MCP）', () => {
  it('決まった道だけを外す', () => {
    for (const path of [
      '/mcp',
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/mcp',
      '/.well-known/oauth-authorization-server/api/auth',
      '/api/auth/oauth2/token',
      '/api/auth/oauth2/revoke',
    ]) {
      expect(publicPathRule(path), path).not.toBeNull();
    }
    // 認可・同意・ログイン・画面は関門の内側のまま
    for (const path of [
      '/',
      '/mcp/x',
      '/mcpx',
      '/api/auth/oauth2/authorize',
      '/api/auth/oauth2/consent',
      '/api/auth/sign-in/social',
      '/oauth/consent',
      '/.well-known/oauth-protected-resourcex',
      '/settings',
    ]) {
      expect(publicPathRule(path), path).toBeNull();
    }
  });

  it('IP ごとに、1 分あたりの回数を超えたら 429 にする', () => {
    let t = 0;
    const limiter = createRateLimiter(() => t);
    const rule = { bucket: 'token', limitPerMinute: 2 };
    expect(checkPublicPath(req('/api/auth/oauth2/token'), rule, limiter)).toBeNull();
    expect(checkPublicPath(req('/api/auth/oauth2/token'), rule, limiter)).toBeNull();
    const over = checkPublicPath(req('/api/auth/oauth2/token'), rule, limiter);
    expect(over?.status).toBe(429);
    expect(over?.headers.get('retry-after')).toBe('60');
    // ほかの IP は別に数える
    expect(
      checkPublicPath(req('/api/auth/oauth2/token', '198.51.100.1'), rule, limiter),
    ).toBeNull();
    // 1 分たてば数え直す
    t = 60_000;
    expect(checkPublicPath(req('/api/auth/oauth2/token'), rule, limiter)).toBeNull();
  });
});
