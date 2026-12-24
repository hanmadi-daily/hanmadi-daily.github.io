const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(root, 'gosa', 'data.json'), 'utf8'));
const Gosa = require(path.join(root, 'gosa', 'gosa.js'));
const Review = require(path.join(root, 'gosa', 'review.js'));

function idiom(id) {
  const found = data.idioms.find(x => x.id === id);
  assert.ok(found, id);
  return found;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function readingsOf(entries) {
  return entries.map(x => x.reading);
}

function futureReadings(today) {
  const out = [];
  for (const day of data.days) {
    if (day.date <= today) continue;
    out.push(idiom(day.daily).reading, idiom(day.game).reading);
  }
  return out;
}

function tilesForReading(board, reading) {
  const used = new Set();
  const ids = [];
  for (const ch of Array.from(reading)) {
    const tile = board.tiles.find(t => t.ch === ch && !used.has(t.id) && !t.locked);
    assert.ok(tile, reading + ' missing ' + ch);
    used.add(tile.id);
    ids.push(tile.id);
  }
  return ids;
}

function playReading(board, reading) {
  let next = board;
  for (const id of tilesForReading(next, reading)) next = Review.selectTile(next, id);
  return next;
}

test('review exhibit sits under the quiz and stays playable', () => {
  assert.match(html, /gosa\/review\.js/);
  assert.match(html, /gosa\/gosa\.js/);
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  const board = Review.initialBoard(pool, mulberry32(24));
  const page = Review.renderBoard(board);
  assert.match(page, /data-gosa="review"/);
  assert.match(page, /전시/);
  assert.match(page, /백 개 넘게/);
  assert.match(page, /바로 풀어 볼 수 있습니다/);
  assert.match(page, /새 판 섞기/);
  assert.equal((page.match(/data-review-tile=/g) || []).length, 20);
  assert.doesNotMatch(page, /[\u4E00-\u9FFF]/);
});

test('board generation uses five published idioms and twenty hangul tiles', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  assert.ok(pool.length >= 5);
  const board = Review.initialBoard(pool, mulberry32(7));
  assert.equal(board.entries.length, 5);
  assert.equal(new Set(board.entries.map(e => e.id)).size, 5);
  assert.equal(board.tiles.length, 20);
  const tileChars = board.tiles.map(t => t.ch).sort().join('');
  const entryChars = board.entries.map(e => e.reading).join('').split('').sort().join('');
  assert.equal(tileChars, entryChars);
  for (const tile of board.tiles) {
    assert.match(tile.ch, /^[가-힣]$/);
    assert.equal(tile.locked, false);
    assert.equal(tile.color, null);
  }
  const colors = board.entries.map(e => e.color.id);
  assert.equal(new Set(colors).size, 5);
  const start = Review.renderBoard(board);
  assert.doesNotMatch(start, /gosa-review-tile locked/);
  assert.equal((start.match(/class="gosa-review-tile"/g) || []).length, 20);
});

test('future idioms and an unsolved today quiz stay out of the review pool', () => {
  const today = '2026-12-24';
  const hidden = Review.eligibleIdioms(data, today, []);
  const shown = Review.eligibleIdioms(data, today, [today]);
  const todayGame = idiom(data.days.find(d => d.date === today).game);
  const todayDaily = idiom(data.days.find(d => d.date === today).daily);
  assert.equal(hidden.length, 17);
  assert.equal(shown.length, 18);
  assert.ok(readingsOf(hidden).includes(todayDaily.reading));
  assert.ok(!readingsOf(hidden).includes(todayGame.reading));
  assert.ok(readingsOf(shown).includes(todayGame.reading));
  for (const reading of futureReadings(today)) {
    assert.ok(!readingsOf(hidden).includes(reading), reading);
    assert.ok(!readingsOf(shown).includes(reading), reading);
  }
  const indexHidden = Gosa.renderIndex(data, today, { solvedDates: [] });
  assert.ok(!indexHidden.includes(todayGame.reading));
  const board = Review.initialBoard(hidden, mulberry32(11));
  const page = Review.renderBoard(board);
  assert.ok(!page.includes(todayGame.reading));
  for (const reading of futureReadings(today)) {
    assert.ok(!page.includes(reading), reading);
    assert.ok(!board.entries.some(e => e.reading === reading), reading);
  }
  const early = Review.eligibleIdioms(data, '2026-12-16', []);
  assert.equal(early.length, 1);
  assert.match(Review.renderUnavailable(), /다섯 개가 되면/);
});

