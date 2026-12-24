const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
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

test('band copy button keeps the existing maxim type and clipboard fallback', () => {
  assert.match(html, /id="bandCopyBtn"/);
  assert.match(html, />밴드용 복사</);
  assert.match(html, /navigator\.clipboard\.writeText/);
  assert.match(html, /document\.execCommand\('copy'\)/);
  assert.match(html, /밴드용 글이 복사됐습니다/);
  assert.match(html, /https:\/\/hanmadi-daily\.github\.io\//);
  assert.match(html, /font-family:"Malgun Gothic","맑은 고딕"/);
  assert.match(html, /\.orig\{font-size:calc\(25px\*var\(--fz\)\)/);
  assert.match(html, /\.eum\{font-size:calc\(18px\*var\(--fz\)\)/);
  assert.match(html, /\.pul\{font-size:calc\(19px\*var\(--fz\)\)/);
});

test('band copy uses the visible day, falls back, and leaves other controls working', { timeout: 120000 }, async (t) => {
  if (!CHROME) assert.fail('Chrome is required for the band copy test');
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

  const page = await browser.newPage();
  const origin = `http://127.0.0.1:${port}`;
  await page.browser().defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#bandCopyBtn');
  await page.waitForSelector('#cards .card');

  const type = await page.evaluate(() => {
    const orig = document.querySelector('#cards .orig');
    const eum = document.querySelector('#cards .eum');
    const pul = document.querySelector('#cards .pul');
    return {
      orig: getComputedStyle(orig).fontSize,
      eum: getComputedStyle(eum).fontSize,
      pul: getComputedStyle(pul).fontSize,
      family: getComputedStyle(document.body).fontFamily
    };
  });
  assert.equal(type.orig, '25px');
  assert.equal(type.eum, '18px');
  assert.equal(type.pul, '19px');
  assert.match(type.family, /Malgun Gothic|맑은 고딕/);

  const desktopBtn = await page.$eval('#bandCopyBtn', el => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent, w: r.width, h: r.height, top: r.top };
  });
  assert.equal(desktopBtn.text, '밴드용 복사');
  assert.ok(desktopBtn.w >= 44 && desktopBtn.h >= 44);

  const expected = await page.evaluate(() => buildBandCopyText());
  const themeTitle = await page.$eval('#themeTodayBtn', el => {
    const m = String(el.textContent || '').match(/오늘의 주제\s*·\s*(.+?)\s*▶/);
    return m ? m[1].trim() : '';
  });
  assert.match(expected, /^오늘의 한마디\n2026년 12월 24일/);
  assert.ok(themeTitle);
  assert.match(expected, new RegExp('주제: ' + themeTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(expected, /\[명심보감 明心寶鑑\]/);
  assert.match(expected, /\[채근담/);
  assert.match(expected, /\[증광현문/);
  assert.match(expected, /\n음\n/);
  assert.match(expected, /\n풀이\n/);
  assert.match(expected, /https:\/\/hanmadi-daily\.github\.io\/\n$/);
  const firstOrig = await page.$eval('#cards .mx .orig', el => el.textContent.trim());
  assert.ok(expected.includes(firstOrig));

  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast') && !document.getElementById('bandToast').classList.contains('hidden'));
  assert.equal(await page.$eval('#bandToast', el => el.textContent), '밴드용 글이 복사됐습니다');
  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '복사됨');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(clip, expected);

  await page.click('#next');
  await page.waitForFunction(() => location.hash === '#2026-12-25');
  const nextText = await page.evaluate(() => buildBandCopyText());
  assert.match(nextText, /2026년 12월 25일/);
  assert.notEqual(nextText, expected);
  const nextOrig = await page.$eval('#cards .mx .orig', el => el.textContent.trim());
  assert.ok(nextText.includes(nextOrig));
  assert.equal(nextText.includes(firstOrig), false);

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandCopyBtn').textContent === '복사됨');
  assert.equal(await page.$eval('#bandToast', el => el.textContent), '밴드용 글이 복사됐습니다');

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
    document.execCommand = () => false;
  });
  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast').textContent === '복사하지 못했습니다. 다시 눌러 주세요');
  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '복사 실패');

  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  await page.click('#bigger');
  const bigger = await page.$eval('#cards .orig', el => getComputedStyle(el).fontSize);
  assert.notEqual(bigger, '25px');
  await page.click('#themeTodayBtn');
  await page.waitForSelector('#themeBox .theme-item');
  const themeText = await page.evaluate(() => buildBandCopyText());
  assert.match(themeText, new RegExp('주제: ' + themeTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const themeOrig = await page.$eval('#themeBox .theme-item .orig, #themeBox .theme-item .en', el => el.textContent.trim());
  assert.ok(themeText.includes(themeOrig));
  await page.click('#backToHanmadi');
  await page.waitForSelector('#cards .card');
  await page.click('#gosaTodayBtn');
  await page.waitForSelector('#gosaBox .card.gosa');
  const gosaText = await page.evaluate(() => buildBandCopyText());
  assert.match(gosaText, /오늘의 고사성어/);
  assert.match(gosaText, /\n음\n/);
  assert.equal(gosaText.includes('사자성어 맞추기'), false);
  await page.click('#backToHanmadi');
  await page.goto(origin + '/index.html#themes', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#themeBox .theme-index');
  assert.equal(await page.$eval('#bandCopyRow', el => el.classList.contains('hidden')), true);

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  const mobile = await page.evaluate(() => {
    const btn = document.getElementById('bandCopyBtn').getBoundingClientRect();
    const header = document.querySelector('header').getBoundingClientRect();
    const cards = document.getElementById('cards').getBoundingClientRect();
    return {
      btnTop: btn.top,
      btnBottom: btn.bottom,
      btnLeft: btn.left,
      btnRight: btn.right,
      headerBottom: header.bottom,
      cardsTop: cards.top,
      width: window.innerWidth
    };
  });
  assert.ok(mobile.btnTop >= mobile.headerBottom - 1);
  assert.ok(mobile.btnLeft >= 0 && mobile.btnRight <= mobile.width);
  assert.ok(mobile.cardsTop >= mobile.btnBottom - 1);
});
