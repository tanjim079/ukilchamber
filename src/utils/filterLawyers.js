import { areaOf, searchText } from "../data/specializations";

// Ranges include the first number and not the second, so nobody is in two of them.
export const EXPERIENCE = { "0-5": [0, 5], "5-10": [5, 10], "10-15": [10, 15], "15-plus": [15, Infinity] };
export const FEES = { "0-500": [0, 500], "500-1000": [500, 1000], "1000-2000": [1000, 2000], "2000-plus": [2000, Infinity] };

// Bangla digits too; text without a number is unknown, and unknown is in no range.
const numberIn = (value) => {
  const found = /\d+(\.\d+)?/.exec(String(value ?? "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)));
  return found ? Number(found[0]) : null;
};
const within = (value, range) => {
  const n = numberIn(value);
  return !range || (n !== null && n >= range[0] && n < range[1]);
};

// filters: { search, area, experience, fee }, each optional. All of them must fit.
// area "other": also what is not in the list, so that no lawyer can only be found by name
export function filterLawyers(lawyers, { search, area, experience, fee } = {}) {
  const words = searchText(search).split(" ").filter(Boolean);
  return lawyers.filter((l) => {
    const known = areaOf(l.specialization);
    const text = searchText([l.first_name, l.last_name, l.specialization, known?.en, known?.bn, l.bar_number].filter(Boolean).join(" "));
    return words.every((w) => text.includes(w)) && (!area || (known?.id || "other") === area)
      && within(l.experience, EXPERIENCE[experience]) && (!FEES[fee] || Number(l.consultation_fee) > 0) && within(l.consultation_fee, FEES[fee]);
  });
}
