const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const fixturePath = path.join(__dirname, 'fixtures', 'zg-lower-150.json');
const fixtureText = fs.readFileSync(fixturePath);
const fixture = JSON.parse(fixtureText);

const UPPER_SHA = {
  mx: '40f5a9ab49167749b553cc416ae64b47712b8d4662ece02e9ddc7b31b01a514a',
  cg: 'cb2fbc14465f49c0333f6d1240afed816c74776173ee3e8cbb57e6fde258d1bf',
  zg: '00c98bebac7da51d80e28831f05f993b9d8720caae7077c53ce55e8e88d0c7a6',
  w: '4be55d41037ad63dc65b5232ccfe7f37e3134c77c27e299ed1b53f290532e6e6'
};
const FOOT = "document.getElementById('foot').innerHTML=`명심보감 ${D.mx.length} · 채근담 ${D.cg.length} · 증광현문 ${D.zg.length} · 서양 ${D.w.length}구절<br>원문은 옛 공개 판본(위키문헌 明心寶鑑·菜根譚 明刻本·增廣昔時賢文, George Long 역 『명상록』, 프랭클린 원문, KJV 잠언)에서, 음과 풀이는 새로 썼습니다. 영어 구절은 이 공개 판본의 옛 말투(thou·thy·-eth)만 오늘 영어로 고쳤습니다.<br>시작일 2026-11-05 · 같은 날짜는 언제나 같은 구절`;";
const REQUIRED = ['o', 'e', 'p', 'c', 'src', 'local', 'source', 'source_index_in_zg_all', 'lower_collection_no'];

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}
function gcd(a, b) { return b ? gcd(b, a % b) : Math.abs(a); }
function lcm(a, b) { return Math.abs(a / gcd(a, b) * b); }

function loadData(source) {
  const m = source.match(/const D=(\{.*?\});\nconst START/s);
  assert.ok(m, 'embedded corpus');
  return JSON.parse(m[1]);
}
function loadFns(source) {
  const start = source.indexOf('const START=');
  const end = source.indexOf('function eastCard');
  assert.ok(start > 0 && end > start);
  return new Function(source.slice(start, end) + '\nreturn {START, dayIndex, mod, shift, ymdInSeoul};')();
}
function loadCards(source) {
  const start = source.indexOf('function esc(');
  const end = source.indexOf('const MEMO');
  return new Function(source.slice(start, end) + '\nreturn {eastCard};')();
}

const D = loadData(html);
const { START, dayIndex, mod, shift, ymdInSeoul } = loadFns(html);
const { eastCard } = loadCards(html);
const upper = D.zg.slice(0, 143);
const lower = D.zg.slice(143);

function pick(y, m, d) {
  const n = dayIndex(y, m, d);
  return {
    n,
    mx: mod(n, D.mx.length),
    cg: mod(n, D.cg.length),
    zg: mod(n, D.zg.length),
    w: mod(n, D.w.length)
  };
}

test('fixture is the reviewed lower collection', () => {
  assert.equal(sha256(fixtureText).slice(0, 16), '32cc7c0fb916d4c6');
  assert.equal(fixture.length, 150);
});

test('lengths, epoch, and unchanged upper and other books', () => {
  assert.deepEqual(START, [2026, 11, 5]);
  assert.equal(D.start, '2026-11-05');
  assert.equal(D.mx.length, 151);
  assert.equal(D.cg.length, 356);
  assert.equal(D.zg.length, 293);
  assert.equal(D.w.length, 141);
  assert.equal(sha256(JSON.stringify(D.mx)), UPPER_SHA.mx);
  assert.equal(sha256(JSON.stringify(D.cg.slice(0, 140))), UPPER_SHA.cg);
  assert.equal(sha256(JSON.stringify(upper)), UPPER_SHA.zg);
  assert.equal(sha256(JSON.stringify(D.w)), UPPER_SHA.w);
  assert.ok(upper.every(x => x.c === '상집(上集)'));
  const books = {};
  for (const x of D.w) books[x.b] = (books[x.b] || 0) + 1;
  assert.deepEqual(books, { '명상록': 47, '가난한 리처드의 달력': 47, '잠언': 47 });
  assert.ok(html.includes(FOOT));
});

