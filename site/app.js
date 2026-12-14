// The showcase page: a grid of thumbnails drawn by one shared offscreen renderer, and a viewer dialog with orbit
// controls and, for creatures, their body-backed pose clips. A vehicle is shown assembled from its parts' models, and
// can be exploded to show each part apart from the others, as can a model that comes in components, or opened, with
// every door, lid and shutter at its stop; a wearable can be shown loose or worn on the doll. Whatever it shows can be
// drawn smooth where it has a smooth copy. What it draws, and how, is render.mjs's.
/** @import { Standing } from '../tools/model-history.mjs' */
/** @import { Clip } from './clipFrames.mjs' */
/** @import { Filter, PageState, ShowcaseEntry } from './filter.mjs' */
/** @import { Loaded, ShowableEntry, ShowcaseModel, VehicleEntry } from './render.mjs' */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { isObject } from '../tools/facetTerms.mjs';
import { nodeAt, requirePlaySeconds } from './clipFrames.mjs';
import { makeCombobox } from './combobox.mjs';
import { control } from './controls.mjs';
import {
  ALL,
  dailySeed,
  emptyFilter,
  FORM,
  isBrowsing,
  KEYWORD,
  knownOnly,
  landingModels,
  landingSeed,
  matches,
  PAGE_SIZE,
  parseState,
  sameGrid,
  shelfOf,
  stateHash,
  suggestions,
  UNCATEGORISED,
  VEHICLES,
} from './filter.mjs';
import { isList } from './isList.mjs';
import { valueFor } from './lookup.mjs';
import {
  clipSet,
  comesApart,
  explodable,
  frame,
  hasSmooth,
  isStandard,
  isVehicle,
  isWearable,
  itemAt,
  loadEntry,
  looseName,
  makeStage,
  materialName,
  movers,
  opens,
  playable,
  pose,
  posingBody,
  registerModels,
  setupRenderer,
  smoothEntry,
  spread,
  stillInstance,
  swing,
  viewerClips,
  wornEntry,
} from './render.mjs';

/**
 * A models.json model as the page reads it: what the renderer draws, and what the build adds of its physical figures,
 * its history and its sidecar.
 * @typedef {ShowcaseModel & {
 *   walkSpeed?: number;
 *   massKg?: number;
 *   volumeM3?: number;
 *   history?: Standing | null;
 *   sidecar?: string;
 *   placements?: undefined;
 * }} ListedModel
 */
/**
 * A vehicle or an assembly of models.json as the page reads it; only a vehicle has the placements file it was built from.
 * @typedef {VehicleEntry & ShowcaseEntry & {
 *   walkSpeed?: undefined;
 *   massKg?: number;
 *   volumeM3?: number;
 *   history?: Standing | null;
 *   sidecar?: undefined;
 *   placements?: string;
 * }} ListedVehicle
 */
/** @typedef {ListedModel | ListedVehicle} ShownEntry */
/** @typedef {{ readonly meaning?: string; readonly terms?: Readonly<Record<string, string>> }} VocabularyMeaning */
/**
 * The vocabulary models/taxonomy.json holds, as the build writes it into models.json.
 * @typedef {{
 *   readonly categories: Readonly<Record<string, string>>;
 *   readonly facets: Readonly<Record<string, VocabularyMeaning>>;
 *   readonly dimensions: { readonly keyword: VocabularyMeaning; readonly form: VocabularyMeaning };
 * }} ShowcaseTaxonomy
 */
/** @typedef {{ readonly version: string; readonly url: string }} ShowcaseRelease The latest release the models' history is read against. */
/**
 * What the build writes to models.json.
 * @typedef {{
 *   taxonomy: ShowcaseTaxonomy;
 *   models: ListedModel[];
 *   vehicles: ListedVehicle[];
 *   assemblies?: ListedVehicle[];
 *   release?: ShowcaseRelease;
 * }} ShowcaseCatalogue
 */
/** @typedef {string | readonly (string | Node)[]} FactValue A fact's value is text or a list of text and nodes. */
/** @typedef {{ label: string; value: FactValue; title?: string | undefined }} ShownFact */
/** @typedef {{ model: ShownEntry; canvas: HTMLCanvasElement }} ThumbJob A card's preview to draw. */
/**
 * What the viewer dialog shows and how it is posed.
 * @typedef {object} ShowcaseViewer
 * @property {string | null} view
 * @property {THREE.WebGLRenderer} renderer
 * @property {THREE.PerspectiveCamera} camera
 * @property {OrbitControls} controls
 * @property {THREE.Scene} stage
 * @property {THREE.Object3D} obj what is drawn of the open model, an empty group until it has been
 * @property {Loaded | null} loaded
 * @property {string | null} clip the path of the clip playing
 * @property {number} t0 when the clip started, in the animation loop's milliseconds
 * @property {ShownEntry | null} model
 * @property {THREE.Vector3 | null} size
 * @property {ReturnType<typeof explodable>} parts
 * @property {number} spread how far the parts have come apart, 0 to 1
 * @property {boolean} exploded
 * @property {ReturnType<typeof movers>} movers
 * @property {number} swing how far the parts that open have, 0 to 1
 * @property {boolean} opened
 * @property {boolean} worn
 * @property {boolean} smooth
 */

