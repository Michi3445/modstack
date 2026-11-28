// Tippfehler-tolerante Nachsuche. Modrinth findet bei "essetial" nichts, bei "esse" aber
// "Essential Mod". Findet die normale Suche (fast) nichts, sucht main.js mit dem Wortanfang
// weiter und sortiert die Treffer hier nach Aehnlichkeit zum eingegebenen Suchwort.

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Damerau-Levenshtein (vertauschte Nachbarbuchstaben zaehlen als ein Fehler)
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// 0 (nichts gemeinsam) bis 1 (gleich). Vergleicht mit Titel, Slug, einzelnen Titelwoertern
// und deren Anfang in Laenge des Suchworts ("essetial" ~ "Essential Mod").
function similarity(query, hit) {
  const q = norm(query).replace(/ /g, '');
  if (!q) return 0;
  const title = norm(hit.title);
  const candidates = new Set([title.replace(/ /g, ''), norm(hit.slug).replace(/ /g, ''), ...title.split(' ')]);
  let best = 0;
  for (const c of candidates) {
    if (!c) continue;
    for (const part of new Set([c, c.slice(0, q.length), c.slice(0, q.length + 1)])) {
      const score = 1 - distance(q, part) / Math.max(q.length, part.length);
      if (score > best) best = score;
    }
  }
  return best;
}

// Ersatz-Suchwoerter: Anfang des laengsten Worts (halbe Laenge und die ersten drei Buchstaben)
function fallbackQueries(query) {
  const word = norm(query).split(' ').filter((w) => w.length >= 4).sort((a, b) => b.length - a.length)[0];
  if (!word) return [];
  return [...new Set([word.slice(0, Math.max(3, Math.ceil(word.length / 2))), word.slice(0, 3)])];
}

module.exports = { similarity, fallbackQueries, MIN_SCORE: 0.7 };