test('lower collection is appended whole, by src, with metadata kept', () => {
  assert.equal(JSON.stringify(lower), JSON.stringify(fixture));
  assert.equal(lower.length, 150);
  for (let i = 1; i < lower.length; i++) assert.ok(lower[i].src > lower[i - 1].src);
  const allowed = new Set([...REQUIRED, 'src_all', 'lower_collection_nos']);
  const joined = [];
  for (const x of lower) {
    for (const key of REQUIRED) assert.ok(x[key] !== undefined && x[key] !== '', key);
    for (const key of Object.keys(x)) assert.ok(allowed.has(key), key);
    assert.equal(x.c, '하집(下集)');
    assert.equal(x.source, 'zh.wikisource.org 增廣昔時賢文 下集');
    assert.equal(x.local, x.lower_collection_no);
    assert.equal(x.source_index_in_zg_all, x.src);
    assert.equal(x.lower_collection_no, x.src - 434);
    if (x.src_all || x.lower_collection_nos) {
      joined.push(x);
      assert.deepEqual(x.src_all, [x.src, x.src + 1]);
      assert.deepEqual(x.lower_collection_nos, [x.lower_collection_no, x.lower_collection_no + 1]);
    }
  }
  assert.equal(joined.length, 8);
  assert.deepEqual(joined.map(x => x.src_all.join('+')), [
    '463+464', '471+472', '474+475', '480+481', '515+516', '685+686', '735+736', '748+749'
  ]);
});

test('originals do not duplicate the upper collection or the other books', () => {
  const seen = new Set();
  for (const x of D.zg) {
    assert.equal(seen.has(x.o), false);
    seen.add(x.o);
  }
  const mx = new Set(D.mx.map(x => x.o));
  const cg = new Set(D.cg.map(x => x.o));
  for (const x of lower) {
    assert.equal(mx.has(x.o), false);
    assert.equal(cg.has(x.o), false);
  }
});

test('source labels and passage fields render for a lower entry', () => {
  const card = eastCard('증광현문', '增廣賢文', D.zg, 143);
  const x = D.zg[143];
  assert.match(card, /class="card zg"/);
  assert.match(card, /증광현문/);
  assert.ok(card.includes(x.c));
  assert.ok(card.includes('하집(下集)'));
  assert.ok(card.includes(x.o));
  assert.ok(card.includes(x.e));
  assert.ok(card.includes(x.p));
  assert.match(card, />144 \/ 293</);
  const upperCard = eastCard('증광현문', '增廣賢文', D.zg, 0);
  assert.ok(upperCard.includes('상집(上集)'));
  assert.ok(upperCard.includes(D.zg[0].o));
});

test('same day is deterministic and the next year does not reset', () => {
  const samples = [[2026, 11, 5], [2026, 12, 31], [2027, 1, 1], [2027, 3, 27], [2027, 3, 28], [2027, 11, 5], [2028, 2, 29], [2028, 11, 5]];
  for (const ymd of samples) {
    assert.deepEqual(pick(...ymd), pick(...ymd));
    assert.equal(dayIndex(...ymd), dayIndex(...ymd));
  }
  assert.equal(pick(2026, 11, 5).n, 0);
  assert.equal(pick(2027, 11, 5).n, 365);
  assert.notEqual(pick(2027, 11, 5).n, 0);
  assert.notEqual(pick(2028, 11, 5).n, 0);
  assert.equal(365 % 143, 79);
  assert.equal(365 % 140, 85);
  assert.equal(365 % 356, 9);
  assert.deepEqual(pick(2027, 11, 5), { n: 365, mx: 63, cg: 9, zg: 72, w: 83 });
  assert.notEqual(pick(2027, 11, 5).zg, 0);
  assert.equal(D.zg[72].c, '상집(上集)');
});

test('dates before 2027-03-28 keep the old 증광현문 pick; the first lower passage is 2027-03-28', () => {
  for (let n = 0; n <= 142; n++) {
    assert.equal(n % 293, n % 143);
    assert.equal(mod(n, 293), n);
  }
  assert.equal(pick(2027, 3, 27).n, 142);
  assert.equal(pick(2027, 3, 27).zg, 142);
  assert.equal(D.zg[142].c, '상집(上集)');
  assert.equal(pick(2027, 3, 28).n, 143);
  assert.equal(pick(2027, 3, 28).zg, 143);
  assert.equal(143 % 143, 0);
  assert.notEqual(pick(2027, 3, 28).zg, 143 % 143);
  assert.equal(D.zg[143].c, '하집(下集)');
  assert.equal(pick(2027, 3, 28).mx, 143 % 151);
  assert.equal(pick(2027, 3, 28).cg, 143 % 356);
  assert.equal(pick(2027, 3, 28).w, 143 % 141);
  const later = pick(2027, 3, 28);
  assert.deepEqual(shift([2027, 3, 27], 1), [2027, 3, 28]);
  assert.equal(dayIndex(...shift([2026, 11, 5], later.n)), later.n);
});

