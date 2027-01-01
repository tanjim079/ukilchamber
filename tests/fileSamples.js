// Small files for tests, made here: nothing in them is real.
const enc = new TextEncoder();
const join = (...parts) => {
  const all = parts.map((p) => (typeof p === 'string' ? enc.encode(p) : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  all.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
};
const le = (n, size) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
const utf16 = (text) => [...text].flatMap((c) => [c.charCodeAt(0), 0]);

// Without compression and with zeros for the checksums, which nobody here reads
export function zip(names, { locked = false, claims = 1 } = {}) {
  const files = [], table = [];
  let at = 0;
  for (const name of names) {
    const local = join([0x50, 0x4b, 3, 4, 20, 0], le(locked ? 1 : 0, 2), le(0, 10), le(0, 4), le(1, 4), le(1, 4), le(name.length, 2), le(0, 2), name, 'x');
    table.push(join([0x50, 0x4b, 1, 2, 20, 0, 20, 0], le(locked ? 1 : 0, 2), le(0, 10), le(1, 4), le(claims, 4), le(name.length, 2), le(0, 12), le(at, 4), name));
    files.push(local);
    at += local.length;
  }
  const list = join(...table);
  return join(...files, list, [0x50, 0x4b, 5, 6, 0, 0, 0, 0], le(names.length, 2), le(names.length, 2), le(list.length, 4), le(at, 4), le(0, 2));
}
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const WORD = ['[Content_Types].xml', 'word/document.xml'];

export const good = {
  pdf: join('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n'),
  jpg: join([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]),
  png: join([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], 'IHDR', le(1, 4), le(1, 4), [8, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0], 'IEND', [0xae, 0x42, 0x60, 0x82]),
  doc: join(OLE, le(0, 64), utf16('WordDocument'), le(0, 64)),
  docx: zip(WORD),
};
// [what it is, its bytes, what must be said about it]
export const bad = [
  ['empty', join(), 'file_empty'],
  ['text', join('just some words'), 'file_wrong_type'],
  ['a web page', join('<!doctype html><script>alert(1)</script>'), 'file_wrong_type'],
  ['an svg', join('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'file_wrong_type'],
  ['a program', join('MZ', le(0, 200)), 'file_wrong_type'],
  ['a web page that mentions a PDF', join('<html>%PDF-1.4 %%EOF'), 'file_wrong_type'],
  ['a PDF cut short', good.pdf.slice(0, -8), 'file_broken'],
  ['a JPEG cut short', good.jpg.slice(0, 12), 'file_broken'],
  ['a PNG cut short', good.png.slice(0, 20), 'file_broken'],
  ['an old Excel file', join(OLE, le(0, 64), utf16('Workbook'), le(0, 64)), 'file_wrong_type'],
  ['an old Word file with macros', join(OLE, utf16('WordDocument'), utf16('_VBA_PROJECT')), 'file_macros'],
  ['a zip that is no Word file', zip(['a.txt']), 'file_wrong_type'],
  ['an Excel file', zip(['[Content_Types].xml', 'xl/workbook.xml']), 'file_wrong_type'],
  ['a Word file with macros', zip([...WORD, 'word/vbaProject.bin']), 'file_macros'],
  ['a Word file with a password on its parts', zip(WORD, { locked: true }), 'file_broken'],
  ['a Word file that claims to unpack to 500 MB', zip(WORD, { claims: 500 * 1024 * 1024 }), 'file_broken'],
  ['a zip cut short', good.docx.slice(0, -10), 'file_broken'],
];
