import { Follower, findReferences, formatRef, unclearCall, bookOnly, namesBook, BOOKS } from './reference.js';
import { askOnline, findModel } from './online.js';
import { Live, readAgain, tryKey, SHARED_KEY } from './live.js';
import { Booster, Chunker, Microphone, WINDOW, join } from './audio.js';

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
  if (same && (!last.verse || (last.verse === ref.verse && ref.end > last.end))) called.shift();
  else if (same && last.verse === ref.verse && last.end === ref.end) return;
  called.unshift({ book: ref.book, chapter: ref.chapter, verse: ref.verse, end: ref.end, at: Date.now() });
  called = called.slice(0, 200);
  store.set('called', called);
  drawList();
}
function drawList() {
  $('none').hidden = called.length > 0;
  $('clear').hidden = $('count').hidden = !called.length;
  $('count').textContent = called.length;
  $('open-list').setAttribute('aria-label', `Verses called so far: ${called.length}`);
  const today = new Date().toDateString();
  $('list').replaceChildren(...called.map((ref) => {
    const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('time');
    const when = new Date(ref.at);
    t.textContent = when.toDateString() === today
      ? when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : when.toLocaleDateString([], { day: 'numeric', month: 'short' });
    b.type = 'button';
    b.append(formatRef(ref), t);
    b.onclick = () => { $('sheet').close(); wholeChapter = false; follower.moveTo(ref); show(ref); };
    li.append(b);
    return li;
  }));
}

// ---------- What was heard ----------
const follower = new Follower(size);
let held = null;                              // a piece that ended in the middle of a call
let calls = 0;                                // goes up each time a new verse opens
function note(text, by) {
  $('heard').hidden = false;
  $('heard').textContent = text;
  const p = document.createElement('p');
  p.textContent = text;
  if (by) { const who = document.createElement('small'); who.textContent = by; p.append(who); }
  $('heard-all').prepend(p);
  while ($('heard-all').children.length > 60) $('heard-all').lastChild.remove();
}
function unseen(refs) {
  const known = new Set(called.slice(0, 6).map(key));
  return refs.filter((r) => !known.has(key(r)));
}
function letGo() {                            // nothing more came, so the call was complete after all
  const { text } = held;
  held = null;
  openCalls(unseen(follower.hear(text)));
}
function openCalls(refs) {
  refs.forEach(remember);
  const ref = refs.at(-1);
  if (ref && listening) say(on());
  if (ref) { calls++; wholeChapter = false; $('sheet').close(); $('heard-sheet').close(); show(ref, { arrive: true }); }
}
function hear(raw, audio) {
  const text = raw.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, ' ').replace(/\s+/g, ' ').trim();
  const place = follower.save();
  let refs = text ? follower.hear(text) : [];
  // While live listening is on, the phone only fills gaps, so its guesses at plain words are not shown.
  if (text && (refs.length || !live?.open)) note(text, 'Phone');
  if (!refs.length && live?.open) { follower.restore(place); before = audio; return; }
  // "Corinthians chapter 1" may be the first half of "chapter 13". If the sound was cut
  // there, wait and read it again together with what comes next.
  const open = audio.forced && !audio.joined && refs.some((r) => r.stop >= follower.length);
  if (open) {
    held = { audio, text };
    openCalls(refs.filter((r) => r.stop < follower.length));
    follower.restore(place);
    return;
  }
  if (audio.joined || audio.again) refs = unseen(refs);
  openCalls(refs);
  checkAgain(text, refs, audio);
  before = audio;
}
function checkAgain(text, refs, audio) {
  // Worth a second listen: nothing found where there might be a call, a chapter with no verse,
  // or a verse placed in the last book only because no book was heard.
  const last = refs.at(-1);
  const unsure = last ? last.guessed || !last.verse : !text || unclearCall(text);
  // The online helper is quick and hears accents better, so it also checks the calls that look fine.
  if (unsure || (text && (last || /\d/.test(text)))) doubleCheck(audio, text, last, unsure);
  const book = refs.length ? null : bookOnly(text, size);
  if (book !== null) say(`Heard ${BOOKS[book]}. Listening for the chapter and verse.`);
}

