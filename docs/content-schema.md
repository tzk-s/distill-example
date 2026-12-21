# コンテンツスキーマ（学習ノートの構造化データ）

作成：2026-11-25（設計案）。スキーマ版 `1`。

外部 AI の手動取り込みと API による自動生成で、**同じスキーマ**を使います。正となる定義は実装時の `src/content/schema/*.ts`（Zod）で、このドキュメントはその設計意図を説明します。

## 1. 全体の形

```ts
// 取り込み時の形（外部 AI に出力させる JSON）
type DistillImport = {
  format: "distill-note";
  schemaVersion: 1;
  notes: NoteDocument[];          // 1 つの会話から複数ノートの候補を返せる（分割）
};

type NoteDocument = {
  schemaVersion: 1;
  title: string;                  // 80 文字以内
  learnedOn?: string;             // YYYY-MM-DD。省略時は登録日
  summary: {
    conclusion: string;           // 結論（必須・300 文字以内）
    keyPoints: string[];          // 要点 1〜7 個
  };
  learningTrace?: LearningTrace;  // 理解の変化（差別化の中心）
  blocks: Block[];                // 詳細。0 個でもよい
  suggestions?: {                 // AI の提案。保存時にユーザーが採用を選ぶ
    categories?: string[];        // パス表記 例: "React/Hooks/useEffect"
    tags?: string[];
    relatedTopics?: string[];     // 関連する知識・次に学ぶこと
  };
  techVersions?: { name: string; version: string; note?: string }[];  // 例: { name: "next", version: "16.x" }
  references?: { url: string; title?: string; checkedOn?: string }[]; // checkedOn は人が確認した日のみ
  reviewQuestions?: ReviewQuestion[];
};

type LearningTrace = {
  originalQuestion?: string;       // 当初の疑問
  background?: string;             // 疑問が生じた背景
  initialUnderstanding?: string;   // 当初の理解
  misconceptions?: string[];       // 誤解していた内容
  turningPoint?: string;           // 理解が変化したきっかけ
  revisedUnderstanding?: string;   // 修正後の理解
  openQuestions?: string[];        // まだ理解できていない部分（ダッシュボードに集約）
};
```

すべての項目を毎回出す必要はありません。必須は `title`・`summary.conclusion`・`summary.keyPoints` だけです。内容に応じて AI が必要なブロックを選びます。

## 2. ブロック

### 2.1 共通の項目

```ts
type BlockBase = {
  id?: string;                     // 省略時は保存時に採番（nanoid）。再生成時の対応付けに使う
  origin?: "source" | "ai_supplement" | "ai_correction" | "user";
  //       元の会話の説明 / AIの補足 / AIによる訂正 / 自分で書いた
  verification?: "unverified" | "verified";  // 既定は unverified。verified はユーザーだけが付けられる
};
```

- **AI が `verified` を付けても、取り込み時に `unverified` に戻します**（確認していない内容を確認済みと表示しないため）。
- `origin` で「元の説明」と「AI の補足・訂正」を区別し、画面でラベル表示します。

### 2.2 ブロックの種類（MVP）

| type | 用途 | 主な項目 | 描画 |
|---|---|---|---|
| `heading` | 見出し（目次に出る） | `text`, `level: 2 \| 3` | Server |
| `markdown` | 文章・箇条書き | `markdown`（GFM。生 HTML は無効） | Server |
| `code` | コード例 | `language`, `code`, `filename?`, `annotations?: { lines: string; note: string }[]`（各記述の意味） | Server（Shiki） |
| `table` | 比較表 | `caption?`, `columns: string[]`, `rows: string[][]` | Server |
| `callout` | 注意・誤解しやすい点・ヒント | `variant: "note" \| "warning" \| "misconception" \| "tip"`, `markdown` | Server |
| `steps` | 処理の順序を矢印でつないだカード図 | `title?`, `steps: { label; detail?; actor? }[]`, `direction?: "vertical" \| "horizontal"` | Server（React と CSS） |
| `mermaid` | フローチャート・シーケンス図・ER 図など | `code`, `caption?`, `alt`（必須の代替テキスト） | Client（遅延読み込み） |
| `interactive` | 操作できる教材 | `component`, `componentVersion`, `title`, `description?`, `props` | Client（レジストリ） |

