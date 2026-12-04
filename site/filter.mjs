// @ts-check
// What the showcase page shows: which models a search, a category and the picked keywords and tags select, how that
// state reads from and writes to the page's URL so a view can be linked, and the few models the landing page shows
// before anything is chosen. No DOM and no three.js, so a test can run it.

/** @typedef {{ id: string; sites?: readonly unknown[] | undefined; category?: string | null | undefined }} Shelved What puts a model on a shelf. */
/** @typedef {Shelved & { title: string; keywords: readonly string[]; form: string; tags: Readonly<Record<string, readonly string[]>> }} ShowcaseEntry A model, vehicle or assembly of models.json as the filter reads it. */
/** @typedef {{ q: string; shelf: string; picks: Record<string, string[]> }} Filter The search text, the shelf and the terms picked in each dimension. */
/** @typedef {{ filter: Filter; reshuffle: number; model: string | null; view: string | null; info: boolean; smooth: boolean }} PageState */

// Vocabulary terms are kebab-case, so these capitalised shelf keys never collide with a category.
export const ALL = 'All';
export const UNCATEGORISED = 'Uncategorised';
export const VEHICLES = 'Vehicles';
export const KEYWORD = 'keyword'; // the dimension of a model's keywords; every other dimension but FORM is a tag facet
// The dimension of whether a model is an assembly or an atom (tools/components.mjs, formOf). It is derived, so it is no
// taxonomy facet; its capital letter keeps it from colliding with a kebab-case facet name, and its own hash token keeps
// it apart from the `tag` ones.
export const FORM = 'Form';

// A short landing page keeps the first load to a handful of previews however large the catalogue grows.
export const LANDING_COUNT = 10;
// A filter that matches thousands reveals its matches this many at a time.
export const PAGE_SIZE = 48;

/** @param {Shelved} entry */
export const shelfOf = (entry) => (entry.sites ? VEHICLES : (entry.category ?? UNCATEGORISED));
/**
 * @param {ShowcaseEntry} entry
 * @param {string} dimension
 * @returns {readonly string[]}
 */
export const termsOf = (entry, dimension) => {
  if (dimension === KEYWORD) return entry.keywords;
  if (dimension === FORM) return [entry.form];
  return entry.tags[dimension] ?? [];
};

/** @returns {Filter} */
export const emptyFilter = () => ({ q: '', shelf: ALL, picks: {} });

/** @param {Filter} filter */
export const isBrowsing = ({ q, shelf, picks }) =>
  !q.trim() && shelf === ALL && Object.values(picks).every((terms) => terms.length === 0);

// Dimensions combine with AND and the terms picked in one tag facet with OR. Most facets give a model a single term
// (setting, place, fit), so AND within one would leave nothing after a second pick, where OR widens. Keywords narrow
// instead: a model has several, and each further one is a refinement.
/**
 * @param {ShowcaseEntry} entry
 * @param {string} dimension
 * @param {readonly string[]} terms
 */
const termsMatch = (entry, dimension, terms) =>
  dimension === KEYWORD
    ? terms.every((t) => entry.keywords.includes(t))
    : terms.length === 0 || terms.some((t) => termsOf(entry, dimension).includes(t));

/**
 * @param {ShowcaseEntry} entry
 * @param {Filter} filter
 */
export function matches(entry, { q, shelf, picks }) {
  if (shelf !== ALL && shelfOf(entry) !== shelf) return false;
  const text = q.trim().toLowerCase();
  if (text) {
    const id = text.replace(/\s+/g, '_');
    const term = text.replace(/[\s_]+/g, '-');
    if (
      !entry.id.includes(id) &&
      !entry.title.toLowerCase().includes(text) &&
      ![...Object.values(entry.tags).flat(), ...entry.keywords].some((t) => t.includes(term))
    )
      return false;
  }
  return Object.entries(picks).every(([dimension, terms]) => termsMatch(entry, dimension, terms));
}

// The terms of `dimension` that a further pick would offer models for, with how many, most models first. A tag facet's
// own picks are left out of the filter so its other terms stay on offer, since a further pick there widens; a keyword
// narrows, so its picks stay in.
/**
 * @param {readonly ShowcaseEntry[]} entries
 * @param {Filter} filter
 * @param {string} dimension
 */
export function suggestions(entries, filter, dimension) {
  const taken = new Set(filter.picks[dimension] ?? []);
  const { [dimension]: _own, ...others } = filter.picks;
  const basis = dimension === KEYWORD ? filter : { ...filter, picks: others };
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const entry of entries) {
    if (!matches(entry, basis)) continue;
    for (const term of termsOf(entry, dimension)) if (!taken.has(term)) counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  return [...counts].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1)).map(([term, count]) => ({ term, count }));
}

// ---- the page's state, as a URL hash ----

// Everything that makes the page look as it does lives in the hash, so that a link restores it and the server never sees
// it: the filter, the landing page's reshuffle count, and the open model with its chosen view, whether its details are
// unfolded and whether it is drawn smooth. The shape is { filter, reshuffle, model, view, info, smooth }; `model` and
// `view` are null when nothing is open or chosen.
/** @returns {PageState} */
export const emptyState = () => ({
  filter: emptyFilter(),
  reshuffle: 0,
  model: null,
  view: null,
  info: false,
  smooth: false,
});

