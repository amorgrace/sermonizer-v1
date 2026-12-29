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
  Hosea: 'hosea', Joel: 'joel', Amos: 'amos', Obadiah: 'obadiah', Jonah: 'jonah', Micah: 'micah',
  Nahum: 'nahum', Habakkuk: 'habakkuk habakuk habbakuk habacuc', Zephaniah: 'zephaniah',
  Haggai: 'haggai hagai', Zechariah: 'zechariah zachariah', Malachi: 'malachi malakai',
  Matthew: 'matthew mathew matthews', Mark: 'mark', Luke: 'luke', John: 'john',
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
const EVERYDAY_WORDS = new Set(['sam', 'act', 'roman', 'hebrew', 'king', 'gen']);

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, i: 1, ii: 2, iii: 3 };
const ORDINAL_NUMBERS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8,
  ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };

function tokenize(text) {
  return text.toLowerCase()
    .replace(/[’']s\b/g, 's').replace(/[’']/g, '')
    .replace(/(\d)(?:\s*:\s*|\.)(\d)/g, '$1 : $2')
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1 to $2')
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

function readBook(t, i) {
  const w = t[i];
  let k = null, j = i;
  if (w in ORDINALS) { k = ORDINALS[w]; j = i + 1; }
  else if (/^[123]$/.test(w)) { k = Number(w); j = i + 1; }
  else if (w === 'one' || w === 'two' || w === 'three') { k = ONES[w]; j = i + 1; }
  if (k !== null) {
    if (t[j] === 'book' && t[j + 1] === 'of') j += 2;
    if (t[j] === 'epistle' && (t[j + 1] === 'of' || t[j + 1] === 'to')) j += 2;
    if (t[j] === 'the') j++;
    const base = numbered.get(t[j]);
    if (base && k <= (MAX_NUMBERED[base] ?? 2)) return { book: at(`${k} ${base}`), next: j + 1, strict: false };
    return null;
  }
  if (w === 'song' && t[i + 1] === 'of' && /^(solomon|songs?)$/.test(t[i + 2] ?? '')) {
    return { book: at('Song of Solomon'), next: i + 3, strict: false };
  }
  if (singles.has(w)) {
    const book = singles.get(w);
    return { book, next: i + 1, strict: EVERYDAY.has(book) || EVERYDAY_WORDS.has(w) };
  }
  return null;
}

const FILLER = new Set(['the', 'from', 'and', 'in', 'at', 'reading', 'starting', 'beginning', 'our', 'number', 'read', 'uh', 'um']);
const isChapterWord = (w) => w === 'chapter' || w === 'chapters';
const isVerseWord = (w) => w === 'verse' || w === 'verses' || w === 'vs' || w === ':';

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
  const t = tokenize(text);
  const refs = [];
  let ctx = context ? { ...context } : null;
  const chapterOk = (b, c) => c >= 1 && c <= size(b);
  const verseOk = (b, c, v) => v >= 1 && v <= size(b, c);
  const add = (start, stop, book, chapter, verse, end) => {
    refs.push({ book, chapter, verse, end: end ?? verse, start, stop });
    ctx = { book, chapter };
  };

  // Reads "4", "4 to 7", "16 and 17" and returns the range.
  const readVerses = (i, book, chapter) => {
    const first = readBook(t, i) ? null : readNumber(t, i); // "Romans 8, 1 Corinthians 13"
    if (!first || !verseOk(book, chapter, first[0])) return null;
    let [verse, next] = first, end = verse;
    const joiner = t[next];
    if (['to', 'through', 'till', 'until', 'and'].includes(joiner)) {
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
      const { book, strict } = found;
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

      const num = readBook(t, j) ? null : readNumber(t, j);
      if (num) {
        let [chapter, next, digits] = num;
        let k = skipFiller(t, next);
        const saidVerse = isVerseWord(t[k]);
        if (chapterOk(book, chapter)) {
          const v = readVerses(saidVerse ? skipFiller(t, k + 1) : next, book, chapter);
          if (v) { add(i, v.next, book, chapter, v.verse, v.end); i = v.next; continue; }
          // "John one day..." is not John 1
          if (saidChapter || saidVerse || (!strict && t[j] !== 'one')) { add(i, next, book, chapter, null); i = next; continue; }
        } else if (digits && !saidVerse && !saidChapter) {
          // "John 316" is how a listener often writes 3:16
          const run = splitRun(String(chapter), book, chapterOk, verseOk);
          if (run) { add(i, next, book, run[0], run[1]); i = next; continue; }
        }
      }
      // "Turn to the book of Romans..." with the chapter still to come
      if (!strict || t[i - 1] === 'of' || saidChapter) ctx = { book, chapter: null };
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
        add(i, stop, ctx.book, chapter, v ? v.verse : null, v?.end);
        i = stop; continue;
      }
    }
    if (ctx?.chapter && (t[i] === 'verse' || t[i] === 'verses')) {
      const v = readVerses(skipFiller(t, i + 1), ctx.book, ctx.chapter);
      if (v) { add(i, v.next, ctx.book, ctx.chapter, v.verse, v.end); i = v.next; continue; }
    }
    // "the sixteenth verse" style, small numbers only
    if (ctx?.chapter && ORDINAL_NUMBERS[t[i]] && t[i + 1] === 'verse' && t[i - 1] === 'the') {
      const verse = ORDINAL_NUMBERS[t[i]];
      if (verseOk(ctx.book, ctx.chapter, verse)) { add(i, i + 2, ctx.book, ctx.chapter, verse); i += 2; continue; }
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

export function formatRef({ book, chapter, verse, end }) {
  const name = BOOKS[book] === 'Psalms' ? 'Psalm' : BOOKS[book];
  if (!verse) return `${name} ${chapter}`;
  return `${name} ${chapter}:${verse}${end > verse ? `–${end}` : ''}`;
}

/** Follows a sermon piece by piece, so a call split across two pieces is still caught. */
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
    return fresh;
  }
  /** The listener opened a verse by hand; "verse 5" should now mean this chapter. */
  moveTo(ref) { this.context = { book: ref.book, chapter: ref.chapter }; this.prev = ''; this.before = this.context; }
}
