const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(root, 'gosa', 'data.json'), 'utf8'));
const Gosa = require(path.join(root, 'gosa', 'gosa.js'));

function idiom(id) {
  const found = data.idioms.find(x => x.id === id);
  assert.ok(found, id);
  return found;
}

test('schedule runs from 2026-12-16 through 2026-12-31 without repeats', () => {
  assert.equal(data.start, Gosa.START);
  assert.equal(data.days.length, 16);
  const dates = data.days.map(d => d.date);
  assert.deepEqual(dates, [
    '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19',
    '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23',
    '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27',
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'
  ]);
  const used = [];
  for (const day of data.days) {
    assert.notEqual(day.daily, day.game, day.date);
    const daily = idiom(day.daily);
    const game = idiom(day.game);
    assert.notEqual(daily.reading, game.reading);
    used.push(day.daily, day.game);
  }
  assert.equal(new Set(used).size, used.length);
});

test('received books and later books can both supply idioms', () => {
  const ready = new Set(data.books.filter(b => b.ready !== false).map(b => b.id));
  assert.deepEqual([...ready].sort(), ['chohanji', 'myeongsim', 'sagi', 'sajasohak', 'samgukji', 'suhoji']);
  const later = data.books.filter(b => b.ready === false).map(b => b.id).sort();
  assert.deepEqual(later, []);
  assert.equal(data.books.find(b => b.id === 'sajasohak').hintKind, 'teaching');
  assert.equal(data.books.find(b => b.id === 'myeongsim').hintKind, 'teaching');
  for (const item of data.idioms) {
    assert.ok(item.books.length >= 1);
    for (const id of item.books) assert.ok(ready.has(id), item.id + ' ' + id);
    assert.equal(Array.from(item.reading).length, 4, item.reading);
    assert.equal(Gosa.choseongOf(item.reading).length, 4);
    assert.ok(item.hanja && item.meaning && item.story && item.hint1 && item.hint2 && item.image);
    assert.ok(!item.hint1.includes(item.reading) && !item.hint2.includes(item.reading));
    for (const alias of item.aliases || []) {
      assert.ok(!item.hint1.includes(alias.reading) && !item.hint2.includes(alias.reading));
    }
    const img = path.join(root, 'gosa', item.image);
    assert.ok(fs.existsSync(img), item.image);
  }
});

test('choseong keeps tense consonants distinct and colors like wordle', () => {
  assert.deepEqual(Gosa.choseongOf('권토중래'), ['ㄱ', 'ㅌ', 'ㅈ', 'ㄹ']);
  assert.deepEqual(Gosa.choseongOf('짜장면집'), ['ㅉ', 'ㅈ', 'ㅁ', 'ㅈ']);
  assert.deepEqual(Gosa.markChoseong(Gosa.choseongOf('자장면집'), Gosa.choseongOf('짜장면집')), ['gray', 'green', 'green', 'green']);
  assert.deepEqual(Gosa.markChoseong(['ㅂ', 'ㅈ', 'ㅂ', 'ㅅ'], ['ㅂ', 'ㅂ', 'ㅂ', 'ㅈ']), ['green', 'yellow', 'green', 'gray']);
  assert.deepEqual(Gosa.markChoseong(['ㅂ', 'ㅂ', 'ㅂ', 'ㅂ'], ['ㅂ', 'ㅂ', 'ㅂ', 'ㅈ']), ['green', 'green', 'green', 'gray']);
  assert.deepEqual(Gosa.markChoseong(['ㅈ', 'ㅂ', 'ㅂ', 'ㅂ'], ['ㅂ', 'ㅂ', 'ㅂ', 'ㅈ']), ['yellow', 'green', 'green', 'yellow']);
  assert.deepEqual(Gosa.markChoseong(['ㅌ', 'ㅅ', 'ㄱ', 'ㅍ'], ['ㅍ', 'ㅂ', 'ㅊ', 'ㅅ']), ['gray', 'yellow', 'gray', 'yellow']);
});