// ---------- Listeners ----------
class Listener {
  constructor(kind, on) {
    this.worker = new Worker(new URL('./listen-worker.js', import.meta.url), { type: 'module' });
    this.ready = false; this.busy = false;
    this.worker.onerror = () => on.error('load');
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'ready') this.ready = true;
      if (data.type === 'text' || data.type === 'error') this.busy = false;
      if (data.type === 'error') on.error(data.during); else on[data.type]?.(data);
    };
    this.worker.postMessage({ type: 'load', kind });
  }
  read(audio, more) { this.busy = true; this.worker.postMessage({ type: 'audio', audio, ...more }); }
  close() { this.worker.terminate(); }
}
const have = (kind) => store.get('have', []).includes(kind);
const got = (kind) => store.set('have', [...new Set([...store.get('have', []), kind])]);

// Whisper, for the calls the fast listener could not make out.
let careful = null, before = null, checking = null, double = store.get('double', true);
function loadCareful() {
  if (!double || careful) return;
  const first = !have('careful');
  // If the device runs out of memory the page restarts, and this mark is still here.
  store.set('trying', true);
  careful = new Listener('careful', {
    progress(d) { if (first && !listening) say(`Ready. Getting the double-check too: ${Math.round(d.loaded / 1e6)} MB`); },
    ready() { got('careful'); store.set('trying', null); if (first && !listening) say('Ready. It now works without internet.'); },
    error(during) { store.set('trying', null); if (during === 'load') { careful?.close(); careful = null; } },
    text(d) {
      store.set('trying', null);
      const job = checking;
      const next = pending; pending = null;
      settleText(d.text, job);
      if (next) check(next);
    },
  });
}
const key = (r) => `${r.book} ${r.chapter} ${r.verse}`;
const HINTED = ['Mark', '2 Kings', 'Ephesians'].map((b) => BOOKS.indexOf(b));   // see HINT in listen-worker.js
function settleText(text, job, by) {
  // Trust only calls where the book was named, or a bare "verse 5" when nothing was found before.
  let refs = findReferences(text, null, size).refs;
  if (!refs.length && !job.guess && !/chapter/i.test(text)) refs = findReferences(text, job.context, size).refs;
  // Whisper can repeat a book from its own hint. Believe those only if they were heard before too.
  if (!by) refs = refs.filter((r) => !HINTED.includes(r.book) || namesBook(job.text, r.book) || job.context?.book === r.book);
  if (settle(refs, job)) note(text, by);
}
function settle(refs, { guess, at, online }) {
  if (guess && refs.some((r) => key(r) === key(guess))) return false;     // it agrees
  const newest = refs.at(-1);
  refs = unseen(refs).filter((r) => r.verse || !guess);
  if (!refs.length) return false;
  // "verse 8" corrected to "verse 18": take the wrong one off the list.
  const corrected = guess && (guess.guessed || (online && refs.some((r) => r.book === guess.book || r.verse === guess.verse)));
  if (corrected && called[0] && key(called[0]) === key(guess)) { called.shift(); drawList(); }
  if (at === calls && refs.at(-1) === newest) { openCalls(refs); follower.moveTo(refs.at(-1)); }
  else refs.forEach(remember);                // a later verse is already open, so only list this one
  return true;
}
let pending = null, readAfter = 0;
function doubleCheck(audio, text, guess, unsure) {
  const job = {
    audio: before ? join([before, audio]) : audio, text, hint: !!text, guess, at: calls,
    context: follower.context && { ...follower.context },
  };
  const offline = () => {
    if (!unsure || !careful?.ready) return;
    if (careful.busy) pending = job; else check(job);
  };
  if (text && onlineNow()) checkOnline(job, offline);
  else if (text && unsure && live?.open && Date.now() > readAfter) {
    readAfter = Date.now() + 4000;
    readAgain(useKey(), job.audio).then((t) => settleText(t, job, 'Live, second listen'), offline);
  } else offline();
}

