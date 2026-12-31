import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findReferences, formatRef, Follower, unclearCall, bookOnly, BOOKS } from '../js/reference.js';

const bible = JSON.parse(readFileSync(new URL('../data/kjv.json', import.meta.url)));
const size = (b, c) => (c === undefined ? bible[b].length : bible[b][c - 1]?.length ?? 0);
const read = (text, ctx = null) => findReferences(text, ctx, size).refs.map(formatRef).join(', ');
const john3 = { book: BOOKS.indexOf('John'), chapter: 3 };

const cases = {
  'John chapter 3 verse 16': 'John 3:16',
  'Open your Bibles to John 3:16.': 'John 3:16',
  'John three sixteen': 'John 3:16',
  'John 316': 'John 3:16',
  'the gospel of John, chapter three, from verse sixteen': 'John 3:16',
  'Romans 8 28': 'Romans 8:28',
  'Romans 828': 'Romans 8:28',
  "Paul's letter, Roman chapter 8 verse 1": 'Romans 8:1',
  'Psalm 23': 'Psalm 23',
  'Psalms 119 verse 105': 'Psalm 119:105',
  'Psalm one nineteen verse one hundred and five': 'Psalm 119:105',
  'Psalm 23, verse 4 to 6': 'Psalm 23:4–6',
  'First Corinthians 13, 4-7': '1 Corinthians 13:4–7',
  '1st Corinthians chapter 13 verses 4 through 7': '1 Corinthians 13:4–7',
  '2 Timothy 3 verse 16 and 17': '2 Timothy 3:16–17',
  'the second book of Kings chapter 5': '2 Kings 5',
  'second Chronicles seven fourteen': '2 Chronicles 7:14',
  'one John 1 verse 9': '1 John 1:9',
  '3 John verse 2': '3 John 1:2',
  'Jude verse 24': 'Jude 1:24',
  'Song of Solomon 2 verse 4': 'Song of Solomon 2:4',
  'Isaiah 53:5 and Romans 8, 1 Corinthians 13': 'Isaiah 53:5, Romans 8, 1 Corinthians 13',
  'Acts 2 38, then Mark 16:15': 'Acts 2:38, Mark 16:15',
  'Numbers chapter 6 verse 24': 'Numbers 6:24',
  'Habakuk 2 verse 2': 'Habakkuk 2:2',
  'Revelations 3 20': 'Revelation 3:20',
  // Heard through a Nigerian accent
  'Johns Shapta won with us won.': 'John 1:1',
  'So I was asking about John Chabzang one verse one.': 'John 1:1',
  'So I was asking about John Chaptown 1 verse 1.': 'John 1:1',
  'and open your Bible to join chapter 3 verse 16.': 'John 3:16',
  '1 Corinthians 13.4-7': '1 Corinthians 13:4–7',
  'and Jeremiah 29. was 11. Also add': 'Jeremiah 29:11',
  'Romans 8-28': 'Romans 8:28',
  'Genesis 1-3': 'Genesis 1',
  'Jeremiah 29 29': 'Jeremiah 29',
  'John 3 3': 'John 3:3',
  'Jeremiah 29 29 11': 'Jeremiah 29:11',
  'Genesis 1 to 11': 'Genesis 1',
  'Revelation 2:29': 'Revelation 2:29',
  'Revelation 229': 'Revelation 2:29',
  'Revelation two twenty nine': 'Revelation 2:29',
  'Revelation 2 to 29': 'Revelation 2:29',
  'Revelation to 29': 'Revelation 2:29',
  'Revelation 2 20 9': 'Revelation 2:29',
  'Revelation 2, 29': 'Revelation 2:29',
  'Revelations chapter 2. Verse 29': 'Revelation 2:29',
  'Colusions chapter 3 verse 2': 'Colossians 3:2',
  'Philepians chapter 4 fast 13': 'Philippians 4:13',
  'first Tessalonia chapter 5 verse 17': '1 Thessalonians 5:17',
  'I meant John Shorter 3 verse 18.': 'John 3:18',
  'John chapter three, verse eight in.': 'John 3:18',
  'John chapter 3 verse 8 in the book': 'John 3:8',
  'John chapter 0:00:00.000,0:00:00.000 John chapter 3': 'John 3',
  'John chapter, not Shota, John chapter 3 verse 18.': 'John 3:18',
  'Thessalonians chapter 5 verse 17': '1 Thessalonians 5:17',
  'Corinthians chapter 13 verse 4': '1 Corinthians 13:4',
  'First the salunians chapter 5 verse 17': '1 Thessalonians 5:17',
  'says Salonia chapter 3 verse 3': '1 Thessalonians 3:3',
  'second Tessalumnians chapter 3 verse 3': '2 Thessalonians 3:3',
  'Desalinians chapter 4 verse 16': '1 Thessalonians 4:16',
  'Fresh Corinthians chapter 13 verse 4': '1 Corinthians 13:4',
  'Efficiency chapter 2 verse 8': 'Ephesians 2:8',
  'Efficiency: 2:12 Efficiency': 'Ephesians 2:12',
  'Kudushians chapter 3 verse 15': 'Colossians 3:15',
  // Not references
  'I need a job 2 times a week': '',
  'The numbers 10 and 20 came up': '',
  'John one day went to the river': '',
  'Efficiency: 12:2 Efficiency': '',
  'We need efficiency in this church': '',
  'He came first and the salon has 2 chairs': '',
  'My brother James said to Peter': '',
  'We have 3 services and 16 ushers': '',
  'John chapter 45': '',
  'join 3 or 4 people': '',
  'Come and join us, chapter members': '',
  'We read John chapter 3 was 2 weeks ago': 'John 3',
  'He won with us 1 time': '',
  'the salunians, colusions, which one again': '',
  'verse 7': '',
};
for (const [heard, expected] of Object.entries(cases)) {
  test(heard, () => assert.equal(read(heard), expected));
}

