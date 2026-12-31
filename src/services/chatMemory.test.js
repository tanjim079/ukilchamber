import { expect, it } from 'vitest';
import { recentHistory } from './chatMemory';

it('keeps only the latest four exchanges in order, without source metadata', () => {
  const turns = Array.from({ length: 6 }, (_, i) => ({
    question: String(i),
    answer: 'উত্তর',
    sources: [{ number: '107', urls: ['private'] }],
  }));
  expect(recentHistory(turns)).toEqual(
    ['2', '3', '4', '5'].map((question) => ({ question, answer: 'উত্তর', sections: ['107'] }))
  );
  expect(recentHistory([])).toEqual([]);
});
it('bounds long messages without changing the visible chat', () => {
  const turn = { question: 'x'.repeat(1200), answer: 'ক'.repeat(1500), sources: [] };
  const [sent] = recentHistory([turn]);
  expect(sent.question).toHaveLength(360);
  expect(sent.answer).toHaveLength(500);
  expect(turn.answer).toHaveLength(1500);
});
