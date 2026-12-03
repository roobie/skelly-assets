// The showcase page: a grid of thumbnails drawn by one shared offscreen renderer, and a viewer dialog with orbit
// controls and, for creatures, their body-backed pose clips. A vehicle is shown assembled from its parts' models, and
// can be exploded to show each part apart from the others, as can a model that comes in components, or opened, with
// every door, lid and shutter at its stop; a wearable can be shown loose or worn on the doll. Whatever it shows can be
// drawn smooth where it has a smooth copy. What it draws, and how, is render.mjs's.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clipPlaySeconds } from './clipFrames.mjs';
import { makeCombobox } from './combobox.mjs';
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
import {
  canPose,
  clipAt,
  clipSet,
  comesApart,
  explodable,
  frame,
  hasSmooth,
  isVehicle,
  isWearable,
  loadEntry,
  looseName,
  makeStage,
  movers,
  opens,
  playable,
  pose,
  registerModels,
  setupRenderer,
  smoothEntry,
  spread,
  stillInstance,
  swing,
  wornEntry,
} from './render.mjs';

const $ = (id) => document.getElementById(id);
const FINITE_REST = 0.6; // s held after a finite clip, such as an attack, before it plays again
const SUGGESTION_LIMIT = 40; // terms a combobox lists at once; typing narrows them
const EXPLODE_EASE = 0.12; // share of the remaining way an exploding part moves each frame
const OPEN_EASE = 0.12; // the same for the clock of the parts that open

// The viewer's buttons, by the clip's path within its stance, in the order they show.
const CLIP_NAMES = { walk: 'Walk', 'move/trudge': 'Trudge', attack: 'Attack', pounce: 'Pounce', idle: 'Idle' };
// Where a model stands in the releases, each version linking to its release page; history is null for a model no
// release holds. A vehicle, or a site built without history, has none to show.
function versionsOf(history) {
  const link = (version) =>
    Object.assign(document.createElement('a'), {
      href: release.url + version,
      textContent: version,
      target: '_blank',
      rel: 'noopener',
    });
  if (history === null) return ['New since ', link(release.version)];
  return [
    'Introduced in ',
    link(history.introduced),
    ...(history.updated === history.introduced ? [] : [' · Last changed in ', link(history.updated)]),
    ...(history.changed ? [' · changed on main since ', link(release.version)] : []),
  ];
}

// A fact's value is text or a list of text and nodes.
const definition = (value) => {
  const dd = document.createElement('dd');
  dd.append(...[value].flat());
  return dd;
};

