// Finds Bible references in spoken text: "John chapter three verse sixteen",
// "First Corinthians 13, 4 to 7", or just "verse 17" after a chapter was called.

export const BOOKS = [
  'Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth',
  '1 Samuel','2 Samuel','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Ezra',
  'Nehemiah','Esther','Job','Psalms','Proverbs','Ecclesiastes','Song of Solomon',
  'Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos',
  'Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah',
  'Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians',
  '2 Corinthians','Galatians','Ephesians','Philippians','Colossians',
  '1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon',
  'Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation',
];
const at = (name) => BOOKS.indexOf(name);

// Spellings a listener may write down, including common mishearings.
const SINGLE = {
  Genesis: 'genesis gen', Exodus: 'exodus', Leviticus: 'leviticus', Numbers: 'numbers',
  Deuteronomy: 'deuteronomy deuteronomie deut', Joshua: 'joshua', Judges: 'judges', Ruth: 'ruth',
  Ezra: 'ezra', Nehemiah: 'nehemiah nehemia', Esther: 'esther', Job: 'job jobe',
  Psalms: 'psalms psalm salm salms sam psalter', Proverbs: 'proverbs proverb',
  Ecclesiastes: 'ecclesiastes ecclesiaste', Isaiah: 'isaiah isaia esaias', Jeremiah: 'jeremiah',
  Lamentations: 'lamentations lamentation', Ezekiel: 'ezekiel', Daniel: 'daniel',
  Hosea: 'hosea osea ozea osia josea', Joel: 'joel', Amos: 'amos', Obadiah: 'obadiah', Jonah: 'jonah', Micah: 'micah',
  Nahum: 'nahum', Habakkuk: 'habakkuk habakuk habbakuk habacuc', Zephaniah: 'zephaniah',
  Haggai: 'haggai hagai', Zechariah: 'zechariah zachariah', Malachi: 'malachi malakai',
  Matthew: 'matthew mathew matthews', Mark: 'mark', Luke: 'luke', John: 'john johns jon join joan jeon',
  Acts: 'acts act', Romans: 'romans roman', Galatians: 'galatians galatian',
  Ephesians: 'ephesians ephesian', Philippians: 'philippians philippian phillipians filipinos',
  Colossians: 'colossians colossian', Titus: 'titus', Philemon: 'philemon',
  Hebrews: 'hebrews hebrew', James: 'james', Jude: 'jude', Revelation: 'revelation revelations',
};
const NUMBERED = {
  Samuel: 'samuel', Kings: 'kings king', Chronicles: 'chronicles chronicle',
  Corinthians: 'corinthians corinthian', Thessalonians: 'thessalonians thessalonian',
  Timothy: 'timothy', Peter: 'peter', John: 'john',
};
const MAX_NUMBERED = { John: 3 };

const singles = new Map();
for (const [book, words] of Object.entries(SINGLE)) for (const w of words.split(' ')) singles.set(w, at(book));
const numbered = new Map();
for (const [book, words] of Object.entries(NUMBERED)) for (const w of words.split(' ')) numbered.set(w, book);

// Everyday words: "job 2" alone is not enough, "Job chapter 2" is.
const EVERYDAY = new Set(['Numbers', 'Judges', 'Job'].map(at));
const EVERYDAY_WORDS = new Set(['sam', 'act', 'roman', 'hebrew', 'king', 'gen', 'johns', 'join', 'joan', 'jeon']);

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// Mishearings that count only right before a book that has a first and second
const LIKE_ORDINAL = { fresh: 1, fast: 1, fest: 1, fes: 1, fas: 1, fasi: 1, face: 1, force: 1, fuzzy: 1, firstly: 1, seconds: 2, secondly: 2, sekon: 2, secondary: 2, thirdly: 3 };
const ORDINALS = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, i: 1, ii: 2, iii: 3 };
const ORDINAL_NUMBERS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8,
  ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };

