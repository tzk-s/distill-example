import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

// AI が書いた Markdown の表示（docs/security.md §2.3「XSS（Markdown）」）。
// - 生の HTML は描画しない（rehype-raw を使わない。HTML は文字として出る）。そのうえで rehype-sanitize を通す
// - リンクは http・https とページ内（#）だけ。新しいタブで開き、遷移先に元のページを知らせない
// - 画像は読み込まない（外部への通信を起こさないため）。代わりにリンクとして出す

const SAFE_PROTOCOL = /^(https?:)/i;

export function safeUrl(url: string): string {
  if (url.startsWith('#')) {
    return url;
  }
  try {
    const u = new URL(url);
    return SAFE_PROTOCOL.test(u.protocol) ? u.toString() : '';
  } catch {
    return '';
  }
}

const components: Components = {
  a({ href, children }) {
    if (href === undefined || href === '') {
      return <span>{children}</span>;
    }
    if (href.startsWith('#')) {
      return <a href={href}>{children}</a>;
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  img({ src, alt }) {
    const href = typeof src === 'string' ? safeUrl(src) : '';
    const label = `画像：${alt ?? '（説明なし）'}`;
    return href === '' ? (
      <span>{label}</span>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    );
  },
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-note">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        urlTransform={safeUrl}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
