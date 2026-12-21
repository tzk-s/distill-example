# セキュリティ設計

公開しているコードに関わる部分を中心にまとめています。本番の設定値と運用の手順は含めていません。

## 1. 守るもの

| 資産 | 重要度 | 理由 |
|---|---|---|
| 学習記録（原文・ノート・自分の説明） | 高 | 個人の思考の記録。業務の話題が混ざる可能性がある |
| DB の接続情報、OAuth のクライアントシークレット、署名の鍵 | 高 | 漏れるとデータの流出につながる |
| 可用性 | 中 | 止まっても学習は続けられるが、データの消失は避けたい |

## 2. DB をブラウザに公開しない構成での守り方

Distill は DB をブラウザに公開しません。DB に接続するのは Next.js のサーバー側のコードだけで、行ごとの守り（Supabase などで RLS が担う役割）は、サーバー処理での所有権の確認が担います。

| BaaS での仕組み | Distill での対応 | 確かめ方 |
|---|---|---|
| 認証のサービス | Better Auth（本番は GitHub ログインで、許可は不変のアカウント ID 1 つ） | 未ログイン・許可外のアカウントの拒否の結合テスト |
| RLS | すべてのデータ処理で、セッションの `user_id` による絞り込み（データ層にまとめる） | 別の持ち主のデータを使った認可の結合テスト |
| 公開キー | なし（DB の接続情報はサーバー専用） | サーバー専用の値に `NEXT_PUBLIC_` を付けない。`server-only` でクライアントに混ぜない |
| 権限の設定 | DB のロールを、アプリ実行用（行の読み書きだけ）とマイグレーション用に分ける | 実行用のロールでテーブルを消せないことを確かめる |

この構成で最も注意するのは、**サーバー処理での認可の書き忘れ**と、**DB の接続情報の漏えい**です。

## 3. 認証・認可

認証（ログインと利用許可の確認）と、所有権の確認（認可）は、別のものとして実装・テストします。

1. `requireUser()`：ログインしていること、許可したアカウントであることを確かめ、セッションの利用者を返す（[excerpts/src/server/auth.ts](../excerpts/src/server/auth.ts)）。
2. 所有権の確認：個々の取得・更新・削除で、対象の行をセッションの `user_id` で絞り込む（`where: { id, userId }`）。ID だけで取得してから持ち主を比べる書き方はしない。
3. テスト：許可済みの利用者でも、別の持ち主のデータを取得・更新・削除できないことを確かめる。

本番の許可は 3 か所で重ねます（[excerpts/src/server/auth-config.ts](../excerpts/src/server/auth-config.ts)）。

- GitHub から受け取ったプロフィールの数値 ID を確かめ、違えば利用者を作らない
- 許可したアカウントにつながっていない利用者には、セッションを作らない
- 画面と Server Actions のたびに、セッションの利用者を確かめる

## 4. 関門と公開パス

- 本番は、アプリの手前で IP 制限と Basic 認証を重ねられます（[src/server/access-gate.ts](../src/server/access-gate.ts)）。どちらもログインの代わりではなく、その手前に重ねるものです。
  - 設定が不正なとき（IP の範囲の書き間違い、短すぎるパスワードなど）は、門を開けたままにせず、すべてのリクエストを止めます。
  - エラーには設定の値を含めません。
  - 検索エンジンには常に載せません（`X-Robots-Tag: noindex`）。
- 公開版の MCP のために関門の外に出すのは、AI のサービスのサーバーが使うパスだけです（[src/server/public-paths.ts](../src/server/public-paths.ts)）。`/mcp`、OAuth のメタデータ、トークンと取り消しの窓口に限り、パスごとに 1 分あたりの回数を制限します。どれも OAuth のトークンかクライアントの確認で守られ、ログインの Cookie では動きません。
- 環境変数は起動時に Zod で検証します（[src/server/env-schema.ts](../src/server/env-schema.ts)）。デモの方式は DB 名に `demo` を含む DB でしか起動せず、本番の許可の設定が残っていると起動しません。本番とデモの取り違えを、起動の時点で止めるためです。

## 5. 入力とコンテンツ

AI が書いたものは、命令ではなくデータとして扱い、信用せずに検証します。

| 脅威 | 対策 |
|---|---|
| 不正な構造のデータ | 取り込みの JSON を Zod で検証し、エラーの場所を返す（[src/content/import/parse.ts](../src/content/import/parse.ts)）。未知の項目は除く |
| 過大な入力 | 貼り付け 200,000 文字、取り込みの JSON 1 MB、ブロック 200 個などの上限（[src/content/schema/limits.ts](../src/content/schema/limits.ts)） |
| XSS（Markdown） | 生の HTML を描かない（`rehype-raw` を使わない）＋`rehype-sanitize`。リンクは `http`・`https` だけ（[src/components/note/markdown.tsx](../src/components/note/markdown.tsx)） |
| XSS（Mermaid） | `securityLevel: 'strict'`、`htmlLabels` を無効。描く前に、定義の中の HTML のタグ・設定の上書き（`%%{init}%%`）・許可していない種類の図を拒否する。描画結果は Mermaid の中の DOMPurify で消毒された SVG だけを入れる（[src/components/note/mermaid-view.tsx](../src/components/note/mermaid-view.tsx)・[src/content/schema/blocks.ts](../src/content/schema/blocks.ts)） |
| XSS（コード） | Shiki の出力だけを入れる（入力は文字列としてエスケープされる） |
| 任意のコードの実行 | AI が書いたコードは表示するだけで実行しない。教材はレジストリに登録した部品だけ（[ADR 0004](adr/0004-interactive-component-registry.md)） |
| SQL インジェクション | Prisma のクエリを使う。生の SQL はタグ付きテンプレートだけ |
| CSRF | Server Actions は Next.js が Origin と Host を比べる。Cookie は `SameSite=Lax` |
| SSRF | 利用者が指定した URL をサーバーから取りに行かない。公開版 MCP の CIMD は、client_id の URL を決まった形だけに限る（[mcp-oauth.md](mcp-oauth.md)） |

## 6. 秘密情報

- `.env` は Git の管理外にし、例のファイルにはダミーの値だけを書きます。
- 本番の値は Secret Manager に置き、アプリ専用のサービスアカウントにだけ読む権限を与えます。
- ログに環境変数・会話の本文・トークンを出しません。
- この公開用のリポジトリへの書き出しでは、秘密情報の形と、公開してはいけない文字列を自動で確かめています（[public-scope.md](public-scope.md)）。