function tokenize(text) {
  return text.toLowerCase()
    .replace(/\d+:\d\d:\d\d(\.\d+)?/g, ' ')     // stray time stamps from the listener
    .replace(/[’']s\b/g, 's').replace(/[’']/g, '')
    .replace(/([a-z]):/g, '$1 ')
    .replace(/(\d)(?:\s*:\s*|\.)(\d)/g, '$1 : $2')
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1 dash $2')
    .replace(/[-–—]/g, ' ')
    .replace(/[^a-z0-9: ]+/g, ' ')
    .split(/\s+/).filter(Boolean);
}

// Reads one number starting at i. Returns [value, nextIndex, wasDigits] or null.
function readNumber(t, i) {
  const w = t[i];
  if (w === undefined) return null;
  if (/^\d{1,5}$/.test(w)) return [Number(w), i + 1, true];
  const ordinalDigits = /^(\d{1,3})(st|nd|rd|th)$/.exec(w);
  if (ordinalDigits) return [Number(ordinalDigits[1]), i + 1, true];
  let n = null, j = i;
  if ((w === 'a' || w in ONES) && t[i + 1] === 'hundred') {
    n = (w === 'a' ? 1 : ONES[w]) * 100; j = i + 2;
    if (t[j] === 'and' && smallNumber(t, j + 1)) j++;
    const rest = smallNumber(t, j);
    return rest ? [n + rest[0], rest[1], false] : [n, j, false];
  }
  // "one nineteen" for Psalm 119
  if (w === 'one' && (t[i + 1] in TEENS || t[i + 1] in TENS)) {
    const rest = smallNumber(t, i + 1);
    return [100 + rest[0], rest[1], false];
  }
  const small = smallNumber(t, i);
  return small && [...small, false];
}
function smallNumber(t, i) {
  const w = t[i];
  if (w === undefined) return null;
  if (w in TENS) return ONES[t[i + 1]] > 0 ? [TENS[w] + ONES[t[i + 1]], i + 2] : [TENS[w], i + 1];
  if (w in TEENS) return [TEENS[w], i + 1];
  if (ONES[w] > 0) return [ONES[w], i + 1];
  if (/^\d{1,2}$/.test(w)) return [Number(w), i + 1];
  return null;
}

// Accents bend the vowels most, so compare words by their consonants: "colusions" is Colossians.
function soundKey(w) {
  return w.replace(/ph/g, 'f').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/[xz]/g, 's')
    .replace(/th/g, 't').replace(/h/g, '').replace(/[aeiouy]+/g, 'a').replace(/(.)\1+/g, '$1');
}
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let x = 1; x <= a.length; x++) {
    const next = [x];
    for (let y = 1; y <= b.length; y++) next[y] = Math.min(row[y] + 1, next[y - 1] + 1, row[y - 1] + (a[x - 1] !== b[y - 1]));
    row = next;
  }
  return row[b.length];
}
const longKeys = (map) => [...map].filter(([w]) => w.length >= 6).map(([w, book]) => [soundKey(w), book]).filter(([k]) => k.length >= 5);
const singleKeys = longKeys(singles), numberedKeys = longKeys(numbered);
function soundsLike(w, keys, shortest = 5) {
  if (!w || w.length < 6 || /\d/.test(w)) return undefined;
  const key = soundKey(w);
  let best, least = Infinity;
  for (const [k, book] of keys) {
    if (k.length < shortest) continue;
    const d = distance(key, k);
    if (d <= (k.length >= 8 ? 2 : 1) && d < least) { least = d; best = book; }
  }
  return best;
}

// "the salunians" and "says Salonia" are one word heard as two
function splitName(t, i) {
  const [a, b] = [t[i], t[i + 1]];
  if (!a || !b || a.length > 5 || b.length < 6 || isNumber(a) || a in ORDINALS || singles.has(b) || numbered.has(b)) return undefined;
  const base = soundsLike(a + b, numberedKeys);
  return base === 'Thessalonians' ? base : undefined;
}