const kb = (n) => (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// A loop's cursor is its phase, a finite clip's its seconds, held a moment at its end before it plays again. The
// viewer has no Sim clock, so Sim seconds play one to one on Real time.
function clipTime(clip, seconds, walkSpeed) {
  const span = clipPlaySeconds(clip, walkSpeed);
  if (clip.loop) return seconds / span;
  return Math.min(span, seconds % (span + FINITE_REST));
}

// ---- thumbnails: one offscreen renderer, drawn into each card's 2D canvas as it scrolls into view ----

const THUMB = 256;
let thumbRenderer = null;
let thumbStage = null;
const thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
const queue = [];
let drawing = false;

function initThumbs() {
  thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  setupRenderer(thumbRenderer);
  const px = Math.round(THUMB * Math.min(2, window.devicePixelRatio || 1));
  thumbRenderer.setSize(px, px, false);
  thumbStage = makeStage(thumbRenderer);
}

async function drainThumbs() {
  if (drawing) return;
  drawing = true;
  while (queue.length) {
    const { model, canvas } = queue.shift();
    if (!canvas.isConnected) continue;
    try {
      const loaded = await loadEntry(model);
      const obj = stillInstance(loaded, model);
      thumbStage.add(obj);
      frame(thumbCamera, obj);
      thumbRenderer.render(thumbStage, thumbCamera);
      thumbStage.remove(obj);
      const src = thumbRenderer.domElement;
      canvas.width = src.width;
      canvas.height = src.height;
      canvas.getContext('2d').drawImage(src, 0, 0);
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
      queue.push({ model: e.target._model, canvas: e.target });
    }
    void drainThumbs();
  },
  { rootMargin: '400px' },
);

// ---- grid and filters ----

let entries = []; // vehicles, then models
const byId = new Map();
let shown = []; // what the filter selects, or the landing page's few models
let visible = 0; // how many of `shown` have a card
let taxonomy = { categories: {}, facets: {}, dimensions: { keyword: {}, form: { terms: {} } } };
let release = null; // the latest release the models' history is read against: { version, url }, or null without history
let filter = emptyFilter();
let drawn = false; // the grid has been built at least once
let reshuffle = 0; // landing pages asked for since the page opened
const combos = new Map(); // dimension -> its combobox
let closedByHash = false; // the viewer is closing because the hash no longer names a model
let pushedOpen = false; // opening the viewer added a history entry that closing it should take back

const labelOf = (term) => term[0].toUpperCase() + term.slice(1).replaceAll('-', ' ');
const shelfLabel = (key) => ([ALL, UNCATEGORISED, VEHICLES].includes(key) ? key : labelOf(key));
const shelfTitles = { [VEHICLES]: 'Whole vehicles, assembled from their parts.' };
const dimensionLabel = (dimension) => (dimension === KEYWORD ? 'Keywords' : labelOf(dimension));
const derivedDimensions = { [KEYWORD]: 'keyword', [FORM]: 'form' };
const vocabularyOf = (dimension) => taxonomy.facets[dimension] ?? taxonomy.dimensions[derivedDimensions[dimension]];
const dimensionMeaning = (dimension) => vocabularyOf(dimension)?.meaning ?? '';
const termMeaning = (dimension, term) => vocabularyOf(dimension)?.terms?.[term] ?? '';
const pickedCount = () => Object.values(filter.picks).reduce((n, terms) => n + terms.length, 0);

function renderShelves() {
  const counts = new Map([[ALL, entries.length]]);
  for (const m of entries) counts.set(shelfOf(m), (counts.get(shelfOf(m)) ?? 0) + 1);
  const categories = [...counts.keys()].filter((key) => ![ALL, UNCATEGORISED, VEHICLES].includes(key)).sort();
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
        Object.assign(document.createElement('span'), { className: 'chip-count', textContent: counts.get(name) }),
      );
      b.onclick = () => pickShelf(name);
      return b;
    }),
  );
  markShelf(false);
}