test('a bare verse uses the chapter already called', () => {
  assert.equal(read('look at verse 17', john3), 'John 3:17');
  assert.equal(read('go to chapter 4 verse 24', john3), 'John 4:24');
  assert.equal(read('and verse 90', john3), '');
  assert.equal(read('13 verse 4', john3), '');
});

test('follows a sermon in pieces without repeating', () => {
  const f = new Follower(size);
  const hear = (x) => f.hear(x).map(formatRef);
  assert.deepEqual(hear('Turn with me to the book of Romans'), []);
  assert.deepEqual(hear('chapter 8.'), ['Romans 8']);
  assert.deepEqual(hear('We will read from verse 28.'), ['Romans 8:28']);
  assert.deepEqual(hear('And we know that all things work together'), []);
  assert.deepEqual(hear('Now verse 31, what shall we say. First Corinthians'), ['Romans 8:31']);
  assert.deepEqual(hear('13 verse 4'), ['1 Corinthians 13:4']);
  assert.deepEqual(hear('love is patient. John 3'), ['John 3']);
  assert.deepEqual(hear('16, for God so loved the world'), ['John 3:16']);
  assert.deepEqual(hear('Amen. Somebody shout amen.'), []);
  assert.deepEqual(hear('verse 17'), ['John 3:17']);
});

test('opening a verse by hand moves the place', () => {
  const f = new Follower(size);
  f.moveTo({ book: BOOKS.indexOf('Ruth'), chapter: 1 });
  assert.deepEqual(f.hear('verse 16').map(formatRef), ['Ruth 1:16']);
});

test('knows when a call was heard badly', () => {
  for (const x of ['Um, says Salonia and Shop the truth as.', 'So 119, 105', 'I was asking about the judge up to a one versus one and', 'Chapter 13 verse 4.', 'the genesees chapter 2', 'verse two']) assert.ok(unclearCall(x), x);
  for (const x of ['', 'Thank you.', 'Hallelujah, praise the Lord', 'We have 3 services', 'God is first in one family']) assert.ok(!unclearCall(x), x);
});

test('knows the book even when the numbers cannot be right', () => {
  assert.equal(BOOKS[bookOnly('Efficiency: 12:2 Efficiency', size)], 'Ephesians');
  assert.equal(bookOnly('Ephesians 2:12', size), null);
  assert.equal(bookOnly('God is good', size), null);
  const f = new Follower(size);
  f.hear('Efficiency: 12:2 Efficiency');
  assert.deepEqual(f.hear('chapter 2 verse 12').map(formatRef), ['Ephesians 2:12']);
});

test('hears Hosea 11:10 as it was heard in church', () => {
  assert.equal(read('Osea is level 10'), 'Hosea 11:10');
  assert.equal(read('Osea chapter 11 verse 10'), 'Hosea 11:10');
  assert.equal(read('Lord, say, Osea is level 20, level 20.'), 'Hosea 11');
  assert.equal(read('John chapter level verse 25'), 'John 11:25');
  assert.equal(read('the next level 20 people'), '');
  assert.equal(read('take the job to another level 10 times'), '');
});
