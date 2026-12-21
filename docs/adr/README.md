# ADR（設計判断の記録）

重要な技術判断を 1 件 1 ファイルで記録しています。本体の ADR から、このリポジトリのコードに関わるものを選び、公開用に書き直しています（本体の内部の資料への参照は除いています）。

| 番号 | 題名 | 日付 |
|---|---|---|
| [0001](0001-nextjs-monolith.md) | Next.js 単体の構成にし、バックエンドを分離しない | 2026-11-25 |
| [0003](0003-note-content-as-validated-json.md) | ノート本文は版付きの JSONB に保存し、フォームで編集する | 2026-11-25 |
| [0004](0004-interactive-component-registry.md) | インタラクティブ教材はレジストリ方式にし、AI 生成コードを実行しない | 2026-11-25 |
| [0005](0005-postgresql-everywhere-neon.md) | 全環境で PostgreSQL を使い、個人利用は Neon にする | 2026-11-25 |
| [0006](0006-auth-better-auth-server-side-authorization.md) | 認証は Better Auth、認可はサーバー側に集約する | 2026-11-25 |
| [0009](0009-remote-mcp-oauth.md) | 公開版の MCP を、本番に OAuth 付きで置く | 2026-11-28（実装：2026-11-29） |

番号が飛んでいるものは、公開していない ADR です（AI 連携の方式、ローカル版 MCP、本番の置き場所、デモ環境）。
