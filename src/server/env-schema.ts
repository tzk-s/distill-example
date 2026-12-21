// 環境変数の形の定義。検証の本体（env.ts）と分けているのは、server-only を読み込まずにユニットテストするため。
import { z } from 'zod';

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: 'postgresql:// で始まる接続文字列を指定してください',
});

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: postgresUrl,
    // 認証の方式（src/server/auth.ts）
    // - local：ログインなしで固定の利用者として動く。ローカル開発専用で、本番では起動を拒否する
    // - github：GitHub でログインし、DISTILL_ALLOWED_GITHUB_ID のアカウントだけを通す（個人利用環境）
    // - demo：ポートフォリオ用のデモ環境。ゲストと、メールアドレスとパスワード（2 段階認証つき）で
    //   誰でも使える。データは期限で消す。DB 名に demo を含む DB でしか起動しない（docs/adr/0010-demo-environment.md）
    DISTILL_AUTH_MODE: z.enum(['local', 'github', 'demo']).default('local'),
    // 画面の URL。ローカルの MCP サーバーが、保存したものを確かめる場所として AI に返す
    DISTILL_APP_URL: z
      .url({ protocol: /^https?$/ })
      .default('http://127.0.0.1:3000')
      .transform(u => u.replace(/\/+$/, '')),
    // 環境の名前（例：テスト環境）。設定すると、すべての画面の上に帯で出し、タブの題名の先頭にも付ける。
    // テスト用と個人用を取り違えないため。個人用（毎日使う本番）では設定しない（docs/deployment.md §13）
    DISTILL_ENV_LABEL: z.string().trim().min(1).max(30).optional(),
    // github 方式で使う値（Better Auth と GitHub の OAuth アプリ）。手順は docs/deployment.md
    BETTER_AUTH_SECRET: z.string().min(32).optional(),
    BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }).optional(),
    GITHUB_CLIENT_ID: z.string().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
    // 利用を許可する GitHub のアカウント ID（数字）。ユーザー名は変えられるので使わない
    DISTILL_ALLOWED_GITHUB_ID: z
      .string()
      .regex(/^[1-9][0-9]*$/)
      .optional(),
    // デモ環境のメール送信（Resend）。両方を設定したときだけ、確認メールとパスワードの再設定を使う
    RESEND_API_KEY: z.string().min(1).optional(),
    DISTILL_MAIL_FROM: z.string().min(3).optional(),
    // ローカル専用：メールを送らずに、サーバーのターミナルに出す（確認メールと再設定の流れを手元で試す）
    DISTILL_MAIL_CONSOLE: z.enum(['1']).optional(),
    // デモ環境の管理者のメールアドレス。お問い合わせが届いたときの通知の宛先にだけ使う。
    // 画面にも、利用者に送るメールの返信の先（Reply-To）にも出さない。未設定なら、通知は送らない（お問い合わせは DB に保存する）
    DISTILL_CONTACT_EMAIL: z.email().optional(),
    // デモの紹介ページ（/）と上のバーに「GitHub」として載せる、公開しているリポジトリの URL。未設定なら、リンクを出さない。
    // 表示名が GitHub なので、github.com の https の URL だけを受け付ける
    DISTILL_SOURCE_URL: z
      .url({ protocol: /^https$/, hostname: /^github\.com$/ })
      .transform(u => u.replace(/\/+$/, ''))
      .optional(),
    // デモ環境のお問い合わせフォームのボット対策（Cloudflare Turnstile）。2 つをそろえて設定する。
    // 本番（NODE_ENV=production）では、未設定ならフォームを出さない。手元の開発では、未設定なら確かめずに通す
    TURNSTILE_SITE_KEY: z.string().min(1).optional(),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    // デモ環境の期限切れデータの削除（POST /api/demo/cleanup）に使う合言葉。未設定なら、この入口は使えない
    DISTILL_DEMO_CLEANUP_TOKEN: z.string().min(32).optional(),
    // AI API のキーは任意。未設定なら API 生成機能を出さない（docs/ai-integration.md）
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    OPENAI_API_KEY: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    if ((env.RESEND_API_KEY === undefined) !== (env.DISTILL_MAIL_FROM === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'RESEND_API_KEY と DISTILL_MAIL_FROM は両方を設定します',
      });
    }
    if ((env.TURNSTILE_SITE_KEY === undefined) !== (env.TURNSTILE_SECRET_KEY === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TURNSTILE_SITE_KEY'],
        message: 'TURNSTILE_SITE_KEY と TURNSTILE_SECRET_KEY は両方を設定します',
      });
    }
    if (env.DISTILL_MAIL_CONSOLE !== undefined && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['DISTILL_MAIL_CONSOLE'],
        message: 'ローカル専用です。本番では RESEND_API_KEY と DISTILL_MAIL_FROM を使います',
      });
    }
    if (env.DISTILL_AUTH_MODE === 'demo') {
      for (const key of ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL'] as const) {
        if (env[key] === undefined) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'demo 方式では必須です' });
        }
      }
      // 個人用の本番の設定のまま demo にしてしまうのを防ぐ
      if (env.DISTILL_ALLOWED_GITHUB_ID !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['DISTILL_ALLOWED_GITHUB_ID'],
          message: 'demo 方式では設定しません',
        });
      }
      if (!isDemoDatabaseUrl(env.DATABASE_URL)) {
        ctx.addIssue({
          code: 'custom',
          path: ['DATABASE_URL'],
          message: 'demo 方式では、DB 名に demo を含む DB だけを使えます',
        });
      }
      return;
    }
    if (env.DISTILL_AUTH_MODE !== 'github') {
      return;
    }
    const required = [
      'BETTER_AUTH_SECRET',
      'BETTER_AUTH_URL',
      'GITHUB_CLIENT_ID',
      'GITHUB_CLIENT_SECRET',
      'DISTILL_ALLOWED_GITHUB_ID',
    ] as const;
    for (const key of required) {
      if (env[key] === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'github 方式では必須です' });
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/**
 * デモ環境用の DB か（DB 名に demo を含むか）。デモ環境は誰でも使えるので、
 * 個人用の DB（実際の学習データ）に誤ってつながないよう、名前で確かめる。
 */
export function isDemoDatabaseUrl(url: string): boolean {
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ''));
    return /demo/i.test(name);
  } catch {
    return false;
  }
}

/**
 * 環境変数を検証する。失敗したときは、どの変数が不正かだけを伝え、値そのものはエラーに含めない
 * （接続文字列のパスワードなどをログに出さないため）。
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const names = result.error.issues.map(issue => issue.path.join('.')).join(', ');
    throw new Error(`環境変数が不正です：${names}（.env.example を参照）`);
  }
  return result.data;
}
