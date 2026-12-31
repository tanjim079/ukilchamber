// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { filterLawyers } from '../src/utils/filterLawyers';
import { hide, screen, show, startBackend, userEvent } from './helpers';

const LIST = 'GET /rest/v1/lawyers';
let api;
let errors;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  hide();
  await api.set({});
  // The render loop showed up as this React error.
  expect(errors.mock.calls.flat().join(' ')).not.toMatch(/Maximum update depth/);
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const skeletons = () => document.querySelectorAll('.animate-pulse').length;

describe('lawyer list', () => {
  it('shows a loading state, without a render loop, until a slow response arrives', async () => {
    await api.set({ delay: { [LIST]: 700 } });
    await show('/lawyers');
    expect(skeletons()).toBeGreaterThan(0);
    expect(screen.queryByText('No lawyers found')).toBeNull();
    expect(await screen.findByText('Test Lawyer')).toBeTruthy();
    expect(skeletons()).toBe(0);
  });

  it('keeps a search entered while loading, and can clear it', async () => {
    await api.set({ delay: { [LIST]: 500 } });
    await show('/lawyers');
    await userEvent.type(screen.getByPlaceholderText(/Search by name/), 'nofee{Enter}');
    expect(await screen.findByText('Nofee Lawyer')).toBeTruthy();
    expect(screen.queryByText('Test Lawyer')).toBeNull();
    await userEvent.click(screen.getByText('Filters'));
    await userEvent.click(screen.getByText('Clear Filters'));
    expect(screen.getByText('Test Lawyer')).toBeTruthy();
  });

  it('says "no lawyers" only for a real empty result', async () => {
    await api.set({ empty: ['lawyers'] });
    await show('/lawyers');
    expect(await screen.findByText('No lawyers found')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([['server error', 500], ['network failure', 'network']])(
    'reports a %s and recovers on retry',
    async (_, failure) => {
      await api.set({ fail: { [LIST]: failure } });
      await show('/lawyers');
      const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
      expect(alert.textContent).toContain('আইনজীবীদের তালিকা আনা যায়নি');
      expect(screen.queryByText('No lawyers found')).toBeNull();
      await api.set({});
      await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
      expect(await screen.findByText('Test Lawyer')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    }
  );
});

describe('filterLawyers', () => {
  const lawyers = [
    { id: 1, first_name: 'Rina', specialization: 'Tax Law', experience: '3', location: 'Dhaka, Bangladesh', consultation_fee: 800, rating: 4.5 },
    { id: 2, first_name: 'Kamal', specialization: 'Family Law', experience: 20, location: 'Khulna, Bangladesh', consultation_fee: 2500 },
  ];
  const ids = (filters) => filterLawyers(lawyers, filters).map((l) => l.id);
  it.each([
    [{}, [1, 2]],
    [{ searchQuery: 'RINA' }, [1]],
    [{ searchQuery: 'khulna' }, [2]],
    [{ specialization: 'tax law' }, [1]],
    [{ experience: '15-plus' }, [2]],
    [{ location: 'Khulna, Bangladesh' }, [2]],
    [{ priceRange: '500-1000' }, [1]],
    [{ priceRange: '2000-plus' }, [2]],
    [{ rating: '4-5' }, [1]],
    [{ searchQuery: 'law', specialization: 'Family Law' }, [2]],
  ])('%o keeps %o', (filters, expected) => expect(ids(filters)).toEqual(expected));
});
