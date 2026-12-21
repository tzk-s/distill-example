import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

// 本体と同じ設定。excerpts/ は読むための抜粋なので対象外。
const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  prettier,
  {
    rules: {
      // if 文などは必ず波括弧を使う（コーディング規約）
      curly: ['error', 'all'],
      '@typescript-eslint/no-explicit-any': 'error',
      // 非 Null アサーションは根拠がある場合だけ。使うときはコメントで理由を書く
      '@typescript-eslint/no-non-null-assertion': 'warn',
      // pages/ を使わない（App Router の本体から一部だけを写した）ので、pages/ を前提にした規則を外す
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
  {
    ignores: ['node_modules/**', 'excerpts/**'],
  },
];

export default config;
