'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'kkokko');
const KK = require(path.join(dir, 'kk.js'));
const data = JSON.parse(fs.readFileSync(path.join(dir, 'entries.json'), 'utf8'));
const entries = data.entries;
const at = iso => new Date(iso); // 모두 UTC 시각으로 적고, 한국 시간으로는 +9시간

function addDay(str) {
  const a = str.split('-').map(Number);
  const d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

test('entries: day 1 starts 2026-12-05, days and dates run without gaps', () => {
  assert.ok(entries.length >= 7);
  assert.equal(entries[0].day, 1);
  assert.equal(entries[0].date, '2026-12-05');
  assert.equal(entries[0].word, '진돗개');
  entries.forEach((e, i) => {
    assert.equal(e.day, i + 1);
    if (i) assert.equal(e.date, addDay(entries[i - 1].date));
  });
});

test('entries: required fields, no repeated word, sources with https links', () => {
  const seen = new Set();
  for (const e of entries) {
    for (const k of ['day', 'date', 'word', 'text', 'link_from', 'sources']) assert.ok(k in e, `day ${e.day} lacks ${k}`);
    const w = e.word.replace(/\s+/g, '');
    assert.ok(w.length > 0);
    assert.ok(!seen.has(w), `repeated word ${e.word}`);
    seen.add(w);
    assert.ok(Array.isArray(e.sources) && e.sources.length >= 1, `day ${e.day} needs a source`);
    for (const s of e.sources) {
      assert.ok(s.title && /^https:\/\//.test(s.url), `day ${e.day} bad source`);
    }
  }
});

test('entries: 3 to 6 sentences, link line on every day but the first', () => {
  for (const e of entries) {
    const sentences = e.text.split(/[.!?](?:\s|$)/).filter(s => s.trim()).length;
    assert.ok(sentences >= 3 && sentences <= 6, `day ${e.day} has ${sentences} sentences`);
    if (e.day === 1) assert.equal(e.link_from, '');
    else {
      const prev = entries[e.day - 2];
      assert.ok(e.link_from.startsWith(`어제 ‘${prev.word}’에서`), `day ${e.day} link must start with yesterday's word`);
      assert.ok(!e.link_from.includes('\n'));
    }
  }
});

test('date reveal: only entries up to today (Asia/Seoul) are rendered', () => {
  const futureWords = entries.slice(1).map(e => e.word);
  // 한국 2026-12-05 00:00 (= 12-04 15:00 UTC) 부터 12-05 23:59 까지는 1일째만
  for (const iso of ['2026-12-04T15:00:00Z', '2026-12-05T03:00:00Z', '2026-12-05T14:59:59Z']) {
    const r = KK.render(entries, { now: at(iso), hash: '#kkokko' });
    assert.equal(r.today, '2026-12-05');
    assert.equal(r.count, 1);
    assert.ok(r.html.includes('진돗개'));
    assert.ok(r.html.includes('오늘의 단어'));
    assert.ok(r.html.includes('현재 위치'));
    assert.ok(r.html.includes('kk-next'), 'dimmed ? node after today');
    for (const w of futureWords) assert.ok(!r.html.includes(w), `${w} leaked on 12-05`);
    for (const e of entries.slice(1)) assert.ok(!r.html.includes(e.text.slice(0, 12)), 'future text leaked');
  }
  // 12-04 23:59 KST 는 아직 시작 전: 어떤 단어도 보이지 않는다
  const before = KK.render(entries, { now: at('2026-12-04T14:59:59Z'), hash: '#kkokko' });
  assert.equal(before.count, 0);
  assert.equal(before.view, 'empty');
  for (const e of entries) assert.ok(!before.html.includes(e.word));
  // 12-06 에는 2일째가 오늘, 1일째는 지난 마디
  const d2 = KK.render(entries, { now: at('2026-12-05T15:00:00Z'), hash: '#kkokko' });
  assert.equal(d2.count, 2);
  assert.ok(d2.html.includes('사이시옷') && d2.html.includes('진돗개'));
  assert.ok(d2.html.includes('href="#kkokko/1"'), 'past node links to its day');
  assert.ok(!d2.html.includes('햇살'));
});

test('hash routes: day view opens a revealed day, a future or unknown day falls back to home', () => {
  const now = at('2026-12-06T03:00:00Z');
  const ok = KK.render(entries, { now, hash: '#kkokko/1' });
  assert.equal(ok.view, 'day');
  assert.ok(ok.html.includes('진도개 보호지구'));
  assert.ok(ok.html.includes('12월 5일의 단어'));
  const future = KK.render(entries, { now, hash: '#kkokko/3' });
  assert.equal(future.redirect, '#kkokko');
  assert.equal(future.view, 'home');
  assert.ok(!future.html.includes('햇살'));
  assert.equal(KK.parseHash('#kkokko/12').day, 12);
  assert.equal(KK.parseHash('#themes'), null);
  assert.equal(KK.handles('#kkokko'), true);
});

test('if the data runs out, the latest entry is shown with a notice', () => {
  const r = KK.render(entries, { now: at('2027-03-01T03:00:00Z'), hash: '#kkokko' });
  assert.ok(r.html.includes('아직 준비 중'));
  assert.ok(r.html.includes(entries[entries.length - 1].word));
});

test('long chains fold to the latest nodes until expanded', () => {
  const many = [];
  for (let i = 1; i <= 30; i++) many.push({ day: i, date: '2026-12-' + String(i).padStart(2, '0'), word: '단어' + i, text: '가. 나. 다.', link_from: i > 1 ? `어제 ‘단어${i - 1}’에서 이어졌어요` : '', sources: [{ title: 't', url: 'https://example.com' }] });
  const now = at('2026-12-30T03:00:00Z');
  const folded = KK.render(many, { now, hash: '#kkokko' });
  assert.ok(folded.html.includes('앞의 18개 더 보기'));
  assert.ok(!folded.html.includes('>단어1<'));
  const open = KK.render(many, { now, hash: '#kkokko', expanded: true });
  assert.ok(open.html.includes('>단어1<') && !open.html.includes('더 보기'));
});

test('module stays collision-free: kk- classes only, one global, no 한마디 files touched by name', () => {
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = css.match(/\.[A-Za-z_][\w-]*/g) || [];
  assert.ok(classes.length > 10);
  for (const c of classes) assert.ok(c.startsWith('.kk-'), `class ${c} is not prefixed`);
  const js = fs.readFileSync(path.join(dir, 'kk.js'), 'utf8');
  assert.ok(!/\bwindow\.[A-Za-z]/.test(js), 'kk.js must not touch other window globals');
  const html = KK.render(entries, { now: at('2026-12-11T03:00:00Z'), hash: '#kkokko' }).html;
  for (const m of html.matchAll(/class="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) assert.ok(c.startsWith('kk-'), `rendered class ${c}`);
});

test('ymdInSeoul follows the Korea civil date', () => {
  assert.deepEqual(KK.ymdInSeoul(at('2026-12-05T14:59:59Z')), [2026, 12, 5]);
  assert.deepEqual(KK.ymdInSeoul(at('2026-12-05T15:00:00Z')), [2026, 12, 6]);
});

test('standalone page: separate sw scope and cache, CSP, no inline script', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(/script-src 'self'/.test(html) && !/<script>[^<]/.test(html));
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  assert.match(sw, /const CACHE = 'kkokko-\d{8}[a-z]?'/);
  for (const f of ['kk.js', 'kk-news.js', 'kk-history.js', 'kk-math.js', 'kk-math-quiz.js', 'kk-history-quiz.js', 'kk-crossword.js', 'kk-game.js', 'kk.css', 'kk-standalone.css', 'kk-page.js', 'entries.json', 'game.json', 'news.json', 'history.json', 'math.json', 'math_quiz.json', 'history_quiz.json', 'data/crossword.json']) assert.ok(sw.includes('./' + f), `${f} precached`);
});

test('hero and gallery: today shows images, future image alts and words stay hidden', () => {
  const r = KK.render(entries, { now: at('2026-12-05T03:00:00Z'), hash: '#kkokko' });
  assert.ok(r.html.includes('img/hero-20261205.webp'), 'today hero');
  assert.ok(r.html.includes('img/jindo-hwanggu.webp'), 'gallery thumb');
  assert.ok(r.html.includes('kk-gal') && r.html.includes('data-kk-zoom'));
  assert.ok(r.html.includes('출발') && r.html.includes('꼬리에 꼬리를 무는 길의 첫 단어'));
  assert.ok(r.html.includes(KK.CREDIT));
  const futureWords = entries.slice(1).map(e => e.word);
  for (const w of futureWords) assert.ok(!r.html.includes(w), `${w} leaked`);
  for (const e of entries.slice(1)) {
    assert.ok(!r.html.includes(e.hero), `future hero ${e.hero} leaked`);
    if (e.hero_alt) assert.ok(!r.html.includes(e.hero_alt), 'future alt leaked');
  }
});

test('connection line names yesterday and the ? node stays hint-free', () => {
  const r = KK.render(entries, { now: at('2026-12-06T03:00:00Z'), hash: '#kkokko' });
  assert.ok(r.html.includes('어제 ‘진돗개’에서 어떻게 여기로?'));
  assert.ok(r.html.includes('사이시옷이 없는'));
  assert.ok(r.html.includes('kk-next') && r.html.includes('내일'));
  const later = entries.filter(e => e.date > '2026-12-06').map(e => e.word);
  for (const w of later) assert.ok(!r.html.includes(w), `hint ${w} on tomorrow node`);
});

const Game = require(path.join(dir, 'kk-game.js'));
const gamePath = path.join(dir, 'game.json');
const game = JSON.parse(fs.readFileSync(gamePath, 'utf8'));

test('game.json: hashes match the next day word, and no entry word appears in plaintext', async () => {
  const raw = fs.readFileSync(gamePath, 'utf8');
  for (const e of entries) {
    assert.ok(!raw.includes(e.word), `entry word leaked in game.json`);
  }
  assert.ok(game.salt && typeof game.salt === 'string');
  assert.ok(game.days && typeof game.days === 'object');
  const lastEntryDate = entries.map((e) => e.date).sort().slice(-1)[0];
  assert.ok(!game.days[lastEntryDate], `last day ${lastEntryDate} with no next entry should have no game`);

  const byDate = new Map(entries.map((e) => [e.date, e]));
  const dates = Object.keys(game.days).sort();
  assert.ok(dates.includes('2026-12-05'));
  for (const date of dates) {
    const day = game.days[date];
    assert.ok(Array.isArray(day.hints) && day.hints.length >= 6 && day.hints.length <= 8, `${date} hint count`);
    assert.ok(day.hints.every((h) => typeof h === 'string' && h.trim()), `${date} empty hint`);
    assert.ok(Array.isArray(day.hashes) && day.hashes.length >= 1, `${date} hashes`);
    for (const h of day.hashes) assert.match(h, /^[0-9a-f]{64}$/);
    const next = byDate.get(addDay(date));
    assert.ok(next, `${date} should have a next entry`);
    const hashed = await Game.hashAnswer(game.salt, next.word);
    assert.ok(day.hashes.includes(hashed), `${date} hash must accept the next word`);
    const spaced = await Game.hashAnswer(game.salt, next.word.split('').join(' '));
    assert.equal(spaced, hashed, 'spaces are stripped before hashing');
  }
});

test('game normalize and checkAnswer: trim, spaces, NFC, lower case', async () => {
  const salt = 'kkokko-test-salt';
  const h = await Game.hashAnswer(salt, '에펠탑');
  assert.equal(h, await Game.hashAnswer(salt, '  에펠 탑  '));
  assert.equal(h, await Game.hashAnswer(salt, '에펠탑'.normalize('NFD')));
  assert.equal(await Game.hashAnswer(salt, 'Radio'), await Game.hashAnswer(salt, 'radio'));
  assert.equal(true, await Game.checkAnswer(salt, [h], '에펠탑'));
  assert.equal(false, await Game.checkAnswer(salt, [h], '라디오'));
  assert.equal(false, await Game.checkAnswer(salt, [h], ''));
});

test('스무고개 규칙: first hint is free, later hints and misses cost a turn, win message, out of turns', () => {
  let s = Game.freshState();
  assert.equal(s.left, 20);
  assert.equal(s.hintCount, 1);
  Game.revealHint(s, 7);
  assert.equal(s.left, 19);
  assert.equal(s.hintCount, 2);
  Game.applyWrong(s);
  assert.equal(s.left, 18);
  Game.applyWin(s, '연습');
  assert.equal(s.won, true);
  assert.equal(s.used, 2);
  assert.ok(Game.winMessage(s).includes('2고개 만에'));
  const first = Game.applyWin(Game.freshState(), '연습');
  assert.match(Game.winMessage(first), /한 고개도 안 쓰고/);
  const last = Game.freshState();
  last.left = 1;
  Game.applyWrong(last);
  assert.equal(last.left, 0);
  assert.equal(last.fail, true);
});

test('home shows a game slot today, day view and missing tomorrow hide the game', () => {
  const home = KK.render(entries, { now: at('2026-12-05T03:00:00Z'), hash: '#kkokko' });
  assert.ok(home.html.includes('kk-game-slot'));
  const past = KK.render(entries, { now: at('2026-12-06T03:00:00Z'), hash: '#kkokko/1' });
  assert.equal(past.view, 'day');
  assert.ok(!past.html.includes('kk-game-slot'));
});


const News = require(path.join(dir, 'kk-news.js'));
const newsPath = path.join(dir, 'news.json');
const news = JSON.parse(fs.readFileSync(newsPath, 'utf8'));
const newsEntries = Array.isArray(news) ? news : news.entries;

test('news.json: required fields, unique dates, local webp, 2-4 sentences', () => {
  assert.ok(Array.isArray(newsEntries) && newsEntries.length >= 1);
  const seen = new Set();
  for (const e of newsEntries) {
    for (const k of ['date', 'title', 'body', 'punchline', 'source_name', 'source_url', 'image', 'image_alt']) {
      assert.ok(e[k] && String(e[k]).trim(), `${e.date} lacks ${k}`);
    }
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!seen.has(e.date), `duplicate news date ${e.date}`);
    seen.add(e.date);
    assert.ok(!/\n/.test(e.title) && e.title.length <= 40);
    assert.ok(!/\n/.test(e.punchline));
    const bodyN = e.body.trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;
    assert.ok(bodyN >= 2 && bodyN <= 4, `${e.date} body has ${bodyN} sentences`);
    assert.equal(e.punchline.trim().split(/(?<=[.!?])\s+/).filter(Boolean).length, 1);
    assert.match(e.source_url, /^https:\/\//);
    assert.match(e.image, /^img\/news-\d{8}\.webp$/);
    assert.ok(fs.existsSync(path.join(dir, e.image)), `missing ${e.image}`);
  }
});

test('news pick: today, fallback to latest past, hide future, past day exact only', () => {
  const sample = [
    { date: '2026-12-03', title: '지난 일' },
    { date: '2026-12-05', title: '오늘 일' },
    { date: '2026-12-07', title: '미래 일' }
  ];
  const home = News.pick(sample, { today: '2026-12-05', view: 'home' });
  assert.equal(home && home.date, '2026-12-05');
  const fallback = News.pick(sample, { today: '2026-12-06', view: 'home' });
  assert.equal(fallback && fallback.date, '2026-12-05');
  const early = News.pick(sample, { today: '2026-12-04', view: 'home' });
  assert.equal(early && early.date, '2026-12-03');
  const none = News.pick(sample, { today: '2026-12-01', view: 'home' });
  assert.equal(none, null);
  const past = News.pick(sample, { today: '2026-12-06', view: 'day', cardDate: '2026-12-03' });
  assert.equal(past && past.date, '2026-12-03');
  const missingDay = News.pick(sample, { today: '2026-12-06', view: 'day', cardDate: '2026-12-04' });
  assert.equal(missingDay, null);
  const futureDay = News.pick(sample, { today: '2026-12-05', view: 'day', cardDate: '2026-12-07' });
  assert.equal(futureDay, null);
  assert.equal(News.pick({ entries: [] }, { today: '2026-12-05', view: 'home' }), null);
});

test('news html: today label, source link, image, no future leak; fallback uses that date', () => {
  const first = newsEntries.find((e) => e.date === '2026-12-05');
  assert.ok(first);
  const todayHtml = News.html(first, { today: '2026-12-05' });
  assert.ok(todayHtml.includes('오늘의 별난 뉴스'));
  assert.ok(todayHtml.includes('반품 상자를 탄 고양이'));
  assert.ok(todayHtml.includes('img/news-20261205.webp'));
  assert.ok(todayHtml.includes('출처:'));
  assert.ok(todayHtml.includes('UPI'));
  assert.ok(todayHtml.includes(first.source_url));
  assert.ok(todayHtml.includes('kk-news-punch'));
  const fallHtml = News.html(first, { today: '2026-12-06' });
  assert.ok(fallHtml.includes('12월 5일의 별난 뉴스'));
  assert.ok(!fallHtml.includes('오늘의 별난 뉴스'));
  const r = KK.render(entries, { now: at('2026-12-05T03:00:00Z'), hash: '#kkokko' });
  assert.equal(r.cardDate, '2026-12-05');
  assert.ok(!r.html.includes('kk-news'), 'news is attached after render, not inside kk.js html');
  const day = KK.render(entries, { now: at('2026-12-06T03:00:00Z'), hash: '#kkokko/1' });
  assert.equal(day.view, 'day');
  assert.equal(day.cardDate, '2026-12-05');
});

test('standalone page loads the news module', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(html.includes('kk-news.js'));
  const page = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(page.includes('news.json'));
  assert.ok(page.includes('KKokkoNews.attach'));
});

test('header jump link and news typography follow the card', () => {
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kks-news-jump'));
  assert.ok(page.includes('오늘의 별난 뉴스 →'));
  assert.ok(page.includes('← 오늘의 한마디'));
  assert.match(page, /kks-news-jump[^>]*\bhidden\b/);
  const shell = fs.readFileSync(path.join(dir, 'kk-standalone.css'), 'utf8');
  assert.ok(shell.includes('flex-wrap'));
  assert.ok(shell.includes('.kks-news-jump'));
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.ok(css.includes('.kk-news-title,.kk-news-head,.kk-news-text,.kk-news-text p,.kk-news-punch,.kk-news-src{font-family:inherit}'));
  assert.ok(css.includes('scroll-margin-top'));
  assert.match(css, /\.kk-news-text p\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  assert.match(css, /\.kk-news-punch\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  const first = newsEntries.find((e) => e.date === '2026-12-05');
  const h = News.html(first, { today: '2026-12-05' });
  assert.ok(h.includes('id="kk-news"'));
});


const History = require(path.join(dir, 'kk-history.js'));
const historyPath = path.join(dir, 'history.json');
const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
const historyEntries = Array.isArray(history) ? history : history.entries;
const ERAS = new Set(['삼국', '고려', '조선', '근현대']);

test('history.json: world 3, korea 3-5, eras, sources, 1-2 sentences, pre-1900', () => {
  assert.ok(Array.isArray(historyEntries) && historyEntries.length >= 1);
  const seen = new Set();
  for (const e of historyEntries) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!seen.has(e.date), `duplicate history date ${e.date}`);
    seen.add(e.date);
    assert.ok(Array.isArray(e.world) && e.world.length === 3, `${e.date} world must be 3`);
    assert.ok(Array.isArray(e.korea) && e.korea.length >= 3 && e.korea.length <= 5, `${e.date} korea 3-5`);
    for (const it of e.world) {
      assert.ok(Number.isInteger(it.year) && it.year >= 1, `${e.date} world year`);
      const n = String(it.text || '').trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;
      assert.ok(n >= 1 && n <= 2, `${e.date} world text has ${n} sentences`);
      assert.match(it.source_url, /^https:\/\//);
    }
    let pre = 0;
    for (const it of e.korea) {
      assert.ok(Number.isInteger(it.year) && it.year >= 1, `${e.date} korea year`);
      assert.ok(ERAS.has(it.era), `${e.date} bad era ${it.era}`);
      assert.equal(typeof it.approx, 'boolean');
      const n = String(it.text || '').trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;
      assert.ok(n >= 1 && n <= 2, `${e.date} korea ${it.year} text has ${n} sentences`);
      assert.match(it.source_url, /^https:\/\//);
      if (it.year < 1900) pre++;
    }
    assert.ok(pre >= 1, `${e.date} needs a pre-1900 korea item`);
  }
});

test('history pick: today, fallback to latest past, hide future, past day exact only', () => {
  const sample = [
    { date: '2026-12-03', korea: [], world: [] },
    { date: '2026-12-05', korea: [], world: [] },
    { date: '2026-12-07', korea: [], world: [] }
  ];
  const home = History.pick(sample, { today: '2026-12-05', view: 'home' });
  assert.equal(home && home.date, '2026-12-05');
  const fallback = History.pick(sample, { today: '2026-12-06', view: 'home' });
  assert.equal(fallback && fallback.date, '2026-12-05');
  const early = History.pick(sample, { today: '2026-12-04', view: 'home' });
  assert.equal(early && early.date, '2026-12-03');
  const none = History.pick(sample, { today: '2026-12-01', view: 'home' });
  assert.equal(none, null);
  const past = History.pick(sample, { today: '2026-12-06', view: 'day', cardDate: '2026-12-03' });
  assert.equal(past && past.date, '2026-12-03');
  const missingDay = History.pick(sample, { today: '2026-12-06', view: 'day', cardDate: '2026-12-04' });
  assert.equal(missingDay, null);
  const futureDay = History.pick(sample, { today: '2026-12-05', view: 'day', cardDate: '2026-12-07' });
  assert.equal(futureDay, null);
  assert.equal(History.pick({ entries: [] }, { today: '2026-12-05', view: 'home' }), null);
});

test('history html: korea first, era chip, 이즈음, year bold, sources; fallback label; no future leak', () => {
  const first = historyEntries.find((e) => e.date === '2026-12-05');
  assert.ok(first);
  const todayHtml = History.html(first, { today: '2026-12-05' });
  assert.ok(todayHtml.includes('오늘의 소사'));
  assert.ok(todayHtml.includes('id="kk-history"'));
  assert.ok(todayHtml.includes('우리 역사'));
  assert.ok(todayHtml.includes('세계'));
  assert.ok(todayHtml.indexOf('우리 역사') < todayHtml.indexOf('세계'), 'korea group first');
  assert.ok(todayHtml.includes('kk-history-era'));
  assert.ok(todayHtml.includes('이즈음'));
  assert.ok(todayHtml.includes('음력 10월'));
  assert.ok(todayHtml.includes('<strong>660년</strong>'));
  assert.ok(todayHtml.includes('출처'));
  assert.ok(todayHtml.includes(first.korea[0].source_url));
  const years = first.korea.map((it) => it.year);
  const positions = years.map((y) => todayHtml.indexOf('<strong>' + y + '년</strong>'));
  const sorted = positions.filter((i) => i >= 0);
  assert.equal(sorted.length, years.length);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] > sorted[i - 1], 'korea chronological');
  const fallHtml = History.html(first, { today: '2026-12-06' });
  assert.ok(fallHtml.includes('12월 5일의 소사'));
  assert.ok(!fallHtml.includes('오늘의 소사'));
  const r = KK.render(entries, { now: at('2026-12-05T03:00:00Z'), hash: '#kkokko' });
  assert.ok(!r.html.includes('kk-history'), 'history is attached after render, not inside kk.js html');
  const dec5 = History.pick(historyEntries, { today: '2026-12-05', view: 'home' });
  assert.equal(dec5 && dec5.date, '2026-12-05');
  const homeOn6 = History.pick(historyEntries, { today: '2026-12-06', view: 'home' });
  assert.equal(homeOn6 && homeOn6.date, '2026-12-06');
  const dayView = History.pick(historyEntries, { today: '2026-12-06', view: 'day', cardDate: '2026-12-05' });
  assert.equal(dayView && dayView.date, '2026-12-05');
  assert.ok(!History.html(dec5, { today: '2026-12-05' }).includes('기벌포'), '12-06 korea item must not leak on 12-05 html');
});

test('standalone page loads the history module', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(html.includes('kk-history.js'));
  const page = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(page.includes('history.json'));
  assert.ok(page.includes('KKokkoHistory.attach'));
});

test('header jump link and history typography follow the card', () => {
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kks-history-jump'));
  assert.ok(page.includes('오늘의 소사 →'));
  assert.match(page, /kks-history-jump[^>]*\bhidden\b/);
  const shell = fs.readFileSync(path.join(dir, 'kk-standalone.css'), 'utf8');
  assert.ok(shell.includes('.kks-history-jump'));
  assert.ok(shell.includes('.kks-jumps'));
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.ok(css.includes('font-family:inherit') && css.includes('.kk-history-title'));
  assert.ok(css.includes('scroll-margin-top'));
  assert.match(css, /\.kk-history-item p\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  const first = historyEntries.find((e) => e.date === '2026-12-05');
  const h = History.html(first, { today: '2026-12-05' });
  assert.ok(h.includes('id="kk-history"'));
});

test('add_history.mjs validates the committed file and rejects a bad entry', async () => {
  const { spawnSync } = require('node:child_process');
  const ok = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_history.mjs')], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.match(ok.stdout, /통과/);
  const tmp = path.join(__dirname, 'fixtures', 'history-bad.json');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify({
    date: '2026-12-08',
    korea: [{ year: 2000, era: '근현대', approx: false, text: '최근 일만 있어요.', source_url: 'https://example.com' }],
    world: [
      { year: 1, text: '하나.', source_url: 'https://example.com' },
      { year: 2, text: '둘.', source_url: 'https://example.com' },
      { year: 3, text: '셋.', source_url: 'https://example.com' }
    ]
  }));
  const bad = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_history.mjs'), tmp], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /3~5|1900/);
});

const MathMod = require(path.join(dir, 'kk-math.js'));
const mathPath = path.join(dir, 'math.json');
const math = JSON.parse(fs.readFileSync(mathPath, 'utf8'));
const mathEntries = Array.isArray(math) ? math : math.entries;

test('math.json: required fields, unique dates and titles, local webp diagram, 2-4 sentences', () => {
  assert.ok(Array.isArray(mathEntries) && mathEntries.length >= 1);
  const seen = new Set();
  const titles = new Set();
  for (const e of mathEntries) {
    for (const k of ['date', 'title', 'body', 'diagram', 'diagram_alt', 'source_name', 'source_url']) {
      assert.ok(String(e[k] || '').trim(), `${e.date} missing ${k}`);
    }
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!seen.has(e.date), `duplicate math date ${e.date}`);
    seen.add(e.date);
    const t = String(e.title).replace(/\s+/g, '');
    assert.ok(!titles.has(t), `duplicate math title ${e.title}`);
    titles.add(t);
    assert.ok(e.title.length <= 40);
    const n = String(e.body).trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;
    assert.ok(n >= 2 && n <= 4, `${e.date} math body has ${n} sentences`);
    assert.match(e.source_url, /^https:\/\//);
    assert.match(e.diagram, /^img\/math-\d{8}\.webp$/);
    assert.ok(fs.existsSync(path.join(dir, e.diagram)), `${e.diagram} exists`);
  }
});

test('math pick: today, fallback to latest past, hide future, past day exact only', () => {
  const sample = [
    { date: '2026-12-09' },
    { date: '2026-12-11' },
    { date: '2026-12-12' }
  ];
  assert.equal(MathMod.pick(sample, { today: '2026-12-09', view: 'home' }).date, '2026-12-09');
  assert.equal(MathMod.pick(sample, { today: '2026-12-10', view: 'home' }).date, '2026-12-09');
  assert.equal(MathMod.pick(sample, { today: '2026-12-08', view: 'home' }), null);
  assert.equal(MathMod.pick(sample, { today: '2026-12-12', view: 'day', cardDate: '2026-12-11' }).date, '2026-12-11');
  assert.equal(MathMod.pick(sample, { today: '2026-12-12', view: 'day', cardDate: '2026-12-10' }), null);
  assert.equal(MathMod.pick(sample, { today: '2026-12-10', view: 'day', cardDate: '2026-12-11' }), null);
});

test('math html: label, title, diagram, source; fallback label; escapes', () => {
  const first = mathEntries.find((e) => e.date === '2026-12-09');
  assert.ok(first);
  const h = MathMod.html(first, { today: '2026-12-09' });
  assert.ok(h.includes('오늘의 수학 상식'));
  assert.ok(h.includes('id="kk-math"'));
  assert.ok(h.includes('img/math-20261209.webp'));
  assert.ok(h.includes(first.title));
  assert.ok(h.includes(first.source_url));
  const f = MathMod.html(first, { today: '2026-12-10' });
  assert.ok(f.includes('12월 9일의 수학 상식'));
  assert.ok(!f.includes('오늘의 수학 상식'));
  const x = MathMod.html({ date: '2026-12-09', title: '<b>x</b>', body: 'a. b.', source_url: 'javascript:alert(1)' }, { today: '2026-12-09' });
  assert.ok(!x.includes('<b>x</b>'));
  assert.ok(!x.includes('javascript:'));
  const r = KK.render(entries, { now: at('2026-12-09T03:00:00Z'), hash: '#kkokko' });
  assert.ok(!r.html.includes('kk-math'), 'math is attached after render, not inside kk.js html');
});

test('standalone page loads the math module below 소사, with top jump link and matching typography', () => {
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kk-math.js'));
  assert.ok(page.indexOf('kk-history.js') < page.indexOf('kk-math.js'));
  assert.ok(page.includes('오늘의 수학 상식 →'));
  assert.match(page, /kks-math-jump[^>]*\bhidden\b/);
  assert.ok(page.indexOf('kks-history-jump') < page.indexOf('kks-math-jump'), 'math jump after 소사 jump');
  const boot = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(boot.includes('math.json'));
  assert.ok(boot.includes('KKokkoMath.attach'));
  assert.ok(boot.indexOf('KKokkoHistory.attach') < boot.indexOf('KKokkoMath.attach'));
  const shell = fs.readFileSync(path.join(dir, 'kk-standalone.css'), 'utf8');
  assert.match(shell, /\.kks-back,[^{]*\.kks-math-jump[^{]*\{[^}]*font-size:16px/);
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.match(css, /\.kk-math-text p\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  assert.match(css, /\.kk-math\{[^}]*scroll-margin-top/);
  const mod = fs.readFileSync(path.join(dir, 'kk-math.js'), 'utf8');
  assert.ok(mod.includes("el.querySelector('.kk-history')"), 'math is placed after 소사');
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  assert.ok(sw.includes('./kk-math.js') && sw.includes('./math.json'));
});

test('news, history, and math titles and bodies are not duplicated', () => {
  const news = JSON.parse(fs.readFileSync(path.join(dir, 'news.json'), 'utf8')).entries;
  const titles = news.map(e => e.title.replace(/\s+/g, ''));
  assert.equal(new Set(titles).size, titles.length);
  const bodies = news.map(e => e.body.replace(/\s+/g, ''));
  assert.equal(new Set(bodies).size, bodies.length);
  const urls = news.map(e => e.source_url);
  assert.equal(new Set(urls).size, urls.length);
  const history = JSON.parse(fs.readFileSync(path.join(dir, 'history.json'), 'utf8')).entries;
  const texts = [];
  for (const day of history) {
    for (const item of [...day.korea, ...day.world]) texts.push(item.text.replace(/\s+/g, ''));
  }
  assert.equal(new Set(texts).size, texts.length);
  const math = JSON.parse(fs.readFileSync(path.join(dir, 'math.json'), 'utf8')).entries;
  const mathTitles = math.map(e => e.title.replace(/\s+/g, ''));
  assert.equal(new Set(mathTitles).size, mathTitles.length);
});

test('math quiz markup stays compatible and can show a logic question', () => {
  const MathKK = require(path.join(dir, 'kk-math.js'));
  const math = JSON.parse(fs.readFileSync(path.join(dir, 'math.json'), 'utf8'));
  const item = math.entries.find(e => e.date === '2026-12-24');
  assert.ok(item && item.quiz);
  const html = MathKK.html(item, { today: '2026-12-24' });
  assert.ok(html.includes('kk-math-quiz'));
  assert.ok(html.includes(item.quiz.choices[0]));
  const plain = math.entries.find(e => e.date === '2026-12-16');
  const plainHtml = MathKK.html(plain, { today: '2026-12-16' });
  assert.ok(!plainHtml.includes('kk-math-quiz'));
});

test('add_math.mjs validates the committed file and rejects a bad entry', () => {
  const { spawnSync } = require('node:child_process');
  const ok = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_math.mjs')], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.match(ok.stdout, /통과/);
  const tmp = path.join(__dirname, 'fixtures', 'math-bad.json');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify({
    date: '2026-12-10',
    title: '한 문장뿐인 수학',
    body: '한 문장만 있어요.',
    diagram: 'img/math-20261210.webp',
    diagram_alt: '그림',
    source_name: '예시',
    source_url: 'https://example.com'
  }));
  const bad = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_math.mjs'), tmp], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /2~4|그림 파일/);
});

const MathQuiz = require(path.join(dir, 'kk-math-quiz.js'));
const HistoryQuiz = require(path.join(dir, 'kk-history-quiz.js'));
const mathQuiz = JSON.parse(fs.readFileSync(path.join(dir, 'math_quiz.json'), 'utf8'));
const historyQuiz = JSON.parse(fs.readFileSync(path.join(dir, 'history_quiz.json'), 'utf8'));
const mathQuizEntries = mathQuiz.entries;
const historyQuizEntries = historyQuiz.entries;
const MATH_QUIZ_KINDS = new Set(['balance', 'jug', 'calendar', 'tournament', 'logic', 'sequence', 'probability', 'geometry', 'path']);

function yearKey(e) {
  const years = e.kind === 'years'
    ? (e.pairs || []).map((p) => p.year)
    : (e.events || []).map((p) => p.year);
  return years.slice().sort((a, b) => a - b).join('-');
}

test('math_quiz.json: 15 days from 2026-12-23, schema, answer index, unique prompts and kinds', () => {
  assert.equal(mathQuizEntries.length, 15);
  assert.equal(mathQuizEntries[0].date, '2026-12-23');
  assert.equal(mathQuizEntries[14].date, '2027-01-06');
  const dates = new Set();
  const titles = new Set();
  const prompts = new Set();
  const kinds = [];
  for (const e of mathQuizEntries) {
    for (const k of ['date', 'title', 'kind', 'prompt', 'choices', 'answer', 'hints', 'explain']) {
      assert.ok(k in e, `${e.date} missing ${k}`);
    }
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!dates.has(e.date), `duplicate math quiz date ${e.date}`);
    dates.add(e.date);
    const t = e.title.replace(/\s+/g, '');
    assert.ok(!titles.has(t), `duplicate math quiz title ${e.title}`);
    titles.add(t);
    const p = e.prompt.replace(/\s+/g, '');
    assert.ok(!prompts.has(p), `duplicate math quiz prompt ${e.date}`);
    prompts.add(p);
    assert.ok(MATH_QUIZ_KINDS.has(e.kind), `${e.date} bad kind ${e.kind}`);
    kinds.push(e.kind);
    assert.equal(e.choices.length, 4, `${e.date} needs 4 choices`);
    assert.ok(Number.isInteger(e.answer) && e.answer >= 0 && e.answer <= 3, `${e.date} answer index`);
    assert.ok(e.choices[e.answer], `${e.date} answer points at a choice`);
    assert.equal(e.hints.length, 2);
    assert.ok(e.hints.every((h) => String(h).trim()));
    assert.ok(String(e.explain).trim());
    assert.ok(e.title.length <= 40);
  }
  assert.equal(new Set(kinds.slice(0, 9)).size, 9, 'math quiz kinds should not repeat in the first 9 days');
  for (let i = 1; i < kinds.length; i++) {
    assert.notEqual(kinds[i], kinds[i - 1], 'math quiz kinds should differ on consecutive days');
  }
  for (let i = 1; i < mathQuizEntries.length; i++) {
    assert.equal(mathQuizEntries[i].date, addDay(mathQuizEntries[i - 1].date));
  }
});

test('history_quiz.json: 15 days, alternating kinds, answer index, unique year pairs, https sources', () => {
  assert.equal(historyQuizEntries.length, 15);
  assert.equal(historyQuizEntries[0].date, '2026-12-23');
  assert.equal(historyQuizEntries[14].date, '2027-01-06');
  const dates = new Set();
  const titles = new Set();
  const keys = new Set();
  for (let i = 0; i < historyQuizEntries.length; i++) {
    const e = historyQuizEntries[i];
    for (const k of ['date', 'kind', 'title', 'prompt', 'choices', 'answer', 'hints', 'explain', 'sources']) {
      assert.ok(k in e, `${e.date} missing ${k}`);
    }
    assert.ok(!dates.has(e.date), `duplicate history quiz date ${e.date}`);
    dates.add(e.date);
    const t = e.title.replace(/\s+/g, '');
    assert.ok(!titles.has(t), `duplicate history quiz title ${e.title}`);
    titles.add(t);
    assert.ok(e.kind === 'years' || e.kind === 'order', `${e.date} bad kind`);
    if (i) assert.notEqual(e.kind, historyQuizEntries[i - 1].kind, `${e.date} should alternate kind`);
    assert.equal(e.choices.length, 4);
    assert.ok(Number.isInteger(e.answer) && e.answer >= 0 && e.answer <= 3, `${e.date} answer index`);
    assert.equal(e.hints.length, 2);
    const key = yearKey(e);
    assert.ok(key, `${e.date} year key`);
    assert.ok(!keys.has(key), `duplicate year pair ${key}`);
    keys.add(key);
    assert.ok(Array.isArray(e.sources) && e.sources.length >= 1);
    for (const s of e.sources) assert.match(s.url, /^https:\/\//);
    if (e.kind === 'years') {
      assert.ok(Array.isArray(e.pairs) && e.pairs.length >= 3);
      for (const p of e.pairs) {
        assert.ok(Number.isInteger(p.year) && p.event);
        assert.ok(e.explain.includes(String(p.year)), `${e.date} explain should mention ${p.year}`);
      }
    } else {
      assert.ok(Array.isArray(e.events) && e.events.length >= 3 && e.events.length <= 4);
      const years = e.events.map((ev) => ev.year);
      for (let j = 1; j < years.length; j++) assert.ok(years[j] >= years[j - 1], `${e.date} events chronological`);
      for (const ev of e.events) {
        assert.ok(ev.label && ev.text && Number.isInteger(ev.year));
        assert.ok(e.explain.includes(String(ev.year)), `${e.date} explain should mention ${ev.year}`);
      }
    }
    if (i) assert.equal(e.date, addDay(historyQuizEntries[i - 1].date));
  }
});

test('math and history quiz pick: hide future dates, fallback, past day exact only', () => {
  const sample = [{ date: '2026-12-23' }, { date: '2026-12-25' }, { date: '2026-12-31' }];
  for (const Mod of [MathQuiz, HistoryQuiz]) {
    assert.equal(Mod.pick(sample, { today: '2026-12-23', view: 'home' }).date, '2026-12-23');
    assert.equal(Mod.pick(sample, { today: '2026-12-24', view: 'home' }).date, '2026-12-23');
    assert.equal(Mod.pick(sample, { today: '2026-12-22', view: 'home' }), null);
    assert.equal(Mod.pick(sample, { today: '2026-12-25', view: 'day', cardDate: '2026-12-23' }).date, '2026-12-23');
    assert.equal(Mod.pick(sample, { today: '2026-12-25', view: 'day', cardDate: '2026-12-24' }), null);
    assert.equal(Mod.pick(sample, { today: '2026-12-23', view: 'day', cardDate: '2026-12-25' }), null);
    const live = Mod.pick(Mod === MathQuiz ? mathQuizEntries : historyQuizEntries, { today: '2026-12-23', view: 'home' });
    assert.equal(live.date, '2026-12-23');
    const htmlToday = Mod.html(live, { today: '2026-12-23' });
    const future = (Mod === MathQuiz ? mathQuizEntries : historyQuizEntries).find((e) => e.date === '2026-12-24');
    assert.ok(future);
    assert.ok(!htmlToday.includes(future.title), 'future quiz title leaked');
    assert.ok(!htmlToday.includes(future.prompt.slice(0, 18)), 'future quiz prompt leaked');
  }
});

test('math quiz html: hints, choices, 20px body, jump link, attach after math knowledge', () => {
  const item = mathQuizEntries[0];
  const h = MathQuiz.html(item, { today: '2026-12-23' });
  assert.ok(h.includes('오늘의 수학 퀴즈'));
  assert.ok(h.includes('id="kk-math-quiz"'));
  assert.ok(h.includes('힌트 1'));
  assert.ok(h.includes('data-kk-mq-hint="2"'));
  assert.ok(h.includes(item.choices[0]));
  assert.ok(h.includes(item.hints[0]));
  const later = MathQuiz.html(item, { today: '2026-12-24' });
  assert.ok(later.includes('12월 23일의 수학 퀴즈'));
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kk-math-quiz.js'));
  assert.ok(page.includes('수학 퀴즈 →'));
  assert.match(page, /kks-math-quiz-jump[^>]*\bhidden\b/);
  assert.ok(page.indexOf('kks-math-jump') < page.indexOf('kks-math-quiz-jump'));
  const boot = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(boot.includes('math_quiz.json'));
  assert.ok(boot.includes('KKokkoMathQuiz.attach'));
  assert.ok(boot.indexOf('KKokkoMath.attach') < boot.indexOf('KKokkoMathQuiz.attach'));
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.match(css, /\.kk-mq-prompt,[^{]*\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  const shell = fs.readFileSync(path.join(dir, 'kk-standalone.css'), 'utf8');
  assert.ok(shell.includes('.kks-math-quiz-jump'));
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  assert.ok(sw.includes('./kk-math-quiz.js') && sw.includes('./math_quiz.json'));
});

test('history quiz html: type labels, hidden future years on order cards, jump link', () => {
  const years = historyQuizEntries.find((e) => e.kind === 'years');
  const order = historyQuizEntries.find((e) => e.kind === 'order');
  const yh = HistoryQuiz.html(years, { today: years.date });
  assert.ok(yh.includes('오늘의 역사 퀴즈'));
  assert.ok(yh.includes('비슷한 연도 짝짓기'));
  assert.ok(yh.includes(String(years.pairs[0].year) + '년'));
  assert.ok(yh.includes('무슨 일이었을까요?'));
  assert.ok(yh.includes('kk-hq-explain" hidden'), 'explanation stays hidden until an answer');
  const oh = HistoryQuiz.html(order, { today: order.date });
  assert.ok(oh.includes('역사 순서 묶기'));
  assert.ok(oh.includes('가'));
  assert.ok(oh.includes('kk-hq-events'));
  const orderList = (oh.match(/<ol class="kk-hq-events">[\s\S]*?<\/ol>/) || [''])[0];
  assert.ok(orderList.includes(order.events[0].text));
  assert.ok(!orderList.includes(String(order.events[0].year)), 'order list should hide years');
  assert.ok(oh.includes('kk-hq-explain" hidden'));
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kk-history-quiz.js'));
  assert.ok(page.includes('역사 퀴즈 →'));
  assert.match(page, /kks-history-quiz-jump[^>]*\bhidden\b/);
  assert.ok(page.indexOf('kks-math-quiz-jump') < page.indexOf('kks-history-quiz-jump'));
  const boot = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(boot.includes('history_quiz.json'));
  assert.ok(boot.includes('KKokkoHistoryQuiz.attach'));
  assert.ok(boot.indexOf('KKokkoMathQuiz.attach') < boot.indexOf('KKokkoHistoryQuiz.attach'));
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.match(css, /\.kk-hq-prompt,[^{]*\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  assert.ok(sw.includes('./kk-history-quiz.js') && sw.includes('./history_quiz.json'));
});

test('add_math_quiz.mjs and add_history_quiz.mjs validate committed files and reject bad entries', () => {
  const { spawnSync } = require('node:child_process');
  const okM = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_math_quiz.mjs')], { encoding: 'utf8' });
  assert.equal(okM.status, 0, okM.stderr || okM.stdout);
  assert.match(okM.stdout, /통과/);
  const okH = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_history_quiz.mjs')], { encoding: 'utf8' });
  assert.equal(okH.status, 0, okH.stderr || okH.stdout);
  assert.match(okH.stdout, /통과/);
  const tmpM = path.join(__dirname, 'fixtures', 'math-quiz-bad.json');
  fs.mkdirSync(path.dirname(tmpM), { recursive: true });
  fs.writeFileSync(tmpM, JSON.stringify({
    date: '2026-12-23',
    title: '보기 부족한 퀴즈',
    kind: 'logic',
    prompt: '보기가 두 개뿐인 문제예요?',
    choices: ['하나', '둘'],
    answer: 0,
    hints: ['힌트1', '힌트2'],
    explain: '설명.'
  }));
  const badM = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_math_quiz.mjs'), tmpM], { encoding: 'utf8' });
  fs.unlinkSync(tmpM);
  assert.notEqual(badM.status, 0);
  assert.match(badM.stderr, /보기 4개/);
  const tmpH = path.join(__dirname, 'fixtures', 'history-quiz-bad.json');
  fs.writeFileSync(tmpH, JSON.stringify({
    date: '2026-12-23',
    kind: 'years',
    title: '정답 번호가 틀린 퀴즈',
    prompt: '연도를 짝지어 보세요.',
    pairs: [{ year: 1, event: '가' }, { year: 2, event: '나' }, { year: 3, event: '다' }],
    choices: ['1', '2', '3', '4'],
    answer: 9,
    hints: ['힌트1', '힌트2'],
    explain: '설명.',
    sources: [{ title: '예시', url: 'https://example.com' }]
  }));
  const badH = spawnSync(process.execPath, [path.join(dir, 'tools', 'add_history_quiz.mjs'), tmpH], { encoding: 'utf8' });
  fs.unlinkSync(tmpH);
  assert.notEqual(badH.status, 0);
  assert.match(badH.stderr, /answer/);
});

const Crossword = require(path.join(dir, 'kk-crossword.js'));
const crossword = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'crossword.json'), 'utf8'));

test('crossword.json: two 7x7 boards, week 2026-12-19..25, validator passes', () => {
  const { spawnSync } = require('node:child_process');
  const ok = spawnSync(process.execPath, [path.join(dir, 'tools', 'validate_crossword.mjs')], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.equal(crossword.week_start, '2026-12-19');
  assert.equal(crossword.week_end, '2026-12-25');
  assert.equal(crossword.boards.length, 2);
  const blob = JSON.stringify(crossword);
  assert.ok(!/2026-12-2[6-9]|2026-12-3[01]|12\/2[6-9]|12\/3[01]/.test(blob), 'crossword must not cite dates after 12/25');
  for (const board of crossword.boards) {
    assert.equal(board.size, 7);
    assert.ok(board.words.length >= 6 && board.words.length <= 8);
    for (const word of board.words) {
      assert.match(word.clue, /12\/(19|2[0-5])/);
      assert.ok(!word.clue.includes(word.answer));
    }
  }
});

test('crossword pick hides future week and past-day views; html has tabs', () => {
  assert.equal(Crossword.pick(crossword, { today: '2026-12-24', view: 'home' }), null);
  assert.ok(Crossword.pick(crossword, { today: '2026-12-25', view: 'home' }));
  assert.equal(Crossword.pick(crossword, { today: '2026-12-25', view: 'day' }), null);
  const h = Crossword.html(crossword, { today: '2026-12-25' });
  assert.ok(h.includes('주간 종합 낱말퀴즈'));
  assert.ok(h.includes('1판') && h.includes('2판'));
  assert.ok(h.includes('초성 힌트') && h.includes('한 글자 힌트'));
  assert.equal(Crossword.choseong('한'), 'ㅎ');
});

test('standalone page places crossword jump with quiz links and loads crossword data', () => {
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(page.includes('kk-crossword.js'));
  assert.ok(page.includes('주간 종합 낱말퀴즈 →'));
  assert.match(page, /kks-crossword-jump[^>]*\bhidden\b/);
  assert.ok(page.indexOf('kks-jumps-read') < page.indexOf('kks-jumps-quiz'));
  assert.ok(page.indexOf('오늘의 수학 상식 →') < page.indexOf('수학 퀴즈 →'));
  assert.ok(page.indexOf('역사 퀴즈 →') < page.indexOf('주간 종합 낱말퀴즈 →'));
  const boot = fs.readFileSync(path.join(dir, 'kk-page.js'), 'utf8');
  assert.ok(boot.includes('data/crossword.json'));
  assert.ok(boot.includes('KKokkoCrossword.attach'));
  assert.ok(boot.indexOf('KKokkoHistoryQuiz.attach') < boot.indexOf('KKokkoCrossword.attach'));
  const css = fs.readFileSync(path.join(dir, 'kk.css'), 'utf8');
  assert.match(css, /\.kk-cw-intro\{[^}]*font-size:calc\(20px\*var\(--fz,1\)\)/);
  const shell = fs.readFileSync(path.join(dir, 'kk-standalone.css'), 'utf8');
  assert.ok(shell.includes('kks-jumps-read') && shell.includes('kks-jumps-quiz'));
  assert.ok(shell.includes('max-width:560px'));
});
