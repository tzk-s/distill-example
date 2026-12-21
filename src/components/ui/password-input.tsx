'use client';

import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from 'react';

// パスワードの入力欄。右端の目のボタンで、入れた文字を表示・伏せ字に切り替える（2026-12-02 のデモの確認）。
// - ボタンは type="button"（押してもフォームを送らない）。読み上げ向けの名前を「…を表示」「…を隠す」で切り替える
//   （名前で状態を伝えるので、aria-pressed は付けない）。同じ画面に 2 つあるときは label で区別する（例：確認用のパスワード）
// - フォームを送ったら伏せ字に戻す（画面に出したまま離れないように）
// - autoComplete（current-password・new-password）は呼ぶ側が渡す。ブラウザやパスワード管理アプリの保存・自動生成はそのまま使える

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'className'> & {
  id: string;
  /** ボタンの名前に使う、欄の呼び名（既定：パスワード） */
  toggleLabel?: string;
};

export function PasswordInput({ toggleLabel = 'パスワード', ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (form === null || form === undefined) {
      return;
    }
    const hide = () => setVisible(false);
    form.addEventListener('submit', hide);
    return () => form.removeEventListener('submit', hide);
  }, []);

  return (
    <div className="relative mt-1">
      <input
        {...props}
        ref={ref}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-11 w-full rounded-md border border-input-border bg-surface pr-12 pl-3 text-base sm:text-sm"
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-controls={props.id}
        aria-label={`${toggleLabel}を${visible ? '隠す' : '表示'}`}
        title={`${toggleLabel}を${visible ? '隠す' : '表示'}`}
        className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-muted hover:text-foreground"
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.7 17.7 0 0 1-2.4 3.4" />
      <path d="M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="m3 3 18 18" />
    </svg>
  );
}