/** @param {string} id */
const $ = (id) => control(document, 'showcase', id, HTMLElement);
/** @param {string} id */
const input = (id) => control(document, 'showcase', id, HTMLInputElement);
/** @param {string} id */
const button = (id) => control(document, 'showcase', id, HTMLButtonElement);
/** @param {string} id */
const dialog = (id) => control(document, 'showcase', id, HTMLDialogElement);
/** @param {string} id */
const details = (id) => control(document, 'showcase', id, HTMLDetailsElement);
/** @param {string} id */
const anchor = (id) => control(document, 'showcase', id, HTMLAnchorElement);
/** @param {string} id */
const table = (id) => control(document, 'showcase', id, HTMLTableElement);
/** @param {string} id */
const canvasOf = (id) => control(document, 'showcase', id, HTMLCanvasElement);

const FINITE_REST = 0.6; // s held after a finite clip, such as an attack, before it plays again
const SUGGESTION_LIMIT = 40; // terms a combobox lists at once; typing narrows them
const EXPLODE_EASE = 0.12; // share of the remaining way an exploding part moves each frame
const OPEN_EASE = 0.12; // the same for the clock of the parts that open

/**
 * Where a model stands in the releases, each version linking to its release page; history is null for a model no
 * release holds. A vehicle, or a site built without history, has none to show.
 * @param {Standing | null} history
 * @returns {(string | Node)[]}
 */
function versionsOf(history) {
  if (!release) throw new Error('models.json: a model has a history, but the site lists no release to read it against');
  const { url, version: latest } = release;
  /** @param {string} version */
  const link = (version) =>
    Object.assign(document.createElement('a'), {
      href: url + version,
      textContent: version,
      target: '_blank',
      rel: 'noopener',
    });
  if (history === null) return ['New since ', link(latest)];
  return [
    'Introduced in ',
    link(history.introduced),
    ...(history.updated === history.introduced ? [] : [' · Last changed in ', link(history.updated)]),
    ...(history.changed ? [' · changed on main since ', link(latest)] : []),
  ];
}

/** @param {FactValue} value */
const definition = (value) => {
  const dd = document.createElement('dd');
  dd.append(...[value].flat());
  return dd;
};

/** @param {number} n */
const kb = (n) => (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// A loop's cursor is its phase, a finite clip's its seconds, held a moment at its end before it plays again. The
// viewer has no Sim clock, so Sim seconds play one to one on Real time. `where` names the clip for a clip that does
// not say how long it plays.
/**
 * @param {Clip} clip
 * @param {number} seconds
 * @param {number} walkSpeed
 * @param {string} where
 */
function clipTime(clip, seconds, walkSpeed, where) {
  const span = requirePlaySeconds(clip, walkSpeed, where);
  if (clip.loop) return seconds / span;
  return Math.min(span, seconds % (span + FINITE_REST));
}

/**
 * The walk speed the build lists for a model that plays clips.
 * @param {ShownEntry} model
 */
const walkSpeedOf = ({ id, walkSpeed }) => {
  if (walkSpeed === undefined) throw new Error(`models.json: ${id} plays clips but lists no walkSpeed`);
  return walkSpeed;
};

// ---- thumbnails: one offscreen renderer, drawn into each card's 2D canvas as it scrolls into view ----

const THUMB = 256;
/** @type {{ renderer: THREE.WebGLRenderer; stage: THREE.Scene } | null} */
let thumbs = null;
const thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
/** @type {ThumbJob[]} */
const queue = [];
/** @type {WeakMap<Element, ThumbJob>} */
const jobOf = new WeakMap();
let drawing = false;

function initThumbs() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  setupRenderer(renderer);
  const px = Math.round(THUMB * Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(px, px, false);
  thumbs = { renderer, stage: makeStage(renderer) };
}

async function drainThumbs() {
  if (drawing || !thumbs) return;
  const { renderer, stage } = thumbs;
  drawing = true;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { model, canvas } = job;
    if (!canvas.isConnected) continue;
    try {
      const loaded = await loadEntry(model);
      const obj = stillInstance(loaded, model);
      stage.add(obj);
      frame(thumbCamera, obj);
      renderer.render(stage, thumbCamera);
      stage.remove(obj);
      const src = renderer.domElement;
      canvas.width = src.width;
      canvas.height = src.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error(`${model.id}: its preview canvas has no 2D context`);
      context.drawImage(src, 0, 0);
    } catch (err) {
      console.error(model.id, err);
      canvas.closest('.card')?.classList.add('broken');
    }
  }
  drawing = false;
}

const seen = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      const job = jobOf.get(e.target);
      if (!job) throw new Error('showcase: a preview came into view that no card made');
      queue.push(job);
    }
    void drainThumbs();
  },
  { rootMargin: '400px' },
);

// ---- grid and filters ----

/** @type {ShownEntry[]} */
let entries = []; // vehicles, then models
/** @type {Map<string, ShownEntry>} */
const byId = new Map();
/** @type {ShownEntry[]} */
let shown = []; // what the filter selects, or the landing page's few models
let visible = 0; // how many of `shown` have a card
/** @type {ShowcaseTaxonomy} */
let taxonomy = { categories: {}, facets: {}, dimensions: { keyword: {}, form: { terms: {} } } };
/** @type {ShowcaseRelease | null} */
let release = null; // the latest release the models' history is read against, or null without history
/** @type {Filter} */
let filter = emptyFilter();
let drawn = false; // the grid has been built at least once
let reshuffle = 0; // landing pages asked for since the page opened
/** @type {Map<string, ReturnType<typeof makeCombobox>>} */
const combos = new Map(); // dimension -> its combobox
let closedByHash = false; // the viewer is closing because the hash no longer names a model
let pushedOpen = false; // opening the viewer added a history entry that closing it should take back

