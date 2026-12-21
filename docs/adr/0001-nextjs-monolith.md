# ADR 0001：Next.js 単体の構成にし、バックエンドを分離しない

- 状態：承認
- 日付：2026-11-25

## 背景

利用者は自分 1 人で、画面とサーバー処理の両方が必要。別の個人開発（工数管理アプリ）では Next.js ＋ Hono ＋ Supabase を使っている。

## 決定

Next.js（App Router）1 つで、Server Components（読み取り）・Server Actions（更新）・Route Handlers（ファイルの応答・外部向け）を使い分ける。Hono などは入れない。

## 検討した選択肢

- Next.js ＋ Hono（API を分離）：外部のクライアントがない段階では、型の受け渡しとデプロイが 2 重になるだけ。工数管理アプリと技術が重なり、ポートフォリオとしての幅も狭まる。
- Next.js ＋ tRPC：自分のアプリの中の呼び出しは Server Actions で型が通るため不要。

## 結果

- よい点：構成が単純で、デプロイ先を選ばない。
- 悪い点：Server Actions は公開のエンドポイントなので、認証の確認と入力の検証を毎回書く必要がある（`requireUser()` と Zod で統一する）。

## 見直す条件

ブラウザ拡張・MCP サーバー・モバイルアプリなど、外部から呼ぶ API が増えたとき。MCP は、同じアプリの Route Handler に置いた（[ADR 0009](0009-remote-mcp-oauth.md)）。