function readBook(t, i) {
  const w = t[i];
  let k = null, j = i;
  if (w in ORDINALS) { k = ORDINALS[w]; j = i + 1; }
  else if (w in LIKE_ORDINAL && (numbered.has(t[i + 1]) || soundsLike(t[i + 1], numberedKeys) || splitName(t, i + 1))) { k = LIKE_ORDINAL[w]; j = i + 1; }
  else if (/^[123]$/.test(w)) { k = Number(w); j = i + 1; }
  else if (w === 'one' || w === 'two' || w === 'three') { k = ONES[w]; j = i + 1; }
  if (k !== null) {
    if (t[j] === 'book' && t[j + 1] === 'of') j += 2;
    if (t[j] === 'epistle' && (t[j + 1] === 'of' || t[j + 1] === 'to')) j += 2;
    if (t[j] === 'the') j++;
    const exact = numbered.get(t[j]), split = exact ? undefined : splitName(t, j);
    const base = exact ?? split ?? soundsLike(t[j], numberedKeys);
    if (base && k <= (MAX_NUMBERED[base] ?? 2)) return { book: at(`${k} ${base}`), next: j + (split ? 2 : 1), strict: !exact };
    return null;
  }
  if (w === 'song' && t[i + 1] === 'of' && /^(solomon|songs?)$/.test(t[i + 2] ?? '')) {
    return { book: at('Song of Solomon'), next: i + 3, strict: false };
  }
  if (singles.has(w)) {
    const book = singles.get(w);
    return { book, next: i + 1, strict: EVERYDAY.has(book) || EVERYDAY_WORDS.has(w) };
  }
  // "Corinthians 13 verse 4" with no first or second: take the first that has the place
  const split = splitName(t, i);
  const either = numbered.get(w) ?? split ?? soundsLike(w, numberedKeys);
  if (either && !['Kings', 'Peter', 'Timothy', 'Samuel'].includes(either)) return { book: at(`1 ${either}`), next: i + (split ? 2 : 1), strict: true, either: at(`2 ${either}`) };
  const near = soundsLike(w, singleKeys);
  return near === undefined ? null : { book: near, next: i + 1, strict: true };
}

const FILLER = new Set(['the', 'from', 'and', 'in', 'at', 'reading', 'starting', 'beginning', 'our', 'number', 'read', 'uh', 'um']);
const isChapterWord = (w) => w === 'chapter' || w === 'chapters';
const isVerseWord = (w) => w === 'verse' || w === 'verses' || w === 'vs' || w === ':';

// Heard in place of "chapter" and "verse". Trusted only between a book and a number.
const likeChapter = (w) => isChapterWord(w) || /^(ch|sh)[aeiou]+[pbkrt]+[a-z]*$/.test(w ?? '');
const LIKE_VERSE = new Set(['vas', 'vass', 'vast', 'vest', 'verset', 'versus', 'vers', 'vessel', 'fas', 'fast', 'fasi', 'fati',
  'face', 'first', 'was', 'worse', 'bus', 'boss', 'bars', 'birth', 'version']);
const COUNTED = new Set(['weeks', 'days', 'years', 'people', 'times', 'months', 'hours', 'minutes', 'men', 'women', 'things', 'of']);
const LIKE_NUMBER = { won: 'one', wan: 'one', wonu: 'one', tree: 'three', tri: 'three', ate: 'eight', sex: 'six', tin: 'ten', level: 'eleven' };

