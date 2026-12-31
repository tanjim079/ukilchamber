import notes from '../data/leaseNotes.json';

const topics = [
  ['117', /কৃষি|কৃষী|চাষ|প্রজ্ঞাপন|\b(agricultur\w*|farming|krishi|krisi|chash|gazette)\b/],
  ['107', /নিবন্ধ|রেজিস্ট|দলিল|মৌখিক|\b(regist\w*|oral|dolil|nibondhon|registry)\b/],
  ['106', /নোটিশ|নোটিস|মেয়াদ|মেয়াদ|\b(notice|notish|meyad|duration|termination)\b/],
  [
    '108',
    /অধিকার|মেরামত|দায়িত্ব|দায়িত্ব|\b(rights?|duties|obligations?|liabilities|repairs?|odhikar|meramot)\b/,
  ],
  ['105', /ইজারা|লিজ|ভাড়া|ভাড়া|\b(leases?|leasing|lessor|lessee|ijara|vara|bhara|rent|premium)\b/],
];

export function findNotes(question) {
  const text = question
    .normalize('NFC')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  const missing = { answer: '', sources: [] };
  const scoped = text.replace(
    /(the )?transfer of property act,? *(1882)?|সম্পত্তি হস্তান্তর আইন,? *(1882)?/g,
    ''
  );
  if (
    /\b(act|code|divorce|criminal|penal|inheritance)\b|দণ্ডবিধি|দন্ডবিধি|তালাক|বিবাহ|উত্তরাধিকার|আইন(?:ের)?\s*\d/.test(
      scoped
    )
  )
    return missing;
  const explicit =
    scoped.match(/\d{3,}|(?:ধারা|section|§)\s*\d+/g)?.map((s) => s.match(/\d+/)[0]) || [];
  if (explicit.some((n) => !Object.hasOwn(notes, n))) return missing;
  const matches = topics.filter(([, pattern]) => pattern.test(text)).map(([n]) => n);
  const numbers = explicit.length
    ? explicit
    : matches.filter((n) => n !== '105' || matches.length === 1);
  if (matches.includes('117')) numbers.unshift('117');
  const sources = [...new Set(numbers)].map((n) => notes[n]);
  return {
    answer: sources.map((s) => '§ ' + s.number + ' · ' + s.topic + '\n' + s.note).join('\n\n'),
    sources,
  };
}
