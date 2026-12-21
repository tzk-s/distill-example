import { BlockList, isIP } from 'node:net';

// 公開した画面の手前に置く、追加の門（src/proxy.ts から使う。docs/deployment.md §6.2）。
// - IP 制限：DISTILL_ALLOWED_IPS に書いた IP・範囲からだけ通す
// - Basic 認証：DISTILL_BASIC_AUTH_USER・DISTILL_BASIC_AUTH_PASSWORD を設定したときだけ求める
// どちらも GitHub ログインの代わりではなく、その手前に重ねるもの。設定しなければ何もしない。
// 設定が不正なときは、通さない（設定の誤りで門が開いたままにならないようにする）。

export const NOINDEX = 'noindex, nofollow, noarchive';

export type GateConfig = {
  allowedIps: BlockList | null;
  basic: { user: string; password: string } | null;
  /** 設定の誤り。あれば、すべてのリクエストを止める */
  error: string | null;
};

export const BASIC_PASSWORD_MIN_LENGTH = 16;

/** 環境変数から門の設定を読む。値そのものはエラーに含めない */
export function readGateConfig(env: Record<string, string | undefined>): GateConfig {
  const errors: string[] = [];

  let allowedIps: BlockList | null = null;
  const ipsRaw = env['DISTILL_ALLOWED_IPS']?.trim();
  if (ipsRaw) {
    const parsed = parseAllowedIps(ipsRaw);
    if (parsed === null) {
      errors.push('DISTILL_ALLOWED_IPS');
    } else {
      allowedIps = parsed;
    }
  }

  let basic: GateConfig['basic'] = null;
  const user = env['DISTILL_BASIC_AUTH_USER'] ?? '';
  const password = env['DISTILL_BASIC_AUTH_PASSWORD'] ?? '';
  if (user !== '' || password !== '') {
    if (user === '' || user.includes(':') || password.length < BASIC_PASSWORD_MIN_LENGTH) {
      errors.push('DISTILL_BASIC_AUTH_USER・DISTILL_BASIC_AUTH_PASSWORD');
    } else {
      basic = { user, password };
    }
  }

  return {
    allowedIps,
    basic,
    error: errors.length > 0 ? `アクセス制限の設定が不正です：${errors.join(', ')}` : null,
  };
}

/** 「203.0.113.5, 198.51.100.0/24, 2001:db8::/32」の形を読む。1 つでも読めなければ null */
export function parseAllowedIps(raw: string): BlockList | null {
  const list = new BlockList();
  const items = raw
    .split(',')
    .map(s => s.trim())
    .filter(s => s !== '');
  if (items.length === 0) {
    return null;
  }
  for (const item of items) {
    const [address = '', prefixRaw] = item.split('/');
    const version = isIP(address);
    if (version === 0) {
      return null;
    }
    const type = version === 4 ? 'ipv4' : 'ipv6';
    if (prefixRaw === undefined) {
      list.addAddress(address, type);
      continue;
    }
    if (!/^[0-9]{1,3}$/.test(prefixRaw)) {
      return null;
    }
    const prefix = Number(prefixRaw);
    if (prefix > (version === 4 ? 32 : 128)) {
      return null;
    }
    list.addSubnet(address, prefix, type);
  }
  return list;
}

/**
 * 利用者の IP を、X-Forwarded-For のいちばん右から取る。
 * Cloud Run（run.app の URL に直接つなぐ構成）は、受け取った値の右に、接続元の IP を足す。
 * 左側は利用者が自由に書けるので信用しない。公式ドキュメントには書かれていないため、本番で確かめた
 * （2026-12-21。許可していない回線から許可済みの IP を書いて送ると 403 になる。docs/deployment.md §6.2）。
 */
export function clientIpFromForwardedFor(header: string | null): string | null {
  if (header === null) {
    return null;
  }
  const last = header.split(',').at(-1)?.trim() ?? '';
  return isIP(last) === 0 ? null : last;
}

export function isIpAllowed(list: BlockList, ip: string | null): boolean {
  if (ip === null) {
    return false;
  }
  return list.check(ip, isIP(ip) === 4 ? 'ipv4' : 'ipv6');
}

/** Authorization ヘッダーの Basic 認証が、設定と一致するか（比べる時間を値によらず一定にする） */
export function isBasicAuthValid(
  header: string | null,
  expected: { user: string; password: string },
): boolean {
  if (header === null || !/^Basic /i.test(header)) {
    return false;
  }
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(atob(header.slice(6).trim()), c => c.charCodeAt(0)),
    );
  } catch {
    return false;
  }
  const sep = decoded.indexOf(':');
  if (sep < 0) {
    return false;
  }
  const userOk = constantTimeEqual(decoded.slice(0, sep), expected.user);
  const passwordOk = constantTimeEqual(decoded.slice(sep + 1), expected.password);
  return userOk && passwordOk;
}

function constantTimeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) {
    diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  }
  return diff === 0;
}