MVP で入れないもの：`image`（保存先が必要）、`noteLink`（ID を AI が知らないため。関連付けは `note_links` テーブルで管理）。要求メモの「復習問題」「自分の回答」はブロックではなく、それぞれ `reviewQuestions`（保存時に `review_items` へ）と `self_explanations` テーブルで管理します（履歴と日付を持つため）。

### 2.3 図解の使い分け

| 表したいもの | 第一候補 | 理由 |
|---|---|---|
| 処理の実行順序（例：useState → 再レンダリング → useEffect） | `steps` | 文字が大きく読みやすく、スマートフォンでも縦に並ぶ。ダークモード・スクリーンリーダーに対応しやすい |
| 分岐のあるフロー、シーケンス図、ER 図、状態遷移、タイムライン | `mermaid` | 表現力が高く、テキストなので編集・検索ができる |
| 比較 | `table` | — |
| 状態の変化を操作して確かめる | `interactive` | — |
| アーキテクチャ図・ネットワーク構成図 | `mermaid`（flowchart / architecture） | 将来、専用の React 図解を追加 |

**AI が生成した SVG・HTML はそのまま描画しません**。図解はすべて構造化データ（`steps` の配列、Mermaid のテキスト）から、アプリ側のコードで描画します。

### 2.3.1 Mermaid の安全設定（M3 で実装、2026-11-27）

Mermaid のテキストは AI が書いたデータなので、保存時の検証（`src/content/schema/blocks.ts` の `MermaidBlock`）と、描く直前の確認（`src/components/note/mermaid-view.tsx`）の 2 か所で、次を確かめます。

- 図の種類は `MERMAID_DIAGRAMS`（flowchart・sequenceDiagram・classDiagram・stateDiagram・erDiagram・timeline・journey・gantt・mindmap など）だけ。1 行目の語で判定します。
- 設定の上書き（`%%{init: ...}%%`、`---` で囲んだ設定）は拒否します。安全設定を書き換えられるためです。
- HTML のタグに見える `<`（`<img`、`</b`、`<!--` など）は拒否します。文字として `<` を書くときは `#lt;` と書きます。mermaid は `securityLevel: 'strict'` でも、フローチャートのラベルの大きさを測るときに、ラベルを一時的に HTML として扱うことがあるためです（検証の前に試したところ、`onerror` が実行されかけ、CSP で止まりました）。
- 描くときは `securityLevel: 'strict'`・`htmlLabels: false` にします。出力の SVG は mermaid の中の DOMPurify で消毒されます。

### 2.4 失敗時の代替表示

- Mermaid の構文エラー・描画失敗：エラーの要約と、Mermaid のコードをコードブロックとして表示。`alt`（代替テキスト）も表示する。
- 未知のブロック種別：「この形式は表示できません」と表示し、内容を JSON のまま折りたたみで表示（保存時の検証で通常は弾く）。
- 教材の `props` が不正・未対応の教材：§3.4。

## 3. インタラクティブ教材

### 3.1 方式

AI に任意のコードを書かせて実行する方式は採りません（[ADR 0004](adr/0004-interactive-component-registry.md)）。

```mermaid
flowchart LR
  AI[AI] -->|教材の種類と設定値だけを JSON で出力| J["{ component, componentVersion, props }"]
  J --> V{レジストリで検証<br/>Zod}
  V -->|OK| R[事前に実装した<br/>React コンポーネント]
  V -->|NG| F[代替表示<br/>説明文とエラー]
```

### 3.2 レジストリ

```ts
// src/interactives/registry.ts（設計例）
type InteractiveDefinition<P> = {
  id: string;                          // "react-effect-simulator"
  version: number;                     // props の形を変えたら上げる
  title: string;
  summaryForPrompt: string;            // 外部 AI 用プロンプトに埋め込む説明
  propsSchema: z.ZodType<P>;           // props の検証
  examples: P[];                       // プロンプトに埋め込む例
  Component: React.LazyExoticComponent<React.ComponentType<P>>;  // 必要なときだけ読み込む
};
```

