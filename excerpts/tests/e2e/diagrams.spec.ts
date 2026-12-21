import { expect, test } from '@playwright/test';

// M3 の図（docs/content-schema.md §2.2〜2.4）：steps と mermaid を取り込んで表示し、
// 壊れた図は説明と図のテキストで読めること、HTML のタグを含む図は取り込みで弾くことを確かめる。

test('図のブロックを取り込んで表示し、描けない図は文章で読める', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() === 'error') {
      errors.push(m.text());
    }
  });

  const marker = `e2e-diagram-${Date.now()}`;
  await page.goto('/sources/new');
  await page.getByLabel('会話（必須）').fill(`Q: 図の確認（${marker}）\nA: はい。`);
  await page.getByRole('button', { name: '原文を保存する' }).click();
  await expect(page).toHaveURL(/\/sources\/[0-9a-f-]{36}$/);

  const note = (blocks: unknown[]) => ({
    promptVersion: 'note-generation.v2',
    notes: [
      {
        title: `図の確認 ${marker}`,
        summary: { conclusion: '図を表示する', keyPoints: ['steps と mermaid'] },
        blocks,
      },
    ],
  });
  const steps = {
    type: 'steps',
    title: '描画の順序',
    steps: [
      { actor: 'React', label: 'レンダリング' },
      { actor: 'React', label: 'コミット' },
    ],
  };
  const flow = {
    type: 'mermaid',
    alt: 'A から B に進む',
    code: 'flowchart LR\n  A[開始] --> B[終了]',
  };
  const broken = { type: 'mermaid', alt: '壊れた図の説明', code: 'flowchart TD\n  A[開始 --> B((' };
  const html = {
    type: 'mermaid',
    alt: 'タグを含む図',
    code: 'flowchart LR\n  A["<img src=x onerror=alert(1)>"] --> B',
  };

  const jsonBox = page.getByLabel(/外部 AI の出力を、そのまま貼り付けてください/);

  // HTML のタグを含む図は、取り込みの検証で弾く
  await jsonBox.fill(JSON.stringify(note([steps, html])));
  await page.getByRole('button', { name: '内容を確認する' }).click();
  await expect(page.getByText(/HTML のタグは使えません/)).toBeVisible();

  await jsonBox.fill(JSON.stringify(note([steps, flow, broken])));
  await page.getByRole('button', { name: '内容を確認する' }).click();
  await page.getByRole('button', { name: '選んだ候補を保存する' }).click();
  // 開発サーバーは、ノートの詳細を初めて開くときに図の部品（mermaid）も組み立てるので、CI では 5 秒を超えることがある
  await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/, { timeout: 30_000 });

  // steps は番号付きのリストとして読める
  const list = page.getByRole('figure').filter({ hasText: '描画の順序' }).getByRole('listitem');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText('レンダリング');

  // mermaid は図（SVG）になり、図の説明が付く
  const diagrams = page.getByTestId('mermaid');
  await expect(diagrams.nth(0).getByRole('img', { name: 'A から B に進む' })).toBeVisible();
  await expect(diagrams.nth(0).locator('svg')).toBeVisible();

  // 壊れた図は、エラーと図の説明・図のテキストを出す
  await expect(diagrams.nth(1)).toContainText('図を表示できませんでした');
  await expect(diagrams.nth(1)).toContainText('壊れた図の説明');
  await expect(diagrams.nth(1)).toContainText('flowchart TD');

  expect(errors.filter(e => e.includes('Content Security Policy'))).toEqual([]);
});
