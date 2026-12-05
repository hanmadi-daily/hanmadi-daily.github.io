#!/usr/bin/env node
/* 매주 꼬꼬상식 스무고개 데이터 만들기.
   tools/game-src.json (정답·별칭은 여기만, 저장소에 안 올림)을 읽어
   kkokko/game.json (소금 친 해시 + 실마리만)을 씁니다.

   쓰는 법: 저장소 뿌리에서  node kkokko/tools/make_game.mjs
*/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..');
const srcPath = path.join(here, 'game-src.json');
const outPath = path.join(dir, 'game.json');
const entriesPath = path.join(dir, 'entries.json');

const require = createRequire(import.meta.url);
const Game = require('../kk-game.js');

function addDay(str) {
  const a = str.split('-').map(Number);
  const d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

if (!fs.existsSync(srcPath)) {
  console.error('없어요: ' + srcPath);
  console.error('tools/game-src.example.json 을 복사해 game-src.json 을 만들고, 날짜마다 answers 와 hints 를 적으세요.');
  process.exit(1);
}

const src = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const entries = JSON.parse(fs.readFileSync(entriesPath, 'utf8')).entries || [];
const byDate = new Map(entries.map((e) => [e.date, e]));

if (!src.salt || typeof src.salt !== 'string') {
  console.error('game-src.json 에 salt 문자열이 필요해요.');
  process.exit(1);
}

const days = {};
const warnings = [];

for (const [date, rec] of Object.entries(src.days || {})) {
  const hints = Array.isArray(rec.hints) ? rec.hints.map((h) => String(h).trim()).filter(Boolean) : [];
  if (hints.length < 6 || hints.length > 8) {
    console.error(date + ': 실마리는 6~8개여야 해요 (지금 ' + hints.length + '개).');
    process.exit(1);
  }
  const answers = Array.isArray(rec.answers) ? rec.answers.map(String) : [];
  if (!answers.length) {
    console.error(date + ': answers 가 비어 있어요.');
    process.exit(1);
  }
  const tomorrow = byDate.get(addDay(date));
  if (tomorrow) {
    const tomorrowNorm = Game.normalize(tomorrow.word);
    if (!answers.some((a) => Game.normalize(a) === tomorrowNorm)) {
      warnings.push(date + ': answers 에 다음날 단어가 없어요. entries.json 과 맞춰 보세요.');
    }
  } else {
    warnings.push(date + ': entries.json 에 다음날 항목이 없어요. 그날 게임은 숨겨져요.');
  }

  for (const e of entries) {
    for (const h of hints) {
      if (h.includes(e.word)) {
        console.error(date + ': 실마리에 항목 단어가 들어 있어요. 실마리를 다시 다듬으세요.');
        process.exit(1);
      }
    }
  }

  const hashes = [];
  const seen = new Set();
  for (const a of answers) {
    const h = await Game.hashAnswer(src.salt, a);
    if (!seen.has(h)) {
      seen.add(h);
      hashes.push(h);
    }
  }
  days[date] = { hints, hashes };
}

const out = { salt: src.salt, days };
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n');
for (const w of warnings) console.warn('주의: ' + w);
console.log('썼어요: ' + path.relative(process.cwd(), outPath) + ' (' + Object.keys(days).length + '일)');