/** @type {readonly string[]} */
const FIXED_SHELVES = [ALL, UNCATEGORISED, VEHICLES];
/** @param {string} term */
const labelOf = (term) => term.charAt(0).toUpperCase() + term.slice(1).replaceAll('-', ' ');
/** @param {string} key */
const shelfLabel = (key) => (FIXED_SHELVES.includes(key) ? key : labelOf(key));
/** @type {Readonly<Record<string, string>>} */
const shelfTitles = { [VEHICLES]: 'Whole vehicles, assembled from their parts.' };
/** @param {string} dimension */
const dimensionLabel = (dimension) => (dimension === KEYWORD ? 'Keywords' : labelOf(dimension));
/**
 * The vocabulary of a dimension: a tag facet's, or what the page derives for the keywords and the form.
 * @param {string} dimension
 * @returns {VocabularyMeaning | undefined}
 */
const vocabularyOf = (dimension) => {
  const facet = taxonomy.facets[dimension];
  if (facet) return facet;
  if (dimension === KEYWORD) return taxonomy.dimensions.keyword;
  if (dimension === FORM) return taxonomy.dimensions.form;
  return undefined;
};
/** @param {string} dimension */
const dimensionMeaning = (dimension) => vocabularyOf(dimension)?.meaning ?? '';
/**
 * @param {string} dimension
 * @param {string} term
 */
const termMeaning = (dimension, term) => vocabularyOf(dimension)?.terms?.[term] ?? '';
const pickedCount = () => Object.values(filter.picks).reduce((n, terms) => n + terms.length, 0);

function renderShelves() {
  /** @type {Map<string, number>} */
  const counts = new Map([[ALL, entries.length]]);
  for (const m of entries) counts.set(shelfOf(m), (counts.get(shelfOf(m)) ?? 0) + 1);
  const categories = [...counts.keys()].filter((key) => !FIXED_SHELVES.includes(key)).sort();
  const names = [
    ALL,
    ...(counts.has(VEHICLES) ? [VEHICLES] : []),
    ...categories,
    ...(counts.has(UNCATEGORISED) ? [UNCATEGORISED] : []),
  ];
  $('shelves').replaceChildren(
    ...names.map((name) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.type = 'button';
      b.dataset.shelf = name;
      b.title = taxonomy.categories[name] ?? shelfTitles[name] ?? '';
      b.append(
        shelfLabel(name),
        Object.assign(document.createElement('span'), {
          className: 'chip-count',
          textContent: String(valueFor(counts, name, 'shelf')),
        }),
      );
      b.onclick = () => pickShelf(name);
      return b;
    }),
  );
  markShelf(false);
}