function markShelf(scroll) {
  for (const b of $('shelves').children) {
    const pressed = b.dataset.shelf === filter.shelf;
    b.setAttribute('aria-pressed', String(pressed));
    if (pressed && scroll) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

// Pressing a chip in place keeps keyboard focus on it and keeps a scrolled chip row where it is.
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
  canvas._model = model;
  const label = document.createElement('div');
  label.className = 'label';
  label.innerHTML = '<div class="name"></div><div class="meta"></div>';
  label.querySelector('.name').textContent = model.title;
  label.querySelector('.meta').textContent =
    `${shelfLabel(shelfOf(model))} · ${isVehicle(model) ? `${model.sites.length} parts` : kb(model.bytes)}`;
  card.append(canvas, label);
  card.onclick = () => openViewer(model);
  if (thumbRenderer) seen.observe(canvas);
  return card;
}

// Cards exist only for what is shown, so a page of thousands of matches still draws a page of previews at a time.
function showCards(upTo) {
  const from = $('grid').children.length;
  visible = Math.min(upTo, shown.length);
  $('grid').append(...shown.slice(from, visible).map(makeCard));
  const browsing = isBrowsing(filter);
  $('more').hidden = !browsing && visible >= shown.length;
  $('more').textContent = browsing ? 'Show other models' : `Show ${Math.min(PAGE_SIZE, shown.length - visible)} more`;
}

// The page's state as it stands, which is what the hash holds.
const currentState = () => {
  const open = $('viewer').open && viewer.model;
  return {
    filter,
    reshuffle,
    model: open ? viewer.model.id : null,
    view: open ? viewer.view : null,
    info: Boolean(open) && $('v-meta').open,
    smooth: Boolean(open) && viewer.smooth,
  };
};

// A change of state replaces the hash's history entry, so that Back does not step through every keystroke and filter pick;
// only opening a model pushes one, so that Back closes the viewer and returns to the grid as it was.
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
function restore(state) {
  const target = { ...state, filter: knownOnly(state.filter, entries) };
  const was = currentState();
  if (!drawn || !sameGrid(was, target)) {
    filter = target.filter;
    reshuffle = target.reshuffle;
    $('search').value = filter.q;
    markShelf(false);
    for (const [dimension, combo] of combos) combo.set(filter.picks[dimension] ?? []);
    showFilter();
  }
  const model = byId.get(state.model);
  if (model) {
    if (model.id !== was.model || state.view !== was.view || state.info !== was.info) void openViewer(model, state);
    else if (state.smooth !== was.smooth) void drawSmooth(state.smooth);
  } else if ($('viewer').open) {
    closedByHash = true;
    $('viewer').close();
  }
  writeHash();
}

// ---- viewer ----

let viewer = null;

function initViewer() {
  const canvas = $('v-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  setupRenderer(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  viewer = {
    view: null,
    renderer,
    camera,
    controls,
    stage: makeStage(renderer),
    obj: null,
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
    if (!$('viewer').open) return;
    const v = viewer;
    const clips = clipSet(v.loaded?.clips);
    if (v.obj && canPose(v.model, v.loaded?.clips, v.loaded?.body) && v.clip) {
      const clip = clipAt(clips, v.clip);
      pose(v.obj, v.loaded.body, clip, clipTime(clip, (ms - v.t0) / 1000, v.model.walkSpeed));
    }
    spreadParts(v);
    swingParts(v);
    controls.update();
    renderer.render(v.stage, camera);
  });

  $('v-close').onclick = () => $('viewer').close();
  $('viewer').addEventListener('close', () => {
    const pushed = pushedOpen;
    pushedOpen = false;
    if (closedByHash) closedByHash = false;
    else if (pushed) history.back();
    else writeHash();
  });
  $('viewer').addEventListener('click', (e) => {
    if (e.target === $('viewer')) $('viewer').close();
  });
  $('v-meta').addEventListener('toggle', () => {
    if ($('v-meta').open) $('v-meta').scrollIntoView({ block: 'start', behavior: 'smooth' });
    void showMeta();
    writeHash();
  });
  $('v-smooth').addEventListener('change', () => drawSmooth($('v-smooth').checked));
  $('v-prev').onclick = () => step(-1);
  $('v-next').onclick = () => step(1);
  document.addEventListener('keydown', (e) => {
    if (!$('viewer').open) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
}

function spreadParts(v) {
  const goal = v.exploded ? 1 : 0;
  if (v.spread === goal) return;
  v.spread = Math.abs(goal - v.spread) < 0.001 ? goal : v.spread + (goal - v.spread) * EXPLODE_EASE;
  spread(v.parts, v.spread);
}

function swingParts(v) {
  const goal = v.opened ? 1 : 0;
  if (v.swing === goal) return;
  v.swing = Math.abs(goal - v.swing) < 0.001 ? goal : v.swing + (goal - v.swing) * OPEN_EASE;
  swing(v.movers, v.swing);
}

// Switches a vehicle or a component model between assembled, exploded and, for a vehicle with parts that open, open,
// keeping the camera's direction and fitting the camera to the view it is switching to. Open and exploded exclude each
// other, since a door's pivot inside an exploded spread shows nothing useful.
function showView(view) {
  const v = viewer;
  v.exploded = view === 'exploded';
  v.opened = view === 'open';
  v.view = view === 'assembled' ? null : view;
  writeHash();
  for (const b of $('v-clips').children) b.setAttribute('aria-pressed', String(b.dataset.view === view));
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
function wear(worn) {
  const v = viewer;
  v.worn = worn;
  v.view = worn ? 'worn' : null;
  writeHash();
  for (const b of $('v-clips').children) b.setAttribute('aria-pressed', String((b.dataset.view === 'worn') === worn));
  markSmooth();
  return redraw(true);
}

// Switches between the voxels and the smooth copy, keeping the camera as it is, since both are the one model in one
// frame and the reader is comparing them.
function drawSmooth(smooth) {
  viewer.smooth = smooth;
  writeHash();
  markSmooth();
  return Promise.all([redraw(false), describe(viewer.model)]);
}

// What the stage shows of the open model, the worn view or the model itself, and that in the form the switch picks.
const viewed = () => (viewer.worn ? wornEntry(viewer.model) : viewer.model);
const formOf = (entry) => (viewer.smooth && hasSmooth(entry) ? smoothEntry(entry) : entry);

// Draws the open model anew after a change of view or form, its parts as far apart and as open as they were; `refit`
// fits the camera to the new view, keeping its direction.
async function redraw(refit) {
  const v = viewer;
  const entry = formOf(viewed());
  const loaded = await loadEntry(entry);
  if (formOf(viewed()).id !== entry.id) return; // a later pick overtook this load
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
  const available = hasSmooth(viewed());
  $('v-smooth').disabled = !available;
  $('v-smooth').checked = available && viewer.smooth;
  $('v-smooth-none').hidden = available;
  if (available) $('v-smooth').removeAttribute('aria-describedby');
  else $('v-smooth').setAttribute('aria-describedby', 'v-smooth-none');
}

function step(d) {
  const list = shown.some((m) => m.id === viewer.model?.id) ? shown : entries;
  const i = list.findIndex((m) => m.id === viewer.model?.id);
  void openViewer(list[(i + d + list.length) % list.length]);
}

// `restored` is the state to show when a link or history brought the model: its view, whether its details are open and
// whether it is drawn smooth. Otherwise the form stays as the reader last switched it.
async function openViewer(model, restored = null) {
  if (!viewer) return;
  const opening = !$('viewer').open;
  viewer.model = model;
  viewer.view = null;
  viewer.worn = false;
  if (restored) viewer.smooth = restored.smooth;
  if (opening) $('viewer').showModal();
  if (restored) $('v-meta').open = restored.info;
  writeHash(opening && !restored);
  pushedOpen ||= opening && !restored;

  $('v-category').textContent = shelfLabel(shelfOf(model));
  $('v-name').textContent = model.title;
  // A wearable's fit in a pose is reviewed on the posing page (pose.html).
  $('v-pose').hidden = !isWearable(model);
  $('v-pose').href = `pose.html?${new URLSearchParams({ wear: model.id })}`;
  $('v-facts').replaceChildren();
  $('v-materials').replaceChildren();
  $('v-smooth').disabled = true; // until the model is drawn
  void showMeta();
  $('v-clips').replaceChildren();
  $('v-clips').setAttribute('aria-label', comesApart(model) || isWearable(model) ? 'View' : 'Clip');

  const entry = formOf(model);
  const loaded = await loadEntry(entry);
  if (viewer.model !== model) return; // a later pick overtook this load

  if (viewer.obj) viewer.stage.remove(viewer.obj);
  viewer.obj = stillInstance(loaded, entry);
  viewer.loaded = loaded;
  viewer.clip = null;
  viewer.parts = comesApart(entry) ? explodable(viewer.obj, entry) : [];
  viewer.spread = 0;
  viewer.exploded = false;
  viewer.movers = opens(loaded) ? movers(viewer.obj, loaded) : [];
  viewer.swing = 0;
  viewer.opened = false;
  viewer.stage.add(viewer.obj);
  const { box, target } = frame(viewer.camera, viewer.obj);
  viewer.controls.target.copy(target);
  viewer.controls.update();
  viewer.size = box.getSize(new THREE.Vector3());
  showDrawn(model, entry, loaded);
  markSmooth();

  if (canPose(model, loaded.clips, loaded.body)) {
    const clips = clipSet(loaded.clips);
    const names = Object.keys(CLIP_NAMES).filter((n) => playable(clipAt(clips, n)));
    const pick = (name) => {
      viewer.clip = name;
      viewer.view = name === names[0] ? null : name;
      writeHash();
      viewer.t0 = performance.now();
      for (const b of $('v-clips').children) b.setAttribute('aria-pressed', String(b.dataset.clip === name));
    };
    $('v-clips').replaceChildren(
      ...names.map((n) => {
        const b = document.createElement('button');
        b.className = 'chip';
        b.type = 'button';
        b.dataset.clip = n;
        b.textContent = CLIP_NAMES[n];
        b.onclick = () => pick(n);
        return b;
      }),
    );
    pick(names.includes(restored?.view) ? restored.view : names[0]);
  }
  if (comesApart(model)) {
    const views = [['assembled', 'Assembled'], ['exploded', 'Exploded'], ...(opens(loaded) ? [['open', 'Open']] : [])];
    $('v-clips').replaceChildren(...viewChips(views, showView));
    if (views.some(([view]) => view === restored?.view)) showView(restored.view);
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

// The model in the form the switch picks, once that form has loaded.
async function describe(model) {
  const entry = formOf(model);
  const loaded = await loadEntry(entry);
  if (viewer.model === model && formOf(model).id === entry.id) showDrawn(model, entry, loaded);
}

// The facts and materials of `model` as `entry` draws it: what it is, from the model, and what is drawn, from the file
// in the form shown. Its size stays as framed on opening, since both forms are the one model within half a voxel.
function showDrawn(model, entry, loaded) {
  const file = isVehicle(model) ? model.placements : entry.file;
  $('v-id').textContent = file ?? model.id;
  $('v-download').hidden = !file;
  if (file) {
    $('v-download').href = `built/${file}`;
    $('v-download').setAttribute('download', file);
    $('v-download').textContent = isVehicle(model) ? 'Download placements' : 'Download .glb';
  }
  const size = viewer.size;
  // A kit layout has sites like a vehicle, but is not itself a whole vehicle in the catalogue.
  const shelfKey = isVehicle(model) && !model.placements ? UNCATEGORISED : shelfOf(model);
  const facts = [
    ...(shelfKey === UNCATEGORISED
      ? []
      : [['Category', shelfLabel(shelfKey), taxonomy.categories[shelfKey] ?? shelfTitles[shelfKey]]]),
    ...Object.entries(model.tags).map(([facet, terms]) => [labelOf(facet), terms.map(labelOf).join(', ')]),
    ['Form', labelOf(model.form), termMeaning(FORM, model.form)],
    ...(model.keywords.length > 0 ? [['Keywords', model.keywords.map(labelOf).join(', ')]] : []),
    ...(isVehicle(model)
      ? [['Parts', model.sites.length]]
      : model.components
        ? [['Components', model.components.length]]
        : []),
    ...(model.massKg === undefined ? [] : [['Mass', kg(model.massKg)]]),
    ...(model.massKg > 0 && model.volumeM3 > 0
      ? [['Density', `${Math.round(model.massKg / model.volumeM3).toLocaleString('en')} kg/m³`]]
      : []),
    ['Size', `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`],
    ['Triangles', Math.round(loaded.triangles).toLocaleString('en')],
    ...(isVehicle(model) ? [] : [['File', kb(entry.bytes)]]),
    ...(model.history === undefined
      ? []
      : [['Versions', versionsOf(model.history), 'The releases that introduced the model and last changed it.']]),
  ];
  if (canPose(model, loaded.clips, loaded.body)) facts.push(['Bones', loaded.body.bones.length]);
  $('v-facts').replaceChildren(
    ...facts.flatMap(([k, v, title = '']) => [
      Object.assign(document.createElement('dt'), { textContent: k, title }),
      definition(v),
    ]),
  );

  const mats = loaded.materials.length
    ? loaded.materials.map((m) => {
        const li = document.createElement('li');
        const sw = document.createElement('span');
        sw.className = 'swatch';
        sw.style.background = `#${m.color.getHexString(THREE.SRGBColorSpace)}`;
        li.append(sw, m.userData?.materialId ?? m.name);
        return li;
      })
    : [Object.assign(document.createElement('li'), { textContent: 'Vertex colours' })];
  $('v-materials').replaceChildren(...mats);
}

// A chip for each of a model's views, [view, text], the first pressed; picking one calls `pick` with its view.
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
const fetched = new Map();
function builtJson(path) {
  if (!fetched.has(path)) {
    fetched.set(
      path,
      fetch(`built/${path}`)
        .then((r) => {
          if (!r.ok) throw new Error(`${path}: ${r.status} ${r.statusText}`);
          return r.json();
        })
        .catch((err) => {
          fetched.delete(path);
          throw err;
        }),
    );
  }
  return fetched.get(path);
}

// The unit follows the mass as the finer unit rounds it, so a mass just short of a boundary never reads as 1000 of
// the finer unit.
function kg(n) {
  const grams = Math.round(n * 1000);
  if (grams < 1000) return `${grams} g`;
  const kilos = Math.round(grams / 10) / 100;
  return kilos < 1000 ? `${kilos} kg` : `${(kilos / 1000).toFixed(2)} t`;
}

function breakable(text) {
  const fragment = document.createDocumentFragment();
  for (const [i, piece] of text.split(/(?<=[_-])/).entries())
    fragment.append(...(i ? [document.createElement('wbr')] : []), piece);
  return fragment;
}

// A model id names another model, which the viewer opens in this one's place; anything else is its own text.
function modelRef(id) {
  const target = typeof id === 'string' && byId.get(id);
  if (!target || target === viewer.model) return breakable(id ?? '');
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

const isScalar = (v) => v === null || typeof v !== 'object';
const scalar = (v) => (typeof v === 'number' ? String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(4))) : String(v));
function tree(record) {
  const dl = document.createElement('dl');
  dl.className = 'tree';
  for (const [key, value] of Object.entries(record)) {
    if (isScalar(value) || (Array.isArray(value) && value.every(isScalar))) {
      dl.append(
        Object.assign(document.createElement('dt'), { textContent: key }),
        Object.assign(document.createElement('dd'), { textContent: [value].flat().map(scalar).join(', ') }),
      );
      continue;
    }
    const fold = document.createElement('details');
    fold.open = JSON.stringify(value).length < 80;
    const size = Object.keys(value).length;
    fold.append(
      Object.assign(document.createElement('summary'), {
        textContent: `${key} (${size} ${Array.isArray(value) ? 'items' : 'fields'})`,
      }),
      tree(value),
    );
    dl.append(Object.assign(document.createElement('dd'), { className: 'nested' }));
    dl.lastChild.append(fold);
  }
  return dl;
}

function record(title, data) {
  const fold = document.createElement('details');
  fold.className = 'record';
  fold.append(Object.assign(document.createElement('summary'), { textContent: title }), tree(data));
  return fold;
}

function partRows(model, sidecar) {
  if (isVehicle(model)) return model.sites.map(({ site, model: id }) => [site, id, byId.get(id)?.massKg]);
  return Object.entries(sidecar?.parts ?? {}).map(([name, { item, massKg }]) => [name, item, massKg]);
}

async function showMeta() {
  const model = viewer.model;
  $('v-parts').hidden = true;
  $('v-records').replaceChildren();
  if (!$('v-meta').open) return;
  $('v-records').textContent = 'Loading…';
  const file = isVehicle(model) ? model.placements : model.sidecar;
  let manifest;
  let sidecar;
  try {
    [manifest, sidecar] = await Promise.all([builtJson('manifest.json'), file && builtJson(file)]);
  } catch (err) {
    if (viewer.model === model) $('v-records').textContent = `The metadata did not load (${err.message}).`;
    return;
  }
  if (viewer.model !== model) return; // a later pick overtook this load

  const rows = partRows(model, sidecar);
  $('v-parts').tBodies[0].replaceChildren(
    ...rows.map(([name, id, massKg]) => {
      const tr = document.createElement('tr');
      tr.append(
        ...[breakable(name), modelRef(id), massKg === undefined ? '' : kg(massKg)].map((cell, i) => {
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
  const entry = [...manifest.models, ...manifest.vehicles].find(({ id }) => id === model.id);
  $('v-records').replaceChildren(
    ...(entry ? [record('manifest.json', entry)] : []),
    ...(sidecar ? [record(file.split('/').pop(), sidecar)] : []),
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
    note.textContent = `The 3D previews need WebGL, which this browser did not provide (${err.message}). The models are still listed and can be downloaded from the repository.`;
    $('grid').before(note);
  }
  const {
    taxonomy: vocabulary,
    models,
    vehicles,
    assemblies = [],
    release: latest = null,
  } = await fetch('models.json').then((r) => r.json());
  taxonomy = vocabulary;
  release = latest;
  registerModels(models);
  entries = [...vehicles, ...models];
  // Kit assemblies are deep-linkable for review without duplicating their fused models in the catalogue grid.
  for (const m of [...entries, ...assemblies]) byId.set(m.id, m);
  renderShelves();
  renderFacets();
  $('search').addEventListener('input', () => {
    filter.q = $('search').value;
    applyFilter();
  });
  $('more').onclick = () => {
    if (isBrowsing(filter)) {
      reshuffle++;
      applyFilter();
    } else showCards(visible + PAGE_SIZE);
  };
  $('facets-toggle').onclick = () => {
    const open = $('facets-toggle').getAttribute('aria-expanded') !== 'true';
    $('facets-toggle').setAttribute('aria-expanded', String(open));
  };
  restore(parseState(location.hash));
  window.addEventListener('hashchange', () => {
    const state = parseState(location.hash);
    if (location.hash.slice(1) !== stateHash(currentState())) restore(state);
  });
}

void main();