test('year and leap-day boundaries stay on the continuous day count', () => {
  assert.deepEqual(shift([2026, 12, 31], 1), [2027, 1, 1]);
  assert.equal(dayIndex(2027, 1, 1), dayIndex(2026, 12, 31) + 1);
  assert.notEqual(dayIndex(2027, 1, 1), 0);
  assert.equal(dayIndex(2028, 2, 29), dayIndex(2028, 2, 28) + 1);
  assert.equal(dayIndex(2028, 3, 1), dayIndex(2028, 2, 29) + 1);
  assert.deepEqual(shift([2028, 2, 28], 1), [2028, 2, 29]);
  assert.deepEqual(shift([2028, 2, 29], 1), [2028, 3, 1]);
  assert.equal(dayIndex(2027, 3, 1), dayIndex(2027, 2, 28) + 1);
  assert.equal(pick(2028, 2, 28).n + 1, pick(2028, 2, 29).n);
  assert.equal(pick(2028, 2, 29).n + 1, pick(2028, 3, 1).n);
});

test('356 채근담 passages restore a pairwise-coprime lifetime cycle', () => {
  const lens = [D.mx.length, D.cg.length, D.zg.length, D.w.length];
  assert.deepEqual(lens, [151, 356, 293, 141]);
  for (let i = 0; i < lens.length; i++) {
    for (let j = i + 1; j < lens.length; j++) assert.equal(gcd(lens[i], lens[j]), 1);
  }
  const cycle = lens.reduce((a, b) => lcm(a, b), 1);
  assert.equal(cycle, 151 * 356 * 293 * 141);
  assert.ok(cycle > 873356820);
  assert.deepEqual(pick(2026, 11, 5), { n: 0, mx: 0, cg: 0, zg: 0, w: 0 });
  assert.notEqual(mod(cycle - 1, 356), 0);
  const seen = new Set();
  const horizon = 200 * 366;
  for (let n = 0; n < horizon; n++) {
    const key = [mod(n, 151), mod(n, 356), mod(n, 293), mod(n, 141)].join(',');
    assert.equal(seen.has(key), false);
    seen.add(key);
  }
});

test('every lower passage is reachable on the rotation', () => {
  for (let i = 143; i < 293; i++) {
    assert.equal(mod(i, D.zg.length), i);
    assert.equal(D.zg[i].c, '하집(下集)');
  }
});

test('海味不鹹 is the Wikisource 明刻本 前集 84 text and is appended', () => {
  const x = D.cg[140];
  assert.equal(x.o, '清能有容，仁能善斷；明不傷察，直不過矯。是謂蜜餞不甜，海味不鹹，纔是懿德。');
  assert.equal(x.e, '청능유용, 인능선단; 명불상찰, 직불과교. 시위밀전불첨, 해미불함, 재시의덕.');
  assert.equal(x.p, '청렴하면서도 남을 품을 줄 알고, 어질면서도 결단을 잘하며, 총명하되 살핌이 지나쳐 사람을 상하게 하지 않고, 곧되 바로잡음이 지나치지 않다. 꿀에 절인 음식이 달지 않고 바닷가 음식이 짜지 않은 것과 같으니, 이래야 아름다운 덕이다.');
  assert.equal(x.c, '전집 제84장(前集 第84)');
  assert.equal(x.src, 83);
  assert.equal(D.cg.filter(item => item.o === x.o).length, 1);
  assert.equal(D.cg.slice(0, 140).some(item => item.o.includes('海味') || item.o.includes('有容')), false);
  const card = eastCard('채근담', '菜根譚', D.cg, 140);
  assert.ok(card.includes(x.o));
  assert.ok(card.includes(x.e));
  assert.ok(card.includes(x.p));
  assert.ok(card.includes('전집 제84장(前集 第84)'));
  assert.match(card, />141 \/ 356</);
});

test('채근담 stays on the old passage through 2027-03-24 and shows 海味 on 2027-03-25', () => {
  for (let n = 0; n <= 139; n++) assert.equal(n % 141, n % 140);
  assert.deepEqual(shift([2026, 11, 5], 139), [2027, 3, 24]);
  assert.equal(pick(2027, 3, 24).cg, 139);
  assert.equal(D.cg[139].o.includes('花看半開'), true);
  assert.deepEqual(shift([2026, 11, 5], 140), [2027, 3, 25]);
  assert.equal(pick(2027, 3, 25).n, 140);
  assert.equal(pick(2027, 3, 25).cg, 140);
  assert.equal(D.cg[pick(2027, 3, 25).cg].o.includes('海味不鹹'), true);
  assert.equal(pick(2027, 3, 25).mx, 140 % 151);
  assert.equal(pick(2027, 3, 25).zg, 140);
  assert.equal(pick(2027, 3, 25).w, 140);
  for (let n = 0; n <= 140; n++) assert.equal(n % 356, n % 141);
  assert.deepEqual(shift([2026, 11, 5], 141), [2027, 3, 26]);
  assert.equal(pick(2027, 3, 26).cg, 141);
  assert.equal(D.cg[141].c, '전집 제4장(前集 第4)');
});

