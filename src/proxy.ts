import { type NextRequest, NextResponse } from 'next/server';
import {
  clientIpFromForwardedFor,
  type GateConfig,
  isBasicAuthValid,
  isIpAllowed,
  NOINDEX,
  readGateConfig,
} from './server/access-gate';
import { createRateLimiter, publicPathRule } from './server/public-paths';

// すべてのリクエストの手前で動く処理（Next.js の Proxy）。
// 1. アクセス制限（任意）：IP 制限と Basic 認証。設定したときだけ（src/server/access-gate.ts、docs/deployment.md §6.2）
//    公開版の MCP の道（/mcp など、src/server/public-paths.ts）だけは関門の外に置き、代わりに回数を制限する
// 2. 検索エンジンに載せない：すべての応答に X-Robots-Tag を付ける（個人利用でもポートフォリオでも常に付ける）
// 3. Content Security Policy（docs/security.md §2.4）：画面の応答に、リクエストごとの nonce を付ける

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

export function buildCsp(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // 開発時は React のデバッグ情報のために eval が必要（本番では使わない）
    // Cloudflare Turnstile（デモ環境のお問い合わせのボット対策）は、アプリのスクリプトから読み込む（strict-dynamic で許される）。
    // ホストの指定は、strict-dynamic に対応しない古いブラウザ向け
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${TURNSTILE_ORIGIN}${isDev ? " 'unsafe-eval'" : ''}`,
    // コードの色付け（Shiki）と React の style 属性を使うため、style は属性の指定を許す
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    // Turnstile の確認の欄は、Cloudflare の iframe で出る
    `frame-src ${TURNSTILE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    // GitHub のログインは、自分のサイトの /api/auth からリダイレクトする
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

let gateConfig: GateConfig | null = null;
function getGateConfig(): GateConfig {
  gateConfig ??= readGateConfig(process.env);
  return gateConfig;
}

function plain(status: number, body: string, headers: Record<string, string> = {}): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': NOINDEX,
      ...headers,
    },
  });
}

/** アクセス制限で止めるときの応答。通すときは null */
export function checkAccess(request: NextRequest, config: GateConfig): NextResponse | null {
  if (config.error !== null) {
    console.error(config.error);
    return plain(500, 'サーバーの設定に誤りがあります。');
  }
  if (config.allowedIps !== null) {
    const ip = clientIpFromForwardedFor(request.headers.get('x-forwarded-for'));
    if (!isIpAllowed(config.allowedIps, ip)) {
      // 自分の IP を確かめて DISTILL_ALLOWED_IPS に足せるように、判定に使った IP を返す
      return plain(403, `この IP アドレスからは使えません（${ip ?? '不明'}）。`);
    }
  }
  if (
    config.basic !== null &&
    !isBasicAuthValid(request.headers.get('authorization'), config.basic)
  ) {
    return plain(401, '認証が必要です。', {
      'WWW-Authenticate': 'Basic realm="Distill", charset="UTF-8"',
    });
  }
  return null;
}

function isPageRequest(request: NextRequest): boolean {
  const path = request.nextUrl.pathname;
  if (path.startsWith('/api/') || path.startsWith('/_next/') || path === '/favicon.ico') {
    return false;
  }
  // 先読みのリクエストには CSP を付けない（Next.js の推奨）
  return (
    request.headers.get('next-router-prefetch') === null &&
    request.headers.get('purpose') !== 'prefetch'
  );
}

const limiter = createRateLimiter();

/** 関門の外に置く道の、回数の制限。超えたら 429 */
export function checkPublicPath(
  request: NextRequest,
  rule: { bucket: string; limitPerMinute: number },
  rateLimiter = limiter,
): NextResponse | null {
  const ip = clientIpFromForwardedFor(request.headers.get('x-forwarded-for')) ?? 'unknown';
  if (!rateLimiter.hit(`${rule.bucket}:${ip}`, rule.limitPerMinute)) {
    return plain(429, '回数が多すぎます。しばらく待ってから、もう一度試してください。', {
      'Retry-After': '60',
    });
  }
  return null;
}

export function proxy(request: NextRequest) {
  const rule = publicPathRule(request.nextUrl.pathname);
  const denied =
    rule !== null ? checkPublicPath(request, rule) : checkAccess(request, getGateConfig());
  if (denied !== null) {
    return denied;
  }

  if (!isPageRequest(request)) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', NOINDEX);
    return response;
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Robots-Tag', NOINDEX);
  return response;
}

export const config = {
  // 静的なファイルや API も含めて、すべてのリクエストを通す（アクセス制限と noindex をもれなく付けるため）
  matcher: ['/:path*'],
};
