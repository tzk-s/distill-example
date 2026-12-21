// 取り込みと保存の上限（docs/security.md §2.3「過大な入力」、docs/content-schema.md）。
// 画面の表示・プロンプトの説明・検証のすべてがこの値を参照する。
export const LIMITS = {
  /** 貼り付ける原文の最大文字数 */
  sourceText: 200_000,
  sourceTitle: 200,
  sourceMemo: 2_000,
  /** 取り込み JSON の最大サイズ（UTF-8 のバイト数） */
  importJsonBytes: 1_000_000,
  /**
   * 画面から復元できるエクスポートの最大サイズ（バイト）。Server Actions の上限（next.config.ts の 2 MB）より小さくする。
   * これより大きいファイルは、コマンド（npm run restore:json）で復元する（docs/operations.md）
   */
  restoreFileBytes: 1_800_000,
  /**
   * ChatGPT・Claude のエクスポートの取り込み。conversations.json の最大サイズ（バイト）と、1 回に送る会話の数・大きさ。
   * 1 回に送る大きさは Server Actions の上限（next.config.ts の 2 MB）より小さくする
   */
  chatExportJsonBytes: 300_000_000,
  chatImportBatch: 20,
  chatImportBatchBytes: 1_500_000,
  /** 1 回の取り込みで返せるノートの候補の数 */
  notesPerImport: 10,
  title: 80,
  conclusion: 300,
  keyPointsMin: 1,
  keyPointsMax: 7,
  keyPoint: 200,
  blocks: 200,
  headingText: 100,
  markdown: 20_000,
  code: 20_000,
  codeLanguage: 30,
  codeFilename: 200,
  codeAnnotations: 50,
  annotationNote: 500,
  tableColumns: 10,
  tableRows: 100,
  tableCell: 500,
  caption: 200,
  /** steps（処理の順序のカード図）。1 枚だけでは順序にならないので 2 枚から */
  stepsMin: 2,
  stepsMax: 12,
  stepLabel: 100,
  stepDetail: 500,
  stepActor: 50,
  /** mermaid の図のテキスト。大きすぎる図は読めず、描画も重いので抑える */
  mermaidCode: 5_000,
  mermaidAlt: 500,
  /** interactive（教材） */
  interactiveTitle: 100,
  interactiveDescription: 500,
  traceText: 2_000,
  traceItems: 10,
  traceItem: 500,
  suggestions: 10,
  suggestionText: 100,
  techVersions: 20,
  techText: 100,
  references: 20,
  url: 2_000,
  reviewQuestions: 10,
  reviewText: 2_000,
  /** 1 つのノートの、有効な復習の問題の数 */
  reviewItemsPerNote: 30,
  /** 実装経験の記録 */
  practiceProject: 100,
  practiceDescription: 2_000,
  practiceLogsPerNote: 50,
  /** 自分の説明への AI の評価（貼り付け）の最大サイズ（バイト）と、項目ごとの上限 */
  feedbackJsonBytes: 50_000,
  feedbackItems: 10,
  feedbackItem: 500,
  feedbackText: 2_000,
  /** 復習画面に一度に出す問題の数 */
  reviewSession: 20,
  /** 自分で書く説明（self_explanations.body） */
  selfExplanation: 4_000,
  /** 版の履歴の画面に出す数（新しい順） */
  revisionsShown: 50,
  /** 編集画面から送る内容の最大サイズ（UTF-8 のバイト数）。取り込み JSON と同じにする */
  editJsonBytes: 1_000_000,
  /** タグ・カテゴリー（M4）。カテゴリーは「React/Hooks/useEffect」のように / で階層を書く */
  /** AI の提案（suggestionText）と同じ長さまで */
  tagName: 100,
  tagAliases: 20,
  tagsPerNote: 20,
  categoryName: 50,
  categoryDepth: 5,
  categoriesPerNote: 10,
  /** 理解度に添える一言（understanding_records.comment） */
  understandingComment: 500,
  /** ホームに出す「まだ分からないこと」の数 */
  openQuestionsShown: 10,
  /** ノート一覧・届いた会話の 1 ページの件数（2026-11-28 に決定） */
  pageSize: 20,
  /** 検索語の最大文字数 */
  searchQuery: 100,
} as const;