/** @param {boolean} scroll */
function markShelf(scroll) {
  for (const b of $('shelves').querySelectorAll('button')) {
    const pressed = b.dataset.shelf === filter.shelf;
    b.setAttribute('aria-pressed', String(pressed));
    if (pressed && scroll) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

// Pressing a chip in place keeps keyboard focus on it and keeps a scrolled chip row where it is.
/** @param {string} name */
function pickShelf(name) {
  filter.shelf = name;
  markShelf(true);
  applyFilter();
}

// One combobox for the keywords and one for each tag facet that any model uses, suggesting the terms that still
// leave models once the rest of the filter is applied.
function renderFacets() {
  const facets = [...new Set(entries.flatMap((m) => Object.keys(m.tags)))].sort();
  $('facets').replaceChildren(
    ...[KEYWORD, FORM, ...facets].map((dimension) => {
      const combo = makeCombobox({
        label: dimensionLabel(dimension),
        title: dimensionMeaning(dimension),
        textOf: labelOf,
        suggest: (text) =>
          suggestions(entries, filter, dimension)
            .filter(({ term }) => !text || term.includes(text.replace(/\s+/g, '-')))
            .slice(0, SUGGESTION_LIMIT)
            .map(({ term, count }) => ({
              value: term,
              text: labelOf(term),
              detail: count,
              title: termMeaning(dimension, term),
            })),
        onChange: (terms) => {
          if (terms.length) filter.picks[dimension] = terms;
          else delete filter.picks[dimension];
          applyFilter();
        },
      });
      combos.set(dimension, combo);
      return combo.element;
    }),
  );
}

/** @param {ShownEntry} model */
function makeCard(model) {
  const card = document.createElement('button');
  card.className = 'card';
  card.type = 'button';
  card.dataset.id = model.id;
  const canvas = document.createElement('canvas');
  canvas.className = 'thumb';
  canvas.width = canvas.height = 1;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', model.title);
  jobOf.set(canvas, { model, canvas });
  const label = document.createElement('div');
  label.className = 'label';
  label.append(
    Object.assign(document.createElement('div'), { className: 'name', textContent: model.title }),
    Object.assign(document.createElement('div'), {
      className: 'meta',
      textContent: `${shelfLabel(shelfOf(model))} · ${isVehicle(model) ? `${model.sites.length} parts` : kb(model.bytes)}`,
    }),
  );
  card.append(canvas, label);
  card.onclick = () => openViewer(model);
  if (thumbs) seen.observe(canvas);
  return card;
}

// Cards exist only for what is shown, so a page of thousands of matches still draws a page of previews at a time.
/** @param {number} upTo */
function showCards(upTo) {
  const from = $('grid').children.length;
  visible = Math.min(upTo, shown.length);
  $('grid').append(...shown.slice(from, visible).map(makeCard));
  const browsing = isBrowsing(filter);
  button('more').hidden = !browsing && visible >= shown.length;
  $('more').textContent = browsing ? 'Show other models' : `Show ${Math.min(PAGE_SIZE, shown.length - visible)} more`;
}

// The page's state as it stands, which is what the hash holds.
/** @returns {PageState} */
const currentState = () => {
  const open = dialog('viewer').open && viewer?.model ? viewer : null;
  return {
    filter,
    reshuffle,
    model: open?.model?.id ?? null,
    view: open ? open.view : null,
    info: open !== null && details('v-meta').open,
    smooth: Boolean(open?.smooth),
  };
};

// A change of state replaces the hash's history entry, so that Back does not step through every keystroke and filter pick;
// only opening a model pushes one, so that Back closes the viewer and returns to the grid as it was.
/** @param {boolean} [push] */
function writeHash(push = false) {
  const hash = stateHash(currentState());
  const url = `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`;
  if (hash !== location.hash.slice(1)) history[push ? 'pushState' : 'replaceState'](null, '', url);
}

function showFilter() {
  drawn = true;
  shown = isBrowsing(filter)
    ? landingModels(entries, landingSeed(dailySeed(), reshuffle))
    : entries.filter((m) => matches(m, filter));
  seen.disconnect();
  queue.length = 0;
  $('grid').replaceChildren();
  showCards(PAGE_SIZE);
  $('count').textContent = isBrowsing(filter)
    ? `Showing ${shown.length} of ${entries.length} models: search, or pick a category or a filter, to find more`
    : `${shown.length} of ${entries.length} models`;
  $('facets-toggle').textContent = pickedCount() ? `Filters (${pickedCount()})` : 'Filters';
}

function applyFilter() {
  showFilter();
  writeHash();
}

// Puts the page into a state a link, a reload or a step through history left. Only what differs is redone: stepping Back
// from an open model must return to the grid as it was, with its extra pages and scroll, and a change of filter must not
// reload the model that stays open.
/** @param {PageState} state */
function restore(state) {
  const target = { ...state, filter: knownOnly(state.filter, entries) };
  const was = currentState();
  if (!drawn || !sameGrid(was, target)) {
    filter = target.filter;
    reshuffle = target.reshuffle;
    input('search').value = filter.q;
    markShelf(false);
    for (const [dimension, combo] of combos) combo.set(filter.picks[dimension] ?? []);
    showFilter();
  }
  const model = state.model === null ? undefined : byId.get(state.model);
  if (model) {
    if (model.id !== was.model || state.view !== was.view || state.info !== was.info) void openViewer(model, state);
    else if (state.smooth !== was.smooth) void drawSmooth(state.smooth);
  } else if (dialog('viewer').open) {
    closedByHash = true;
    dialog('viewer').close();
  }
  writeHash();
}

// ---- viewer ----

/** @type {ShowcaseViewer | null} */
let viewer = null;

// The viewer, which a page whose browser has no WebGL never makes and nothing that draws runs without.
function viewerOf() {
  if (!viewer) throw new Error('showcase: the viewer was never made');
  return viewer;
}

// The model the viewer has open, which everything that draws or lists it runs after `openViewer` has set.
/** @param {ShowcaseViewer} v */
function openModel(v) {
  if (!v.model) throw new Error('showcase: the viewer has no model open');
  return v.model;
}

function initViewer() {
  const canvas = canvasOf('v-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  setupRenderer(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  /** @type {ShowcaseViewer} */
  const own = {
    view: null,
    renderer,
    camera,
    controls,
    stage: makeStage(renderer),
    obj: new THREE.Group(),
    loaded: null,
    clip: null,
    t0: 0,
    model: null,
    size: null,
    parts: [],
    spread: 0,
    exploded: false,
    movers: [],
    swing: 0,
    opened: false,
    worn: false,
    smooth: false,
  };
  viewer = own;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);

  renderer.setAnimationLoop((ms) => {
    const { model } = own;
    if (!dialog('viewer').open || !model) return;
    const clips = clipSet(own.loaded?.clips);
    const body = posingBody(model, own.loaded?.clips, own.loaded?.body);
    if (body && clips && own.clip) {
      const clip = nodeAt(clips, own.clip.split('/'));
      if (playable(clip))
        pose(own.obj, body, clip, clipTime(clip, (ms - own.t0) / 1000, walkSpeedOf(model), `${model.id} ${own.clip}`));
    }
    spreadParts(own);
    swingParts(own);
    controls.update();
    renderer.render(own.stage, camera);
  });

  button('v-close').onclick = () => dialog('viewer').close();
  dialog('viewer').addEventListener('close', () => {
    const pushed = pushedOpen;
    pushedOpen = false;
    if (closedByHash) closedByHash = false;
    else if (pushed) history.back();
    else writeHash();
  });
  dialog('viewer').addEventListener('click', (e) => {
    if (e.target === dialog('viewer')) dialog('viewer').close();
  });
  details('v-meta').addEventListener('toggle', () => {
    if (details('v-meta').open) details('v-meta').scrollIntoView({ block: 'start', behavior: 'smooth' });
    void showMeta();
    writeHash();
  });
  input('v-smooth').addEventListener('change', () => drawSmooth(input('v-smooth').checked));
  button('v-prev').onclick = () => step(-1);
  button('v-next').onclick = () => step(1);
  document.addEventListener('keydown', (e) => {
    if (!dialog('viewer').open) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
}

/** @param {ShowcaseViewer} v */
function spreadParts(v) {
  const goal = v.exploded ? 1 : 0;
  if (v.spread === goal) return;
  v.spread = Math.abs(goal - v.spread) < 0.001 ? goal : v.spread + (goal - v.spread) * EXPLODE_EASE;
  spread(v.parts, v.spread);
}

/** @param {ShowcaseViewer} v */
function swingParts(v) {
  const goal = v.opened ? 1 : 0;
  if (v.swing === goal) return;
  v.swing = Math.abs(goal - v.swing) < 0.001 ? goal : v.swing + (goal - v.swing) * OPEN_EASE;
  swing(v.movers, v.swing);
}

// Switches a vehicle or a component model between assembled, exploded and, for a vehicle with parts that open, open,
// keeping the camera's direction and fitting the camera to the view it is switching to. Open and exploded exclude each
// other, since a door's pivot inside an exploded spread shows nothing useful.
/** @param {string} view */
function showView(view) {
  const v = viewerOf();
  v.exploded = view === 'exploded';
  v.opened = view === 'open';
  v.view = view === 'assembled' ? null : view;
  writeHash();
  for (const b of $('v-clips').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.view === view));
  spread(v.parts, v.exploded ? 1 : 0);
  swing(v.movers, v.opened ? 1 : 0);
  const direction = v.camera.position.clone().sub(v.controls.target).normalize();
  frame(v.camera, v.obj, v.controls.target, direction);
  spread(v.parts, v.spread);
  swing(v.movers, v.swing);
  v.controls.update();
}

// Switches a wearable between loose and worn on the doll, keeping the camera's direction and fitting the camera to the
// view it is switching to.
/** @param {boolean} worn */
function wear(worn) {
  const v = viewerOf();
  v.worn = worn;
  v.view = worn ? 'worn' : null;
  writeHash();
  for (const b of $('v-clips').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String((b.dataset.view === 'worn') === worn));
  markSmooth();
  return redraw(true);
}

// Switches between the voxels and the smooth copy, keeping the camera as it is, since both are the one model in one
// frame and the reader is comparing them.
/** @param {boolean} smooth */
function drawSmooth(smooth) {
  const v = viewerOf();
  v.smooth = smooth;
  writeHash();
  markSmooth();
  return Promise.all([redraw(false), describe(openModel(v))]);
}

// What the stage shows of the open model, the worn view or the model itself, and that in the form the switch picks.
/**
 * @param {ShowcaseViewer} v
 * @returns {ShowableEntry}
 */
const viewed = (v) => {
  const model = openModel(v);
  return v.worn && isWearable(model) ? wornEntry(model) : model;
};
/**
 * @param {ShowcaseViewer} v
 * @param {ShowableEntry} entry
 */
const formOf = (v, entry) => (v.smooth && hasSmooth(entry) ? smoothEntry(entry) : entry);

// Draws the open model anew after a change of view or form, its parts as far apart and as open as they were; `refit`
// fits the camera to the new view, keeping its direction.
/** @param {boolean} refit */
async function redraw(refit) {
  const v = viewerOf();
  const entry = formOf(v, viewed(v));
  const loaded = await loadEntry(entry);
  if (formOf(v, viewed(v)).id !== entry.id) return; // a later pick overtook this load
  v.stage.remove(v.obj);
  v.obj = stillInstance(loaded, entry);
  v.loaded = loaded;
  v.parts = comesApart(entry) ? explodable(v.obj, entry) : [];
  v.movers = opens(loaded) ? movers(v.obj, loaded) : [];
  spread(v.parts, v.spread);
  swing(v.movers, v.swing);
  v.stage.add(v.obj);
  if (!refit) return;
  const direction = v.camera.position.clone().sub(v.controls.target).normalize();
  frame(v.camera, v.obj, v.controls.target, direction);
  v.controls.update();
}

// The switch is on while the model is drawn smooth, and off and disabled, saying why, for a view with no smooth copy.
function markSmooth() {
  const v = viewerOf();
  const available = hasSmooth(viewed(v));
  input('v-smooth').disabled = !available;
  input('v-smooth').checked = available && v.smooth;
  $('v-smooth-none').hidden = available;
  if (available) $('v-smooth').removeAttribute('aria-describedby');
  else $('v-smooth').setAttribute('aria-describedby', 'v-smooth-none');
}

/** @param {number} d */
function step(d) {
  const current = viewerOf().model?.id;
  const list = shown.some((m) => m.id === current) ? shown : entries;
  const i = list.findIndex((m) => m.id === current);
  void openViewer(itemAt(list, (i + d + list.length) % list.length));
}

// `restored` is the state to show when a link or history brought the model: its view, whether its details are open and
// whether it is drawn smooth. Otherwise the form stays as the reader last switched it.
/**
 * @param {ShownEntry} model
 * @param {PageState | null} [restored]
 */
async function openViewer(model, restored = null) {
  if (!viewer) return;
  const v = viewer;
  const opening = !dialog('viewer').open;
  v.model = model;
  v.view = null;
  v.worn = false;
  if (restored) v.smooth = restored.smooth;
  if (opening) dialog('viewer').showModal();
  if (restored) details('v-meta').open = restored.info;
  writeHash(opening && !restored);
  pushedOpen ||= opening && !restored;

  $('v-category').textContent = shelfLabel(shelfOf(model));
  $('v-name').textContent = model.title;
  // A wearable's fit in a pose is reviewed on the posing page (pose.html).
  anchor('v-pose').hidden = !isWearable(model);
  anchor('v-pose').href = `pose.html?${new URLSearchParams({ wear: model.id })}`;
  $('v-facts').replaceChildren();
  $('v-materials').replaceChildren();
  input('v-smooth').disabled = true; // until the model is drawn
  void showMeta();
  $('v-clips').replaceChildren();
  $('v-clips').setAttribute('aria-label', comesApart(model) || isWearable(model) ? 'View' : 'Clip');

  const entry = formOf(v, model);
  const loaded = await loadEntry(entry);
  if (v.model !== model) return; // a later pick overtook this load

  v.stage.remove(v.obj);
  v.obj = stillInstance(loaded, entry);
  v.loaded = loaded;
  v.clip = null;
  v.parts = comesApart(entry) ? explodable(v.obj, entry) : [];
  v.spread = 0;
  v.exploded = false;
  v.movers = opens(loaded) ? movers(v.obj, loaded) : [];
  v.swing = 0;
  v.opened = false;
  v.stage.add(v.obj);
  const { box, target } = frame(v.camera, v.obj);
  v.controls.target.copy(target);
  v.controls.update();
  v.size = box.getSize(new THREE.Vector3());
  showDrawn(model, entry, loaded, v.size);
  markSmooth();

  const set = clipSet(loaded.clips);
  if (set && posingBody(model, loaded.clips, loaded.body)) {
    const buttons = viewerClips(set);
    const names = buttons.map(({ path }) => path);
    /** @param {string} name */
    const pick = (name) => {
      v.clip = name;
      v.view = name === names[0] ? null : name;
      writeHash();
      v.t0 = performance.now();
      for (const b of $('v-clips').querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.dataset.clip === name));
    };
    /** @type {HTMLElement[]} */
    const children = [];
    /** @type {string | undefined} */
    let groupName;
    /** @type {HTMLDivElement | undefined} */
    let groupEl;
    let groupIndex = 0;
    for (const { path, label, group } of buttons) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.type = 'button';
      b.dataset.clip = path;
      b.textContent = label;
      b.onclick = () => pick(path);
      if (group === undefined) {
        groupName = undefined;
        groupEl = undefined;
        children.push(b);
      } else {
        if (group !== groupName || !groupEl) {
          groupName = group;
          const captionId = `v-clip-group-${++groupIndex}`;
          groupEl = document.createElement('div');
          groupEl.className = 'clip-group';
          groupEl.setAttribute('role', 'group');
          groupEl.setAttribute('aria-labelledby', captionId);
          const caption = document.createElement('span');
          caption.id = captionId;
          caption.className = 'clip-group-label';
          caption.textContent = group;
          groupEl.append(caption);
          children.push(groupEl);
        }
        groupEl.append(b);
      }
    }
    $('v-clips').replaceChildren(...children);
    const first = names.find((name) => name === restored?.view) ?? names[0];
    if (first !== undefined) pick(first);
  }
  if (comesApart(model)) {
    /** @type {[view: string, text: string][]} */
    const views = [
      ['assembled', 'Assembled'],
      ['exploded', 'Exploded'],
    ];
    if (opens(loaded)) views.push(['open', 'Open']);
    $('v-clips').replaceChildren(...viewChips(views, showView));
    const restoredView = views.find(([view]) => view === restored?.view);
    if (restoredView) showView(restoredView[0]);
  }
  if (isWearable(model))
    $('v-clips').replaceChildren(
      ...viewChips(
        [
          ['loose', looseName(model)],
          ['worn', 'Worn'],
        ],
        (view) => wear(view === 'worn'),
      ),
    );
  if (isWearable(model) && restored?.view === 'worn') await wear(true);
}

// The model in the form the switch picks, once that form has loaded. A model not yet drawn once is shown by
// `openViewer` when it has been.
/** @param {ShownEntry} model */
async function describe(model) {
  const v = viewerOf();
  const entry = formOf(v, model);
  const loaded = await loadEntry(entry);
  if (v.model === model && v.size && formOf(v, model).id === entry.id) showDrawn(model, entry, loaded, v.size);
}

// The facts and materials of `model` as `entry` draws it: what it is, from the model, and what is drawn, from the file
// in the form shown. Its size stays as framed on opening, since both forms are the one model within half a voxel.
/**
 * @param {ShownEntry} model
 * @param {ShowableEntry} entry
 * @param {Loaded} loaded
 * @param {THREE.Vector3} size
 */
function showDrawn(model, entry, loaded, size) {
  const own = isVehicle(entry) ? undefined : entry;
  const file = isVehicle(model) ? model.placements : own?.file;
  $('v-id').textContent = file ?? model.id;
  anchor('v-download').hidden = !file;
  if (file) {
    anchor('v-download').href = `built/${file}`;
    anchor('v-download').setAttribute('download', file);
    anchor('v-download').textContent = isVehicle(model) ? 'Download placements' : 'Download .glb';
  }
  // A kit layout has sites like a vehicle, but is not itself a whole vehicle in the catalogue.
  const shelfKey = isVehicle(model) && !model.placements ? UNCATEGORISED : shelfOf(model);
  /** @type {ShownFact[]} */
  const facts = [
    ...(shelfKey === UNCATEGORISED
      ? []
      : [
          {
            label: 'Category',
            value: shelfLabel(shelfKey),
            title: taxonomy.categories[shelfKey] ?? shelfTitles[shelfKey],
          },
        ]),
    ...Object.entries(model.tags).map(([facet, terms]) => ({
      label: labelOf(facet),
      value: terms.map(labelOf).join(', '),
    })),
    { label: 'Form', value: labelOf(model.form), title: termMeaning(FORM, model.form) },
    ...(model.keywords.length > 0 ? [{ label: 'Keywords', value: model.keywords.map(labelOf).join(', ') }] : []),
    ...(isVehicle(model)
      ? [{ label: 'Parts', value: String(model.sites.length) }]
      : model.components
        ? [{ label: 'Components', value: String(model.components.length) }]
        : []),
    ...(model.massKg === undefined ? [] : [{ label: 'Mass', value: kg(model.massKg) }]),
    ...(model.massKg !== undefined && model.volumeM3 !== undefined && model.massKg > 0 && model.volumeM3 > 0
      ? [{ label: 'Density', value: `${Math.round(model.massKg / model.volumeM3).toLocaleString('en')} kg/m³` }]
      : []),
    { label: 'Size', value: `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m` },
    { label: 'Triangles', value: Math.round(loaded.triangles).toLocaleString('en') },
    ...(own ? [{ label: 'File', value: kb(own.bytes) }] : []),
    ...(model.history === undefined
      ? []
      : [
          {
            label: 'Versions',
            value: versionsOf(model.history),
            title: 'The releases that introduced the model and last changed it.',
          },
        ]),
  ];
  const posing = posingBody(model, loaded.clips, loaded.body);
  if (posing) facts.push({ label: 'Bones', value: String(posing.bones.length) });
  $('v-facts').replaceChildren(
    ...facts.flatMap(({ label, value, title = '' }) => [
      Object.assign(document.createElement('dt'), { textContent: label, title }),
      definition(value),
    ]),
  );

  const mats = loaded.materials.length
    ? loaded.materials.map((m) => {
        const li = document.createElement('li');
        if (isStandard(m)) {
          const sw = document.createElement('span');
          sw.className = 'swatch';
          sw.style.background = `#${m.color.getHexString(THREE.SRGBColorSpace)}`;
          li.append(sw, materialName(m));
        } else li.append(materialName(m));
        return li;
      })
    : [Object.assign(document.createElement('li'), { textContent: 'Vertex colours' })];
  $('v-materials').replaceChildren(...mats);
}

// A chip for each of a model's views, [view, text], the first pressed; picking one calls `pick` with its view.
/**
 * @param {readonly (readonly [view: string, text: string])[]} views
 * @param {(view: string) => unknown} pick
 */
const viewChips = (views, pick) =>
  views.map(([view, text], i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.dataset.view = view;
    b.textContent = text;
    b.setAttribute('aria-pressed', String(i === 0));
    b.onclick = () => pick(view);
    return b;
  });

// ---- metadata ----

// The manifest and the models' sidecars, as the built tree holds them, fetched once the metadata panel is open. A
// failed fetch is forgotten, so opening the panel again retries it.
/** @type {Map<string, Promise<unknown>>} */
const fetched = new Map();
/**
 * @param {string} path
 * @returns {Promise<unknown>}
 */
function builtJson(path) {
  let loading = fetched.get(path);
  if (!loading) {
    loading = fetch(`built/${path}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${path}: ${r.status} ${r.statusText}`);
        /** @type {Promise<unknown>} */
        const body = r.json();
        return body;
      })
      .catch((err) => {
        fetched.delete(path);
        throw err;
      });
    fetched.set(path, loading);
  }
  return loading;
}

