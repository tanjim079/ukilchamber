// @vitest-environment jsdom
// What the public pages say, the lawyer directory, the assistant, and the list of practice areas.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';
import { areaName, areaOf, areaOptions, SPECIALIZATIONS } from '../src/data/specializations';
import articles, { isReviewed as articleReviewed } from '../src/data/articles';
import { findHelp, HELP, TOPICS } from '../src/data/help';
import reviewedNotes from '../src/data/reviewedNotes.json';
import { isReviewed, publishedNotes } from '../src/services/leaseSearch';
import { translations } from '../src/translations';
import { EXPERIENCE, FEES, filterLawyers } from '../src/utils/filterLawyers';

let api;
beforeAll(async () => { api = await startBackend(); });
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { hide(); localStorage.clear(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); await api.set({}); await signOut(); vi.restoreAllMocks(); });
afterAll(() => api.stop());

const LIST = 'GET /rest/v1/lawyers';
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? files(`${dir}/${f}`) : [`${dir}/${f}`]));
const source = files('src').filter((f) => /\.(jsx?|json)$/.test(f) && !/\.test\./.test(f));
const html = readFileSync('index.html', 'utf8');

describe('no sample or made-up content', () => {
  it('nothing in the code of the site is sample data', () => {
    const bad = /lorem ipsum|placeholder\.(com|png|jpe?g)|via\.placeholder|randomuser|picsum|john\.?doe|jane\.?doe|mockData|mockApi|example\.com|555-|\+1[ -]?\(?\d{3}/i;
    expect(source.filter((f) => bad.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('no fallback turns a missing fee, rating or experience into a number', () => {
    const bad = /(consultation_?fee|rating|reviews?(_count)?|experience)\s*(\|\||\?\?)\s*["']?[1-9]/i;
    expect(source.filter((f) => bad.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it.each(['en', 'bn'])('no text promises what nobody can prove (%s)', (lang) => {
    const claims = /\b(guarantee|24\/7|100%|best lawyers|top[- ]rated|trusted by|vetted|end-to-end|encrypted|instant(ly)? (answer|refund|confirm)|money[- ]back guarantee|free consultation)|\d+[,\d]*\+ ?(lawyers|clients|cases)|নিশ্চয়তা|শতভাগ|সেরা আইনজীবী|২৪\/৭|সর্বাধিক বিশ্বস্ত|হাজার হাজার|বিনামূল্যে পরামর্শ/i;
    const found = Object.entries(translations[lang]).filter(([, text]) => claims.test(String(text).normalize('NFC')) && !/\bno guarantee|not .*guarantee|নিশ্চয়তা (নেই|দেওয়া হয় না)/i.test(text));
    expect(found).toEqual([]);
  });
  it('the head of the page is valid and promises only what exists', () => {
    const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
    expect(data['@context']).toMatch(/schema\.org/);
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|review/i);
    expect(html).not.toMatch(/নিরাপদ|ডকুমেন্ট ব্যবস্থাপনা|মামলা পরিচালনা/);
  });
  it('articles and legal notes: what has no review is not published', () => {
    expect(articles.filter((a) => !articleReviewed(a))).toEqual([]);
    expect(Object.values(reviewedNotes).filter((n) => !isReviewed(n))).toEqual([]);
    expect(Object.keys(publishedNotes)).toEqual(Object.keys(reviewedNotes));
    const ok = { review: { by: 'X', on: '2026-12-01' }, sources: [{ title: 'a', url: 'b' }] };
    expect(articleReviewed(ok)).toBe(true);
    for (const bad of [{ ...ok, review: null }, { ...ok, review: { by: '', on: '2026-12-01' } }, { ...ok, review: { by: 'X', on: 'soon' } }, { ...ok, sources: [] }]) expect(articleReviewed(bad)).toBe(false);
  });
  it('the blog says that there is nothing yet, and shows no sample', async () => {
    await show('/blog');
    expect(await screen.findByText(translations.bn.blogEmpty)).toBeTruthy();
    expect(document.querySelectorAll('main article')).toHaveLength(0);
  });
  it('a public page asks only for the public columns', async () => {
    await api.log();
    await show('/lawyers');
    await screen.findByText('Test Lawyer');
    hide();
    await show(`/lawyers/${IDS.lawyer}`);
    await screen.findByRole('heading', { name: 'Test Lawyer' });
    const asked = (await api.log()).filter((r) => r.p === '/rest/v1/lawyers');
    expect(asked).toHaveLength(2);
    for (const r of asked) expect(decodeURIComponent(r.s)).not.toMatch(/email|phone|address|nid|approval_reason|select=\*/);
    expect(document.head.innerHTML + document.title).not.toMatch(/@example\.test/);
  });
});

describe('practice areas', () => {
  it('has unique ids and names, and knows older spellings without guessing', () => {
    const labels = SPECIALIZATIONS.flatMap((s) => [...new Set([s.id, s.en, s.bn, ...(s.also || [])].map((x) => x.normalize('NFC').toLowerCase()))]);
    expect(new Set(labels).size).toBe(labels.length);
    expect(['  tax   LAW ', 'কর আইন', 'Labour Law'].map((x) => areaOf(x)?.id)).toEqual(['tax', 'tax', 'labor']);
    expect(['Property Law', 'Advocate', '', null, 'Tax & Family'].map(areaOf)).toEqual([null, null, null, null, null]);
    expect([areaName('Tax Law', 'bn'), areaName('Property Law', 'bn')]).toEqual(['কর আইন', 'Property Law']);
  });
  it('a form keeps a text that is not in the list, so a save does not change it', () => {
    expect(areaOptions('Property Law', 'bn').at(-1)).toEqual(['Property Law', 'Property Law']);
    expect(areaOptions('Tax Law', 'bn')).toHaveLength(SPECIALIZATIONS.length);
    expect(areaOptions('', 'en').map(([value]) => value)).toEqual(SPECIALIZATIONS.map((s) => s.en));
  });
  it('sign-up, profile and filter offer the same list', async () => {
    const offered = async (path, label) => {
      await show(path);
      const select = await waitFor(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent === 'কর আইন')); expect(s, label).toBeTruthy(); return s; });
      const names = [...select.options].map((o) => o.textContent).filter((x) => SPECIALIZATIONS.some((s) => s.bn === x));
      hide();
      return names;
    };
    const all = SPECIALIZATIONS.map((s) => s.bn);
    expect(await offered('/lawyers?area=tax', 'directory')).toEqual(all);
    expect(await offered('/lawyer-signup', 'sign-up')).toEqual(all);
    await signIn('lawyer');
    expect(await offered('/lawyer/edit-profile', 'profile')).toEqual(all);
  });
});

describe('the directory', () => {
  const many = Array.from({ length: 23 }, (_, i) => ({ id: `00000000-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`, first_name: 'Person', last_name: `N${i}`, specialization: i % 2 ? 'Tax Law' : 'Property Law', experience: String(i), consultation_fee: i * 100, availability: {}, approval_status: 'approved' }));
  const names = () => [...document.querySelectorAll('h3')].map((h) => h.textContent).filter((n) => n.startsWith('Person'));
  const at = () => window.location.search;

  it('ranges do not overlap, and unknown is in none', () => {
    const one = (values) => filterLawyers([{ id: 1, ...values }], {}).length;
    expect(one({})).toBe(1);
    for (const [ranges, key, field] of [[EXPERIENCE, 'experience', 'experience'], [FEES, 'fee', 'consultation_fee']]) {
      const hits = (value) => Object.keys(ranges).filter((r) => filterLawyers([{ id: 1, [field]: value }], { [key]: r }).length);
      for (const edge of Object.values(ranges).map((r) => r[0]).filter(Boolean)) expect(hits(edge), `${field} ${edge}`).toHaveLength(1);
      expect([hits(null), hits(''), hits('many')]).toEqual([[], [], []]);
    }
    expect(filterLawyers([{ id: 1, consultation_fee: 0 }], { fee: '0-500' })).toEqual([]); // zero means not given
    expect(filterLawyers([{ id: 1, experience: '১২ বছর' }], { experience: '10-15' })).toHaveLength(1);
    expect(filterLawyers([{ id: 1, specialization: 'Property Law' }], { area: 'other' })).toHaveLength(1);
  });

  it('filters, pages and resets live in the address; changing a filter starts at page one', async () => {
    await api.set({ answer: { [LIST]: many } });
    await show('/lawyers?page=3');
    await waitFor(() => expect(names()).toEqual(['Person N20', 'Person N21', 'Person N22']));
    await userEvent.click(screen.getByText('ফিল্টার'));
    fireEvent.change(screen.getByRole('combobox', { name: translations.bn.allSpecializations }), { target: { value: 'tax' } });
    fireEvent.change(screen.getByRole('combobox', { name: translations.bn.allExperience }), { target: { value: '15-plus' } });
    await userEvent.click(screen.getByText('ফিল্টার দিন'));
    expect(names()).toEqual(['Person N15', 'Person N17', 'Person N19', 'Person N21']);
    expect(at()).toBe('?area=tax&experience=15-plus');
    await userEvent.click(screen.getByText('ফিল্টার মুছুন'));
    expect(at()).toBe('');
    expect(names()).toHaveLength(10);
    await act(async () => { window.history.back(); await new Promise((done) => setTimeout(done, 50)); });
    await waitFor(() => expect(names()).toHaveLength(4));
  });

  it('an address with unknown values shows the whole list instead of nothing', async () => {
    await api.set({ answer: { [LIST]: many } });
    await show('/lawyers?area=nonsense&fee=free&page=99&size=7');
    await waitFor(() => expect(names()).toEqual(['Person N20', 'Person N21', 'Person N22']));
  });

  it('a late answer for one lawyer never appears on the page of another', async () => {
    await api.set({ delay: { [LIST]: 300 } });
    await show(`/lawyers/${IDS.lawyer}`);
    await act(async () => { window.history.pushState(null, '', `/lawyers/${IDS.lawyerWithoutFee}`); window.dispatchEvent(new PopStateEvent('popstate')); await new Promise((done) => setTimeout(done, 20)); });
    await screen.findByRole('heading', { name: 'Nofee Lawyer' });
    await new Promise((done) => setTimeout(done, 350));
    expect(screen.queryByRole('heading', { name: 'Test Lawyer' })).toBeNull();
  });

  it('a profile that is not there is not an error, and an error is not "not there"', async () => {
    await show('/lawyers/99999999-9999-4999-8999-999999999999');
    expect(await screen.findByText(translations.bn.lawyerNotFound)).toBeTruthy();
    hide();
    await api.set({ fail: { [LIST]: 500 } });
    await show(`/lawyers/${IDS.lawyer}`);
    expect((await screen.findByRole('alert')).textContent).toContain(translations.bn.loadFailed);
    expect(screen.queryByText(translations.bn.lawyerNotFound)).toBeNull();
    await api.set({});
    await userEvent.click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
    expect(await screen.findByRole('heading', { name: 'Test Lawyer' })).toBeTruthy();
  });
});

describe('website help', () => {
  it('has every text in both languages and a topic that exists', () => {
    for (const h of HELP) {
      for (const lang of ['en', 'bn']) expect(h.q[lang] && h.a[lang], h.id).toBeTruthy();
      expect(TOPICS, h.id).toContain(h.topic);
    }
  });
  it.each([
    ['How do I book a lawyer?', 'book'], ['I want to cancel my booking', 'cancel'], ['change the time of my appointment', 'reschedule'],
    ['কীভাবে আইনজীবীর পরামর্শ বুক করব?', 'book'], ['পাসওয়ার্ড ভুলে গেছি', 'password'], ['অ্যাকাউন্ট ডিলিট করব কীভাবে', 'delete'], ['রিফান্ড কীভাবে পাব', 'cancel'],
  ])('%s → %s', (question, id) => expect(findHelp(question).map((h) => h.id)).toContain(id));
  it.each(['What is the weather?', 'hello', 'ধারা ১০৭ কী'])('finds nothing for "%s"', (q) => expect(findHelp(q)).toEqual([]));
  it('the letter ড় written in two ways is the same', () => {
    const q = 'পাসওয়ার্ড বদলাব';
    expect(findHelp(q.normalize('NFD')).map((h) => h.id)).toEqual(findHelp(q.normalize('NFC')).map((h) => h.id));
    expect(findHelp(q)).not.toEqual([]);
  });
});

describe('মুহুরীAI', () => {
  const T = translations.bn;
  const ask = async (question) => {
    fireEvent.change(await screen.findByLabelText(T.yourQuestion), { target: { value: question } });
    await userEvent.click(screen.getByRole('button', { name: 'পাঠান' }));
  };
  const mode = (name) => userEvent.click(within(screen.getByRole('group', { name: T.assistantTitle })).getByRole('button', { name }));
  const log = () => screen.getByRole('log').textContent;
  const testNotes = () => vi.stubEnv('VITE_LEGAL_SOURCES', 'test');

  it('as published: website help answers, the legal part says that it has no reviewed sources', async () => {
    await show('/legal-assistant');
    await ask('কীভাবে আইনজীবীর পরামর্শ বুক করব?');
    await waitFor(() => expect(log()).toContain(HELP.find((h) => h.id === 'book').a.bn));
    await mode(T.modeLegal);
    expect(await screen.findByText(T.noLegalSources)).toBeTruthy();
    expect(screen.getByLabelText(T.yourQuestion).disabled).toBe(true);
    expect(screen.getByRole('link', { name: T.officialLaws }).href).toBe('https://bdlaws.minlaw.gov.bd/');
    expect(log()).not.toContain('কীভাবে আইনজীবীর পরামর্শ বুক করব?'); // the other mode's talk stays there
    expect(screen.queryByText(T.testSources)).toBeNull();
  });

  it('test sources are marked, and an answer names source, country and that no lawyer reviewed it', async () => {
    testNotes();
    await show('/legal-assistant');
    await mode(T.modeLegal);
    expect(await screen.findByText(T.testSources)).toBeTruthy();
    await ask('সম্পত্তি হস্তান্তর আইন ধারা ১০৭');
    await screen.findByText(T.foundInNotes);
    expect(log()).toMatch(/§ 107/);
    expect(log()).toContain(T.notReviewed);
    expect(screen.queryByText(T.writtenByAi)).toBeNull();
    expect(screen.getAllByRole('link', { name: /bdlaws/ })[0].href).toMatch(/^https?:\/\/bdlaws\.minlaw\.gov\.bd/);
    for (const [q, text] of [['শ্রম আইন ধারা ১১৭', T.legalAmbiguous], ['ভাড়াটিয়াকে উচ্ছেদ করব কীভাবে, আমার বাসা', T.legalCase], ['ইজারা নিয়ে লিখুন x@y.test', T.legalPrivate], ['lease of a car', T.noLegalAnswer]]) {
      await ask(q);
      await waitFor(() => expect(log()).toContain(text));
    }
  });

  it('asks which one is meant when a question fits the other mode', async () => {
    testNotes();
    await show('/legal-assistant');
    await ask('ইজারা আইন কী?');
    expect(await screen.findByText(T.modeQuestion)).toBeTruthy();
    await userEvent.click(within(screen.getByRole('log')).getByRole('button', { name: T.modeLegal }));
    expect(screen.getByLabelText(T.yourQuestion).value).toBe('ইজারা আইন কী?');
    await ask('আমার বুকিং বাতিল করব কীভাবে?');
    expect(await screen.findByText(T.modeQuestion)).toBeTruthy();
  });

  it('sends nothing anywhere by default, keeps nothing on the device, and forgets at another sign-in', async () => {
    testNotes();
    await signIn('client');
    await show('/legal-assistant');
    await api.log();
    const sent = vi.spyOn(globalThis, 'fetch');
    await ask('hidden question about booking');
    await mode(T.modeLegal);
    await ask('what is a lease');
    await screen.findByText(T.foundInNotes);
    expect(sent).not.toHaveBeenCalled();
    expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toMatch(/hidden question|what is a lease/);
    await act(async () => { await signOut(); });
    await waitFor(() => expect(log()).not.toMatch(/hidden question|what is a lease/));
  });

  it('opens in the corner with the same two modes in English', async () => {
    localStorage.setItem('language', 'en');
    await show('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Open the assistant' }));
    await userEvent.click(await screen.findByRole('button', { name: 'How do I book a lawyer?' }));
    await waitFor(() => expect(log()).toContain(HELP.find((h) => h.id === 'book').a.en));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('log')).toBeNull();
  });
});

