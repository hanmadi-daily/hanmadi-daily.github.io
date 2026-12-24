const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const bandJs = fs.readFileSync(path.join(root, 'band-card.js'), 'utf8');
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

function pngSize(buf) {
  assert.equal(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function pngFromPage(page) {
  const bytes = await page.evaluate(async () => {
    const blob = await HanmadiBandCard.renderPng();
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  return Buffer.from(bytes);
}

test('band card copy keeps the existing maxim type and draws a PNG card', () => {
  assert.match(html, /id="bandCopyBtn"/);
  assert.match(html, /id="bandSaveBtn"/);
  assert.match(html, />밴드용 카드 복사</);
  assert.match(html, />이미지 저장</);
  assert.equal(html.includes('id="bandCopyRow"'), false);
  assert.match(html, /id="themeIdxBtn">주제 목차<\/button>\s*<button type="button" id="bandCopyBtn">밴드용 카드 복사<\/button>\s*<button type="button" id="bandSaveBtn">이미지 저장<\/button>/);
  assert.match(html, /src="band-card.js"/);
  assert.match(bandJs, /canvas\.toBlob|toDataURL\('image\/png'\)/);
  assert.match(bandJs, /image\/png/);
  assert.match(bandJs, /ClipboardItem/);
  assert.match(bandJs, /navigator\.clipboard\.write/);
  assert.match(bandJs, /navigator\.share/);
  assert.match(bandJs, /navigator\.canShare|nav\.canShare/);
  assert.match(bandJs, /AbortError/);
  assert.match(bandJs, /밴드로 공유/);
  assert.match(bandJs, /이미지가 저장됐습니다 \(밴드에서 사진 첨부\)/);
  assert.match(bandJs, /밴드용 카드 이미지가 복사됐습니다 \(Ctrl\+V로 붙여넣기\)/);
  assert.match(bandJs, /밴드용 카드 이미지가 저장됐습니다/);
  assert.match(bandJs, /오늘의한마디_/);
  assert.match(bandJs, /SCALE = 2/);
  assert.equal(html.includes('navigator.clipboard.writeText'), false);
  assert.equal(html.includes('밴드용 글이 복사됐습니다'), false);
  assert.match(html, /font-family:"Malgun Gothic","맑은 고딕"/);
  assert.match(html, /\.orig\{font-size:calc\(25px\*var\(--fz\)\)/);
  assert.match(html, /\.eum\{font-size:calc\(18px\*var\(--fz\)\)/);
  assert.match(html, /\.pul\{font-size:calc\(19px\*var\(--fz\)\)/);
});

test('band card copy uses the visible day, falls back to save, and leaves other controls working', { timeout: 120000 }, async (t) => {
  if (!CHROME) assert.fail('Chrome is required for the band copy test');
  const puppeteer = require('puppeteer-core');
  const { server, port } = await startServer();
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hanmadi-band-'));
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  t.after(async () => {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(downloadDir, { recursive: true, force: true });
  });

  const page = await browser.newPage();
  const origin = `http://127.0.0.1:${port}`;
  await page.browser().defaultBrowserContext().overridePermissions(origin, [
    'clipboard-read',
    'clipboard-write',
    'clipboard-sanitized-write'
  ]);
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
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

  const desktopBtn = await page.evaluate(() => {
    const copy = document.getElementById('bandCopyBtn');
    const save = document.getElementById('bandSaveBtn');
    const tools = document.querySelector('.tools');
    const cards = document.getElementById('cards');
    const memo = document.getElementById('memoBtn');
    const r = copy.getBoundingClientRect();
    const style = getComputedStyle(copy);
    const toolStyle = getComputedStyle(document.getElementById('bigger'));
    return {
      text: copy.textContent,
      save: save.textContent,
      w: r.width,
      h: r.height,
      inTools: tools.contains(copy) && tools.contains(save),
      afterMemo: !!(memo.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING),
      belowCards: r.top >= cards.getBoundingClientRect().bottom - 1,
      topRow: !!document.getElementById('bandCopyRow'),
      fontSize: style.fontSize,
      toolFont: toolStyle.fontSize,
      radius: style.borderRadius,
      bg: style.backgroundColor
    };
  });
  assert.equal(desktopBtn.text, '밴드용 카드 복사');
  assert.equal(desktopBtn.save, '이미지 저장');
  assert.ok(desktopBtn.w >= 44 && desktopBtn.h >= 44);
  assert.equal(desktopBtn.inTools, true);
  assert.equal(desktopBtn.afterMemo, true);
  assert.equal(desktopBtn.belowCards, true);
  assert.equal(desktopBtn.topRow, false);
  assert.equal(desktopBtn.fontSize, desktopBtn.toolFont);
  assert.equal(desktopBtn.radius, '12px');

  const scene = await page.evaluate(() => HanmadiBandCard.collectScene());
  assert.equal(scene.date.startsWith('2026년 12월 24일'), true);
  assert.ok(scene.theme);
  assert.equal(scene.cards.length, 4);
  assert.deepEqual(scene.cards.map(c => c.book), ['명심보감', '채근담', '증광현문', scene.cards[3].book]);
  assert.equal(scene.footer, 'hanmadi-daily.github.io');
  const firstOrig = await page.$eval('#cards .mx .orig', el => el.textContent.trim());
  assert.equal(scene.cards[0].items[0].orig, firstOrig);

  const mainPng = await pngFromPage(page);
  const mainSize = pngSize(mainPng);
  assert.equal(mainSize.width, 1440);
  assert.ok(mainSize.height > 1600);
  assert.ok(mainPng.length > 20000);
  assert.equal(await page.evaluate(() => HanmadiBandCard.filename()), '오늘의한마디_2026-12-24.png');

  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast') && !document.getElementById('bandToast').classList.contains('hidden'));
  const toast = await page.$eval('#bandToast', el => el.textContent);
  assert.ok(
    toast === '밴드용 카드 이미지가 복사됐습니다 (Ctrl+V로 붙여넣기)' ||
    toast === '밴드용 카드 이미지가 저장됐습니다'
  );

  await page.click('#next');
  await page.waitForFunction(() => location.hash === '#2026-12-25');
  const nextScene = await page.evaluate(() => HanmadiBandCard.collectScene());
  assert.match(nextScene.date, /2026년 12월 25일/);
  assert.notEqual(nextScene.cards[0].items[0].orig, firstOrig);
  assert.equal(await page.evaluate(() => HanmadiBandCard.filename()), '오늘의한마디_2026-12-25.png');

  await page.evaluate(() => {
    navigator.clipboard.write = () => Promise.reject(new Error('denied'));
  });
  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast').textContent === '밴드용 카드 이미지가 저장됐습니다');
  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '저장됨');
  assert.equal(await page.$eval('#bandSaveBtn', el => el.textContent), '이미지 저장');

  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  await page.click('#bigger');
  const bigger = await page.$eval('#cards .orig', el => getComputedStyle(el).fontSize);
  assert.notEqual(bigger, '25px');
  await page.click('#themeTodayBtn');
  await page.waitForSelector('#themeBox .theme-item');
  const themePlace = await page.evaluate(() => {
    const idx = document.getElementById('themeIdxBtn');
    const copy = document.getElementById('bandCopyBtn');
    return {
      idxHidden: idx.classList.contains('hidden'),
      copyHidden: copy.classList.contains('hidden'),
      afterIdx: !!(idx.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING),
      sameRow: Math.abs(idx.getBoundingClientRect().top - copy.getBoundingClientRect().top) < 8,
      copyLeft: copy.getBoundingClientRect().left,
      idxRight: idx.getBoundingClientRect().right
    };
  });
  assert.equal(themePlace.idxHidden, false);
  assert.equal(themePlace.copyHidden, false);
  assert.equal(themePlace.afterIdx, true);
  assert.equal(themePlace.sameRow, true);
  assert.ok(themePlace.copyLeft >= themePlace.idxRight - 1);
  const themeScene = await page.evaluate(() => HanmadiBandCard.collectScene());
  assert.equal(themeScene.theme, scene.theme);
  assert.ok(themeScene.cards.length >= 2);
  const themeOrig = await page.$eval('#themeBox .theme-item .orig, #themeBox .theme-item .en', el => el.textContent.trim());
  assert.ok(themeScene.cards.some(card => card.items.some(item => item.orig === themeOrig || item.en === themeOrig)));
  const themePng = pngSize(await pngFromPage(page));
  assert.equal(themePng.width, 1440);
  assert.ok(themePng.height > 1200);

  await page.click('#backToHanmadi');
  await page.waitForSelector('#cards .card');
  await page.click('#gosaTodayBtn');
  await page.waitForSelector('#gosaBox .card.gosa');
  await page.waitForFunction(() => {
    const img = document.querySelector('#gosaBox .gosa-fig img');
    return !img || (img.complete && img.naturalWidth);
  });
  const gosaScene = await page.evaluate(() => HanmadiBandCard.collectScene());
  assert.equal(gosaScene.cards.length, 1);
  assert.equal(gosaScene.cards[0].book, '오늘의 고사성어');
  assert.ok(gosaScene.cards[0].items[0].orig);
  assert.equal(gosaScene.cards.some(card => /사자성어 맞추기/.test(card.book)), false);
  const gosaPng = pngSize(await pngFromPage(page));
  assert.equal(gosaPng.width, 1440);
  assert.ok(gosaPng.height > 800);

  await page.click('#backToHanmadi');
  await page.goto(origin + '/index.html#themes', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#themeBox .theme-index');
  assert.equal(await page.$eval('#bandCopyBtn', el => el.classList.contains('hidden')), true);
  assert.equal(await page.$eval('#bandSaveBtn', el => el.classList.contains('hidden')), true);

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  const mobile = await page.evaluate(() => {
    const copy = document.getElementById('bandCopyBtn').getBoundingClientRect();
    const save = document.getElementById('bandSaveBtn').getBoundingClientRect();
    const cards = document.getElementById('cards').getBoundingClientRect();
    const tools = document.querySelector('.tools').getBoundingClientRect();
    return {
      copyTop: copy.top,
      copyLeft: copy.left,
      saveRight: save.right,
      cardsBottom: cards.bottom,
      toolsTop: tools.top,
      width: window.innerWidth,
      topRow: !!document.getElementById('bandCopyRow')
    };
  });
  assert.equal(mobile.topRow, false);
  assert.ok(mobile.copyLeft >= 0 && mobile.saveRight <= mobile.width);
  assert.ok(mobile.copyTop >= mobile.cardsBottom - 1);
  assert.ok(mobile.toolsTop >= mobile.cardsBottom - 1);

  await page.goto(origin + '/index.html#gosa-day/2026-12-24', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#gosaBox .card.gosa');
  const gosaPlace = await page.evaluate(() => {
    const copy = document.getElementById('bandCopyBtn');
    const tools = document.querySelector('.tools');
    const gosa = document.getElementById('gosaBox');
    return {
      hidden: copy.classList.contains('hidden'),
      inTools: tools.contains(copy),
      below: copy.getBoundingClientRect().top >= gosa.getBoundingClientRect().bottom - 1,
      topRow: !!document.getElementById('bandCopyRow')
    };
  });
  assert.equal(gosaPlace.hidden, false);
  assert.equal(gosaPlace.inTools, true);
  assert.equal(gosaPlace.below, true);
  assert.equal(gosaPlace.topRow, false);
});

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Whale/3.24.0.0 Mobile Safari/537.36';

async function withMobilePage(t, setupShare) {
  if (!CHROME) assert.fail('Chrome is required for the band copy test');
  const puppeteer = require('puppeteer-core');
  const { server, port } = await startServer();
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hanmadi-band-m-'));
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  t.after(async () => {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(downloadDir, { recursive: true, force: true });
  });
  const page = await browser.newPage();
  const origin = `http://127.0.0.1:${port}`;
  await page.setUserAgent(MOBILE_UA);
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  await page.evaluateOnNewDocument(setupShare);
  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#bandCopyBtn');
  await page.waitForSelector('#cards .card');
  return { page, downloadDir };
}

test('mobile band button shares a PNG through navigator.share', { timeout: 120000 }, async (t) => {
  const { page } = await withMobilePage(t, () => {
    window.__shareCalls = [];
    navigator.canShare = (data) => !!(data && data.files && data.files.length && data.files[0] && data.files[0].type === 'image/png');
    navigator.share = (data) => {
      window.__shareCalls.push({
        title: data && data.title,
        keys: data ? Object.keys(data).sort() : [],
        fileCount: data && data.files ? data.files.length : 0,
        fileType: data && data.files && data.files[0] ? data.files[0].type : '',
        fileName: data && data.files && data.files[0] ? data.files[0].name : '',
        fileSize: data && data.files && data.files[0] ? data.files[0].size : 0
      });
      return Promise.resolve();
    };
  });

  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '밴드로 공유');
  assert.equal(await page.$eval('#bandSaveBtn', el => el.textContent), '이미지 저장');
  await page.waitForFunction(() => typeof HanmadiBandCard.renderPng === 'function');
  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => window.__shareCalls && window.__shareCalls.length === 1);
  const call = await page.evaluate(() => window.__shareCalls[0]);
  assert.equal(call.title, '오늘의 한마디');
  assert.deepEqual(call.keys, ['files', 'title']);
  assert.equal(call.fileCount, 1);
  assert.equal(call.fileType, 'image/png');
  assert.equal(call.fileName, '오늘의한마디_2026-12-24.png');
  assert.ok(call.fileSize > 20000);
  await page.waitForFunction(() => document.getElementById('bandCopyBtn').textContent === '공유됨');
  const toastHidden = await page.evaluate(() => {
    const el = document.getElementById('bandToast');
    return !el || el.classList.contains('hidden') || !el.textContent;
  });
  assert.equal(toastHidden, true);
});

test('mobile share cancel stays quiet and restores the button', { timeout: 120000 }, async (t) => {
  const { page } = await withMobilePage(t, () => {
    window.__shareCalls = 0;
    navigator.canShare = (data) => !!(data && data.files && data.files.length);
    navigator.share = () => {
      window.__shareCalls += 1;
      const err = new Error('cancelled');
      err.name = 'AbortError';
      return Promise.reject(err);
    };
  });

  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => window.__shareCalls === 1);
  await page.waitForFunction(() => document.getElementById('bandCopyBtn').textContent === '밴드로 공유');
  const toast = await page.evaluate(() => {
    const el = document.getElementById('bandToast');
    return {
      hidden: !el || el.classList.contains('hidden'),
      text: el ? el.textContent : ''
    };
  });
  assert.equal(toast.hidden, true);
  assert.equal(toast.text.includes('실패'), false);
  assert.equal(toast.text.includes('저장'), false);
});

test('mobile canShare false falls back to PNG download', { timeout: 120000 }, async (t) => {
  const { page, downloadDir } = await withMobilePage(t, () => {
    window.__shareCalls = 0;
    navigator.canShare = () => false;
    navigator.share = () => {
      window.__shareCalls += 1;
      return Promise.resolve();
    };
  });

  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast') && document.getElementById('bandToast').textContent === '이미지가 저장됐습니다 (밴드에서 사진 첨부)');
  assert.equal(await page.evaluate(() => window.__shareCalls), 0);
  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '저장됨');
  assert.equal(await page.$eval('#bandSaveBtn', el => el.textContent), '이미지 저장');

  const started = Date.now();
  let saved = '';
  while (Date.now() - started < 8000) {
    const names = fs.readdirSync(downloadDir).filter(name => name.endsWith('.png'));
    if (names.length) {
      saved = names[0];
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(saved, '오늘의한마디_2026-12-24.png');
  const buf = fs.readFileSync(path.join(downloadDir, saved));
  assert.equal(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('desktop still copies the PNG to the clipboard', { timeout: 120000 }, async (t) => {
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
  await page.browser().defaultBrowserContext().overridePermissions(origin, [
    'clipboard-read',
    'clipboard-write',
    'clipboard-sanitized-write'
  ]);
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument(() => {
    window.__shareCalls = 0;
    navigator.share = () => {
      window.__shareCalls += 1;
      return Promise.resolve();
    };
  });
  await page.goto(origin + '/index.html#2026-12-24', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#cards .card');
  assert.equal(await page.$eval('#bandCopyBtn', el => el.textContent), '밴드용 카드 복사');
  await page.click('#bandCopyBtn');
  await page.waitForFunction(() => document.getElementById('bandToast') && !document.getElementById('bandToast').classList.contains('hidden'));
  assert.equal(await page.$eval('#bandToast', el => el.textContent), '밴드용 카드 이미지가 복사됐습니다 (Ctrl+V로 붙여넣기)');
  assert.equal(await page.evaluate(() => window.__shareCalls), 0);
  const clip = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const png = items.find(item => item.types.includes('image/png'));
    if (!png) return { types: items.map(item => item.types), size: 0 };
    const blob = await png.getType('image/png');
    return { types: png.types, size: blob.size };
  });
  assert.ok(clip.types.includes('image/png'));
  assert.ok(clip.size > 20000);
});