// ---------- Online helper ----------
let online = store.get('online', null);       // { key, model }, kept only on this device
let restUntil = 0, asked = [];
const PER_MINUTE = 12;                        // stay inside the free plan
function onlineNow() {
  asked = asked.filter((t) => t > Date.now() - 60000);
  return online && navigator.onLine && Date.now() > restUntil && asked.length < PER_MINUTE;
}
async function checkOnline(job, offline) {
  asked.push(Date.now());
  const { context } = job;
  const place = context && `${BOOKS[context.book]}${context.chapter ? ` ${context.chapter}` : ''}`;
  try {
    const refs = await askOnline({ ...online, audio: job.audio, heard: job.text, place }, size);
    if (settle(refs, { ...job, online: true })) note(`Online helper: ${refs.map(formatRef).join(', ')}`);
  } catch (err) {
    // No network, too slow, or the free plan is used up for now: the phone carries on by itself.
    restUntil = Date.now() + (err.status === 429 ? 60000 : err.status ? 300000 : 10000);
    if ([400, 401, 403, 404].includes(err.status)) $('online-note').textContent = `The online helper is resting. Google said: ${err.message}`;
    offline();
  }
}
function drawOnline(text) {
  $('online-key').hidden = $('online-save').hidden = !!online;
  $('online-remove').hidden = !online;
  $('online-note').textContent = text ?? (online ? 'On. It works whenever this device has internet.' : '');
}

function check(job) {
  store.set('trying', true);
  checking = job;
  careful.read(job.audio, { hint: job.hint });
}

let fast = null, waiting = [], reading = null;
function loadFast() {
  if (fast) return;
  const first = !have('fast');
  fast = new Listener('fast', {
    progress(d) {
      if (!first) return;
      $('progress').hidden = false;
      $('progress').value = d.loaded / d.total;
      say(`Downloading the listener: ${Math.round(d.loaded / 1e6)} MB`);
    },
    ready() {
      got('fast');
      $('progress').hidden = true;
      say(listening ? on() : first ? 'Ready. It now works without internet.' : '');
      drawButton(); pump();
      if (!useKey()) loadCareful();              // live listening does not need it, and it takes a lot of memory
    },
    text(d) {
      $('speed').textContent = `Last piece: ${d.seconds.toFixed(0)} s of sound read in ${d.took.toFixed(1)} s.`;
      hear(d.text, reading); pump();
    },
    error(during) {
      if (during === 'load') failed(navigator.onLine ? 'The listener did not download.' : 'You are offline, and the listener is not on this device yet.');
      else { say('Missed a few seconds. Still listening.'); pump(); }
    },
  });
  drawButton();
}
function failed(why) {
  fast?.close(); fast = null; waiting = [];
  $('progress').hidden = true;
  if (listening) stop();
  say(`${why} Press the button to try again.`);
  drawButton();
}
function pump() {
  if (!fast?.ready || fast.busy || !waiting.length) return;
  const take = [waiting.shift()];
  let n = take[0].length;
  while (waiting.length && n + waiting[0].length <= WINDOW) { n += waiting[0].length; take.push(waiting.shift()); }
  if (held) take.unshift(held.audio);
  reading = join(take);
  reading.forced = take.at(-1).forced;
  reading.joined = !!held;
  held = null;
  fast.read(reading);
}
function queue(piece) {
  if (takenLive(piece)) return;
  waiting.push(piece);
  let n = waiting.reduce((s, p) => s + p.length, 0);
  if (n > WINDOW * 3 && fast?.ready) {
    while (n > WINDOW) n -= waiting.shift().length;
    say(double ? 'Falling behind. Turn off the double-check in Listener settings.' : 'Falling behind. Some words were skipped.');
  }
  // While the listener is still loading, keep only the last few minutes.
  while (n > WINDOW * 9) n -= waiting.shift().length;
  pump();
}