// Rewrites "john shapta won with us won" as "john chapter one verse one".
function repair(t) {
  const out = t.flatMap((w, i) => (w === 'with' && t[i + 1] === 'us' && isNumber(t[i + 2]) ? ['vas'] : w === 'us' && t[i - 1] === 'with' && isNumber(t[i + 1]) ? [] : [w]));
  for (let i = 0; i < out.length; i++) {
    // "29 29" is one number heard twice
    if (/^[2-9]\d$/.test(out[i]) && out[i] === out[i + 1]) out.splice(i + 1, 1);
    // "Osea is level 10" is Hosea eleven ten
    if (out[i] === 'level' && isNumber(out[i + 1])) {
      const j = out[i - 1] === 'is' ? i - 2 : i - 1;
      if (j >= 0 && (singles.has(out[j]) || numbered.has(out[j]))) { out.splice(j + 1, i - j, 'eleven'); i = j + 1; }
    }
    const w = out[i];
    if (!isChapterWord(w) && likeChapter(w) && isNumber(out[i + 1]) && i > 0 && readBook(out, i - 1)) out[i] = 'chapter';
    if (isChapterWord(out[i]) || isVerseWord(out[i])) {
      if (out[i + 1] in LIKE_NUMBER) out[i + 1] = LIKE_NUMBER[out[i + 1]];
    }
    // "verse eight in." is eighteen, but "verse eight in the book" is eight
    if (isNumber(w) && out[i + 1] === 'in' && (isVerseWord(out[i - 1]) || LIKE_VERSE.has(out[i - 1]) || isChapterWord(out[i - 1]))) {
      const n = ONES[w] ?? Number(w), next = out[i + 2];
      if (n >= 4 && n <= 9 && (next === undefined || isVerseWord(next) || isNumber(next) || next === 'and')) out.splice(i, 2, String(n + 10));
    }
    if (LIKE_VERSE.has(w) && isNumber(out[i + 1]) && !COUNTED.has(out[i + 2])) {
      let j = i - 1;
      while (j > 0 && i - j < 4 && isNumber(out[j])) j--;
      if (j < i - 1 && (isChapterWord(out[j]) || readBook(out, j))) {
        out[i] = 'verse';
        if (out[i + 1] in LIKE_NUMBER) out[i + 1] = LIKE_NUMBER[out[i + 1]];
      }
    }
  }
  return out;
}
const isNumber = (w) => w !== undefined && w !== 'level' && (/^\d+$/.test(w) || w in ONES || w in TEENS || w in TENS || w in LIKE_NUMBER);

function skipFiller(t, i, max = 3) {
  let j = i;
  while (j - i < max && FILLER.has(t[j])) j++;
  return j;
}

/**
 * @param {string} text what was heard
 * @param {{book:number, chapter:number|null}|null} context last place called
 * @param {(book:number, chapter?:number) => number} size chapters in a book, or verses in a chapter
 * @returns {{refs: {book, chapter, verse, end, start, stop}[], context}}
 *   verse is null for a whole chapter; start and stop are token positions.
 */
