import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = fileURLToPath(new URL('./src', import.meta.url));
// server-only は Next.js の外で読み込むと例外を投げるため、テストでは空のモジュールに差し替える
const serverOnlyStub = fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url));

export default defineConfig({
  resolve: {
    alias: { '@': src, 'server-only': serverOnlyStub },
  },
  test: {
    // 公開しているのは DB を使わない単体テストだけ（DB と E2E のテストは excerpts/ にある抜粋）
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
