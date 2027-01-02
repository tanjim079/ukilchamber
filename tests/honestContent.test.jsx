// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { within } from '@testing-library/dom';
import { translations } from '../src/translations';
import { hide, IDS, screen, show, startBackend } from './helpers';

let api;
beforeAll(async () => {
  api = await startBackend();
});
afterEach(() => {
  hide();
  localStorage.clear();
});
afterAll(() => api.stop());

const card = async (name) => within((await screen.findByText(name)).closest('.border'));

it('a lawyer card shows real values, and says so when there are none', async () => {
  await show('/lawyers');
  const complete = await card('Test Lawyer');
  expect(complete.getByText('৳700')).toBeTruthy();
  expect(complete.getByText('সাপ্তাহিক সময় দেওয়া আছে')).toBeTruthy();
  const incomplete = await card('Nofee Lawyer');
  expect(incomplete.getByText('ফি জানানো হয়নি')).toBeTruthy();
  for (const c of [complete, incomplete]) {
    expect(c.getByText('এখনও রিভিউ নেই')).toBeTruthy();
    expect(c.queryByText(/5\.0|৳500|^\(0\)$/)).toBeNull();
  }
});

it('a lawyer profile does not show a zero rating or fee', async () => {
  await show(`/lawyers/${IDS.lawyerWithoutFee}`);
  expect(await screen.findByText('এখনও রিভিউ নেই')).toBeTruthy();
  expect(screen.getByText(/পরামর্শ ফি/).textContent).toBe('পরামর্শ ফি: ফি জানানো হয়নি');
});

it.each(['en', 'bn'])('public pages make no unsupported claim (%s)', async (language) => {
  localStorage.setItem('language', language);
  for (const page of ['/', '/faq', '/help']) {
    await show(page);
    // Open every answer, one at a time, and read them all.
    let text = document.body.textContent;
    for (const question of document.querySelectorAll('main h3, .container h3')) {
      const button = question.closest('button') || question.querySelector('button');
      if (!button) continue;
      button.click();
      await new Promise((done) => setTimeout(done));
      text += document.body.textContent;
    }
    expect(text).not.toMatch(/10K|1K\+|98%|PayPal|24\/7|encrypted|vetted|full refund|confirmation email|thousands|যাচাই করা|হাজার হাজার/i);
    hide();
  }
});

it('both languages have the same texts', () => {
  expect(Object.keys(translations.bn).sort()).toEqual(Object.keys(translations.en).sort());
});
