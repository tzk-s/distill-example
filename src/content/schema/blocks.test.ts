import { describe, expect, it } from 'vitest';
import { LIMITS } from './limits';
import { BlockSchema, mermaidDiagramType } from './blocks';

function issues(value: unknown): string[] {
  const r = BlockSchema.safeParse(value);
  return r.success ? [] : r.error.issues.map(i => `${i.path.join('.')}：${i.message}`);
}

describe('steps', () => {
  const step = (label: string) => ({ label });

  it('2 個以上の手順を受け付け、direction の既定は vertical', () => {
    const r = BlockSchema.safeParse({ type: 'steps', steps: [step('a'), step('b')] });
    expect(r.success && r.data).toMatchObject({ type: 'steps', direction: 'vertical' });
  });

  it('手順が 1 個だけ、または上限を超えると弾く', () => {
    expect(issues({ type: 'steps', steps: [step('a')] })[0]).toMatch(/^steps：2 個以上/);
    const many = Array.from({ length: LIMITS.stepsMax + 1 }, (_, i) => step(`s${i}`));
    expect(issues({ type: 'steps', steps: many })[0]).toMatch(/以内/);
  });

  it('label が空なら弾く。空白だけの detail は省略とみなす', () => {
    expect(issues({ type: 'steps', steps: [step(' '), step('b')] })[0]).toMatch(
      /^steps\.0\.label：空にできません/,
    );
    const r = BlockSchema.safeParse({
      type: 'steps',
      steps: [{ label: 'a', detail: '  ' }, step('b')],
    });
    expect(r.success && r.data.type === 'steps' && r.data.steps[0]?.detail).toBeUndefined();
  });
});

describe('mermaid', () => {
  const ok = { type: 'mermaid', code: 'flowchart TD\n  A --> B', alt: 'A から B へ進む' };

  it('許した種類の図と alt があれば受け付ける', () => {
    expect(issues(ok)).toEqual([]);
    expect(issues({ ...ok, code: '%% メモ\n\nsequenceDiagram\n  A->>B: hi' })).toEqual([]);
  });

  it('alt がなければ弾く（図が描けないときの代わりになるため）', () => {
    expect(issues({ type: 'mermaid', code: ok.code })[0]).toMatch(/^alt：/);
  });

  it('許していない種類の図は弾く', () => {
    expect(issues({ ...ok, code: 'C4Context\n  Person(a, "A")' })[0]).toMatch(
      /^code：使えない図の種類です（C4Context）/,
    );
  });

  it('設定の上書き（init ディレクティブ・frontmatter）は弾く', () => {
    expect(
      issues({ ...ok, code: "%%{init: {'securityLevel': 'loose'}}%%\nflowchart TD\n  A --> B" }),
    ).toContainEqual(expect.stringMatching(/図の設定/));
    expect(
      issues({ ...ok, code: '---\nconfig:\n  securityLevel: loose\n---\nflowchart TD\n  A --> B' }),
    ).toContainEqual(expect.stringMatching(/図の設定/));
  });

  it('線の記号の --- は設定とみなさない', () => {
    expect(issues({ ...ok, code: 'flowchart LR\n  A --- B' })).toEqual([]);
  });

  it('図の種類は、コメントと空行を飛ばした最初の語', () => {
    expect(mermaidDiagramType('\n%% x\n  stateDiagram-v2\n  [*] --> A')).toBe('stateDiagram-v2');
    expect(mermaidDiagramType('')).toBe('');
  });
});

describe('mermaid の HTML のタグ', () => {
  const base = { type: 'mermaid', alt: '説明' };
  it.each([
    'flowchart LR\n  A["<img src=x onerror=alert(1)>"] --> B',
    'flowchart LR\n  A["</b>"] --> B',
    'sequenceDiagram\n  A->>B: <script>x</script>',
    'flowchart LR\n  A["<!-- x -->"] --> B',
    'flowchart LR\n  A["<<img src=x onerror=alert(1)>"] --> B',
  ])('弾く：%s', code => {
    expect(issues({ ...base, code })).toContainEqual(
      expect.stringMatching(/HTML のタグは使えません/),
    );
  });
  it.each([
    'flowchart LR\n  A <--> B',
    'classDiagram\n  class Shape\n  <<interface>> Shape',
    'flowchart LR\n  A["a < b"] --> B["Array#lt;T#gt;"]',
  ])('受け付ける：%s', code => {
    expect(issues({ ...base, code })).toEqual([]);
  });
});

describe('保存済みのノートを読むとき（StoredBlockSchema）', () => {
  it('教材や図の決まりに合わなくなったブロックがあっても、ノート全体は読める', async () => {
    const { NoteDocument } = await import('./note-document');
    const r = NoteDocument.safeParse({
      schemaVersion: 1,
      title: 't',
      summary: { conclusion: 'c', keyPoints: ['k'] },
      blocks: [
        {
          type: 'interactive',
          component: 'react-xxx',
          componentVersion: 9,
          title: '古い教材',
          props: {},
        },
        { type: 'mermaid', code: 'C4Context\n  x', alt: '説明' },
      ],
    });
    expect(r.success).toBe(true);
  });
});
