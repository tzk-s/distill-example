import { describe, expect, it } from 'vitest';
import { normalizeBackupCode } from './backup-code';

describe('予備のコードの入力', () => {
  it('控えたとおり（ハイフンあり）なら、そのまま使う', () => {
    expect(normalizeBackupCode('abcde-FGH12')).toBe('abcde-FGH12');
  });

  it('ハイフンを抜いた 10 文字でも、真ん中にハイフンを戻す', () => {
    expect(normalizeBackupCode('abcdeFGH12')).toBe('abcde-FGH12');
  });

  it('前後や途中の空白は取り除く。大文字・小文字は変えない', () => {
    expect(normalizeBackupCode(' abcde FGH12 ')).toBe('abcde-FGH12');
    expect(normalizeBackupCode('ABCDE-fgh12')).toBe('ABCDE-fgh12');
  });

  it('形が違うものは、そのまま渡す（照合で失敗させる）', () => {
    expect(normalizeBackupCode('abc')).toBe('abc');
  });
});