test('appended passages complete 明刻本 222 and 134 without changing the first 141', () => {
  assert.equal(sha256(JSON.stringify(D.cg.slice(0, 140))), UPPER_SHA.cg);
  const seen = new Set();
  const qian = new Set();
  const hou = new Set();
  for (const x of D.cg) {
    assert.equal(seen.has(x.o), false);
    seen.add(x.o);
    assert.ok(x.p && x.e);
    const han = (x.o.match(/[\u4e00-\u9fff]/g) || []).length;
    const syl = (x.e.match(/[가-힣]/g) || []).length;
    assert.equal(han, syl, x.c);
    const n = +x.c.match(/第(\d+)/)[1];
    (x.c.startsWith('전집') ? qian : hou).add(n);
  }
  assert.equal(qian.size, 222);
  assert.equal(hou.size, 134);
  for (let i = 1; i <= 222; i++) assert.equal(qian.has(i), true);
  for (let i = 1; i <= 134; i++) assert.equal(hou.has(i), true);
});

test('today follows the Korea civil date across midnight, leap day, and the new year', () => {
  assert.deepEqual(ymdInSeoul(new Date('2026-11-04T14:30:00Z')), [2026, 11, 4]);
  assert.deepEqual(ymdInSeoul(new Date('2026-11-04T15:30:00Z')), [2026, 11, 5]);
  assert.deepEqual(ymdInSeoul(new Date('2026-12-31T14:30:00Z')), [2026, 12, 31]);
  assert.deepEqual(ymdInSeoul(new Date('2026-12-31T15:30:00Z')), [2027, 1, 1]);
  assert.deepEqual(ymdInSeoul(new Date('2028-02-28T14:30:00Z')), [2028, 2, 28]);
  assert.deepEqual(ymdInSeoul(new Date('2028-02-28T15:30:00Z')), [2028, 2, 29]);
  assert.deepEqual(ymdInSeoul(new Date('2028-02-29T14:30:00Z')), [2028, 2, 29]);
  assert.deepEqual(ymdInSeoul(new Date('2028-02-29T15:30:00Z')), [2028, 3, 1]);
  assert.equal(dayIndex(...ymdInSeoul(new Date('2026-11-04T15:30:00Z'))), 0);
});

test('owner corrections agree in original, reading, and gloss', () => {
  const by = c => D.cg.find(x => x.c.startsWith(c));
  const expect = [
    ['전집 제70장', '延福祉', '연복지', '복을 이어'],
    ['전집 제173장', '心易昏冥', '심이혼명', '어두워지니'],
    ['전집 제173장', '宜惺惺而主以寂寂', '의성성이주이적적', '고요함을 주장'],
    ['후집 제3장', '鶯花', '앵화무', '꾀꼬리와 꽃'],
    ['후집 제17장', '不嫌盡醉', '이불혐진취', '꺼리지 않으며'],
    ['후집 제17장', '恬淡適己', '염담적기', '담담함'],
    ['후집 제72장', '得失蝟興', '득실위흥', '얻고 잃음'],
    ['후집 제95장', '心空則境空。\n去境在心者', '심공즉경공.\n거경재심자', '경계를 버리면서도'],
    ['후집 제101장', '問以鼎食', '문이정식', '귀한 밥'],
    ['후집 제106장', '贅旒矣', '췌류의', '속할 뿐이다'],
    ['후집 제123장', '豢養', '환양', '길러 먹이는'],
    ['후집 제125장', '駔儈', '장회', '거간'],
    ['후집 제126장', '機阱', '기정', '함정'],
    ['후집 제128장', '封侯事', '봉후사', '제후'],
    ['후집 제131장', '聰明減', '총명감', '총명'],
  ];
  for (const [chap, o, e, p] of expect) {
    const x = by(chap);
    assert.ok(x.o.includes(o), chap + ' o');
    assert.ok(x.e.includes(e), chap + ' e');
    assert.ok(x.p.includes(p), chap + ' p');
  }
  assert.equal(D.cg.length, 356);
});

test('service worker caches only the current corpus version', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /const CACHE = 'hanmadi-wonsungitteoreojineunsesang-20261205'/);
  assert.match(sw, /caches\.delete\(key\)/);
  assert.match(sw, /cache\.match\(request\)/);
  assert.equal(sw.includes('caches.match('), false);
  assert.match(sw, /response\.ok/);
  assert.match(sw, /self\.skipWaiting\(\)/);
});