// ---------- Live listening ----------
let liveKey = store.get('live', null);        // kept only on this device
let shared = store.get('shared', null);       // null until the person has been told where the sound goes
const useKey = () => liveKey ?? (shared ? SHARED_KEY : null);
let live = null, liveFrom = 0, again = 0, failures = 0;
let unread = [], sound = [], soundTo = 0, doneTo = 0;   // positions are in blocks of 100 ms
let written = [];                              // stretches where live listening wrote words
let guesses = new Set(), opened = new Set();             // verses in the sentence still being spoken
const on = () => (live?.open ? 'Listening live'
  : useKey() ? 'Listening on this phone. Live listening is not connected.' : 'Listening on this phone. Live listening is off.');
function goLive(at) {
  liveFrom = doneTo = at; written = []; guesses = new Set(); opened = new Set();
  const mine = live = new Live(useKey(), {
    open() { failures = 0; if (listening) say(on()); drawLive(); },
    words(text, final, until) { liveWords(text, final, liveFrom + Math.round(until * 10)); },
    end(wasOpen) {
      if (live !== mine) return;
      live = null;
      // Whatever it had not finished writing down is read on the phone instead.
      const left = unread; unread = [];
      left.forEach((piece) => { piece.again = true; queue(piece); });
      if (!listening) return drawLive();
      if (++failures > 1) loadCareful();
      again = Date.now() + Math.min(60000, 2000 * 2 ** failures);
      if (wasOpen) say('Live listening dropped. The phone is listening by itself.');
      drawLive(!wasOpen && navigator.onLine ? `Deepgram did not answer, so the phone is listening by itself.${liveKey ? ' If this goes on, check your key and credit.' : ''}` : undefined);
    },
  });
}
function feed(block) {
  if (!useKey()) return;
  sound.push(block); soundTo++;
  if (sound.length > 160) sound.shift();
  if (!live && navigator.onLine && Date.now() > again) goLive(soundTo - 1);
  live?.send(block);
}
/** True if the live listener is writing this piece down, so the phone does not have to. */
function takenLive(piece) {
  if (piece.again || !live?.open || piece.from < liveFrom) return false;
  if (piece.to > doneTo + 6) unread.push(piece); else if (nothingFor(piece)) return false;
  // Someone is speaking but nothing has come back: the network is gone, even if nobody said so.
  if (Date.now() - live.heardAt > 8000) live.end();
  return true;
}
const nothingFor = (p) => !written.some((w) => w.from < p.to && w.to > p.from);
function liveWords(text, final, until) {
  if (final) {
    if (text) written = [...written, { from: doneTo, to: until }].slice(-20);
    doneTo = until;
    const done = unread.filter((p) => p.to <= until + 6);
    unread = unread.filter((p) => p.to > until + 6);
    // There was sound but it wrote nothing: let the phone try.
    done.filter(nothingFor).forEach((p) => { p.again = true; queue(p); });
  }
  if (!text) return;
  if (!final) {
    $('heard').hidden = false;
    $('heard').textContent = text;
    // Open a verse before the sentence ends, once it was written the same way twice.
    const place = follower.save();
    const refs = follower.hear(text).filter((r) => r.verse && !r.guessed);
    follower.restore(place);
    const sure = refs.filter((r) => guesses.has(fullKey(r)) && !opened.has(fullKey(r)));
    guesses = new Set(refs.map(fullKey));
    sure.forEach((r) => opened.add(fullKey(r)));
    openCalls(sure);
    return;
  }
  note(text, 'Live');
  const refs = follower.hear(text);
  // It changed its mind by the end of the sentence: take the wrong one off the list.
  const wrong = [...opened].filter((k) => !refs.some((r) => fullKey(r) === k));
  if (wrong.length && refs.length) {
    called = called.filter((c, i) => i > 3 || !wrong.includes(fullKey(c)));
    store.set('called', called); drawList();
  }
  openCalls(refs.filter((r) => !opened.has(fullKey(r))));
  guesses = new Set(); opened = new Set();
  const n = Math.min(sound.length, Math.max(30, soundTo - until + 120));
  before = null;                               // the sound below already reaches back far enough
  checkAgain(text, refs, join(sound.slice(-n)));
}
const fullKey = (r) => `${key(r)} ${r.end}`;
function drawLive(text) {
  $('shared').checked = !!useKey();
  $('shared').disabled = !!liveKey;
  $('live-key').hidden = $('live-save').hidden = !!liveKey;
  $('live-remove').hidden = !liveKey;
  $('live-note').textContent = text ?? (!useKey() ? '' : live?.open ? 'On, and listening live now.' : 'On. It starts when you press Start listening with internet.');
}

