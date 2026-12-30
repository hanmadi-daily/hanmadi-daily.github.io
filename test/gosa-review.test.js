const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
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
  assert.equal((page.match(/data-review-tile=/g) || []).length, 32);
  assert.doesNotMatch(page, /[\u4E00-\u9FFF]/);
});

test('board generation uses eight published idioms and thirty-two hangul tiles', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  assert.ok(pool.length >= 8);
  const board = Review.initialBoard(pool, mulberry32(7));
  assert.equal(board.entries.length, 8);
  assert.equal(new Set(board.entries.map(e => e.id)).size, 8);
  assert.equal(board.tiles.length, 32);
  const tileChars = board.tiles.map(t => t.ch).sort().join('');
  const entryChars = board.entries.map(e => e.reading).join('').split('').sort().join('');
  assert.equal(tileChars, entryChars);
  for (const tile of board.tiles) {
    assert.match(tile.ch, /^[가-힣]$/);
    assert.equal(tile.locked, false);
    assert.equal(tile.color, null);
  }
  const colors = board.entries.map(e => e.color.id);
  assert.equal(new Set(colors).size, 8);
  const start = Review.renderBoard(board);
  assert.doesNotMatch(start, /gosa-review-tile locked/);
  assert.equal((start.match(/class="gosa-review-tile"/g) || []).length, 32);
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
  assert.match(Review.renderUnavailable(), /공개된 성어가 생기면/);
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
  assert.equal(Object.keys(board.solved).length, 8);
  const page = Review.renderBoard(board);
  assert.match(page, /data-review-done="1"/);
  assert.equal((page.match(/뜻 보러 가기/g) || []).length, 8);
  for (const entry of board.entries) {
    const item = idiom(entry.id);
    assert.ok(page.includes(entry.reading), entry.reading);
    assert.ok(page.includes('data-review-mean="' + entry.id + '"'));
    assert.ok(!page.includes('href="' + entry.href + '"'), entry.href);
    assert.ok(!page.includes(item.meaning), item.meaning);
    assert.ok(!page.includes(item.story), item.story);
    assert.ok(!page.includes(item.hanja), item.hanja);
    if (entry.kind === 'quiz') assert.match(entry.href, /\/quiz$/);
    else assert.equal(entry.href, '#gosa-day/' + entry.date);
  }
});

test('in-place meaning view shows illustration, meaning, and a return to the solved board', () => {
  const pool = Review.eligibleIdioms(data, '2026-12-24', []);
  let board = Review.initialBoard(pool, mulberry32(19));
  for (const entry of board.entries) board = playReading(board, entry.reading);
  const solved = Review.renderBoard(board);
  const locked = (solved.match(/gosa-review-tile locked/g) || []).length;
  assert.equal(locked, 32);
  for (const entry of board.entries) {
    const item = idiom(entry.id);
    const view = Review.renderMeaning(data, entry);
    assert.match(view, /data-review-modal="1"/);
    assert.match(view, /role="dialog"/);
    assert.match(view, /← 퀴즈로 돌아가기/);
    assert.match(view, /data-review-close="1"/);
    assert.ok(view.includes(item.hanja), item.hanja);
    assert.ok(view.includes(item.reading), item.reading);
    assert.ok(view.includes(item.meaning), item.meaning);
    assert.ok(view.includes(item.story), item.story);
    assert.ok(view.includes('gosa/' + item.image) || view.includes(item.image), item.image);
    assert.ok(view.includes(Gosa.bookLabel(data, item)), item.id);
    assert.ok(view.includes('href="' + entry.href + '"'), entry.href);
    assert.match(view, /해당 날짜 페이지에서 보기/);
    assert.equal(board.done, true);
    assert.equal(board.solved[entry.id], entry.color.id);
  }
  const again = Review.renderBoard(board);
  assert.equal(again, solved);
  assert.equal((again.match(/gosa-review-tile locked/g) || []).length, 32);
  assert.equal((again.match(/뜻 보러 가기/g) || []).length, 8);
  assert.match(again, /여덟 성어를 모두 찾았습니다/);
});

const CHROME = [
  process.env.CHROME_PATH,
  '/usr/local/bin/google-chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].find(p => p && fs.existsSync(p));

function contentType(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.json')) return 'application/json; charset=utf-8';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.webp')) return 'image/webp';
  if (file.endsWith('.ico')) return 'image/x-icon';
  return 'application/octet-stream';
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    res.setHeader('Cache-Control', 'no-store');
    const file = path.normalize(path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.statusCode = 404;
      res.end('missing');
      return;
    }
    res.setHeader('Content-Type', contentType(file));
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function seoulToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

async function tileButtons(page) {
  return page.$$eval('[data-gosa="review"] [data-review-tile]', els => els.map(el => ({
    id: el.getAttribute('data-review-tile'),
    ch: (el.getAttribute('aria-label') || '').charAt(0),
    locked: el.disabled
  })));
}

async function clickReading(page, reading) {
  const tiles = await tileButtons(page);
  const used = new Set();
  const ids = [];
  for (const ch of Array.from(reading)) {
    const tile = tiles.find(t => t.ch === ch && !t.locked && !used.has(t.id));
    if (!tile) return false;
    used.add(tile.id);
    ids.push(tile.id);
  }
  for (const id of ids) {
    // 서른두 칸 판은 길어서, 스크롤하면 위쪽 고정 머리글이 타일을 덮을 수 있다. 누름은 요소에 직접 보낸다.
    await page.$eval('[data-review-tile="' + id + '"]', el => el.click());
  }
  return true;
}