// The unit follows the mass as the finer unit rounds it, so a mass just short of a boundary never reads as 1000 of
// the finer unit.
/** @param {number} n */
function kg(n) {
  const grams = Math.round(n * 1000);
  if (grams < 1000) return `${grams} g`;
  const kilos = Math.round(grams / 10) / 100;
  return kilos < 1000 ? `${kilos} kg` : `${(kilos / 1000).toFixed(2)} t`;
}

/** @param {string} text */
function breakable(text) {
  const fragment = document.createDocumentFragment();
  for (const [i, piece] of text.split(/(?<=[_-])/).entries())
    fragment.append(...(i ? [document.createElement('wbr')] : []), piece);
  return fragment;
}

// A model id names another model, which the viewer opens in this one's place; anything else is its own text.
/**
 * @param {string} id
 * @param {ShownEntry} open
 */
function modelRef(id, open) {
  const target = byId.get(id);
  if (!target || target === open) return breakable(id);
  const a = Object.assign(document.createElement('a'), {
    href: `#${stateHash({ ...currentState(), model: id, view: null, info: false })}`,
  });
  a.append(breakable(id));
  a.onclick = (e) => {
    e.preventDefault();
    void openViewer(target);
  };
  return a;
}

/** @param {unknown} v */
const isScalar = (v) => v === null || typeof v !== 'object';
/** @param {unknown} v */
const scalar = (v) => (typeof v === 'number' ? String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(4))) : String(v));
/** @param {Readonly<Record<string, unknown>> | readonly unknown[]} record */
function tree(record) {
  const dl = document.createElement('dl');
  dl.className = 'tree';
  for (const [key, value] of Object.entries(record)) {
    /** @type {readonly unknown[] | Readonly<Record<string, unknown>> | undefined} */
    const members = isList(value) ? value : isObject(value) ? value : undefined;
    if (members === undefined || (isList(members) && members.every(isScalar))) {
      dl.append(
        Object.assign(document.createElement('dt'), { textContent: key }),
        Object.assign(document.createElement('dd'), { textContent: [value].flat().map(scalar).join(', ') }),
      );
      continue;
    }
    const fold = document.createElement('details');
    fold.open = JSON.stringify(value).length < 80;
    const size = Object.keys(members).length;
    fold.append(
      Object.assign(document.createElement('summary'), {
        textContent: `${key} (${size} ${isList(value) ? 'items' : 'fields'})`,
      }),
      tree(members),
    );
    const nested = Object.assign(document.createElement('dd'), { className: 'nested' });
    nested.append(fold);
    dl.append(nested);
  }
  return dl;
}