// ---------- Listening ----------
let listening = false, starting = false, mic = null, chunker = null, lock = null, drop = 0;
let wanted = false, tries = 0;                // wanted: the person has not pressed Stop
async function start(back = false) {
  wanted = true;
  if (!back) tries = 0;
  starting = true; drawButton();
  try {
    chunker = new Chunker(queue);
    unread = []; live?.end(); sound = []; soundTo = 0; again = 0; failures = 0;
    const booster = new Booster();
    mic = new Microphone({
      onBlock(raw) {
        const block = booster.push(raw);
        feed(block);
        const level = chunker.push(block);
        if (held && chunker.quiet >= 12 && !fast?.busy && !waiting.length) letGo();
        drop = Math.max(level, drop * 0.8);
        $('ribbon').style.setProperty('--drop', `${5.5 + Math.min(1, Math.sqrt(drop) * 2.2) * 11}rem`);
      },
      onLost: comeBack,
    });
    await mic.start();
    if (!wanted) { mic.stop(); throw new Error('stopped'); }
    listening = true; setTimeout(() => { if (listening) tries = 0; }, 20000);
    $('install').hidden = true;                // leave the room for the verse
    if (!back) follower.reset();
    before = null; held = null;
    loadFast();
    say(fast.ready ? on() : 'Listening. The first verse may take a little while.');
    keepAwake();
  } catch (e) {
    if (back && e.name !== 'NotAllowedError' && wanted) { starting = false; return comeBack(); }
    wanted = false;
    say(e.name === 'NotAllowedError'
      ? 'The microphone is blocked. Allow it for this app in your phone settings, then try again.'
      : 'Could not open the microphone. Close other apps that use it, then try again.');
  }
  starting = false; drawButton();
}
/** The phone ended the microphone by itself. Open it again as soon as it allows. */
function comeBack() {
  if (listening) pause();
  if (tries >= 6) { wanted = false; drawButton(); return say('The microphone stopped. Press the button to carry on.'); }
  say('The microphone stopped. Starting it again.'); drawButton();
  if (document.hidden) return;                 // tried again when the person returns
  setTimeout(() => { if (wanted && !listening && !starting && !document.hidden) start(true); }, 500 * 2 ** tries++);
}
function stop() { wanted = false; pause(); }
function pause() {
  listening = false;
  chunker?.flush();
  live?.finish();
  if (held && !waiting.length && !fast?.busy) letGo();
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
  if (document.hidden) return;
  if (!listening) { if (wanted && !starting) { tries = 0; comeBack(); } return; }
  keepAwake();
  if (await mic.wake()) say(on());
  else if (listening) { tries = 0; comeBack(); }
});

// Refreshing or closing the page is not a crash.
window.addEventListener('pagehide', () => store.set('trying', null));

function drawButton() {
  const b = $('listen');
  b.dataset.on = listening;
  const loading = fast && !fast.ready;
  b.disabled = starting || (loading && !listening);
  b.textContent = listening || wanted ? 'Stop listening'
    : loading ? 'Getting ready'
    : have('fast') ? 'Start listening' : 'Download listener';
}
$('listen').onclick = () => {
  if (listening) stop();
  else if (wanted && !starting) { stop(); say(''); }
  else if (!fast && !have('fast')) { navigator.storage?.persist?.(); say('Starting the download'); loadFast(); }
  else if (shared === null && !liveKey) $('tell').showModal();
  else start();
};
function choose(yes) {
  shared = yes; store.set('shared', yes);
  $('tell').close(); drawLive();
  start();
}
$('tell-live').onclick = () => choose(true);
$('tell-phone').onclick = () => choose(false);

