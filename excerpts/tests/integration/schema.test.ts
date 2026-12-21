// テスト用 DB（distill_test）に対して、制約が設計どおりに働くかを確かめる結合テスト。
// 実行前に `TEST_DATABASE_URL` を設定し、マイグレーションを適用しておく（docs/development.md）。
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@/generated/prisma/client';

const url = process.env['TEST_DATABASE_URL'];
if (url === undefined) {
  throw new Error('TEST_DATABASE_URL を設定してください（例：postgresql://…/distill_test）');
}
if (!url.includes('test')) {
  // 開発用・本番用の DB を誤って消さないための安全装置
  throw new Error('TEST_DATABASE_URL のデータベース名には test を含めてください');
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function createUser(email: string) {
  return db.user.create({ data: { email } });
}

const hash = (c: string) => c.repeat(64);

describe('DB スキーマの制約', () => {
  beforeEach(async () => {
    // 子テーブルから順に消す（外部キーの Restrict を避ける）
    await db.note.deleteMany();
    await db.source.deleteMany();
    await db.user.deleteMany();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('同じ利用者が同じ原文を 2 回登録できない（content_hash の一意制約）', async () => {
    const user = await createUser('a@example.test');
    const data = {
      userId: user.id,
      kind: 'chat_paste' as const,
      rawText: '会話',
      contentHash: hash('a'),
    };
    await db.source.create({ data });
    await expect(db.source.create({ data })).rejects.toThrow();
  });

  it('別の利用者なら同じ原文を登録できる', async () => {
    const a = await createUser('a@example.test');
    const b = await createUser('b@example.test');
    const base = { kind: 'chat_paste' as const, rawText: '会話', contentHash: hash('a') };
    await db.source.create({ data: { ...base, userId: a.id } });
    await expect(db.source.create({ data: { ...base, userId: b.id } })).resolves.toBeDefined();
  });

  it('同じ取り込み候補（import_key）でノートを二重に作れない。手で作ったノート（NULL）は複数作れる', async () => {
    const user = await createUser('a@example.test');
    const base = {
      userId: user.id,
      title: 'useEffect の依存配列',
      learnedOn: new Date('2026-11-25'),
      document: { schemaVersion: 1 },
      schemaVersion: 1,
    };
    await db.note.create({ data: { ...base, importKey: hash('b') } });
    await expect(db.note.create({ data: { ...base, importKey: hash('b') } })).rejects.toThrow();
    await db.note.create({ data: base });
    await expect(db.note.create({ data: base })).resolves.toBeDefined();
  });

  it('ノートが参照している原文は削除できない', async () => {
    const user = await createUser('a@example.test');
    const source = await db.source.create({
      data: { userId: user.id, kind: 'chat_paste', rawText: '会話', contentHash: hash('c') },
    });
    await db.note.create({
      data: {
        userId: user.id,
        sourceId: source.id,
        title: 't',
        learnedOn: new Date('2026-11-25'),
        document: {},
        schemaVersion: 1,
      },
    });
    await expect(db.source.delete({ where: { id: source.id } })).rejects.toThrow();
  });

  it('理解度は 1〜5 の範囲外を保存できない（CHECK 制約）', async () => {
    const user = await createUser('a@example.test');
    const base = {
      userId: user.id,
      title: 't',
      learnedOn: new Date(),
      document: {},
      schemaVersion: 1,
    };
    await expect(db.note.create({ data: { ...base, understandingLevel: 6 } })).rejects.toThrow();
    await expect(
      db.note.create({ data: { ...base, understandingLevel: 3 } }),
    ).resolves.toBeDefined();
  });

  it('検索用のトライグラム索引で部分一致検索ができる', async () => {
    const user = await createUser('a@example.test');
    await db.note.create({
      data: {
        userId: user.id,
        title: 'useEffect の依存配列',
        searchText: 'Effect はレンダリング結果の反映後に副作用を実行する',
        learnedOn: new Date(),
        document: {},
        schemaVersion: 1,
      },
    });
    const hits = await db.note.findMany({
      where: { userId: user.id, searchText: { contains: '副作用', mode: 'insensitive' } },
    });
    expect(hits).toHaveLength(1);
  });
});
