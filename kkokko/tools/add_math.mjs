#!/usr/bin/env node
/* 오늘의 수학 상식 항목을 검사하고, 새 파일을 주면 math.json 에 더합니다.

   검사만:     node kkokko/tools/add_math.mjs
   새 항목 더하기: node kkokko/tools/add_math.mjs path/to/math-20261210.json

   새 파일은 항목 하나(객체)이거나 { "entries": [ 항목 ] } 꼴이어야 합니다.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..');
const mathPath = path.join(dir, 'math.json');

const REQUIRED = ['date', 'title', 'body', 'diagram', 'diagram_alt', 'source_name', 'source_url'];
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

function normTitle(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

function checkEntry(e, label, errs) {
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
  if (e.body) {
    const n = sentences(e.body).length;
    if (n < 2 || n > 4) fail(`${label}: body 는 2~4문장이어야 해요 (${n}개).`, errs);
  }
  if (e.kind && !['trivia', 'logic', 'years', 'order'].includes(e.kind)) {
    fail(`${label}: kind 는 trivia·logic·years·order 중 하나여야 해요.`, errs);
  }
  if (e.quiz) {
    const q = e.quiz;
    if (!q || typeof q !== 'object' || !Array.isArray(q.choices) || q.choices.length < 2) {
      fail(`${label}: quiz.choices 는 보기 2개 이상이어야 해요.`, errs);
    } else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) {
      fail(`${label}: quiz.answer 는 보기 번호여야 해요.`, errs);
    }
  }
  if (e.source_url && !/^https:\/\//i.test(e.source_url)) fail(`${label}: source_url 은 https:// 로 시작해야 해요.`, errs);
  if (e.diagram) {
    if (/^https?:\/\//i.test(e.diagram)) fail(`${label}: diagram 은 외부 주소가 아니라 로컬 경로(img/…)여야 해요.`, errs);
    const rel = String(e.diagram).replace(/^\.\//, '');
    if (!fs.existsSync(path.join(dir, rel))) fail(`${label}: 그림 파일이 없어요: ${rel}`, errs);
    if (!/\.webp$/i.test(rel)) fail(`${label}: diagram 은 webp 파일이어야 해요.`, errs);
  }
}

function loadMath(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const entries = Array.isArray(data) ? data : (data.entries || null);
  if (!Array.isArray(entries)) throw new Error(file + ' 에 entries 배열이 없어요.');
  return { entries };
}

function checkRepeats(entries, errs) {
  const dates = new Set();
  const titles = new Set();
  entries.forEach((e, i) => {
    const label = (e && e.date) ? e.date : '#' + (i + 1);
    if (e && e.date) {
      if (dates.has(e.date)) fail(`${label}: 같은 날짜가 두 번 있어요.`, errs);
      dates.add(e.date);
    }
    if (e && e.title) {
      const t = normTitle(e.title);
      if (titles.has(t)) fail(`${label}: 같은 제목(주제)이 두 번 있어요. 앞선 날과 겹치지 않게 골라요.`, errs);
      titles.add(t);
    }
  });
}

const incoming = process.argv[2];
const errs = [];

if (!fs.existsSync(mathPath)) {
  console.error('없어요: ' + mathPath);
  process.exit(1);
}

const math = loadMath(mathPath);
math.entries.forEach((e, i) => checkEntry(e, (e && e.date) ? e.date : '#' + (i + 1), errs));

if (incoming) {
  const src = path.resolve(incoming);
  if (!fs.existsSync(src)) {
    console.error('없어요: ' + src);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(src, 'utf8'));
  const add = Array.isArray(raw) ? raw : (raw.entries ? raw.entries : [raw]);
  add.forEach((e, i) => checkEntry(e, '새 항목' + (add.length > 1 ? ' #' + (i + 1) : ''), errs));
  const merged = math.entries.slice();
  for (const e of add) {
    const i = merged.findIndex((x) => x.date === e.date);
    if (i >= 0) merged[i] = e;
    else merged.push(e);
  }
  checkRepeats(merged, errs);
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  merged.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  fs.writeFileSync(mathPath, JSON.stringify({ entries: merged }, null, 2) + '\n');
  console.log('더했어요: ' + add.map((e) => e.date).join(', ') + ' → ' + mathPath);
} else {
  checkRepeats(math.entries, errs);
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  console.log('통과: ' + math.entries.length + '개 항목 (' + mathPath + ')');
}
