import reviewed from "../data/reviewedNotes.json";
import { searchText } from "../data/specializations";

// Looks up stored notes on the law of leases (Transfer of Property Act, 1882). It is a search, not
// an answer made up for the question, and it prefers no answer to a doubtful one.
//   notes: { "105": { number, title, topic, note, urls, checked, review } }
// The website uses only notes that a qualified lawyer has reviewed (reviewedNotes.json, none yet).
// src/data/leaseNotes.json holds the unreviewed ones, for tests and development only.
//
// kind: "match", or why there is none: "none", "ambiguous" (another Act, several Acts, a bare number),
// "case" (about one person's own case), "private" (a name or number of a person should not be here).
const rx = (source, flags = "") => new RegExp(source.normalize("NFC"), flags); // ড় and ড় are the same letter
const OWN_ACT = rx("(the )?transfer of property(,? act)?,? *(of )?(1882)?|\\btpa\\b|সম্পত্তি হস্তান্তর( আইন(ের)?)?,? *(1882)?", "g");
const OTHER_ACT = rx("\\b(act|acts|code|codes|ordinance|constitution|crpc|cpc|penal|regulations?)\\b|দণ্ডবিধি|দন্ডবিধি|কার্যবিধি|বিধিমালা|অধ্যাদেশ|সংবিধান|সংহিতা|কোড|আইন[^ ,]*,? *\\d{4}");
const SOME_LAW = rx("([^ ]+) +আইন", "g"); // "শ্রম আইন" is another law, "এই আইন" and "ভাড়ার আইন" are not
const NOT_A_NAME = rx("^(ইজারা|লিজ|ভাড়া|এই|এ|ওই|কোন|কী|কি|বর্তমান|বাংলাদেশ|সরকারি|দেশের)");
const LEASE = rx("ইজারা|লিজ|ভাড়া|ভাড়াটিয়া|বাড়িওয়ালা|\\b(leases?|leasing|lessors?|lessees?|landlords?|tenants?|tenanc(y|ies)|ijara|vara|bhara|rent|rented|rental)\\b");
const MOVABLE = rx("গাড়ি|মোটরসাইকেল|যন্ত্র|জাহাজ|\\b(cars?|vehicles?|motorcycles?|bikes?|equipment|machines?|ships?)\\b");
const PERSONAL = rx("আমার|আমাকে|আমাদের|আমি |উচ্ছেদ|মামলা|আদালত|\\b(my|i|me|our|evict\\w*|sue|court|case|win|amar|amake)\\b");
const PRIVATE = rx("[^ @]+@[^ @]+\\.[^ @]+|(\\d[ -]?){10,}|(মামলা|case)( নং| নম্বর| no\\.?| number)? *[:#-]? *\\d+ *[/-]");
const TOPICS = [
  ["117", rx("কৃষি|কৃষী|চাষ|\\b(agricultur\\w*|farming|krishi|krisi|chash)\\b")],
  ["107", rx("নিবন্ধ|রেজিস্ট|দলিল|মৌখিক|\\b(regist\\w*|oral|dolil|nibondhon)\\b")],
  ["106", rx("নোটিশ|নোটিস|মেয়াদ|\\b(notice|notish|meyad|duration|termination)\\b")],
  ["108", rx("অধিকার|মেরামত|দায়িত্ব|\\b(rights?|duties|obligations?|liabilit\\w+|repairs?|odhikar|meramot)\\b")],
];
const MEANING = rx("সংজ্ঞা|মানে|অর্থ|বোঝায়|বুঝায়|\\b(definition|define|means?|meaning|mane)\\b");
const LIST = "((?:\\d+[a-zক-য]?(?:\\([^ )]{1,4}\\))? *(?:,|ও |এবং|বা |and|or|to|থেকে|&|–|-)? *)+)";
const SECTIONS = [rx(`(?:ধারা(?:র|য়|গুলো)?|sections?|sec\\.|§+|dhara) *(?:নং|নম্বর|no\\.?)? *${LIST}`, "g"), rx(`${LIST}(?:নং|নম্বর|no\\.?)? *(?:ধারা|dhara)`, "g")];
const FILLER = rx("কী|কি|নিয়ে|নিয়|সম্পর্কে|বলুন|বলেন|ব্যাখ্যা|করুন|দেখুন|দেখান|আছে|এর|তে|বিষয়ে|বিষয়|বলতে|বলা হয়|কাকে|কেন|গুরুত্বপূর্ণ|অনুযায়ী|এবং|ও|ধারা(র|য়)?|\\b(what|whats|does|do|is|are|a|an|the|about|cover|covers|explain|say|says|show|me|of|please|tell|in|and|under|ki|er|section|sections)\\b|[?.,:;!।§()\"'’-]|\\d+", "g");