/**
 * @param {string} title
 * @param {Readonly<Record<string, unknown>>} data
 */
function record(title, data) {
  const fold = document.createElement('details');
  fold.className = 'record';
  fold.append(Object.assign(document.createElement('summary'), { textContent: title }), tree(data));
  return fold;
}

/**
 * The rows of the parts table: a vehicle's sites, or the parts a model's sidecar lists.
 * @param {ShownEntry} model
 * @param {unknown} sidecar
 * @returns {[name: string, id: string, massKg: number | undefined][]}
 */
function partRows(model, sidecar) {
  if (isVehicle(model)) return model.sites.map(({ site, model: id }) => [site, id, byId.get(id)?.massKg]);
  if (!isObject(sidecar) || !isObject(sidecar.parts)) return [];
  return Object.entries(sidecar.parts).flatMap(([name, part]) =>
    isObject(part)
      ? [
          [
            name,
            typeof part.item === 'string' ? part.item : '',
            typeof part.massKg === 'number' ? part.massKg : undefined,
          ],
        ]
      : [],
  );
}

/**
 * The row of the manifest for `id`, among its models and vehicles, if it has one.
 * @param {unknown} manifest
 * @param {string} id
 */
function manifestRow(manifest, id) {
  if (!isObject(manifest) || !isList(manifest.models) || !isList(manifest.vehicles))
    throw new Error('built/manifest.json: lists no models and vehicles');
  /** @type {readonly unknown[]} */
  const rows = [...manifest.models, ...manifest.vehicles];
  return rows.find((row) => isObject(row) && row.id === id);
}