export function findReferences(text, context, size) {
  const t = repair(tokenize(text));
  const refs = [];
  let ctx = context ? { ...context } : null;
  const chapterOk = (b, c) => c >= 1 && c <= size(b);
  const verseOk = (b, c, v) => v >= 1 && v <= size(b, c);
  const add = (start, stop, book, chapter, verse, end, guessed = false) => {
    // guessed: the book was not named here, it comes from the last place called
    refs.push({ book, chapter, verse, end: end ?? verse, start, stop, guessed });
    ctx = { book, chapter };
  };

  // Reads "4", "4 to 7", "16 and 17" and returns the range.
  const readVerses = (i, book, chapter) => {
    const first = readBook(t, i) ? null : readNumber(t, i); // "Romans 8, 1 Corinthians 13"
    if (!first || !verseOk(book, chapter, first[0])) return null;
    let [verse, next] = first;
    // "20 9" is how "twenty nine" can come out
    if (verse >= 20 && verse % 10 === 0 && /^[1-9]$/.test(t[next]) && verseOk(book, chapter, verse + Number(t[next])) && !readBook(t, next)) {
      verse += Number(t[next]); next++;
    }
    let end = verse;
    const joiner = t[next];
    if (['to', 'dash', 'through', 'till', 'until', 'and'].includes(joiner)) {
      let j = next + 1;
      if (t[j] === 'verse') j++;
      const last = readNumber(t, j);
      // "16 and 17" is a range; "16 and 2 people" is not.
      if (last && last[0] > verse && verseOk(book, chapter, last[0]) &&
          (joiner !== 'and' || last[0] === verse + 1) && !readBook(t, j)) {
        end = last[0]; next = last[1];
      }
    }
    return { verse, end, next };
  };

  let i = 0;
  while (i < t.length) {
    const found = readBook(t, i);
    if (found) {
      const { strict } = found;
      let { book } = found;
      let j = skipFiller(t, found.next);
      const saidChapter = isChapterWord(t[j]);
      if (saidChapter) j = skipFiller(t, j + 1);

      // Books with one chapter: "Jude verse 3", "Jude 3"
      if (size(book) === 1 && !saidChapter) {
        const saidVerse = isVerseWord(t[j]);
        const v = readVerses(saidVerse ? j + 1 : j, book, 1);
        const nextIsVerse = v && isVerseWord(t[v.next]);
        if (v && !nextIsVerse && (saidVerse || !strict)) { add(i, v.next, book, 1, v.verse, v.end); i = v.next; continue; }
      }

      // "Revelation to 29": the "two" was written as "to"
      if ((t[j] === 'to' || t[j] === 'too') && isNumber(t[j + 1]) && !isNumber(t[found.next - 2])) t[j] = 'two';
      const num = readBook(t, j) ? null : readNumber(t, j);
      if (num) {
        let [chapter, next, digits] = num;
        if (found.either && !chapterOk(book, chapter)) book = found.either;
        let k = skipFiller(t, next);
        // "Romans 8-28" is 8:28 and "Revelation 2 to 29" is 2:29 (there is no chapter 29),
        // but "Genesis 1-3" and "Genesis 1 to 11" are left as chapters.
        const after = !saidChapter && (t[k] === 'dash' || t[k] === 'to') ? readNumber(t, k + 1)?.[0] : 0;
        const dashed = after > size(book) || (t[k] === 'dash' && after >= 10);
        const saidVerse = isVerseWord(t[k]) || dashed;
        if (chapterOk(book, chapter)) {
          const v = readVerses(saidVerse ? skipFiller(t, k + 1) : next, book, chapter);
          if (v) { add(i, v.next, book, chapter, v.verse, v.end, !!found.either); i = v.next; continue; }
          // "John one day..." is not John 1
          if (saidChapter || saidVerse || (!strict && t[j] !== 'one')) { add(i, next, book, chapter, null); i = next; continue; }
        } else if (digits && !saidVerse && !saidChapter) {
          // "John 316" is how a listener often writes 3:16
          const run = splitRun(String(chapter), book, chapterOk, verseOk);
          if (run) { add(i, next, book, run[0], run[1]); i = next; continue; }
        }
      }
      // "Turn to the book of Romans..." with the chapter still to come
      // or with a chapter that book does not have, so the call must be said again.
      if (!strict || t[i - 1] === 'of' || saidChapter || num) ctx = { book, chapter: null };
      i = found.next;
      continue;
    }

    // "chapter 8" or "verse 28" on their own, using the last place called
    if (ctx && isChapterWord(t[i])) {
      const num = readNumber(t, skipFiller(t, i + 1));
      if (num && chapterOk(ctx.book, num[0])) {
        const [chapter, next] = num;
        const k = skipFiller(t, next);
        const v = isVerseWord(t[k]) ? readVerses(skipFiller(t, k + 1), ctx.book, chapter) : null;
        const stop = v ? v.next : next;
        add(i, stop, ctx.book, chapter, v ? v.verse : null, v?.end, true);
        i = stop; continue;
      }
    }
    // "13 verse 4" with no book is somebody else's chapter 13, not the last place called.
    const strayChapter = isNumber(t[i - 1]) && refs.at(-1)?.stop !== i;
    if (ctx?.chapter && !strayChapter && (t[i] === 'verse' || t[i] === 'verses')) {
      const v = readVerses(skipFiller(t, i + 1), ctx.book, ctx.chapter);
      if (v) { add(i, v.next, ctx.book, ctx.chapter, v.verse, v.end, true); i = v.next; continue; }
    }
    // "the sixteenth verse" style, small numbers only
    if (ctx?.chapter && ORDINAL_NUMBERS[t[i]] && t[i + 1] === 'verse' && t[i - 1] === 'the') {
      const verse = ORDINAL_NUMBERS[t[i]];
      if (verseOk(ctx.book, ctx.chapter, verse)) { add(i, i + 2, ctx.book, ctx.chapter, verse, verse, true); i += 2; continue; }
    }
    i++;
  }
  return { refs, context: ctx, length: t.length };
}

