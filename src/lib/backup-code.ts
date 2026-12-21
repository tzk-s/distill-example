// 2 段階認証の予備のコードの入力をそろえる。
// Better Auth（1.7.28）の予備のコードは「英数字 5 文字-英数字 5 文字」で、控えた文字列と完全に一致するかで照合する
// （大文字・小文字も区別する）。ハイフンを抜いて 10 文字だけ入れても通るように、ここで真ん中にハイフンを戻す。
// 空白は取り除く（控えたものを貼ったときに入りやすいため）。

export function normalizeBackupCode(input: string): string {
  const code = input.replace(/\s+/g, '');
  if (/^[A-Za-z0-9]{10}$/.test(code)) {
    return `${code.slice(0, 5)}-${code.slice(5)}`;
  }
  return code;
}