async function showMeta() {
  const v = viewerOf();
  const model = openModel(v);
  $('v-parts').hidden = true;
  $('v-records').replaceChildren();
  if (!details('v-meta').open) return;
  $('v-records').textContent = 'Loading…';
  const file = isVehicle(model) ? model.placements : model.sidecar;
  /** @type {unknown} */
  let entry;
  /** @type {unknown} */
  let sidecar;
  try {
    const [manifest, own] = await Promise.all([builtJson('manifest.json'), file ? builtJson(file) : undefined]);
    entry = manifestRow(manifest, model.id);
    sidecar = own;
  } catch (err) {
    if (v.model === model)
      $('v-records').textContent = `The metadata did not load (${err instanceof Error ? err.message : String(err)}).`;
    return;
  }
  if (v.model !== model) return; // a later pick overtook this load

  const rows = partRows(model, sidecar);
  table('v-parts').tBodies[0]?.replaceChildren(
    ...rows.map(([name, id, massKg]) => {
      const tr = document.createElement('tr');
      tr.append(
        ...[breakable(name), modelRef(id, model), massKg === undefined ? '' : kg(massKg)].map((cell, i) => {
          const td = document.createElement('td');
          if (i === 2) td.className = 'num';
          td.append(cell);
          return td;
        }),
      );
      return tr;
    }),
  );
  $('v-parts').hidden = rows.length === 0;
  $('v-records').replaceChildren(
    ...(isObject(entry) ? [record('manifest.json', entry)] : []),
    ...(file && isObject(sidecar) ? [record(file.split('/').at(-1) ?? file, sidecar)] : []),
  );
}

