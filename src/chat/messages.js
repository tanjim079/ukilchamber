// Pure rules about the order of messages.
const time = (m) => (m.created_at && m.created_at !== "-infinity" ? m.created_at : ""); // none: before all others, as in the database
export const isAfter = (a, b) => time(a) > time(b) || (time(a) === time(b) && a.id > b.id);

// Adds rows without doubles and in order. Returns the same list when nothing is new.
export function merge(rows, more) {
  const known = new Set(rows.map((m) => m.id));
  const fresh = more.filter((m) => !known.has(m.id) && known.add(m.id));
  if (!fresh.length) return rows;
  const all = [...rows, ...fresh];
  const inOrder = fresh.every((m, i) => i === 0 ? !rows.length || isAfter(m, rows.at(-1)) : isAfter(m, fresh[i - 1]));
  return inOrder ? all : all.sort((a, b) => (isAfter(a, b) ? 1 : -1));
}

// Columns without a zone hold UTC.
export const momentOf = (m) => (m.created_at ? new Date(/Z$|[+-]\d\d:?\d\d$/.test(m.created_at) ? m.created_at : `${m.created_at}Z`) : null);

const zone = { timeZone: "Asia/Dhaka" };
const styles = {};
const style = (language) =>
  (styles[language] ??= {
    day: new Intl.DateTimeFormat(language === "bn" ? "bn-BD" : "en-GB", { ...zone, dateStyle: "long" }),
    time: new Intl.DateTimeFormat(language === "bn" ? "bn-BD" : "en-US", { ...zone, hour: "numeric", minute: "2-digit" }),
  });
export const dayOf = (m, language) => { const d = momentOf(m); return d ? style(language).day.format(d) : null; };
export const timeOf = (m, language) => { const d = momentOf(m); return d ? style(language).time.format(d) : ""; };

export const isFile = (m) => !!m.storage_path || !!m.old_file;
