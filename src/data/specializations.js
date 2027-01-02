// The areas of law a lawyer can choose, and the same list the directory filters by.
//   id     never changes; used in addresses and code
//   en     what the database stores for it (as it always has), and the English label
//   also   other spellings found in older profiles that mean exactly the same
// Nothing is guessed: "Property Law" or "Advocate" stays what it is and shows as it was written.
// Stored values are never rewritten here; a lawyer changes their own.
export const SPECIALIZATIONS = [
  { id: "civil", en: "Civil Law", bn: "দেওয়ানি আইন" },
  { id: "corporate", en: "Corporate Law", bn: "কর্পোরেট আইন" },
  { id: "criminal", en: "Criminal Law", bn: "ফৌজদারি আইন" },
  { id: "debt_recovery", en: "Debt Recovery Law", bn: "ঋণ আদায় আইন" },
  { id: "environmental", en: "Environmental Law", bn: "পরিবেশ আইন" },
  { id: "family", en: "Family Law", bn: "পারিবারিক আইন" },
  { id: "human_rights", en: "Human Rights Law", bn: "মানবাধিকার আইন" },
  { id: "immigration", en: "Immigration Law", bn: "অভিবাসন আইন", also: ["ইমিগ্রেশন আইন"] },
  { id: "intellectual_property", en: "Intellectual Property", bn: "মেধাস্বত্ব আইন", also: ["Intellectual Property Law", "মেধাসম্পদ আইন"] },
  { id: "labor", en: "Labor Law", bn: "শ্রম আইন", also: ["Labour Law"] },
  { id: "real_estate", en: "Real Estate Law", bn: "রিয়েল এস্টেট আইন" },
  { id: "tax", en: "Tax Law", bn: "কর আইন" },
  { id: "other", en: "Other", bn: "অন্যান্য" },
];

const plain = (text) => String(text ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const known = new Map(SPECIALIZATIONS.flatMap((s) => [s.id, s.en, s.bn, ...(s.also || [])].map((label) => [plain(label), s])));

// The area a stored text means, or null when the list does not have it
export const areaOf = (text) => known.get(plain(text)) || null;
// For reading: in the language of the page when it is known, otherwise exactly as it was written
export const areaName = (text, language) => areaOf(text)?.[language === "bn" ? "bn" : "en"] || String(text ?? "").trim();
// Options of a form. A text from before this list stays selectable, so saving a profile never changes it by itself.
export const areaOptions = (current, language) => [
  ...SPECIALIZATIONS.map((s) => [s.en, language === "bn" ? s.bn : s.en]),
  ...(current && !SPECIALIZATIONS.some((s) => s.en === current) ? [[current, areaName(current, language)]] : []),
];
export const searchText = plain;