// ---- start ----

async function main() {
  try {
    initThumbs();
    initViewer();
  } catch (err) {
    console.error(err);
    const note = document.createElement('p');
    note.className = 'notice';
    note.textContent = `The 3D previews need WebGL, which this browser did not provide (${err instanceof Error ? err.message : String(err)}). The models are still listed and can be downloaded from the repository.`;
    $('grid').before(note);
  }
  /** @type {ShowcaseCatalogue} */
  const {
    taxonomy: vocabulary,
    models,
    vehicles,
    assemblies = [],
    release: latest,
  } = await fetch('models.json').then((r) => r.json());
  taxonomy = vocabulary;
  release = latest ?? null;
  registerModels(models);
  entries = [...vehicles, ...models];
  // Kit assemblies are deep-linkable for review without duplicating their fused models in the catalogue grid.
  for (const m of [...entries, ...assemblies]) byId.set(m.id, m);
  renderShelves();
  renderFacets();
  input('search').addEventListener('input', () => {
    filter.q = input('search').value;
    applyFilter();
  });
  button('more').onclick = () => {
    if (isBrowsing(filter)) {
      reshuffle++;
      applyFilter();
    } else showCards(visible + PAGE_SIZE);
  };
  button('facets-toggle').onclick = () => {
    const open = button('facets-toggle').getAttribute('aria-expanded') !== 'true';
    button('facets-toggle').setAttribute('aria-expanded', String(open));
  };
  restore(parseState(location.hash));
  window.addEventListener('hashchange', () => {
    const state = parseState(location.hash);
    if (location.hash.slice(1) !== stateHash(currentState())) restore(state);
  });
}

void main();
