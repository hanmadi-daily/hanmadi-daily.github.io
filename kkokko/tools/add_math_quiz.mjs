#!/usr/bin/env node
/* 오늘의 수학 퀴즈 항목을 검사하고, 새 파일을 주면 math_quiz.json 에 더합니다.

   검사만:     node kkokko/tools/add_math_quiz.mjs
   새 항목 더하기: node kkokko/tools/add_math_quiz.mjs path/to/math-quiz-YYYYMMDD.json
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..');
const quizPath = path.join(dir, 'math_quiz.json');

const REQUIRED = ['date', 'title', 'kind', 'prompt', 'choices', 'answer', 'hints', 'explain'];
const KINDS = new Set(['balance', 'jug', 'calendar', 'tournament', 'logic', 'sequence', 'probability', 'geometry', 'path']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fail(msg, errs) { errs.push(msg); }

function validDate(s) {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function norm(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

function checkEntry(e, label, errs) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) {
    fail(`${label}: 항목은 객체여야 해요.`, errs);
    return;
  }
  for (const k of REQUIRED) {
    if (!(k in e) || e[k] == null || (typeof e[k] !== 'object' && typeof e[k] !== 'number' && String(e[k]).trim() === '')) {
      fail(`${label}: ${k} 가 비어 있어요.`, errs);
    }
  }
  if (e.date && !validDate(e.date)) fail(`${label}: date 는 YYYY-MM-DD 여야 해요.`, errs);
  if (e.title && String(e.title).length > 40) fail(`${label}: title 은 40자를 넘지 않게 짧게.`, errs);
  if (e.kind && !KINDS.has(e.kind)) fail(`${label}: kind 는 정해진 수학 퀴즈 유형이어야 해요.`, errs);
  if (!Array.isArray(e.choices) || e.choices.length !== 4) fail(`${label}: choices 는 보기 4개여야 해요.`, errs);
  else if (e.choices.some((c) => !String(c || '').trim())) fail(`${label}: 빈 보기가 있어요.`, errs);
  if (!Number.isInteger(e.answer) || e.answer < 0 || e.answer > 3) fail(`${label}: answer 는 0~3 이어야 해요.`, errs);
  if (!Array.isArray(e.hints) || e.hints.length !== 2 || e.hints.some((h) => !String(h || '').trim())) {
    fail(`${label}: hints 는 힌트 두 줄이어야 해요.`, errs);
  }
}

function loadQuiz(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entries = Array.isArray(data) ? data : (data.entries || null);
  if (!Array.isArray(entries)) throw new Error(file + ' 에 entries 배열이 없어요.');
  return { entries };
}

function checkRepeats(entries, errs) {
  const dates = new Set();
  const titles = new Set();
  const prompts = new Set();
  entries.forEach((e, i) => {
    const label = (e && e.date) ? e.date : '#' + (i + 1);
    if (e && e.date) {
      if (dates.has(e.date)) fail(`${label}: 같은 날짜가 두 번 있어요.`, errs);
      dates.add(e.date);
    }
    if (e && e.title) {
      const t = norm(e.title);
      if (titles.has(t)) fail(`${label}: 같은 제목이 두 번 있어요.`, errs);
      titles.add(t);
    }
    if (e && e.prompt) {
      const p = norm(e.prompt);
      if (prompts.has(p)) fail(`${label}: 같은 문제가 두 번 있어요.`, errs);
      prompts.add(p);
    }
  });
}

const incoming = process.argv[2];
const errs = [];

if (!fs.existsSync(quizPath)) {
  console.error('없어요: ' + quizPath);
  process.exit(1);
}

const quiz = loadQuiz(quizPath);
quiz.entries.forEach((e, i) => checkEntry(e, (e && e.date) ? e.date : '#' + (i + 1), errs));

if (incoming) {
  const src = path.resolve(incoming);
  if (!fs.existsSync(src)) {
    console.error('없어요: ' + src);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(src, 'utf8'));
  const add = Array.isArray(raw) ? raw : (raw.entries ? raw.entries : [raw]);
  add.forEach((e, i) => checkEntry(e, '새 항목' + (add.length > 1 ? ' #' + (i + 1) : ''), errs));
  const merged = quiz.entries.slice();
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
  fs.writeFileSync(quizPath, JSON.stringify({ entries: merged }, null, 2) + '\n');
  console.log('더했어요: ' + add.map((e) => e.date).join(', ') + ' → ' + quizPath);
} else {
  checkRepeats(quiz.entries, errs);
  if (errs.length) {
    errs.forEach((m) => console.error('오류: ' + m));
    process.exit(1);
  }
  console.log('통과: ' + quiz.entries.length + '개 항목 (' + quizPath + ')');
}
