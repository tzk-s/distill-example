'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

// 小さなフォームの共通部品。Server Action の結果（保存した・エラー）をフォームのすぐ下に出す。
// action は (前の状態, FormData) => 次の状態 の形にする（src/app/taxonomy/actions.ts など）。

export type ActionState = { status: 'idle' | 'ok' | 'error'; message: string };

export const IDLE: ActionState = { status: 'idle', message: '' };

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  /** スクリーンリーダー向けのフォームの名前 */
  label?: string;
};

export function ActionForm({ action, children, className, label }: Props) {
  const [state, formAction] = useActionState(action, IDLE);
  return (
    <form action={formAction} className={className} aria-label={label}>
      {children}
      {state.status === 'error' ? (
        <p role="alert" className="mt-1 w-full text-sm text-danger">
          {state.message}
        </p>
      ) : state.status === 'ok' && state.message !== '' ? (
        <p role="status" className="mt-1 w-full text-sm text-muted">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

// 見た目は src/app/globals.css の .btn-*（押せるものの見た目のそろえ方）
const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
} as const;

/** 送信中は押せないボタン。押した後に「…しています」と出す */
export function SubmitButton({
  children,
  pendingLabel,
  variant = 'secondary',
  className = '',
  ...rest
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  variant?: keyof typeof VARIANTS;
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className'>) {
  const { pending } = useFormStatus();
  return (
    <button
      {...rest}
      type="submit"
      disabled={pending || rest.disabled === true}
      className={`btn shrink-0 ${VARIANTS[variant]} ${className}`}
    >
      {pending ? (pendingLabel ?? children) : children}
    </button>
  );
}