test('exact four-tile order locks a match and keeps a unique color', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  let board = Review.initialBoard(pool, mulberry32(3));
  const first = board.entries[0];
  const second = board.entries[1];
  const wrongOrder = Array.from(first.reading).reverse().join('');
  if (wrongOrder !== first.reading) {
    const ids = tilesForReading(board, first.reading).reverse();
    for (const id of ids) board = Review.selectTile(board, id);
    assert.equal(board.solved[first.id], undefined);
    assert.equal(board.selected.length, 0);
    assert.equal(board.wrong, true);
    assert.ok(board.tiles.every(t => !t.locked));
  }
  board = playReading(board, first.reading);
  assert.equal(board.solved[first.id], first.color.id);
  const locked = board.tiles.filter(t => t.locked);
  assert.equal(locked.length, 4);
  assert.ok(locked.every(t => t.idiomId === first.id && t.color.id === first.color.id));
  const afterFirst = Review.renderBoard(board);
  assert.match(afterFirst, new RegExp('background:' + first.color.bg));
  board = playReading(board, second.reading);
  assert.equal(board.solved[second.id], second.color.id);
  assert.notEqual(first.color.id, second.color.id);
  const still = board.tiles.filter(t => t.idiomId === first.id);
  assert.equal(still.length, 4);
  assert.ok(still.every(t => t.locked && t.color.id === first.color.id));
  const page = Review.renderBoard(board);
  assert.match(page, new RegExp('background:' + first.color.bg));
  assert.match(page, new RegExp('background:' + second.color.bg));
});

test('completion lists colored idioms with meaning links and no definition dump', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  let board = Review.initialBoard(pool, mulberry32(19));
  for (const entry of board.entries) board = playReading(board, entry.reading);
  assert.equal(board.done, true);
  assert.equal(Object.keys(board.solved).length, 5);
  const page = Review.renderBoard(board);
  assert.match(page, /data-review-done="1"/);
  assert.equal((page.match(/뜻 보러 가기/g) || []).length, 5);
  for (const entry of board.entries) {
    const item = idiom(entry.id);
    assert.ok(page.includes(entry.reading), entry.reading);
    assert.ok(page.includes('href="' + entry.href + '"'), entry.href);
    assert.ok(page.includes('data-review-mean="' + entry.id + '"'));
    assert.ok(!page.includes(item.meaning), item.meaning);
    assert.ok(!page.includes(item.story), item.story);
    assert.ok(!page.includes(item.hanja), item.hanja);
    if (entry.kind === 'quiz') assert.match(entry.href, /\/quiz$/);
    else assert.equal(entry.href, '#gosa-day/' + entry.date);
  }
});

test('hint stays light and a new board can be built from the same pool', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  let board = Review.initialBoard(pool, mulberry32(5));
  const target = board.entries[0];
  board = Review.useHint(board);
  assert.equal(board.hint.idiomId, target.id);
  assert.ok(!board.hint.text.includes(target.reading));
  const page = Review.renderBoard(board);
  assert.match(page, /data-review-hint="1"/);
  assert.ok(!page.includes(target.reading));
  const again = Review.initialBoard(pool, mulberry32(99));
  assert.equal(again.tiles.length, 20);
  assert.equal(again.done, false);
  assert.equal(again.selected.length, 0);
});
