#!/usr/bin/env node
/* 주간 종합 낱말퀴즈 격자와 단서를 검사합니다. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'crossword.json'), 'utf8'));

function fail(msg) {
  console.error(msg);
  process.exitCode = 1;
}

function cell(board, r, c) {
  const ch = board.grid[r][c];
  return ch === '.' ? null : ch;
}

function runs(board) {
  const n = board.size;
  const out = [];
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!cell(board, r, c)) { c++; continue; }
      const s = c;
      let w = '';
      while (c < n && cell(board, r, c)) { w += cell(board, r, c); c++; }
      if (w.length >= 2) out.push({ dir: 'across', row: r, col: s, answer: w });
    }
  }
  for (let c = 0; c < n; c++) {
    let r = 0;
    while (r < n) {
      if (!cell(board, r, c)) { r++; continue; }
      const s = r;
      let w = '';
      while (r < n && cell(board, r, c)) { w += cell(board, r, c); r++; }
      if (w.length >= 2) out.push({ dir: 'down', row: s, col: c, answer: w });
    }
  }
  return out;
}

function numbering(board) {
  const n = board.size;
  const starts = new Map();
  let num = 1;
  const across = new Set(board.words.filter(w => w.dir === 'across').map(w => w.row + ',' + w.col));
  const down = new Set(board.words.filter(w => w.dir === 'down').map(w => w.row + ',' + w.col));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const key = r + ',' + c;
      if (across.has(key) || down.has(key)) starts.set(key, num++);
    }
  }
  return starts;
}

if (data.week_start !== '2026-12-19' || data.week_end !== '2026-12-25') {
  fail('week must be 2026-12-19 through 2026-12-25');
}
if (!Array.isArray(data.boards) || data.boards.length !== 2) fail('need exactly 2 boards');

for (const board of data.boards) {
  if (board.size !== 7) fail(board.id + ' size');
  if (!Array.isArray(board.grid) || board.grid.length !== 7) fail(board.id + ' grid rows');
  for (const row of board.grid) {
    if (typeof row !== 'string' || row.length !== 7) fail(board.id + ' grid row width');
  }
  const extracted = runs(board);
  if (extracted.length !== board.words.length) {
    fail(board.id + ' word count ' + board.words.length + ' vs runs ' + extracted.length);
  }
  const starts = numbering(board);
  const seen = new Set();
  for (const word of board.words) {
    const key = word.dir + ':' + word.row + ',' + word.col;
    if (seen.has(key)) fail(board.id + ' duplicate ' + key);
    seen.add(key);
    if (!/^[가-힣]{2,4}$/.test(word.answer)) fail(board.id + ' answer length ' + word.answer);
    if (word.answer.length < 2 || word.answer.length > 4) fail(board.id + ' syllable count');
    const srcDate = (word.source || '').slice(0, 5);
    if (!/^12\/(19|2[0-5]) /.test(word.source + ' ') && !/^12\/(19|2[0-5])$/.test(srcDate)) {
      fail(board.id + ' source date ' + word.source);
    }
    if (!/별난 뉴스|오늘의 소사|수학 상식/.test(word.source || '')) fail(board.id + ' source corner');
    if (!(word.clue || '').includes(word.source)) fail(board.id + ' clue must cite source: ' + word.answer);
    if ((word.clue || '').includes(word.answer)) fail(board.id + ' clue gives away ' + word.answer);
    const match = extracted.find(r => r.dir === word.dir && r.row === word.row && r.col === word.col);
    if (!match) fail(board.id + ' missing run for ' + word.answer);
    else if (match.answer !== word.answer) fail(board.id + ' grid mismatch ' + word.answer + ' vs ' + match.answer);
    const expectNum = starts.get(word.row + ',' + word.col);
    if (word.num !== expectNum) fail(board.id + ' numbering ' + word.answer + ' got ' + word.num + ' expected ' + expectNum);
    const dr = word.dir === 'down' ? 1 : 0;
    const dc = word.dir === 'across' ? 1 : 0;
    for (let i = 0; i < word.answer.length; i++) {
      const ch = cell(board, word.row + dr * i, word.col + dc * i);
      if (ch !== word.answer[i]) fail(board.id + ' cell mismatch ' + word.answer);
    }
  }
  for (const run of extracted) {
    const match = board.words.find(w => w.dir === run.dir && w.row === run.row && w.col === run.col);
    if (!match) fail(board.id + ' unintended run ' + run.answer);
  }
  if (board.words.length < 6 || board.words.length > 8) fail(board.id + ' needs 6-8 words');
}

if (!process.exitCode) console.log('crossword ok');
