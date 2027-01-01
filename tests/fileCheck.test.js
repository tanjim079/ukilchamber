// What a file is, by its content: supabase/functions/_shared/fileCheck.ts
import { expect, it } from 'vitest';
import { checkFile } from '../supabase/functions/_shared/fileCheck';
import { bad, good } from './fileSamples';

it.each(Object.entries(good))('knows a real %s', (type, bytes) => expect(checkFile(bytes)).toEqual({ type }));
it.each(bad)('refuses %s', (_, bytes, why) => expect(checkFile(bytes)).toEqual({ refused: why }));
it('reads a file that is a part of a larger buffer', () => {
  const large = new Uint8Array(good.docx.length + 40).fill(7);
  large.set(good.docx, 20);
  expect(checkFile(large.subarray(20, 20 + good.docx.length))).toEqual({ type: 'docx' });
});
it('stays quick and never throws for damaged files of every kind', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647);
  for (const bytes of Object.values(good))
    for (let n = 0; n < 2000; n++) {
      const broken = bytes.slice();
      for (let i = 0; i < 4; i++) broken[random() % broken.length] = random() & 255;
      expect(() => checkFile(broken.subarray(0, random() % (broken.length + 1)))).not.toThrow();
    }
});
