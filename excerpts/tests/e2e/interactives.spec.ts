import { expect, test } from '@playwright/test';

// M3 の教材（docs/content-schema.md §3）：レジストリにある教材を取り込んで操作でき、
// 未対応の教材と不正な設定値は取り込みの時点で弾くことを確かめる。

test('教材を取り込んで操作でき、未対応の教材は取り込みで弾く', async ({ page }) => {
  const marker = `e2e-interactive-${Date.now()}`;
  await page.goto('/sources/new');
  await page.getByLabel('会話（必須）').fill(`Q: 教材の確認（${marker}）\nA: はい。`);
  await page.getByRole('button', { name: '原文を保存する' }).click();
  await expect(page).toHaveURL(/\/sources\/[0-9a-f-]{36}$/);

  const note = (blocks: unknown[]) => ({
    promptVersion: 'note-generation.v3',
    notes: [
      {
        title: `教材の確認 ${marker}`,
        summary: { conclusion: '教材を操作する', keyPoints: ['useState と useEffect'] },
        blocks,
      },
    ],
  });
  const counter = {
    type: 'interactive',
    component: 'use-state-counter',
    componentVersion: 1,
    title: 'カウンター',
    props: { initialCount: 0, step: 1 },
  };
  const effect = {
    type: 'interactive',
    component: 'react-effect-simulator',
    componentVersion: 1,
    title: '依存配列',
    props: { dependencies: ['message'] },
  };
  const jsonBox = page.getByLabel(/外部 AI の出力を、そのまま貼り付けてください/);

  // 未対応の教材と、使えない依存配列は、場所と理由を示して弾く
  await jsonBox.fill(
    JSON.stringify(
      note([
        { ...counter, component: 'react-xxx' },
        { ...effect, props: { dependencies: ['other'] } },
      ]),
    ),
  );
  await page.getByRole('button', { name: '内容を確認する' }).click();
  await expect(page.getByText(/未対応の教材です（react-xxx）/)).toBeVisible();
  await expect(page.getByText(/blocks\[1\]\.props\.dependencies/)).toBeVisible();

  await jsonBox.fill(JSON.stringify(note([counter, effect])));
  await page.getByRole('button', { name: '内容を確認する' }).click();
  await page.getByRole('button', { name: '選んだ候補を保存する' }).click();
  // 開発サーバーは、ノートの詳細を初めて開くときに図の部品（mermaid）も組み立てるので、CI では 5 秒を超えることがある
  await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/, { timeout: 30_000 });

  const sims = page.getByTestId('interactive');
  await expect(sims).toHaveCount(2);

  // useState：count + 1 を 2 回呼んでも 1 しか増えない。更新関数なら 2 増える
  const c = sims.nth(0);
  await c.getByRole('button', { name: 'setCount(count + 1) を 2 回' }).click();
  await expect(c.getByRole('definition').first()).toHaveText('1');
  await c.getByRole('button', { name: 'setCount(c => c + 1) を 2 回' }).click();
  await expect(c.getByRole('definition').first()).toHaveText('3');

  // useEffect：依存配列 [message] では、count の変更で Effect をスキップする
  const e = sims.nth(1);
  await e.getByRole('button', { name: 'count を 1 増やす' }).click();
  await expect(
    e.getByText('レンダリング #2 → 依存配列 [message] を比較 → 変化なし → Effect をスキップ'),
  ).toBeVisible();
  // 依存配列を [count] に変えると、最初からやり直し、count の変更で Effect を実行する
  await e.getByRole('radio', { name: '[count]' }).check();
  await e.getByRole('button', { name: 'count を 1 増やす' }).click();
  await expect(
    e.getByText(/count が変化 → 前回のクリーンアップ → Effect を実行（2 回目）/),
  ).toBeVisible();

  // 模型であることの注意書きを読める
  await e.getByText('この教材と実際の React の違い').click();
  await expect(e.getByText(/これは理解のための模型で/)).toBeVisible();
});