/** @param {PageState} state */
export function stateHash({ filter, reshuffle, model, view, info, smooth }) {
  const params = new URLSearchParams();
  if (model) params.set('m', model);
  if (model && view) params.set('v', view);
  if (model && info) params.set('info', '1');
  if (model && smooth) params.set('smooth', '1');
  if (filter.q.trim()) params.set('q', filter.q.trim());
  if (filter.shelf !== ALL) params.set('cat', filter.shelf);
  // Dimensions go in a fixed order, not the order the reader picked them, so that the hash a state writes is the one it
  // parses back to and sameGrid does not mistake a reordering for a different grid.
  /** @param {string} dimension */
  const rank = (dimension) => [KEYWORD, FORM].indexOf(dimension) + 1 || Number.MAX_SAFE_INTEGER;
  const ordered = Object.entries(filter.picks).sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
  for (const [dimension, terms] of ordered) {
    for (const term of terms) {
      if (dimension === KEYWORD) params.append('kw', term);
      else if (dimension === FORM) params.append('form', term);
      else params.append('tag', `${dimension}:${term}`);
    }
  }
  if (reshuffle > 0) params.set('r', String(reshuffle));
  return params.toString().replaceAll('%3A', ':'); // a colon is safe in a hash and reads better in a link
}

/**
 * @param {string} hash
 * @returns {PageState}
 */
export function parseState(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const filter = { ...emptyFilter(), q: params.get('q') ?? '', shelf: params.get('cat') || ALL };
  /**
   * @param {string} dimension
   * @param {string} term
   */
  const pick = (dimension, term) => {
    filter.picks[dimension] ??= [];
    const terms = filter.picks[dimension];
    if (term && !terms.includes(term)) terms.push(term);
  };
  for (const term of params.getAll('kw')) pick(KEYWORD, term);
  for (const term of params.getAll('form')) pick(FORM, term);
  for (const tag of params.getAll('tag')) {
    const at = tag.indexOf(':');
    if (at > 0) pick(tag.slice(0, at), tag.slice(at + 1));
  }
  const reshuffle = Number(params.get('r'));
  return {
    filter,
    reshuffle: Number.isSafeInteger(reshuffle) && reshuffle > 0 ? reshuffle : 0,
    model: params.get('m') || null,
    view: params.get('v') || null,
    info: params.get('info') === '1',
    smooth: params.get('smooth') === '1',
  };
}

// Whether two states draw the same grid: they agree on the filter and the reshuffle, whatever model each has open.
/**
 * @param {PageState} a
 * @param {PageState} b
 */
export const sameGrid = (a, b) =>
  stateHash({ ...emptyState(), filter: a.filter, reshuffle: a.reshuffle }) ===
  stateHash({ ...emptyState(), filter: b.filter, reshuffle: b.reshuffle });

// A pick the catalogue does not have would match nothing and could not be removed, so it is dropped.
/**
 * @param {Filter} filter
 * @param {readonly ShowcaseEntry[]} entries
 * @returns {Filter}
 */
export function knownOnly(filter, entries) {
  /**
   * @param {string} dimension
   * @param {string} term
   */
  const known = (dimension, term) => entries.some((entry) => termsOf(entry, dimension).includes(term));
  /** @type {Record<string, string[]>} */
  const picks = {};
  for (const [dimension, terms] of Object.entries(filter.picks)) {
    const kept = terms.filter((term) => known(dimension, term));
    if (kept.length > 0) picks[dimension] = kept;
  }
  const shelf = filter.shelf === ALL || entries.some((entry) => shelfOf(entry) === filter.shelf) ? filter.shelf : ALL;
  return { ...filter, shelf, picks };
}

// ---- the landing page ----

// The same day gives the same seed, so a reload does not reshuffle the models under the reader.
/** @param {Date} [date] */
export const dailySeed = (date = new Date()) =>
  date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();

// The seed of a landing page: the day, mixed with how many times the reader asked for another, so that no reshuffle
// of one day lands on another day's set.
/**
 * @param {number} day
 * @param {number} reshuffle
 */
export const landingSeed = (day, reshuffle) => Math.imul(day ^ Math.imul(reshuffle, 0x9e3779b1), 0x85ebca6b) >>> 0;

// mulberry32: a small seeded generator returning numbers in [0, 1).
/** @param {number} seed */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @template {object} Item
 * @param {readonly Item[]} items
 * @param {() => number} next
 * @returns {Item[]}
 */
function shuffled(items, next) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const [held, other] = [out[i], out[j]];
    if (held === undefined || other === undefined) throw new Error(`cannot swap items ${i} and ${j} of ${out.length}`);
    [out[i], out[j]] = [other, held];
  }
  return out;
}

// `count` models for the landing page, one from each of as many shelves as there are so that it shows variety rather
// than whichever kind of model the catalogue holds most of, then any that remain from the rest.
/**
 * @template {Shelved} Model
 * @param {readonly Model[]} entries
 * @param {number} seed
 * @param {number} [count]
 * @returns {Model[]}
 */
export function landingModels(entries, seed, count = LANDING_COUNT) {
  const next = random(seed);
  const byShelf = Map.groupBy(entries, shelfOf);
  const firsts = shuffled([...byShelf.values()], next)
    .slice(0, count)
    .map((group) => {
      const at = Math.floor(next() * group.length);
      const model = group[at];
      if (model === undefined) throw new Error(`a shelf of ${group.length} models has none at ${at}`);
      return model;
    });
  const taken = new Set(firsts);
  return [
    ...firsts,
    ...shuffled(
      entries.filter((entry) => !taken.has(entry)),
      next,
    ),
  ].slice(0, count);
}