async function solveReviewBoard(page, pool) {
  for (let n = 0; n < 8; n++) {
    const done = await page.$('[data-review-done="1"]');
    if (done) return;
    const before = (await tileButtons(page)).filter(t => t.locked).length;
    let progressed = false;
    for (const entry of pool) {
      const solved = await page.$('[data-review-solved="' + entry.id + '"]');
      if (solved) continue;
      const clicked = await clickReading(page, entry.reading);
      if (!clicked) continue;
      await page.waitForFunction((lockedBefore) => {
        const tiles = [...document.querySelectorAll('[data-gosa="review"] [data-review-tile]')];
        const locked = tiles.filter(el => el.disabled).length;
        const msg = document.querySelector('[data-review-msg]');
        return locked > lockedBefore || (msg && /아닙니다/.test(msg.textContent || ''));
      }, {}, before);
      const after = (await tileButtons(page)).filter(t => t.locked).length;
      if (after > before) {
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }
  await page.waitForSelector('[data-review-done="1"]');
}

test('opening a solved idiom shows an in-place meaning modal and returns to the board', { timeout: 120000 }, async (t) => {
  if (!CHROME) assert.fail('Chrome is required for the review meaning modal test');
  const puppeteer = require('puppeteer-core');
  const { server, port } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  t.after(async () => {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  });
  const today = seoulToday();
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 860 });
  await page.goto('http://127.0.0.1:' + port + '/index.html#gosa-day/' + today, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-gosa="review"][data-review="play"]');
  const pool = Review.eligibleIdioms(data, today, []);
  await solveReviewBoard(page, pool);
  const hashBefore = await page.evaluate(() => location.hash);
  const lockedBefore = await page.$$eval('[data-gosa="review"] .gosa-review-tile.locked', els => els.length);
  assert.equal(lockedBefore, 32);
  const first = await page.$eval('[data-review-solved]', el => ({
    id: el.getAttribute('data-review-solved'),
    reading: el.querySelector('.gosa-review-chip').textContent
  }));
  const item = idiom(first.id);
  await page.click('[data-review-mean="' + first.id + '"]');
  await page.waitForSelector('[data-review-modal="1"]');
  assert.equal(await page.evaluate(() => location.hash), hashBefore);
  const modalText = await page.$eval('[data-review-modal="1"]', el => el.innerText);
  assert.match(modalText, /← 퀴즈로 돌아가기/);
  assert.match(modalText, /뜻/);
  assert.ok(modalText.includes(item.meaning), item.meaning);
  assert.ok(modalText.includes(item.hanja), item.hanja);
  assert.ok(modalText.includes(item.reading), item.reading);
  const img = await page.$eval('[data-review-modal="1"] img', el => el.getAttribute('src'));
  assert.ok(img.includes(item.image.replace(/^gosa\//, '')) || img.includes(item.image), img);
  const imgBox = await page.$eval('[data-review-modal="1"] img', el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height };
  });
  const meaningBox = await page.$eval('[data-review-modal="1"] .gosa-review-copy .pul', el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  assert.ok(imgBox.height > 40);
  assert.ok(imgBox.top >= 0 && meaningBox.bottom <= 860, JSON.stringify({ imgBox, meaningBox }));
  await page.click('.gosa-review-back');
  await page.waitForSelector('[data-review-modal="1"]', { hidden: true });
  assert.equal(await page.evaluate(() => location.hash), hashBefore);
  assert.equal(await page.$$eval('[data-gosa="review"] .gosa-review-tile.locked', els => els.length), 32);
  assert.equal(await page.$$eval('[data-review-mean]', els => els.length), 8);
  const second = await page.$$eval('[data-review-solved]', els => els[1].getAttribute('data-review-solved'));
  const secondItem = idiom(second);
  await page.click('[data-review-mean="' + second + '"]');
  await page.waitForSelector('[data-review-modal="1"]');
  const secondText = await page.$eval('[data-review-modal="1"]', el => el.innerText);
  assert.ok(secondText.includes(secondItem.meaning), secondItem.meaning);
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-review-modal="1"]', { hidden: true });
  assert.equal(await page.$$eval('[data-gosa="review"] .gosa-review-tile.locked', els => els.length), 32);
  await page.setViewport({ width: 390, height: 844 });
  await page.click('[data-review-mean="' + first.id + '"]');
  await page.waitForSelector('[data-review-modal="1"]');
  const mobileImg = await page.$eval('[data-review-modal="1"] img', el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height };
  });
  const mobileMean = await page.$eval('[data-review-modal="1"] .gosa-review-copy .pul', el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  assert.ok(mobileImg.height > 40);
  assert.ok(mobileImg.top >= 0 && mobileMean.bottom <= 844, JSON.stringify({ mobileImg, mobileMean }));
  await page.mouse.click(8, 8);
  await page.waitForSelector('[data-review-modal="1"]', { hidden: true });
  assert.equal(await page.$$eval('[data-review-mean]', els => els.length), 8);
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
  assert.equal(again.tiles.length, 32);
  assert.equal(again.done, false);
  assert.equal(again.selected.length, 0);
});
