import { Follower, findReferences, formatRef, BOOKS } from './reference.js';
import { Chunker, Microphone, WINDOW, join } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};
const say = (text) => { $('status').textContent = text; };

// ---------- Bible ----------
const bibles = {};
let version = store.get('version', 'kjv');
async function loadBible(v) {
  bibles[v] ??= await fetch(`data/${v}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  return bibles[v];
}
const size = (b, c) => (c === undefined ? bibles[version][b].length : bibles[version][b][c - 1]?.length ?? 0);

// ---------- Showing a verse ----------
let shown = null, wholeChapter = false;
function show(ref, { arrive = false } = {}) {
  shown = ref;
  const verses = bibles[version][ref.book][ref.chapter - 1];
  const all = wholeChapter || !ref.verse;
  $('welcome').hidden = true;
  $('stage').hidden = false;
  $('ref').textContent = formatRef(ref);
  const from = all ? 1 : ref.verse, to = all ? verses.length : ref.end;
  const nodes = [];
  for (let v = from; v <= to; v++) {
    if (!verses[v - 1]) continue;             // BSB leaves out a few verses found in the KJV
    const p = document.createElement('p'), span = document.createElement('span');
    if (from !== to) { const sup = document.createElement('sup'); sup.textContent = v; span.append(sup); }
    span.append(verses[v - 1]);
    if (all && ref.verse && v >= ref.verse && v <= ref.end) span.className = 'on';
    p.append(span); nodes.push(p);
  }
  if (!nodes.length) { const p = document.createElement('p'); p.textContent = 'This version leaves this verse out. Try KJV.'; nodes.push(p); }
  const letters = nodes.reduce((n, p) => n + p.textContent.length, 0);
  $('text').className = all ? 'chapter' : letters > 260 ? 'long' : '';
  $('text').replaceChildren(...nodes);
  $('whole').textContent = wholeChapter ? 'Just verse' : 'Chapter';
  $('whole').disabled = !ref.verse;
  $('prev').disabled = !step(ref, -1);
  $('next').disabled = !step(ref, 1);
  if (arrive) {
    $('stage').classList.remove('arrive'); void $('stage').offsetWidth; $('stage').classList.add('arrive');
  }
  const on = $('text').querySelector('.on');
  if (on) on.scrollIntoView({ block: 'center' }); else $('main').scrollTop = 0;
}
function step(ref, by) {
  if (!ref.verse || wholeChapter) {
    const chapter = ref.chapter + by;
    return chapter >= 1 && chapter <= size(ref.book) ? { book: ref.book, chapter, verse: null, end: null } : null;
  }
  const verse = by < 0 ? ref.verse - 1 : ref.end + 1;
  return verse >= 1 && verse <= size(ref.book, ref.chapter) ? { ...ref, verse, end: verse } : null;
}
function move(by) {
  const to = step(shown, by);
  if (to) { follower.moveTo(to); show(to); }
}

// ---------- The list ----------
let called = store.get('called', []);
function remember(ref) {
  const last = called[0];
  const same = last && last.book === ref.book && last.chapter === ref.chapter;
  // "John 3" then "verse 16" is one call, not two.
  if (same && !last.verse) called.shift();
  else if (same && last.verse === ref.verse && last.end === ref.end) return;
  called.unshift({ book: ref.book, chapter: ref.chapter, verse: ref.verse, end: ref.end, at: Date.now() });
  called = called.slice(0, 200);
  store.set('called', called);
  drawList();
}
function drawList() {
  $('called').hidden = !called.length;
  const today = new Date().toDateString();
  $('list').replaceChildren(...called.map((ref) => {
    const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('time');
    const when = new Date(ref.at);
    t.textContent = when.toDateString() === today
      ? when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : when.toLocaleDateString([], { day: 'numeric', month: 'short' });
    b.type = 'button';
    b.append(formatRef(ref), t);
    b.onclick = () => { wholeChapter = false; follower.moveTo(ref); show(ref); };
    li.append(b);
    return li;
  }));
}

// ---------- What was heard ----------
const follower = new Follower(size);
function hear(raw) {
  const text = raw.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return;
  $('heard').classList.add('any');
  $('heard-last').textContent = text;
  const p = document.createElement('p');
  p.textContent = text;
  $('heard-all').prepend(p);
  while ($('heard-all').children.length > 60) $('heard-all').lastChild.remove();
  const refs = follower.hear(text);
  refs.forEach(remember);
  const ref = refs.at(-1);
  if (ref) { wholeChapter = false; show(ref, { arrive: true }); }
}

// ---------- Whisper ----------
const LIGHTER = { small: 'base', base: 'tiny' };
const NAMES = { small: 'Strongest', base: 'Sharper', tiny: 'Lighter' };
if (store.get('edition', 1) < 2) { store.set('model', null); store.set('edition', 2); }
let model = store.get('model', null) ?? (matchMedia('(pointer: fine)').matches ? 'small' : 'base');
let worker = null, state = 'none';            // none, loading, ready
let busy = false, waiting = [];
const downloaded = () => store.get('downloaded', []).includes(model);

function loadWhisper() {
  if (state !== 'none') return;
  state = 'loading';
  const first = !downloaded();
  // If the phone runs out of memory the page restarts, and this mark is still here.
  store.set('trying', model);
  worker = new Worker(new URL('./listen-worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => failed('The listener could not start.');
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress' && first) {
      $('progress').hidden = false;
      $('progress').value = data.loaded / data.total;
      say(`Downloading the listener: ${Math.round(data.loaded / 1e6)} MB`);
    } else if (data.type === 'ready') {
      state = 'ready';
      $('progress').hidden = true;
      store.set('downloaded', [...new Set([...store.get('downloaded', []), model])]);
      store.set('trying', null);
      say(listening ? 'Listening' : first ? 'Ready. It now works without internet.' : '');
      drawButton(); pump();
    } else if (data.type === 'text') {
      busy = false;
      store.set('trying', null);
      $('speed').textContent = `Last piece: ${data.seconds.toFixed(0)} s of sound read in ${data.took.toFixed(1)} s.`;
      hear(data.text); pump();
    } else if (data.type === 'error') {
      busy = false;
      if (data.during === 'load') failed(navigator.onLine ? 'The listener did not download.' : 'You are offline, and the listener is not on this phone yet.');
      else { say('Missed a few seconds. Still listening.'); pump(); }
    }
  };
  worker.postMessage({ type: 'load', model });
  drawButton();
}
function dropWhisper() {
  worker?.terminate();
  worker = null; state = 'none'; busy = false; waiting = [];
}
function failed(why) {
  dropWhisper();
  store.set('trying', null);
  $('progress').hidden = true;
  if (listening) stop();
  say(`${why} Press the button to try again.`);
  drawButton();
}
function pump() {
  if (busy || state !== 'ready' || !waiting.length) return;
  // One pass costs the same for 4 or 28 seconds, so take everything that is waiting.
  const take = [waiting.shift()];
  let n = take[0].length;
  while (waiting.length && n + waiting[0].length <= WINDOW) { n += waiting[0].length; take.push(waiting.shift()); }
  const audio = join(take);
  busy = true;
  store.set('trying', model);
  worker.postMessage({ type: 'audio', audio }, [audio.buffer]);
}
function queue(piece) {
  waiting.push(piece);
  let n = waiting.reduce((s, p) => s + p.length, 0);
  if (n > WINDOW * 3 && state === 'ready') {
    while (n > WINDOW) n -= waiting.shift().length;
    say(LIGHTER[model] ? `Falling behind. Try the ${NAMES[LIGHTER[model]]} listener in settings.` : 'Falling behind. Some words were skipped.');
  }
  // While Whisper is still loading, keep only the last few minutes.
  while (n > WINDOW * 6) n -= waiting.shift().length;
  pump();
}

// ---------- Listening ----------
let listening = false, starting = false, mic = null, chunker = null, lock = null, drop = 0;
async function start() {
  starting = true; drawButton();
  try {
    chunker = new Chunker(queue);
    mic = new Microphone({
      onBlock(block) {
        const level = chunker.push(block);
        drop = Math.max(level, drop * 0.8);
        $('ribbon').style.setProperty('--drop', `${5.5 + Math.min(1, Math.sqrt(drop) * 2.2) * 11}rem`);
      },
      onLost: () => { stop(); say('The microphone stopped. Press the button to carry on.'); },
    });
    await mic.start();
    listening = true;
    follower.reset();
    if (state === 'none') loadWhisper();
    say(state === 'ready' ? 'Listening' : 'Listening. The first verse may take a little while.');
    keepAwake();
  } catch (e) {
    say(e.name === 'NotAllowedError'
      ? 'The microphone is blocked. Allow it for this app in your phone settings, then try again.'
      : 'Could not open the microphone. Close other apps that use it, then try again.');
  }
  starting = false; drawButton();
}
function stop() {
  listening = false;
  chunker?.flush();
  mic?.stop();
  lock?.release().catch(() => {}); lock = null;
  $('ribbon').style.removeProperty('--drop');
  say('');
  drawButton();
}
async function keepAwake() {
  try {
    lock = await navigator.wakeLock.request('screen');
    if (!listening) lock.release();
  } catch { if (listening) say('Listening. Keep your screen on, because the phone may lock by itself.'); }
}
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !listening) return;
  keepAwake();
  if (await mic.wake()) say('Listening');
  else { stop(); say('Listening paused while you were away. Press the button to carry on.'); }
});

// Refreshing or closing the page is not a crash.
window.addEventListener('pagehide', () => store.set('trying', null));

function drawButton() {
  const b = $('listen');
  b.dataset.on = listening;
  b.disabled = starting || (state === 'loading' && !listening);
  b.textContent = listening ? 'Stop listening'
    : state === 'loading' ? 'Getting ready'
    : downloaded() ? 'Start listening' : 'Download listener';
}
$('listen').onclick = () => {
  if (listening) stop();
  else if (state === 'none' && !downloaded()) { navigator.storage?.persist?.(); say('Starting the download'); loadWhisper(); }
  else start();
};

// ---------- Buttons ----------
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('whole').onclick = () => { wholeChapter = !wholeChapter; show(shown); };
$('clear').onclick = () => { called = []; store.set('called', called); drawList(); };
$('find').onsubmit = (e) => {
  e.preventDefault();
  const { refs } = findReferences($('query').value, shown, size);
  if (!refs.length) return say('No such verse. Write it like John 3:16.');
  wholeChapter = false;
  follower.moveTo(refs[0]); remember(refs[0]); show(refs[0], { arrive: true });
  $('query').value = ''; $('query').blur();
  say(listening ? 'Listening' : '');
};
document.querySelectorAll('[data-version]').forEach((b) => {
  b.onclick = async () => {
    try { await loadBible(b.dataset.version); } catch { return say('That version did not load. Check your internet.'); }
    version = b.dataset.version;
    store.set('version', version);
    drawVersions();
    if (shown) show(shown);
  };
});
function drawVersions() {
  document.querySelectorAll('[data-version]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.version === version));
}
document.querySelectorAll('[name=model]').forEach((r) => {
  r.onchange = () => {
    if (listening) stop();
    model = r.value;
    store.set('model', model);
    dropWhisper();
    $('progress').hidden = true;
    say(downloaded() ? '' : 'Press the button to download this listener.');
    if (downloaded()) loadWhisper();
    drawButton();
  };
});

// ---------- Opening the app ----------
async function open() {
  if ('serviceWorker' in navigator) {
    const had = navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      // The service worker's headers let Whisper use several processor cores, from the next load on.
      if (!had && !window.crossOriginIsolated && !sessionStorage.getItem('reloaded')) {
        sessionStorage.setItem('reloaded', '1');
        location.reload();
      }
    }).catch(() => {});
  }
  const iPhone = /iPhone|iPad/.test(navigator.userAgent);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('install').hidden = !(iPhone && !installed);

  let note = '';
  const crashed = store.get('trying', null);
  if (LIGHTER[crashed]) {
    model = LIGHTER[crashed];
    store.set('model', model);
    note = `The ${NAMES[crashed]} listener was too heavy here, so the app switched to the ${NAMES[model]} one.`;
  }
  store.set('trying', null);
  document.querySelector(`[name=model][value=${model}]`).checked = true;
  drawVersions(); drawButton();
  try { await loadBible(version); } catch { return say('The Bible did not load. Check your internet and open the app again.'); }
  drawList();
  if (called[0]) show(called[0]);
  if (note) say(note);
  if (downloaded()) loadWhisper();
}
open();
