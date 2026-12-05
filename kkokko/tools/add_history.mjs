#!/usr/bin/env node
/* 오늘의 소사 항목을 검사하고, 새 파일을 주면 history.json 에 더합니다.

   검사만:     node kkokko/tools/add_history.mjs
   새 항목 더하기: node kkokko/tools/add_history.mjs path/to/history-20261207.json

   새 파일은 항목 하나(객체)이거나 { "entries": [ 항목 ] } 꼴이어야 합니다.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..');
const historyPath = path.join(dir, 'history.json');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ERAS = new Set(['삼국', '고려', '조선', '근현대']);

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

function checkItem(it, label, kind, errs) {
  if (!it || typeof it !== 'object' || Array.isArray(it)) {
    fail(`${label}: ${kind} 항목은 객체여야 해요.`, errs);
    return;
  }
  const year = it.year;
  if (!Number.isInteger(year) || year < 1) fail(`${label}: year 는 1 이상의 정수여야 해요.`, errs);
  if (!it.text || String(it.text).trim() === '') fail(`${label}: text 가 비어 있어요.`, errs);
  else {
    const n = sentences(it.text).length;
    if (n < 1 || n > 2) fail(`${label}: text 는 1~2문장이어야 해요 (${n}개).`, errs);
  }
  if (!it.source_url || !/^https:\/\//i.test(it.source_url)) {
    fail(`${label}: source_url 은 https:// 로 시작해야 해요.`, errs);
  }
  if (kind === 'korea') {
    if (!ERAS.has(it.era)) fail(`${label}: era 는 삼국·고려·조선·근현대 중 하나여야 해요.`, errs);
    if (typeof it.approx !== 'boolean') fail(`${label}: approx 는 true 또는 false 여야 해요.`, errs);
    if (it.lunar != null && String(it.lunar).trim() === '') fail(`${label}: lunar 가 비어 있어요.`, errs);
  }
}

function checkEntry(e, label, errs) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) {
    fail(`${label}: 항목은 객체여야 해요.`, errs);
    return;
  }
  if (!e.date || !validDate(e.date)) fail(`${label}: date 는 YYYY-MM-DD 여야 해요.`, errs);
  const world = e.world;
  const korea = e.korea;
  if (!Array.isArray(world) || world.length !== 3) {
    fail(`${label}: world 는 정확히 3개여야 해요.`, errs);
  } else {
    world.forEach((it, i) => checkItem(it, `${label} world#${i + 1}`, 'world', errs));
  }
  if (!Array.isArray(korea) || korea.length < 3 || korea.length > 5) {
    fail(`${label}: korea 는 3~5개여야 해요.`, errs);
  } else {
    korea.forEach((it, i) => checkItem(it, `${label} korea#${i + 1}`, 'korea', errs));
    if (!korea.some((it) => Number.isInteger(it.year) && it.year < 1900)) {
      fail(`${label}: 한국 항목에 1900년 이전 일이 하나 이상 있어야 해요.`, errs);
    }
  }
}

function loadHistory(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const entries = Array.isArray(data) ? data : (data.entries || null);
  if (!Array.isArray(entries)) throw new Error(file + ' 에 entries 배열이 없어요.');
  return { data: Array.isArray(data) ? { entries } : data, entries, raw };
}

function checkList(entries, errs) {
  const seen = new Set();
  entries.forEach((e, i) => {
    const label = (e && e.date) ? e.date : '#' + (i + 1);
    checkEntry(e, label, errs);
    if (e && e.date) {
      if (seen.has(e.date)) fail(`${label}: 같은 날짜가 두 번 있어요.`, errs);
      seen.add(e.date);
    }
  });
}

const incoming = process.argv[2];
const errs = [];

if (!fs.existsSync(historyPath)) {
  console.error('없어요: ' + historyPath);
  process.exit(1);
}

const hist = loadHistory(historyPath);
checkList(hist.entries, errs);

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
    const i = hist.entries.findIndex((x) => x.date === e.date);
    if (i >= 0) hist.entries[i] = e;
    else hist.entries.push(e);
  }
  hist.entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out = { entries: hist.entries };
  fs.writeFileSync(historyPath, JSON.stringify(out, null, 2) + '\n');
  console.log('더했어요: ' + add.map((e) => e.date).join(', ') + ' → ' + historyPath);
} else {
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  console.log('통과: ' + hist.entries.length + '개 항목 (' + historyPath + ')');
}
