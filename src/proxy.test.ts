import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy, checkAccess } from './proxy';
import { readGateConfig } from './server/access-gate';

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(path, 'https://distill.example'), { headers });

describe('proxy', () => {
  it('画面の応答に noindex と CSP を付ける', () => {
    const res = proxy(req('/notes'));
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self' 'nonce-");
  });

  it('API と静的ファイルにも noindex を付ける（CSP は付けない）', () => {
    for (const path of ['/api/auth/session', '/_next/static/chunks/a.js']) {
      const res = proxy(req(path));
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
      expect(res.headers.get('content-security-policy')).toBeNull();
    }
  });
});

describe('checkAccess', () => {
  const both = readGateConfig({
    DISTILL_ALLOWED_IPS: '203.0.113.0/24',
    DISTILL_BASIC_AUTH_USER: 'demo-user',
    DISTILL_BASIC_AUTH_PASSWORD: 'correct-horse-battery',
  });
  const auth = `Basic ${btoa('demo-user:correct-horse-battery')}`;

  it('設定がなければ通す', () => {
    expect(checkAccess(req('/'), readGateConfig({}))).toBeNull();
  });

  it('許可した IP から、正しい Basic 認証のときだけ通す', () => {
    expect(
      checkAccess(req('/', { 'x-forwarded-for': '203.0.113.9', authorization: auth }), both),
    ).toBeNull();
  });

  it('許可していない IP は 403。左側に許可した IP を書いても通さない', async () => {
    const res = checkAccess(
      req('/api/auth/session', {
        'x-forwarded-for': '203.0.113.9, 198.51.100.1',
        authorization: auth,
      }),
      both,
    );
    expect(res?.status).toBe(403);
    expect(await res?.text()).toContain('198.51.100.1');
    expect(res?.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
  });

  it('Basic 認証がないか誤っていれば 401 で、ブラウザに入力を求める', () => {
    for (const authorization of [undefined, `Basic ${btoa('demo-user:wrong-password-123')}`]) {
      const headers: Record<string, string> = { 'x-forwarded-for': '203.0.113.9' };
      if (authorization) {
        headers['authorization'] = authorization;
      }
      const res = checkAccess(req('/notes', headers), both);
      expect(res?.status).toBe(401);
      expect(res?.headers.get('www-authenticate')).toContain('Basic');
    }
  });

  it('設定が誤っていれば、すべて止める（500）', () => {
    const broken = readGateConfig({ DISTILL_BASIC_AUTH_USER: 'demo-user' });
    expect(checkAccess(req('/', { authorization: auth }), broken)?.status).toBe(500);
  });
});
