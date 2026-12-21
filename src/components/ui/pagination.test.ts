import { describe, expect, it } from 'vitest';
import { pageNumbers } from './pagination';

describe('ページ番号', () => {
  it('少なければすべて出す', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
  });
  it('多ければ先頭・末尾・前後だけを出し、間は省く', () => {
    expect(pageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageNumbers(1, 10)).toEqual([1, 2, null, 10]);
    expect(pageNumbers(10, 10)).toEqual([1, null, 9, 10]);
  });
});
