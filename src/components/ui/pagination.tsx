import Link from 'next/link';

// ページ番号（ノート一覧・届いた会話）。今いるページは URL の ?page= に入れ、ほかの条件（検索語・絞り込み）は保つ。
// 番号が多いときは、先頭・末尾・今のページの前後だけを出し、間は「…」にする。

type Props = {
  /** 一覧の URL（例：/notes） */
  path: string;
  /** 今の条件（page 以外）。値が空のものは URL に入れない */
  params: Record<string, string | undefined>;
  page: number;
  pageCount: number;
};

function href(path: string, params: Props['params'], page: number): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      q.set(k, v);
    }
  }
  if (page > 1) {
    q.set('page', String(page));
  }
  const s = q.toString();
  return s === '' ? path : `${path}?${s}`;
}

/** 出す番号（null は「…」） */
export function pageNumbers(page: number, pageCount: number): (number | null)[] {
  const keep = new Set([1, pageCount, page - 1, page, page + 1]);
  const out: (number | null)[] = [];
  for (let i = 1; i <= pageCount; i += 1) {
    if (keep.has(i)) {
      out.push(i);
    } else if (out.at(-1) !== null) {
      out.push(null);
    }
  }
  return out;
}

export function Pagination({ path, params, page, pageCount }: Props) {
  if (pageCount <= 1) {
    return null;
  }
  return (
    <nav aria-label="ページ" className="mt-4 flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? (
        <Link href={href(path, params, page - 1)} className="btn btn-secondary px-3" rel="prev">
          前へ
        </Link>
      ) : null}
      {pageNumbers(page, pageCount).map((n, i) =>
        n === null ? (
          <span key={`gap${i}`} className="px-1 text-muted" aria-hidden="true">
            …
          </span>
        ) : (
          <Link
            key={n}
            href={href(path, params, n)}
            aria-current={n === page ? 'page' : undefined}
            aria-label={`${n} ページ目`}
            className="btn btn-secondary min-w-11 px-2 aria-[current=page]:font-semibold"
          >
            {n}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={href(path, params, page + 1)} className="btn btn-secondary px-3" rel="next">
          次へ
        </Link>
      ) : null}
    </nav>
  );
}