test('파부침선 and 파부침주 are one answer', () => {
  const item = idiom('pabuchimseon');
  assert.equal(item.reading, '파부침선');
  assert.equal(item.hanja, '破釜沈船');
  assert.deepEqual(item.aliases, [{ reading: '파부침주', hanja: '破釜沈舟' }]);
  for (const input of ['파부침선', '파 부 침 선', '파부침주', '破釜沈船', '破釜沈舟']) {
    const res = Gosa.submitGuess(data, item, Gosa.initialState(), input);
    assert.equal(res.error, '', input);
    assert.equal(res.state.solved, true, input);
    assert.deepEqual(res.state.rows[0].marks, ['green', 'green', 'green', 'green']);
  }
  const alias = Gosa.submitGuess(data, item, Gosa.initialState(), '파부침주');
  assert.equal(alias.state.rows[0].text, '파부침주');
  assert.equal(alias.state.rows[0].via, 'alias');
});

test('four misses then one try, hint 1, hint 2, then the answer opens', () => {
  const item = idiom('pabuchimseon');
  let state = Gosa.initialState();
  for (const word of ['토사구팽', '다다익선', '교토삼굴', '동병상련']) {
    const res = Gosa.submitGuess(data, item, state, word);
    assert.equal(res.error, '');
    state = res.state;
  }
  assert.equal(state.phase, 'bonus');
  state = Gosa.submitGuess(data, item, state, '관포지교').state;
  assert.equal(state.phase, 'hint1');
  state = Gosa.submitGuess(data, item, state, '문경지교').state;
  assert.equal(state.phase, 'hint2');
  state = Gosa.submitGuess(data, item, state, '구우일모').state;
  assert.equal(state.phase, 'reveal');
  assert.equal(state.solved, false);
  const page = Gosa.renderDay(data, '2026-12-16', '2026-12-16', state, '');
  assert.match(page, /data-phase="reveal"/);
  assert.ok(page.includes('破釜沈船'));
  assert.ok(page.includes('파부침주'));
  assert.ok(page.includes('힌트 1'));
  assert.ok(page.includes('힌트 2'));
  assert.ok(page.includes(item.hint1));
  assert.ok(page.includes(item.hint2));
});

test('today shows only 2026-12-16 and hides later days and the game answer', () => {
  const today = '2026-12-16';
  const shown = Gosa.visibleDays(data, today);
  assert.deepEqual(shown.map(d => d.date), [today]);
  const index = Gosa.renderIndex(data, today);
  assert.ok(index.includes('사면초가'));
  assert.ok(index.includes('data-date="2026-12-16"'));
  assert.ok(!index.includes('파부침선'));
  assert.ok(index.includes('사자성어 맞추기'));
  assert.ok(index.includes('퀴즈'));
  const day = Gosa.renderDay(data, today, today, Gosa.initialState(), '');
  assert.ok(day.includes('四面楚歌'));
  assert.ok(day.includes('사면초가'));
  assert.ok(day.includes('data-phase="guess"'));
  assert.ok(!day.includes('파부침선'));
  assert.ok(!day.includes('破釜沈船'));
  assert.ok(!day.includes('파부침주'));
  const chos = Gosa.choseongOf('파부침선');
  assert.ok(day.includes('aria-label="초성 ' + chos.join(' ') + '"'));
  for (const entry of data.days) {
    if (entry.date <= today) continue;
    for (const id of [entry.daily, entry.game]) {
      const item = idiom(id);
      assert.ok(!index.includes(item.reading), item.reading);
      assert.ok(!index.includes(item.hanja), item.hanja);
      assert.ok(!day.includes(item.reading), item.reading);
      const future = Gosa.renderDay(data, entry.date, today, Gosa.initialState(), '');
      assert.match(future, /data-reason="future"/);
      assert.ok(!future.includes(item.reading));
      assert.ok(!future.includes(item.hanja));
      assert.ok(!future.includes(item.story));
    }
  }
});