function splitRun(digits, book, chapterOk, verseOk) {
  // Try the longest chapter that still leaves a real verse: 11910 -> 119:10
  const options = [];
  for (let cut = 1; cut < digits.length; cut++) {
    const c = Number(digits.slice(0, cut)), rest = digits.slice(cut);
    if (rest[0] !== '0' && chapterOk(book, c) && verseOk(book, c, Number(rest))) options.push([c, Number(rest)]);
  }
  // 316 -> 3:16 before 31:6, because verses are more often two digits
  return options.find(([, v]) => v >= 10) ?? options[0] ?? null;
}

/** Could this text be a verse call that was badly heard, such as "judge up to one versus one"? */
export function unclearCall(text) {
  const t = repair(tokenize(text));
  // A long book name with nothing after it, such as "says Salonia and shop the truth"
  if (t.some((w) => w.length >= 6 && (singles.has(w) || numbered.has(w) || soundsLike(w, numberedKeys, 7) || soundsLike(w, singleKeys, 7) !== undefined))) return true;
  if (t.some((w, i) => splitName(t, i))) return true;
  return t.some((w, i) => isNumber(t[i + 1]) &&
    (isNumber(w) || isVerseWord(w) || likeChapter(w) || (LIKE_VERSE.has(w) && isNumber(t[i - 1])) || readBook(t, i)));
}

export function formatRef({ book, chapter, verse, end }) {
  const name = BOOKS[book] === 'Psalms' ? 'Psalm' : BOOKS[book];
  if (!verse) return `${name} ${chapter}`;
  return `${name} ${chapter}:${verse}${end > verse ? `–${end}` : ''}`;
}

/** Follows a sermon piece by piece, so a call split across two pieces is still caught. */
/** Was this book named in the text, even with an accent? */
export function namesBook(text, book) {
  const t = repair(tokenize(text));
  return t.some((w, i) => { const b = readBook(t, i); return b && (b.book === book || b.either === book); });
}

/** The book was heard, but not a chapter and verse that it has: "Ephesians 12:2". */
export function bookOnly(text, size) {
  const { refs, context } = findReferences(text, null, size);
  return !refs.length && context && !context.chapter && /\d/.test(tokenize(text).join(' ')) ? context.book : null;
}

export class Follower {
  constructor(size) { this.size = size; this.reset(); }
  reset() { this.prev = ''; this.before = null; this.context = null; }
  hear(text) {
    const old = this.prev ? findReferences(this.prev, this.before, this.size) : { length: 0, context: this.before };
    const all = findReferences(`${this.prev} ${text}`, this.before, this.size);
    this.before = old.context;
    this.prev = text;
    const fresh = all.refs.filter((r) => r.stop > old.length);
    this.context = all.context;
    this.length = all.length;
    return fresh;
  }
  save() { return { prev: this.prev, before: this.before, context: this.context }; }
  restore(state) { Object.assign(this, state); }
  /** The listener opened a verse by hand; "verse 5" should now mean this chapter. */
  moveTo(ref) { this.context = { book: ref.book, chapter: ref.chapter }; this.prev = ''; this.before = this.context; }
}
