import { describe, expect, it } from 'vitest';
import { isDemoDatabaseUrl, parseEnv } from './env-schema';

const validUrl = 'postgresql://user:secret@127.0.0.1:5432/distill_dev';

describe('parseEnv', () => {
  it('正しい値を受け付け、既定値を補う', () => {
    const env = parseEnv({ DATABASE_URL: validUrl });
    expect(env.DATABASE_URL).toBe(validUrl);
    expect(env.NODE_ENV).toBe('development');
    expect(env.DISTILL_AUTH_MODE).toBe('local');
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('postgres:// も受け付ける', () => {
    expect(() => parseEnv({ DATABASE_URL: 'postgres://u:p@localhost/db' })).not.toThrow();
  });

  it('DATABASE_URL がないと、変数名を示して失敗する', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it('PostgreSQL 以外の URL を拒否する', () => {
    expect(() => parseEnv({ DATABASE_URL: 'mysql://u:p@localhost/db' })).toThrow(/DATABASE_URL/);
  });

  it('エラーメッセージに接続文字列（パスワード）を含めない', () => {
    try {
      parseEnv({ DATABASE_URL: 'https://user:secret@example.com', DISTILL_AUTH_MODE: 'unknown' });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain('secret');
      expect(String(error)).toContain('DISTILL_AUTH_MODE');
    }
  });

  it('空文字の API キーは未設定ではなく不正として扱う', () => {
    expect(() => parseEnv({ DATABASE_URL: validUrl, OPENAI_API_KEY: '' })).toThrow(
      /OPENAI_API_KEY/,
    );
  });

  it('ソースコードの URL は任意で、github.com の https だけを受け付ける', () => {
    expect(parseEnv({ DATABASE_URL: validUrl }).DISTILL_SOURCE_URL).toBeUndefined();
    expect(
      parseEnv({
        DATABASE_URL: validUrl,
        DISTILL_SOURCE_URL: 'https://github.com/example/distill/',
      }).DISTILL_SOURCE_URL,
    ).toBe('https://github.com/example/distill');
    for (const bad of [
      'http://github.com/example/distill',
      'https://evil.example/distill',
      'https://github.com.evil.example/distill',
      'javascript:alert(1)',
    ]) {
      expect(() => parseEnv({ DATABASE_URL: validUrl, DISTILL_SOURCE_URL: bad })).toThrow(
        /DISTILL_SOURCE_URL/,
      );
    }
  });

  it('環境の名前は任意で、前後の空白を除き、空と長すぎる値を拒否する', () => {
    expect(parseEnv({ DATABASE_URL: validUrl }).DISTILL_ENV_LABEL).toBeUndefined();
    expect(
      parseEnv({ DATABASE_URL: validUrl, DISTILL_ENV_LABEL: ' テスト環境 ' }).DISTILL_ENV_LABEL,
    ).toBe('テスト環境');
    expect(() => parseEnv({ DATABASE_URL: validUrl, DISTILL_ENV_LABEL: '  ' })).toThrow(
      /DISTILL_ENV_LABEL/,
    );
    expect(() => parseEnv({ DATABASE_URL: validUrl, DISTILL_ENV_LABEL: 'x'.repeat(31) })).toThrow(
      /DISTILL_ENV_LABEL/,
    );
  });

  describe('github 方式', () => {
    const github = {
      DATABASE_URL: validUrl,
      DISTILL_AUTH_MODE: 'github',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'https://distill.example.test',
      GITHUB_CLIENT_ID: 'client-id',
      GITHUB_CLIENT_SECRET: 'client-secret',
      DISTILL_ALLOWED_GITHUB_ID: '12345',
    };

    it('必要な値がそろっていれば受け付ける', () => {
      expect(parseEnv(github).DISTILL_AUTH_MODE).toBe('github');
    });

    it('足りない値と、短すぎる秘密の値を、変数名だけ示して拒否する', () => {
      expect(() => parseEnv({ ...github, GITHUB_CLIENT_SECRET: undefined })).toThrow(
        /GITHUB_CLIENT_SECRET/,
      );
      expect(() => parseEnv({ ...github, BETTER_AUTH_SECRET: 'short' })).toThrow(
        /BETTER_AUTH_SECRET/,
      );
    });

    it('許可するアカウントは数字の ID だけ（ユーザー名は受け付けない）', () => {
      expect(() => parseEnv({ ...github, DISTILL_ALLOWED_GITHUB_ID: 'tzk-s' })).toThrow(
        /DISTILL_ALLOWED_GITHUB_ID/,
      );
    });
  });

  it('メールをターミナルに出す設定は、本番では使えない', () => {
    const base = { DATABASE_URL: 'postgresql://user:secret@localhost:5432/distill_dev' };
    expect(() => parseEnv({ ...base, DISTILL_MAIL_CONSOLE: '1' })).not.toThrow();
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', DISTILL_MAIL_CONSOLE: '1' })).toThrow(
      /DISTILL_MAIL_CONSOLE/,
    );
  });

  describe('demo 方式', () => {
    const demo = {
      DATABASE_URL: 'postgresql://user:secret@db.example.test:5432/distill_demo',
      DISTILL_AUTH_MODE: 'demo',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'https://demo.example.test',
    };

    it('必要な値がそろい、DB 名に demo を含めば受け付ける', () => {
      expect(parseEnv(demo).DISTILL_AUTH_MODE).toBe('demo');
    });

    it('個人用の DB（DB 名に demo を含まない）では起動しない', () => {
      expect(() =>
        parseEnv({ ...demo, DATABASE_URL: 'postgresql://user:secret@db.example.test/neondb' }),
      ).toThrow(/DATABASE_URL/);
      // ホスト名やユーザー名に demo があっても、DB 名でなければ通さない
      expect(() =>
        parseEnv({ ...demo, DATABASE_URL: 'postgresql://demo:secret@demo.example.test/neondb' }),
      ).toThrow(/DATABASE_URL/);
    });

    it('GitHub の許可の設定が残っていたら起動しない（個人用の設定のまま demo にしない）', () => {
      expect(() => parseEnv({ ...demo, DISTILL_ALLOWED_GITHUB_ID: '12345' })).toThrow(
        /DISTILL_ALLOWED_GITHUB_ID/,
      );
    });

    it('メール送信の設定は、2 つそろえる', () => {
      expect(() => parseEnv({ ...demo, RESEND_API_KEY: 're_test' })).toThrow(/RESEND_API_KEY/);
      expect(
        parseEnv({ ...demo, RESEND_API_KEY: 're_test', DISTILL_MAIL_FROM: 'demo@example.test' })
          .RESEND_API_KEY,
      ).toBe('re_test');
    });

    it('お問い合わせのボット対策（Turnstile）の設定は、2 つそろえる', () => {
      expect(() => parseEnv({ ...demo, TURNSTILE_SECRET_KEY: 'secret' })).toThrow(
        /TURNSTILE_SITE_KEY/,
      );
      expect(
        parseEnv({ ...demo, TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret' })
          .TURNSTILE_SITE_KEY,
      ).toBe('site');
    });
  });

  describe('isDemoDatabaseUrl', () => {
    it('DB 名に demo を含むかで判定する', () => {
      expect(isDemoDatabaseUrl('postgresql://u:p@h/distill_demo?sslmode=require')).toBe(true);
      expect(isDemoDatabaseUrl('postgresql://u:p@h/DemoDB')).toBe(true);
      expect(isDemoDatabaseUrl('postgresql://u:p@h/neondb')).toBe(false);
      expect(isDemoDatabaseUrl('not a url')).toBe(false);
    });
  });
});
