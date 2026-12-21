import { describe, expect, it } from 'vitest';
import {
  clientIpFromForwardedFor,
  isBasicAuthValid,
  isIpAllowed,
  parseAllowedIps,
  readGateConfig,
} from './access-gate';

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`, 'utf8').toString('base64')}`;

describe('readGateConfig', () => {
  it('何も設定しなければ、制限しない', () => {
    expect(readGateConfig({})).toEqual({ allowedIps: null, basic: null, error: null });
  });

  it('Basic 認証は、ユーザー名と十分な長さのパスワードがそろったときだけ有効にする', () => {
    const ok = readGateConfig({
      DISTILL_BASIC_AUTH_USER: 'demo-user',
      DISTILL_BASIC_AUTH_PASSWORD: 'x'.repeat(16),
    });
    expect(ok.error).toBeNull();
    expect(ok.basic).toEqual({ user: 'demo-user', password: 'x'.repeat(16) });

    for (const env of [
      { DISTILL_BASIC_AUTH_USER: 'demo-user' },
      { DISTILL_BASIC_AUTH_PASSWORD: 'x'.repeat(16) },
      { DISTILL_BASIC_AUTH_USER: 'demo-user', DISTILL_BASIC_AUTH_PASSWORD: 'short' },
      { DISTILL_BASIC_AUTH_USER: 'a:b', DISTILL_BASIC_AUTH_PASSWORD: 'x'.repeat(16) },
    ]) {
      const config = readGateConfig(env);
      expect(config.basic).toBeNull();
      expect(config.error).toContain('DISTILL_BASIC_AUTH_USER');
    }
  });

  it('IP の書き方が誤っていれば、エラーにする（値はエラーに含めない）', () => {
    const config = readGateConfig({ DISTILL_ALLOWED_IPS: '203.0.113.5, not-an-ip' });
    expect(config.allowedIps).toBeNull();
    expect(config.error).toContain('DISTILL_ALLOWED_IPS');
    expect(config.error).not.toContain('203.0.113.5');
  });
});

describe('IP 制限', () => {
  it('1 つの IP・範囲・IPv6 を読める', () => {
    const list = parseAllowedIps('203.0.113.5, 198.51.100.0/24, 2001:db8::/32');
    if (list === null) {
      throw new Error('読めなかった');
    }
    expect(isIpAllowed(list, '203.0.113.5')).toBe(true);
    expect(isIpAllowed(list, '203.0.113.6')).toBe(false);
    expect(isIpAllowed(list, '198.51.100.200')).toBe(true);
    expect(isIpAllowed(list, '198.51.101.1')).toBe(false);
    expect(isIpAllowed(list, '2001:db8:1::1')).toBe(true);
    expect(isIpAllowed(list, '2001:db9::1')).toBe(false);
    expect(isIpAllowed(list, null)).toBe(false);
  });

  it('誤った書き方は読まない', () => {
    for (const raw of [
      '',
      ' , ',
      '203.0.113.5/33',
      '2001:db8::/129',
      '203.0.113.5/x',
      'example.com',
    ]) {
      expect(parseAllowedIps(raw)).toBeNull();
    }
  });

  it('X-Forwarded-For は、いちばん右（Cloud Run が足した値）を使い、利用者が書いた左側は使わない', () => {
    expect(clientIpFromForwardedFor('203.0.113.5')).toBe('203.0.113.5');
    expect(clientIpFromForwardedFor('198.51.100.1, 203.0.113.5')).toBe('203.0.113.5');
    expect(clientIpFromForwardedFor('198.51.100.1, garbage')).toBeNull();
    expect(clientIpFromForwardedFor(null)).toBeNull();
  });
});

describe('Basic 認証', () => {
  const expected = { user: 'demo-user', password: 'correct-horse-battery' };

  it('一致したときだけ通す', () => {
    expect(isBasicAuthValid(basic('demo-user', 'correct-horse-battery'), expected)).toBe(true);
    expect(isBasicAuthValid(basic('demo-user', 'correct-horse-batter'), expected)).toBe(false);
    expect(isBasicAuthValid(basic('DEMO-USER', 'correct-horse-battery'), expected)).toBe(false);
    expect(isBasicAuthValid(null, expected)).toBe(false);
    expect(isBasicAuthValid('Bearer abc', expected)).toBe(false);
    expect(isBasicAuthValid('Basic %%%', expected)).toBe(false);
    expect(isBasicAuthValid(`Basic ${btoa('no-colon')}`, expected)).toBe(false);
  });

  it('パスワードにコロンや日本語が入っていても比べられる', () => {
    const e = { user: 'demo-user', password: 'pass:word:日本語-0123' };
    expect(isBasicAuthValid(basic('demo-user', 'pass:word:日本語-0123'), e)).toBe(true);
  });
});
