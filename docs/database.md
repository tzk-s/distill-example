# DB の設計（抜粋）

本体の DB から、設計の考え方を示せる代表的な部分だけを抜粋しています。学習支援の機能（生成の記録・分類・関連付け・自己説明・理解度・練習・復習）のテーブルは含めていません。

- スキーマ：[excerpts/prisma/schema.prisma](../excerpts/prisma/schema.prisma)（書き出しのときに、本体のスキーマから自動で絞り込んだもの）
- マイグレーション：[認証](../excerpts/prisma/migrations/20261126122317_auth_better_auth/migration.sql)・[公開版 MCP の OAuth](../excerpts/prisma/migrations/20261129070141_public_mcp_oauth/migration.sql)
- 制約と索引のテスト：[excerpts/tests/integration/schema.test.ts](../excerpts/tests/integration/schema.test.ts)

## 1. 命名と型

- モデルは PascalCase・単数、テーブルは snake_case・複数（`@@map`）、列は snake_case（`@map`）。
- 主キーは UUID v7（`@default(uuid(7))`）。時刻順に並ぶので、索引が散らばりにくい。
- 日時は `timestamptz(3)`、学んだ日などの日付は `date`。

## 2. 抜粋したモデル

| モデル | 役割 | 見どころ |
|---|---|---|
| `User` | 利用者。すべてのデータの持ち主 | 利用者が 1 人の本番でも、所有権の確認を `user_id` で書けるように最上位に置く。Better Auth の利用者を兼ねる |
| `Source` | 会話の原文 | 原文は加工せずに残す。改行・空白を正規化した原文の SHA-256 を持ち、`@@unique([userId, contentHash])` で同じ会話の二重登録を防ぐ |
| `Note` | 学習ノート | 本文は Zod で検証した JSON（`document`）と `schemaVersion`（[ADR 0003](adr/0003-note-content-as-validated-json.md)）。取り込み候補のキー `importKey` で、同じ候補の再送による二重保存を防ぐ |
| `NoteRevision` | ノートの版 | 保存のたびに版を残し、理由（作成・編集・再生成・取り込み・復元）を持つ |
| `Auth*` | Better Auth のセッション・アカウント・2 段階認証・確認のトークン | GitHub の変わらない数値 ID を `account_id` に持つ。2 段階認証の秘密の値は暗号化して入る |
| `Jwks`・`Oauth*` | 公開版 MCP の OAuth（署名の鍵・クライアント・リソース・トークン・同意） | トークンはハッシュで入る。同意を消すと「接続を解除」になる（[mcp-oauth.md](mcp-oauth.md)） |

## 3. 制約と索引

| 目的 | 書き方 | テスト |
|---|---|---|
| 同じ会話を 2 回登録させない | `sources` の `(user_id, content_hash)` の一意制約 | 同じ利用者は登録できず、別の利用者ならできる |
| 同じ取り込み候補でノートを二重に作らない | `notes` の `(user_id, import_key)` の一意制約。手で作ったノート（`import_key` が NULL）は、NULL 同士が重複とみなされないので複数作れる | 二重に作れないこと、NULL なら複数作れること |
| ノートが参照している原文を消させない | `notes.source_id` の外部キーを `onDelete: Restrict` | 参照されている原文を削除できない |
| 理解度の範囲 | `notes.understanding_level` の CHECK 制約（1〜5）。Prisma で書けないのでマイグレーションの SQL で足す | 範囲外を保存できない |
| 日本語の部分一致検索 | `pg_trgm` の GIN 索引（`search_text`・`title`）。`search_text` は保存時にアプリでノートの本文から作る | 部分一致で見つかる |
| 一覧と絞り込み | `notes` の `(user_id, deleted_at, learned_on desc)` など、必ず `user_id` から始まる複合索引 | — |
| 持ち主ごとの削除 | 利用者を消すと、その人のデータが消える（`onDelete: Cascade`） | — |

ノートは論理削除（`deleted_at`）にし、一覧の索引に含めています。

## 4. ロールの分離

- マイグレーション用のロール（テーブルの持ち主）と、アプリの実行用のロール（行の読み書きだけ）を分けています。アプリには実行用のロールの接続情報だけを渡し、アプリからテーブルの定義を変えたり消したりできないようにしています。
- RLS は使っていません。DB をブラウザに公開せず、所有権の確認をサーバー処理にまとめているためです（[security.md](security.md)）。
