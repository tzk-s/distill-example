# Distill（コードサンプル）

[![ci](https://github.com/tzk-s/distill-example/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tzk-s/distill-example/actions/workflows/ci.yml)

> **このリポジトリは、技術評価のためのコードサンプルです。アプリ全体を起動するものではありません。**
> 本体（非公開）から、設計と実装を見ていただくためのコードを選んで写しています。画面と操作は公開デモで、コードは `npm ci && npm run check`（lint・型チェック・単体テスト。Docker も環境変数も不要）で確かめられます。公開している範囲は [docs/public-scope.md](docs/public-scope.md) にあります。

AI との学習会話を、図解や操作できる教材付きの学習ノートに変えて蓄える Web アプリです。

**デモ**：https://distill.dev-works-lab.com 　**設計資料**：[docs/](docs/README.md)・[ADR](docs/adr/README.md)

デモでは、紹介ページの「登録せずに試す」でゲストとして入り、見本の会話からノートの候補を確かめて保存するところまで試せます。

![ホーム：未整理の会話・今日の復習・まだ分からないこと・最近のノート](docs/images/home.png)

| 操作できる教材（useState の更新） | 図解（Mermaid）と比較の表 |
|---|---|
| ![ノートの中の操作できる教材](docs/images/note-interactive.png) | ![ノートの中の図解と表](docs/images/note-diagram.png) |

画面はデモ環境の見本データです。

## 1. 作った理由

ChatGPT や Claude に質問して分かったことが、会話の履歴に埋もれて読み返せませんでした。要約を残すだけでは、「最初どう誤解していて、何をきっかけに分かったか」が残りません。

Distill は、会話を取り込み、外部の AI に整理させた JSON を検証してノートにします。そのうえで、理解の変化・復習・実際に使った記録までを 1 つのノートにまとめます。自分で毎日使うために作り、本番（Google Cloud Run）で使っています。

## 2. 主な機能（2026-12 時点）

- **会話を取り込む**：貼り付け、ChatGPT・Claude のデータのエクスポート（ZIP）、MCP（Claude・ChatGPT・Codex の会話の中から保存。公開版は OAuth 2.1 で本人が許可）
- **整理してノートにする**：外部 AI 用の整理プロンプトのコピー、AI が返した JSON の検証（エラーの場所を出す）、ノートのブロック（文章・コード・表・手順の図・Mermaid の図・操作できる教材）、版の履歴
- **理解を記録して身につける**：理解の変化と理解度の履歴、確認問題と復習、学んだことを使った記録
- **探す・持ち出す**：部分一致の検索、関連付け、JSON のエクスポートと復元、Markdown の書き出し
- **デモ環境**：登録せずに試せるゲスト、メールアドレスとパスワードの登録、2 段階認証、アカウントの削除

このリポジトリに含めているのは、このうち取り込みの検証・ノートの表示・教材・認証と認可・MCP の OAuth の一部です。ノートの生成のプロンプト、復習や理解度の処理、MCP のツールなどは含めていません（[docs/public-scope.md](docs/public-scope.md)）。

## 3. 技術スタック

| 区分 | 使っているもの |
|---|---|
| アプリ | Next.js 16（App Router・Server Actions）、React 19、TypeScript（strict）、Tailwind CSS 4 |
| 表示 | react-markdown＋rehype-sanitize、Shiki（コードの色分け）、Mermaid（図） |
| データ | PostgreSQL 17、Prisma 7、Zod 4（取り込みとノートの中身の検証） |
| 認証・認可 | Better Auth 1.7（GitHub・メールアドレスとパスワード・TOTP・ゲスト・OAuth 2.1 の認可サーバー） |
| AI との連携 | MCP（`@modelcontextprotocol/sdk`。stdio と Streamable HTTP） |
| テスト | Vitest（単体・実際の PostgreSQL を使う結合）、Playwright（E2E） |
| インフラ | Google Cloud Run、Neon（PostgreSQL）、Secret Manager、Docker、GitHub Actions |

## 4. システム構成

```mermaid
flowchart LR
  U[ブラウザ] -->|HTTPS| G[関門<br/>IP 制限・Basic 認証<br/>本番だけ]
  G --> A[Next.js アプリ<br/>Cloud Run]
  AI[claude.ai・ChatGPT など] -->|MCP + OAuth 2.1| A
  A -->|行の読み書きだけの DB ロール| D[(PostgreSQL<br/>Neon)]
  U -.->|プロンプトをコピー| X[利用者の AI]
  X -.->|整理した JSON を貼る| U
```

- サーバーから AI の API は呼びません。利用者が自分の AI に整理用のプロンプトを貼り、返ってきた JSON を Distill が検証して取り込みます。
- 本番（本人だけ）とデモ（誰でも）は、別の Cloud Run と別の DB で動かします。同じコードを、環境変数でログインの方式ごとに切り替えます。

詳しくは [docs/architecture.md](docs/architecture.md) にあります。

## 5. 技術的な工夫・設計判断

- **AI が作ったものを、そのまま実行しない**：ノートの中身は Zod で検証した JSON で持ち、HTML や SVG やコードとしては描きません。教材は、アプリに登録した部品を名前と設定値で呼ぶだけです（[ADR 0003](docs/adr/0003-note-content-as-validated-json.md)・[ADR 0004](docs/adr/0004-interactive-component-registry.md)）。Markdown は生の HTML を描かず、Mermaid は危ない書き方を拒否してから strict の設定で描きます（[docs/security.md](docs/security.md)）。
- **教材の状態を画面から切り離す**：教材の動き（useState の更新、useEffect の実行の順番、検索リクエストの競合）は React を使わない純粋関数（`model.ts`）にし、単体テストで確かめています。
- **認可はサーバーにまとめる**：ログインの確認と、持ち主の確認を分けます。データを読む・書く処理はすべて利用者の ID で絞り込み、他人のデータが見えないことを結合テストで確かめています（[ADR 0006](docs/adr/0006-auth-better-auth-server-side-authorization.md)）。
- **守りを重ねる**：本番は Basic 認証と IP 制限の関門の内側に置き、ログインは許可した GitHub アカウント 1 つだけ。関門の設定を誤ったときは開かずに止めます。
- **公開版の MCP は OAuth 2.1 で**：Distill 自身が認可サーバーを兼ね、AI のサービスを Client ID Metadata Document（CIMD）で見分けます。client_id の URL は決まった形だけを受け付け（SSRF への対策）、本人が同意の画面でスコープを許可します。関門の外に出す道は AI のサービスが使うものだけにし、回数を制限します（[ADR 0009](docs/adr/0009-remote-mcp-oauth.md)・[docs/mcp-oauth.md](docs/mcp-oauth.md)）。
- **DB の制約で守る**：同じ会話の二重登録・同じ候補の二重保存を一意制約で防ぎ、ノートが参照している原文は削除できないようにしています。日本語の部分一致検索はトライグラムの索引で行います（[docs/database.md](docs/database.md)）。

コードで見てほしいところ：

| 内容 | ファイル |
|---|---|
| AI が作った JSON の検証（大きさの上限、エラーの場所） | [src/content/import/parse.ts](src/content/import/parse.ts)・[src/content/schema/blocks.ts](src/content/schema/blocks.ts) |
| 教材のレジストリと、取り込み・表示の直前の検証 | [src/interactives/registry.ts](src/interactives/registry.ts)・[src/interactives/host.tsx](src/interactives/host.tsx) |
| 画面から切り離した教材の状態（純粋関数）とテスト | [src/interactives/search-race-simulator/model.ts](src/interactives/search-race-simulator/model.ts)・[model.test.ts](src/interactives/search-race-simulator/model.test.ts) |
| Mermaid と Markdown の安全な表示 | [src/components/note/mermaid-view.tsx](src/components/note/mermaid-view.tsx)・[src/components/note/markdown.tsx](src/components/note/markdown.tsx) |
| 関門（IP 制限・Basic 認証）と、関門の外に出すパスの固定・回数制限 | [src/proxy.ts](src/proxy.ts)・[src/server/access-gate.ts](src/server/access-gate.ts)・[src/server/public-paths.ts](src/server/public-paths.ts) |
| 環境変数の検証（本番とデモの取り違えを起動時に止める） | [src/server/env-schema.ts](src/server/env-schema.ts)・[env-schema.test.ts](src/server/env-schema.test.ts) |
| OAuth のリソースの URL・CIMD の client_id の許可・スコープ | [src/server/mcp-oauth.ts](src/server/mcp-oauth.ts)・[src/mcp/scopes.ts](src/mcp/scopes.ts) |
| ログインの確認と、GitHub の数値 ID での 3 重の許可（抜粋） | [excerpts/src/server/auth.ts](excerpts/src/server/auth.ts)・[excerpts/src/server/auth-config.ts](excerpts/src/server/auth-config.ts) |
| `/mcp` で毎回、同意と本人を確かめる処理（抜粋） | [excerpts/src/server/mcp-http.ts](excerpts/src/server/mcp-http.ts) |
| DB の制約と索引、それを確かめるテスト（抜粋） | [excerpts/prisma/schema.prisma](excerpts/prisma/schema.prisma)・[excerpts/tests/integration/schema.test.ts](excerpts/tests/integration/schema.test.ts) |

## 6. テストと CI

| 種類 | 件数 | どこで動かしているか |
|---|---|---|
| 単体テスト（DB なし） | 本体 270 件、うちこのリポジトリに含むもの 123 件 | このリポジトリの CI と本体の CI |
| 結合テスト（実際の PostgreSQL） | 113 件 | 本体の CI（抜粋：[excerpts/tests/integration/](excerpts/tests/integration/)） |
| E2E（Playwright） | 45 件（ローカル版・GitHub ログイン版・デモ版・メール確認つきデモ版の合計） | 本体の CI（抜粋：[excerpts/tests/e2e/](excerpts/tests/e2e/)） |

件数は 2026-12-20 時点です（単体と結合は手元で実行した結果、E2E はテストの数）。

本体の CI は、下書きの PR では lint・整形・型チェック・単体テスト・ビルドだけを、Ready for review のあとで結合テスト・E2E・本番用イメージのビルドを動かし、文書だけの変更では重いジョブを動かしません（[excerpts/.github/workflows/ci.yml](excerpts/.github/workflows/ci.yml)・[docs/testing-and-ci.md](docs/testing-and-ci.md)）。

## 7. 開発体制・担当範囲

個人開発のプロジェクトです。私が、要件定義、技術選定、アーキテクチャの検討、セキュリティ方針の策定、実装内容のレビュー、本番環境の構築・運用を担当しています。

実装やテストコードの作成、コードレビューには Claude Code・Codex などの AI 開発ツールを活用しています。AI が書いたコードはレビューし、必要に応じて自分で修正するか修正を指示してから取り込んでいます。設計判断・品質管理・最終的な意思決定は私が行っています。AI に任せない操作（マージ、本番の DB のマイグレーション、デプロイ、秘密情報の扱い）を決め、変更はすべて PR とレビューを通しています。

## 8. 手元で確かめる

必要なもの：Node.js 24（`.nvmrc`）。

```bash
git clone https://github.com/tzk-s/distill-example.git
cd distill-example
npm ci
npm run check
```

`npm run check` は、lint・型チェック・単体テストを順に実行します。DB には接続せず、アプリの画面は起動しません（公開デモをご覧ください）。

## 9. 公開範囲・ライセンス

- 開発は非公開のリポジトリで、PR とレビューを通して進めています。このリポジトリは、その main から決まったファイルだけを書き出したものです（Git の履歴は写していません）。
- このリポジトリの更新も、本体から書き出したものを PR にして、CI を通してから main に入れます（main は保護し、強制 push はしません。スカッシュマージで、PR の題名に `chore:` などの接頭辞を付けます）。
- ノートの生成のプロンプト、復習・理解度などの学習支援の処理、MCP のツール、デモの内部、本番の運用の手順などは公開していません。理由と一覧は [docs/public-scope.md](docs/public-scope.md) にあります。
- ライセンスは [PolyForm Noncommercial License 1.0.0](LICENSE.md) です。コードを読む・手元で動かす・個人の学習や評価に使うことができます。商用の利用は認めていません。
- **採用選考や業務委託の検討のために、企業の方がコードを読む・手元で動かすことは自由に行ってかまいません**（[LICENSE.md](LICENSE.md) の冒頭の追加の許諾）。

## ドキュメント

- [docs/README.md](docs/README.md)：設計資料の目次
- [docs/architecture.md](docs/architecture.md)：構成・層の責務・技術選定の理由
- [docs/security.md](docs/security.md)：認証・認可・入力とコンテンツ・関門
- [docs/content-schema.md](docs/content-schema.md)：学習ノートの構造と教材のレジストリ
- [docs/database.md](docs/database.md)：DB の設計（抜粋したモデル・制約・索引）
- [docs/mcp-oauth.md](docs/mcp-oauth.md)：公開版 MCP の OAuth 2.1 の設計
- [docs/testing-and-ci.md](docs/testing-and-ci.md)：テストの方針と CI の段階
- [docs/adr/](docs/adr/README.md)：設計判断の記録
- [excerpts/README.md](excerpts/README.md)：読むための抜粋（このリポジトリでは実行しないもの）
