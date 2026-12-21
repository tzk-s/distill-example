# 読むための抜粋

本体（非公開）のファイルを、本体と同じパスで置いています。このリポジトリでは実行しません（結合テストと E2E は、実際の PostgreSQL と本体のアプリ全体が必要なため）。本体の CI では、Ready for review のあとの PR で実行しています。

中身は本体と同じです。ただし、公開していない作業のルールと文書への参照を含む行だけ書き換えています（`.github/workflows/ci.yml` の 2 か所）。`prisma/schema.prisma` は、本体のスキーマから抜粋したモデルだけを自動で残したものです（[docs/public-scope.md](../docs/public-scope.md)）。コメントにある `docs/…` の多くは、本体の文書（非公開）を指しています。

| ファイル | 見どころ |
|---|---|
| [src/server/auth.ts](src/server/auth.ts) | ログインの確認（`requireUser()`）。ログインの方式（ローカル・GitHub・デモ）ごとの確かめ方と、所有権の確認を各処理に分けること |
| [src/server/auth-config.ts](src/server/auth-config.ts) | GitHub の数値 ID での 3 重の許可と、OAuth の認可サーバー（Better Auth の mcp・cimd・jwt）の設定 |
| [src/server/auth-db.ts](src/server/auth-db.ts) | Better Auth が null を入れる一覧の列を、Prisma で null（制限なし）と空の一覧（何も許さない）に分けて保存する |
| [src/server/mcp-http.ts](src/server/mcp-http.ts) | `/mcp` の入口。トークンの確認のあと、毎回、同意と許可したアカウントを DB で確かめ、許したスコープのツールだけを出す |
| [prisma/schema.prisma](prisma/schema.prisma) | 利用者・会話の原文・ノート・ノートの版と、認証・OAuth のモデル。一意制約・索引・削除の制限（[docs/database.md](../docs/database.md)） |
| [prisma/migrations/20261126122317_auth_better_auth/migration.sql](prisma/migrations/20261126122317_auth_better_auth/migration.sql) | 認証のテーブル（セッション・アカウント・確認のトークン）と一意制約 |
| [prisma/migrations/20261129070141_public_mcp_oauth/migration.sql](prisma/migrations/20261129070141_public_mcp_oauth/migration.sql) | OAuth のテーブル（鍵・クライアント・リソース・トークン・同意） |
| [tests/integration/schema.test.ts](tests/integration/schema.test.ts) | 一意制約（NULL の扱いを含む）・削除の制限・CHECK 制約・トライグラムの索引を、実際の PostgreSQL で確かめる |
| [tests/integration/mcp-remote.test.ts](tests/integration/mcp-remote.test.ts) | OAuth の認可・同意・トークン・`/mcp`・スコープ・解除の流れ |
| [tests/integration/auth.test.ts](tests/integration/auth.test.ts) | 許可した GitHub アカウント以外を通さないこと |
| [tests/e2e/interactives.spec.ts](tests/e2e/interactives.spec.ts)・[tests/e2e/diagrams.spec.ts](tests/e2e/diagrams.spec.ts) | 教材と図解を取り込んで、画面で操作・表示するテスト |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | CI の段階分け（下書きは軽いチェック、Ready for review で結合テスト・E2E・イメージのビルド） |