const plain = (question) => searchText(question).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[\u200b-\u200d]/g, "");
// About somebody's own affair: answered with "talk to a lawyer", and never given to a model
export const isPersonal = (question) => PERSONAL.test(plain(question));

const empty = (kind) => ({ kind, answer: "", sources: [] });

export function findNotes(question, notes = publishedNotes) {
  const text = plain(question);
  if (PRIVATE.test(text)) return empty("private");
  const rest = text.replace(OWN_ACT, " ");
  const named = rest !== text;
  const others = OTHER_ACT.test(rest) || [...rest.matchAll(SOME_LAW)].some((m) => !NOT_A_NAME.test(m[1]));
  if (others) return empty("ambiguous");

  const lease = LEASE.test(rest);
  const asked = [], lists = SECTIONS.flatMap((s) => [...rest.matchAll(s)].map((m) => m[1]));
  for (const list of lists)
    for (const [, number, letter] of list.matchAll(/(\d+)([a-zক-য]?)(?![\p{L}\p{M}])/gu)) asked.push(letter && letter !== "র" ? "other" : number);
  let numbers;
  if (lists.length) {
    // "107A" is not 107, and a section that is not stored is not replaced by one that is.
    if (!asked.length || asked.some((n) => !Object.hasOwn(notes, n))) return empty("none");
    // A number alone with words about something else may belong to any Act.
    if (!named && !lease && rest.replace(FILLER, "").trim()) return empty("ambiguous");
    numbers = TOPICS[0][1].test(rest) ? ["117", ...asked] : asked;
  } else {
    if (!lease) return empty(PERSONAL.test(rest) ? "case" : "none");
    if (MOVABLE.test(rest)) return empty("none");
    if (PERSONAL.test(rest)) return empty("case");
    if ((rest.match(/\d+/g) || []).some((n) => Object.hasOwn(notes, n))) return empty("ambiguous");
    numbers = TOPICS.filter(([, words]) => words.test(rest)).map(([n]) => n);
    if (!numbers.length && (MEANING.test(rest) || !rest.replace(rx(`[^ ]*(${LEASE.source})[^ ]*`, "g"), "").replace(FILLER, "").trim())) numbers = ["105"];
  }
  const sources = [...new Set(numbers)].filter((n) => Object.hasOwn(notes, n)).map((n) => notes[n]);
  if (!sources.length) return empty("none");
  return { kind: "match", assumedAct: lists.length > 0 && !named, answer: sources.map((s) => `§ ${s.number} · ${s.topic}\n${s.note}`).join("\n\n"), sources };
}

// What may be shown or sent to a model: a name, a date and a source for every note
export const isReviewed = (note) => !!note.review?.by && /^\d{4}-\d\d-\d\d$/.test(note.review.on || "") && note.urls?.length > 0;
export const publishedNotes = Object.fromEntries(Object.entries(reviewed).filter(([, n]) => isReviewed(n)));
export async function legalNotes() {
  // Left out of every production build: DEV is false there.
  if (import.meta.env.DEV && import.meta.env.VITE_LEGAL_SOURCES === "test") return { notes: (await import("../data/leaseNotes.json")).default, test: true };
  return { notes: publishedNotes, test: false };
}
