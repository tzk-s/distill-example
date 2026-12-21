# 公開版 MCP の OAuth 2.1

Claude（Web・スマートフォン）・ChatGPT・Claude Code の会話の中から「この会話を Distill に保存して」と頼むと、会話とノートの候補が本番の Distill に届く仕組みです。判断の記録は [ADR 0009](adr/0009-remote-mcp-oauth.md) にあります。

## 1. 構成

- MCP の入口は、本番の同じアプリの `/mcp` です（Streamable HTTP。セッションを持たず、1 リクエストごとに処理を終える）。
- Distill 自身が OAuth 2.1 の認可サーバーを兼ねます（Better Auth の `mcp`・`cimd`・`jwt` プラグイン）。外部の認証サービスは使いません。
- `/mcp` は OAuth の「リソースサーバー」として、RFC 9728 の Protected Resource Metadata を出し、トークンが自分あて（RFC 8707 の resource）に発行されたものかを確かめます。

```mermaid
sequenceDiagram
  participant AI as AI のサービス
  participant D as Distill（/mcp・認可サーバー）
  participant U as 本人のブラウザ
  AI->>D: /mcp（トークンなし）
  D-->>AI: 401 と resource_metadata の URL
  AI->>D: メタデータを読む
  AI->>U: 認可の画面を開く（PKCE S256、client_id は CIMD の URL）
  U->>D: ログイン（許可した本人だけ）と同意（スコープ）
  D-->>AI: 認可コード → トークン（/mcp あて）
  AI->>D: /mcp（Bearer トークン）
  D->>D: 同意が残っているか・本人かを DB で確かめる
  D-->>AI: 許可したスコープのツールだけを返す
```

## 2. クライアントの見分け方（CIMD）

- クライアントは、自分の情報を HTTPS の URL に置き、その URL を client_id として使います（Client ID Metadata Document）。
- サーバーがその URL を取りに行くので、client_id の URL は決まった形だけを受け付けます（SSRF への対策。[src/server/mcp-oauth.ts](../src/server/mcp-oauth.ts) の `isAllowedClientIdUrl`）。
  - `https://claude.ai/oauth/…`（Claude と Claude Code）
  - `https://chatgpt.com/oauth/…`（ChatGPT）
  - ユーザー名・パスワード・ポート番号を含む URL は受け付けません。
- DCR（誰でも呼べる登録の窓口）は開けていません。

## 3. スコープ

| スコープ | できること |
|---|---|
| `distill:save` | 会話とノートの候補を「届いた会話」に入れる。ノートの確定・編集・削除はできない |
| `distill:read` | 自分のノートを探して読む（ノートの中身がその AI のサービスに送られることを、同意の画面に書く） |

- 許していないスコープのツールは、ツールの一覧に出しません。
- AI からノートを確定・編集・削除するスコープは作りません。確定は本人が画面で行います。

## 4. トークンと解除

- アクセストークンは JWT（1 時間）。署名の鍵は DB に暗号化して保存します。
- JWT は DB を見ずに確かめられますが、`/mcp` は呼ばれるたびに、同意が残っているかと、許可したアカウントの本人かを DB で確かめます。そのため「接続を解除」（同意の削除）はすぐに効きます（[excerpts/src/server/mcp-http.ts](../excerpts/src/server/mcp-http.ts)・[excerpts/tests/integration/mcp-remote.test.ts](../excerpts/tests/integration/mcp-remote.test.ts)）。
- リフレッシュトークンは 30 日で、使うたびに替わります。

## 5. 関門との関係

本番の関門（IP 制限・Basic 認証）は、AI のサービスのサーバーが通れません。そこで、`/mcp`・OAuth のメタデータ・トークンと取り消しの窓口だけを関門の外に出し、パスごとに 1 分あたりの回数を制限しています（[src/server/public-paths.ts](../src/server/public-paths.ts)）。認可の画面・同意の画面・ログインは、関門の内側のままです。

## 6. 確かめたことと、確かめていないこと

- 結合テストで、テストの中で登録したクライアントを使い、401 とメタデータ、認可・同意・トークン・`/mcp`・解除までを確かめています。
- 実際の AI のサービスから CIMD の文書を取りに行くところは、本番でしか確かめられません。
