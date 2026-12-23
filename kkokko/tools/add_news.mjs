#!/usr/bin/env node
/* 오늘의 별난 뉴스 항목을 검사하고, 새 파일을 주면 news.json 에 더합니다.

   검사만:     node kkokko/tools/add_news.mjs
   새 항목 더하기: node kkokko/tools/add_news.mjs path/to/20261206.json

   새 파일은 항목 하나(객체)이거나 { "entries": [ 항목 ] } 꼴이어야 합니다.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..');
const newsPath = path.join(dir, 'news.json');

const REQUIRED = ['date', 'title', 'body', 'punchline', 'source_name', 'source_url', 'image', 'image_alt'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sentences(s) {
  return String(s || '').trim().split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
}

function fail(msg, errs) {
  errs.push(msg);
}

function validDate(s) {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function checkEntry(e, label, errs, { requireImageFile = true } = {}) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) {
    fail(`${label}: 항목은 객체여야 해요.`, errs);
    return;
  }
  for (const k of REQUIRED) {
    if (!(k in e) || String(e[k] || '').trim() === '') fail(`${label}: ${k} 가 비어 있어요.`, errs);
  }
  if (e.date && !validDate(e.date)) fail(`${label}: date 는 YYYY-MM-DD 여야 해요.`, errs);
  if (e.title && String(e.title).length > 40) fail(`${label}: title 은 40자를 넘지 않게 짧게.`, errs);
  if (e.title && /\n/.test(e.title)) fail(`${label}: title 은 한 줄이어야 해요.`, errs);
  if (e.punchline) {
    if (/\n/.test(e.punchline)) fail(`${label}: punchline 은 한 줄이어야 해요.`, errs);
    const n = sentences(e.punchline).length;
    if (n !== 1) fail(`${label}: punchline 은 문장 하나여야 해요 (${n}개).`, errs);
  }
  if (e.body) {
    const n = sentences(e.body).length;
    if (n < 2 || n > 4) fail(`${label}: body 는 2~4문장이어야 해요 (${n}개).`, errs);
  }
  if (e.source_url && !/^https:\/\//i.test(e.source_url)) fail(`${label}: source_url 은 https:// 로 시작해야 해요.`, errs);
  if (e.image) {
    if (/^https?:\/\//i.test(e.image)) fail(`${label}: image 는 외부 주소가 아니라 로컬 경로(img/…)여야 해요.`, errs);
    const rel = String(e.image).replace(/^\.\//, '');
    const imgPath = path.join(dir, rel);
    if (requireImageFile && !fs.existsSync(imgPath)) fail(`${label}: 그림 파일이 없어요: ${rel}`, errs);
    if (!/\.webp$/i.test(rel)) fail(`${label}: image 는 webp 파일이어야 해요.`, errs);
  }
}

function loadNews(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const entries = Array.isArray(data) ? data : (data.entries || null);
  if (!Array.isArray(entries)) throw new Error(file + ' 에 entries 배열이 없어요.');
  return { data: Array.isArray(data) ? { entries } : data, entries, raw };
}

function normText(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

function similar(a, b) {
  const x = normText(a);
  const y = normText(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const grams = (s) => {
    const out = new Set();
    for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
    return out;
  };
  const A = grams(x);
  const B = grams(y);
  let hit = 0;
  for (const g of A) if (B.has(g)) hit++;
  return (2 * hit) / (A.size + B.size || 1);
}

function checkList(entries, errs) {
  const seen = new Set();
  const titles = new Set();
  const urls = new Set();
  entries.forEach((e, i) => {
    const label = (e && e.date) ? e.date : '#' + (i + 1);
    checkEntry(e, label, errs);
    if (e && e.date) {
      if (seen.has(e.date)) fail(`${label}: 같은 날짜가 두 번 있어요.`, errs);
      seen.add(e.date);
    }
    if (e && e.title) {
      const t = normText(e.title);
      if (titles.has(t)) fail(`${label}: 같은 제목이 두 번 있어요.`, errs);
      titles.add(t);
    }
    if (e && e.source_url) {
      if (urls.has(e.source_url)) fail(`${label}: 같은 출처 주소가 두 번 있어요.`, errs);
      urls.add(e.source_url);
    }
  });
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      if (!a || !b) continue;
      if (similar(a.title, b.title) >= 0.72) fail(`${a.date}와 ${b.date}: 제목이 너무 비슷해요.`, errs);
      if (similar(a.body, b.body) >= 0.55) fail(`${a.date}와 ${b.date}: 내용이 너무 비슷해요.`, errs);
    }
  }
}

const incoming = process.argv[2];
const errs = [];

if (!fs.existsSync(newsPath)) {
  console.error('없어요: ' + newsPath);
  process.exit(1);
}

const news = loadNews(newsPath);
checkList(news.entries, errs);

if (incoming) {
  const src = path.resolve(incoming);
  if (!fs.existsSync(src)) {
    console.error('없어요: ' + src);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(src, 'utf8'));
  const add = Array.isArray(raw) ? raw : (raw.entries ? raw.entries : [raw]);
  add.forEach((e, i) => checkEntry(e, '새 항목' + (add.length > 1 ? ' #' + (i + 1) : ''), errs));
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  for (const e of add) {
    const i = news.entries.findIndex((x) => x.date === e.date);
    if (i >= 0) news.entries[i] = e;
    else news.entries.push(e);
  }
  news.entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out = { entries: news.entries };
  fs.writeFileSync(newsPath, JSON.stringify(out, null, 2) + '\n');
  console.log('더했어요: ' + add.map((e) => e.date).join(', ') + ' → ' + newsPath);
} else {
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  console.log('통과: ' + news.entries.length + '개 항목 (' + newsPath + ')');
}
