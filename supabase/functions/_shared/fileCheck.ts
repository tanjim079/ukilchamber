// What a file really is, decided by its content. The name and the type a browser sends are only
// claims. This tells formats apart and finds broken ones; it is not a virus scanner.
export type FileType = "pdf" | "jpg" | "png" | "doc" | "docx";
export type Verdict = { type: FileType } | { refused: "file_empty" | "file_wrong_type" | "file_broken" | "file_macros" };

const starts = (b: Uint8Array, sign: number[], at = 0) => sign.every((v, i) => b[at + i] === v);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const utf16 = (text: string) => [...text].flatMap((c) => [c.charCodeAt(0), 0]);
function find(b: Uint8Array, sign: number[], from = 0, to = b.length) {
  for (let i = b.indexOf(sign[0], from); i !== -1 && i + sign.length <= to; i = b.indexOf(sign[0], i + 1)) if (starts(b, sign, i)) return i;
  return -1;
}

// The names inside a zip, from its table of contents. Null when that table is not intact.
function zipNames(b: Uint8Array): string[] | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= 0 && i >= b.length - 65_557; i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  const count = view.getUint16(end + 10, true), names: string[] = [];
  let at = view.getUint32(end + 16, true), unpacked = 0;
  if (!count || count > 5000) return null;
  for (let n = 0; n < count; n++) {
    if (at + 46 > end || view.getUint32(at, true) !== 0x02014b50 || view.getUint16(at + 8, true) & 1) return null; // broken, or locked with a password
    const length = view.getUint16(at + 28, true);
    unpacked += view.getUint32(at + 24, true);
    names.push(new TextDecoder().decode(b.subarray(at + 46, at + 46 + length)));
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return unpacked > 300 * 1024 * 1024 ? null : names; // nobody's letter grows like that
}

export function checkFile(b: Uint8Array): Verdict {
  if (!b.length) return { refused: "file_empty" };
  if (starts(b, ascii("%PDF-"))) return find(b, ascii("%%EOF"), Math.max(0, b.length - 4096)) < 0 ? { refused: "file_broken" } : { type: "pdf" };
  if (starts(b, [0xff, 0xd8, 0xff])) return find(b, [0xff, 0xda]) < 0 || find(b, [0xff, 0xd9], Math.max(0, b.length - 65_536)) < 0 ? { refused: "file_broken" } : { type: "jpg" };
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return !starts(b, ascii("IHDR"), 12) || find(b, ascii("IEND"), Math.max(0, b.length - 4096)) < 0 ? { refused: "file_broken" } : { type: "png" };
  if (starts(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) { // the container of old Word, Excel and others
    if (find(b, utf16("WordDocument")) < 0) return { refused: "file_wrong_type" };
    return find(b, utf16("_VBA_PROJECT")) >= 0 ? { refused: "file_macros" } : { type: "doc" };
  }
  if (starts(b, [0x50, 0x4b, 0x03, 0x04])) {
    const names = zipNames(b);
    if (!names) return { refused: "file_broken" };
    if (!names.includes("[Content_Types].xml") || !names.includes("word/document.xml")) return { refused: "file_wrong_type" };
    return names.some((n) => /vbaproject\.bin$/i.test(n)) ? { refused: "file_macros" } : { type: "docx" };
  }
  return { refused: "file_wrong_type" };
}