test('hint button reveals a use clue, then one character, without spending a guess', () => {
  const item = idiom('pabuchimseon');
  let state = Gosa.initialState();
  const first = Gosa.renderDay(data, '2026-12-16', '2026-12-16', state, '');
  assert.match(first, /data-gosa-help/);
  assert.ok(first.includes('힌트 보기'));
  assert.ok(!first.includes('힌트 1 · 쓰임과 장면'));
  state = Gosa.useHelp(state);
  assert.equal(state.help, 1);
  assert.equal(state.rows.length, 0);
  const second = Gosa.renderDay(data, '2026-12-16', '2026-12-16', state, '');
  assert.ok(second.includes('힌트 1 · 쓰임과 장면'));
  assert.ok(!second.includes('파부침선'));
  state = Gosa.useHelp(state);
  assert.equal(state.help, 2);
  const third = Gosa.renderDay(data, '2026-12-16', '2026-12-16', state, '');
  assert.ok(third.includes('힌트 2 · 글자 하나'));
  assert.ok(third.includes('파'));
  assert.ok(!third.includes('파부침선'));
  assert.ok(!third.includes('data-gosa-help'));
});

test('index shows a past quiz idiom and hides an unsolved quiz answer', () => {
  const hidden = Gosa.renderIndex(data, '2026-12-17', { solvedDates: [] });
  assert.ok(hidden.includes('파부침선'));
  assert.ok(hidden.includes('퀴즈'));
  const todayHidden = Gosa.renderIndex(data, '2026-12-17', { solvedDates: [] });
  const game = idiom(data.days.find(d => d.date === '2026-12-17').game);
  assert.ok(!todayHidden.includes(game.reading));
  const solved = Gosa.renderIndex(data, '2026-12-17', { solvedDates: ['2026-12-17'] });
  assert.ok(solved.includes(game.reading));
  assert.ok(solved.includes('#gosa-day/2026-12-17/quiz'));
});

test('idiom titles and stories are not duplicated', () => {
  const readings = data.idioms.map(x => x.reading);
  assert.equal(new Set(readings).size, readings.length);
  const stories = data.idioms.map(x => x.story.replace(/\s+/g, ''));
  assert.equal(new Set(stories).size, stories.length);
});

test('the maxim page keeps its type and points at the idiom page', () => {
  assert.match(html, /font-family:"Malgun Gothic","맑은 고딕"/);
  assert.match(html, /\.orig\{font-size:calc\(25px\*var\(--fz\)\)/);
  assert.match(html, /\.eum\{font-size:calc\(18px\*var\(--fz\)\)/);
  assert.match(html, /\.pul\{font-size:calc\(19px\*var\(--fz\)\)/);
  assert.match(html, /id="gosaTodayBtn"/);
  assert.match(html, /오늘의 고사성어/);
  assert.match(html, /id="themeTodayBtn"/);
  assert.match(html, /오늘의 주제 ▶/);
  assert.match(html, /gosa\/gosa\.js/);
  assert.match(html, /gosa\/gosa\.css/);
  assert.match(html, /script-src 'self' 'unsafe-inline'/);
  assert.equal(Gosa.hintKind(data, idiom('pabuchimseon')), 'scene');
  assert.equal(Gosa.buttonVisible([2026, 12, 16], [2026, 12, 16], Gosa.START), true);
  assert.equal(Gosa.buttonVisible([2026, 12, 15], [2026, 12, 16], Gosa.START), false);
  assert.equal(Gosa.buttonVisible([2026, 12, 17], [2026, 12, 16], Gosa.START), false);
  assert.equal(Gosa.shiftTarget('2026-12-16', 1, '2026-12-16', Gosa.START), null);
  assert.equal(Gosa.shiftTarget('2026-12-17', -1, '2026-12-16', Gosa.START), '2026-12-16');
});