- **外部 AI 用プロンプトの「使える教材の一覧」は、このレジストリから自動生成**します。教材を追加すれば、プロンプトにも自動で反映されます（定義を 1 か所にするため）。
- 検証は `component` ごとに `propsSchema` で行い、`props` の未知の項目は除去します。
- 文字列の長さ・配列の要素数・数値の範囲に上限を設けます。

### 3.3 MVP の教材

#### `use-state-counter`（v1）

- props：`initialCount`（整数 −1000〜1000）、`step`（1〜100）、`labels?`。
- 表示：現在値、レンダリング回数、`setCount(count + 1)` と `setCount(c => c + 1)` を 2 回連続で呼ぶボタンの違い（バッチ処理の理解）。

#### `react-effect-simulator`（v1）

```json
{
  "type": "interactive",
  "component": "react-effect-simulator",
  "componentVersion": 1,
  "title": "useEffect の依存配列",
  "props": {
    "initialMessage": "こんにちは",
    "initialCount": 0,
    "dependencies": ["message"],
    "allowDependencyChange": true
  }
}
```

- props：`initialMessage`（50 文字以内）、`initialCount`、`dependencies`（`"none"`＝依存配列なし／`[]`／`["message"]`／`["count"]`／`["message","count"]` のどれか）、`allowDependencyChange`（依存配列を切り替えて比較できるか）。
- 表示：`message` と `count` の現在値、レンダリング回数、Effect の実行回数、実行ログ（「レンダリング #3 → 依存配列 [message] を比較 → 変化なし → Effect をスキップ」）、message 変更・count 変更・リセットのボタン、対応するコード（依存配列の部分を強調）。
- 実装：シミュレーションは**純粋関数**（`model.ts` の `reduce(state, action)`）にし、画面と分けてユニットテストします。実際の React の `useEffect` で動かすのではなく、挙動を「模型」として再現します。

**画面に必ず表示する注意書き**（シミュレーションと実際の React の違い）：

- これは理解のための模型で、実際の React の内部処理そのものではありません。
- 開発時の Strict Mode では、React は Effect を 1 回余分に実行（セットアップ → クリーンアップ → セットアップ）します。模型では省略しています。
- 同じ値で state を更新した場合（`Object.is` で同じ）、React は再レンダリングを省略することがあります。
- 1 つのイベント内の複数の state 更新は、まとめて 1 回のレンダリングになります（バッチ処理）。
- 「レンダリング（計算）」と「コミット（画面への反映）」は別の段階で、`useEffect` はコミットと描画の後に実行されます。
- 依存配列の比較は値ごとの `Object.is` で、オブジェクトや配列は中身ではなく参照で比べます。

#### `search-race-simulator`（v1、2026-12-14 追加）

デモの紹介ページで最初に見せる教材。紹介ページ（`src/components/landing/landing-search-race-demo.tsx`）とノートの中で、同じ計算（`model.ts`）と部品（`parts.tsx`）を使う。

- props：`firstQuery`（先に検索する語。20 文字以内。省略時「React」）、`secondQuery`（後から検索する語。20 文字以内で `firstQuery` と別の語。省略時「Next.js」）。
- 表示：「バグを再現する」「修正版で試す」「最初に戻す」のボタン、検索欄と表示中の結果、結果の 1 文（色と ✓・✕ と文の両方で伝える。`aria-live`）、2 件の通信の順番（送信・クリーンアップ・表示・上書き・無視）、対応するコード。
- 実装：通信はしない。先の検索は 0ms に送って 800ms、後の検索は 200ms に送って 300ms で届くとして、届いた順に計算する。修正版は、検索語が変わったときのクリーンアップで前の検索に「使わない」印（`ignore`）を付ける形（React の公式ドキュメントの例と同じ）。

