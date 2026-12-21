import { describe, expect, it } from 'vitest';
import { raceRequests, runRace } from './model';

const requests = raceRequests('React', 'Next.js');

describe('検索リクエストの競合の模型', () => {
  it('先に送った検索の応答が後から届く順番になっている', () => {
    const [first, second] = requests;
    expect(first && second && first.sentAt < second.sentAt).toBe(true);
    expect(first && second && first.sentAt + first.delay > second.sentAt + second.delay).toBe(true);
  });

  it('バグ版では、遅れて届いた古い応答が新しい結果を上書きする', () => {
    const r = runRace(requests, 'bug');
    expect(r.input).toBe('Next.js');
    expect(r.shownQuery).toBe('React');
    expect(r.matches).toBe(false);
    expect(r.events.map(e => [e.kind, e.request])).toEqual([
      ['send', 1],
      ['send', 2],
      ['shown', 2],
      ['overwritten', 1],
    ]);
    expect(r.summary).toMatch(/^古い結果で上書きされました。/);
  });

  it('修正版では、前の検索の応答を無視して最新の結果を表示する', () => {
    const r = runRace(requests, 'fixed');
    expect(r.shownQuery).toBe('Next.js');
    expect(r.matches).toBe(true);
    expect(r.events.map(e => [e.kind, e.request])).toEqual([
      ['send', 1],
      ['cleanup', 1],
      ['send', 2],
      ['shown', 2],
      ['ignored', 1],
    ]);
    expect(r.summary).toBe('古い応答を無視し、最新の「Next.js」の結果を表示しました。');
  });

  it('出来事は時刻の順に並ぶ', () => {
    for (const mode of ['bug', 'fixed'] as const) {
      const at = runRace(requests, mode).events.map(e => e.at);
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
  });

  it('応答が送った順に届けば、バグ版でも最新の結果になる', () => {
    const r = runRace(
      [
        { id: 1, query: 'React', sentAt: 0, delay: 100 },
        { id: 2, query: 'Next.js', sentAt: 200, delay: 100 },
      ],
      'bug',
    );
    expect(r.matches).toBe(true);
    expect(r.summary).toBe('最新の「Next.js」の結果を表示しました。');
  });
});