// ---------- Buttons ----------
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('whole').onclick = () => { wholeChapter = !wholeChapter; show(shown); };
$('open-list').onclick = () => $('sheet').showModal();
$('close').onclick = () => $('sheet').close();
$('heard').onclick = () => $('heard-sheet').showModal();
$('heard-close').onclick = () => $('heard-sheet').close();
for (const sheet of document.querySelectorAll('dialog')) {
  sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };      // a tap outside it
}
$('install-close').onclick = () => { $('install').hidden = true; store.set('no-install', true); };
$('clear').onclick = () => { called = []; store.set('called', called); drawList(); };
$('find').onsubmit = (e) => {
  e.preventDefault();
  const { refs } = findReferences($('query').value, shown, size);
  if (!refs.length) return say('No such verse. Write it like John 3:16.');
  wholeChapter = false;
  follower.moveTo(refs[0]); remember(refs[0]); show(refs[0], { arrive: true });
  $('query').value = ''; $('query').blur();
  say(listening ? on() : '');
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
$('online-form').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('online-key').value.trim();
  if (!key) return;
  drawOnline('Checking the key');
  try {
    online = { key, model: await findModel(key) };
    store.set('online', online);
    $('online-key').value = '';
    restUntil = 0;
    drawOnline();
  } catch (err) {
    drawOnline(err.status ? 'Google did not accept that key. Copy it again and paste the whole of it.' : 'Could not reach Google. Check your internet and try again.');
  }
};
$('online-remove').onclick = () => { online = null; store.set('online', null); drawOnline('Removed from this device.'); };
$('live-form').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('live-key').value.trim();
  if (!key) return;
  drawLive('Checking the key');
  if (!await tryKey(key)) return drawLive('Deepgram did not open with that key. Check your internet, then copy the whole key and paste it again.');
  liveKey = key; store.set('live', key);
  $('live-key').value = '';
  live?.finish(); countFrom();
  drawLive();
};
function countFrom() {                         // line up with the sound already heard
  again = 0; unread = []; sound = [];
  soundTo = chunker ? chunker.at + chunker.blocks.length : 0;
}
$('shared').onchange = () => {
  shared = $('shared').checked; store.set('shared', shared);
  if (shared) countFrom(); else live?.finish();
  drawLive();
};
$('live-remove').onclick = () => {
  liveKey = null; store.set('live', null);
  live?.finish();
  drawLive('Removed from this device.');
};
$('double').onchange = () => {
  double = $('double').checked;
  store.set('double', double);
  if (!double) { careful?.close(); careful = null; } else if (fast?.ready) loadCareful();
};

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
  $('add-home').hidden = !!installed;
  $('install').hidden = !iPhone || !!installed || store.get('no-install', false);
  $('install-how').textContent = /CriOS/.test(navigator.userAgent)
    ? 'Tap the Share button beside the web address, then Add to Home Screen. Open it from the new icon.'
    : 'Tap Share (look under the three dots if you do not see it), then Add to Home Screen. Open it from the new icon.';

  let note = '';
  if (store.get('trying', null)) {
    double = false;
    store.set('double', false);
    note = 'The double-check was too heavy for this device, so the app turned it off.';
  }
  store.set('trying', null);
  $('double').checked = double;
  drawOnline(); drawLive();
  drawVersions(); drawButton();
  try { await loadBible(version); } catch { return say('The Bible did not load. Check your internet and open the app again.'); }
  drawList();
  if (called[0]) show(called[0]);
  if (note) say(note);
  if (have('fast')) loadFast();
  clearOldListeners();
}
// Earlier editions downloaded other models. Give that space back.
async function clearOldListeners() {
  if (!store.get('downloaded', null)) return;
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) if (/whisper-(small|tiny)\.en/.test(req.url)) await cache.delete(req);
  }
  ['downloaded', 'model', 'edition'].forEach((k) => localStorage.removeItem(k));
}
open();