**画面に必ず表示する注意書き**：

- これは理解のための模型で、実際の通信はしません。応答にかかる時間は固定の見本です。
- 実際の通信では、応答の届く順番は毎回変わります。
- 開発時の Strict Mode では、Effect がもう 1 回実行され、同じ検索が 2 回送られることがあります。修正版の印は、この場合も古い応答を採用しません。
- AbortController による中断は「不要な通信を減らす」仕組みで、「どの応答を画面に採用するか」の判定とは別です。

### 3.4 安全な失敗

| 状況 | 表示 |
|---|---|
| `component` がレジストリにない | 「未対応の教材：react-xxx」と、`title`・`description` を文章で表示 |
| `componentVersion` が古い | 変換関数があれば変換。なければ未対応と同じ扱い |
| `props` が検証に失敗 | 既定値で表示せず、エラーの要約と `description` を表示（誤った教材で誤解させないため） |
| 描画中の例外 | ブロック単位の Error Boundary で捕まえ、ノートの他の部分は表示を続ける |

実装（M3、2026-11-27）：取り込みのときは `BlockSchema` で種類・版・設定値まで検証し、保存済みのノートを読むときは `StoredBlockSchema` で形だけを確かめます。教材の確認は表示の直前（`src/components/note/note-blocks.tsx`）にもう一度行い、上の表のとおりに出し分けます。教材の版を上げたり検証を厳しくしたりしても、既存のノート全体が読めなくならないようにするためです。

### 3.5 教材の状態

教材の操作状態（ボタンを押した回数など）はブラウザ内だけで持ち、保存しません。理解度やノートの内容とは混ぜません。将来、状態の保存が必要になったら別テーブル（`interactive_states`）にします。

### 3.6 教材を追加する手順（将来）

1. `src/interactives/<id>/` に `schema.ts`・`model.ts`・`Component.tsx`・テストを作る。
2. `registry.ts` に登録する（プロンプトに自動反映）。
3. 実際の挙動との違いを注意書きに書く。

候補（優先度の高い順の案。検索リクエストの競合は 2026-12-14 に追加済み）：Promise の状態変化、イベントループ（同期 → マイクロタスク → タスク）、Server / Client Components の境界、多対多の中間テーブル（Post・PostCategory・Category にデータを入れて関係を見る）、HTTP ステータスコード。

## 4. 検証とエラー表示

- 取り込み時の手順：①コードフェンス（```json）の除去 → ②JSON として解析 → ③Zod で検証 → ④正規化（ID 採番、`verification` の初期化、タグの正規化） → ⑤プレビュー。
- エラーは「場所」と「理由」を日本語で表示します。例：`notes[0].blocks[3].props.dependencies：使えない値です（"none"・[]・["message"]・["count"]・["message","count"] のいずれか）`。
- 一部のブロックだけが不正な場合は、**そのブロックを除いて取り込むか、全体をやり直すか**を選べるようにします（全部を捨てない）。
- 入力欄の内容は、エラーでも消しません。原文はこの手順より前に保存済みなので、取り込みを途中でやめても受信箱に残ります。
- 候補が複数ある場合は、保存する候補を選びます。選ばなかった候補は保存しません（生成結果の全体は `generation_runs` に残るので、後から別の候補を保存することもできます）。
- 同じ候補を再送しても二重に保存されないよう、候補ごとに `import_key` を付けます（[database.md §3](database.md#3-制約と索引)）。

## 5. 再生成と編集の保護

- 再生成の結果は、すぐに上書きせず「新しい版の候補」として表示します。
- ブロックの `origin` が `user`、または生成後に編集されたブロックは、既定で**残す**側を選択した状態で比較画面に出します。
- 保存のたびに `note_revisions` に版を残し、いつでも前の版に戻せます。

## 6. 版の移行

- `schemaVersion` を上げるときは、`content/migrate.ts` に「v1 → v2」の変換関数とテストを追加します。
- DB 内の古い版は読み込み時に変換し、一括書き換えは行いません（必要になったら移行スクリプトを別途用意）。
