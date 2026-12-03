// Finding things by letter or by typing: the rules shared by the crate tabs,
// the song letters and "type to dig".

/** The tabs, in order. '#' holds names that start with a digit or symbol. */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['#']);

/** Lower case, accents dropped: "Café" and "cafe" match. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The letter a name files under: a leading "The " is skipped, accents dropped, non-letters go under '#'. */
export function letterOf(name: string): string {
  const s = fold(name.trim()).replace(/^the\s+/, '');
  const c = s.charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** Does the typed text appear anywhere in any of the fields? */
export function matches(query: string, ...fields: string[]): boolean {
  const q = fold(query.trim());
  return !q || fields.some((f) => fold(f).includes(q));
}

/** How many names file under each letter. */
export function letterCounts(names: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const n of names) {
    const L = letterOf(n);
    counts.set(L, (counts.get(L) ?? 0) + 1);
  }
  return counts;
}
