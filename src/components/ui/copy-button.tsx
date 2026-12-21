'use client';

import { useState } from 'react';

// 文字列をクリップボードにコピーするボタン。コピーできない環境では、手で選べるように近くに本文を出しておく。
export function CopyButton({ text, label = 'コピー' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  return (
    <button
      type="button"
      className="btn btn-secondary px-3"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState('copied');
        } catch {
          setState('error');
        }
      }}
    >
      {state === 'copied'
        ? 'コピーしました'
        : state === 'error'
          ? 'コピーできません（手で選んでください）'
          : label}
    </button>
  );
}
