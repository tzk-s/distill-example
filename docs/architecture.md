# アーキテクチャ

## 1. 全体像

Distill は、Next.js（App Router）1 つで画面とサーバー処理を持つ構成です（[ADR 0001](adr/0001-nextjs-monolith.md)）。バックエンドを別のサービスに分けず、Server Components（読み取り）・Server Actions（更新）・Route Handlers（ファイルの応答・MCP・OAuth）を使い分けます。

```mermaid
flowchart TB
  subgraph Browser[ブラウザ]
    UI[画面<br/>Client Components は教材・フォームだけ]
  end
  subgraph App[Next.js アプリ（Cloud Run）]
    P[proxy.ts<br/>関門・公開パス・回数制限]
    RSC[Server Components・Server Actions]
    MCP[/mcp・OAuth の窓口/]
    C[content/<br/>Zod のスキーマ・取り込みの検証]
    I[interactives/<br/>教材のレジストリ]
    D[server/data/<br/>DB の読み書き。利用者の ID で絞る]
  end
  DB[(PostgreSQL)]
  UI --> P --> RSC
  AIs[AI のサービス] --> P --> MCP
  RSC --> C
  RSC --> D
  MCP --> D
  UI -.->|教材の名前と設定値| I
  D --> DB
```

- サーバーから AI の API は呼びません。利用者が自分の AI に整理用のプロンプトを貼り、返ってきた JSON を Distill が検証して取り込みます。API の費用がかからず、学習中の会話をそのまま使えます。
- 本番（本人だけ）とデモ（誰でも）は、別の Cloud Run と別の DB で動かし、同じコードを環境変数 `DISTILL_AUTH_MODE`（`local`・`github`・`demo`）で切り替えます。

## 2. 層の責務

| 層 | 置き場所 | 責務 | このリポジトリ |
|---|---|---|---|
| 関門 | `src/proxy.ts`・`src/server/access-gate.ts`・`src/server/public-paths.ts` | IP 制限・Basic 認証・`noindex`、関門の外に出すパスの固定と回数制限 | 公開 |
| 画面 | `src/app/` | 画面の組み立てと Server Actions。冒頭でログインを確かめる | 非公開 |
| 表示の部品 | `src/components/` | ノートのブロックの表示（Markdown・Mermaid・コード・手順）、小さな部品 | 一部を公開 |
| ノートの形 | `src/content/schema/`・`src/content/import/` | ノートの構造の Zod のスキーマ、外部 AI の JSON の検証と正規化 | 公開 |
| 教材 | `src/interactives/` | 教材のレジストリと、教材ごとの画面・状態の計算・props のスキーマ | 公開 |
| データ | `src/server/data/` | DB の読み書き。すべての関数が利用者の ID を受け取り、取得・更新を必ず `user_id` で絞り込む | 非公開（考え方は [security.md](security.md)） |
| 認証 | `src/server/auth.ts`・`auth-config.ts` | ログインの確認（`requireUser()`）、Better Auth の設定 | 抜粋 |
| MCP | `src/mcp/`・`src/server/mcp-*.ts` | MCP のツールと、公開版の OAuth の設定・入口 | スコープと OAuth の設定値を公開、入口は抜粋 |

## 3. 技術選定の理由（抜粋）

| 区分 | 採用 | 理由 |
|---|---|---|
| フレームワーク | Next.js 16（App Router） | Server Components と Server Actions で、API を別に作らずに型の通った読み書きができる |
| 検証 | Zod 4 | AI の出力・フォームの入力・環境変数を、同じ仕組みで検証する |
| Markdown | react-markdown＋remark-gfm＋rehype-sanitize | 生の HTML を描かない安全な既定 |
| コード表示 | Shiki | サーバー側で色分けし、入力は文字列としてエスケープされる |
| 図解 | Mermaid（クライアントで遅延読み込み） | AI が書きやすい文字の図。安全設定と事前の拒否を重ねて使う |
| DB | PostgreSQL 17＋Prisma 7 | ローカル・本番・デモで同じ DB。日本語の部分一致は `pg_trgm` で行う（[ADR 0005](adr/0005-postgresql-everywhere-neon.md)） |
| 認証 | Better Auth | GitHub ログイン・メールアドレスとパスワード・TOTP・ゲスト・OAuth 2.1 の認可サーバーを 1 つのライブラリで扱える（[ADR 0006](adr/0006-auth-better-auth-server-side-authorization.md)） |

採用しなかったもの：バックエンドの分離（利用者が 1 人で、Server Actions で足りる）、独自のブロックエディター（フォームでの編集で足りる）、状態管理のライブラリ（状態はサーバーが持ち、クライアントは教材とフォームだけ）。

## 4. Server Components と Client Components

- 既定は Server Components です。Client Components にするのは、教材・フォーム・コピーのボタン・Mermaid の描画など、ブラウザで動く必要があるものだけです。
- 教材の動きは、React を使わない純粋関数（`model.ts`）に分け、Client Components（`component.tsx`）はその結果を描くだけにしています。動きを単体テストで確かめられ、画面の作り直しにも強くなります。
- 教材の部品は、使われるときにだけ読み込みます（`src/interactives/host.tsx` の動的 import）。
