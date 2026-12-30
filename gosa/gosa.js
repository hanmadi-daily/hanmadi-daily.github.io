/* 오늘의 고사성어와 사자성어 맞추기.
   화면은 한국 시간 오늘까지만 그린다. 데이터는 gosa/data.json. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Gosa = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var START = '2026-12-16';
  var CHO = Array.from('ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ');
  var DATA_URL = 'gosa/data.json';
  var cache = null;

  var MARK_NAME = { green: '자리가 같음', yellow: '다른 자리', gray: '없음' };
  var ERR = {
    empty: '성어를 넣어 주세요.',
    'need-four': '네 글자 사자성어를 한글로 넣어 주세요.',
    'hanja-unknown': '한글로 네 글자를 넣어 주세요. 한자는 실은 성어만 받습니다.',
    duplicate: '이미 넣어 본 성어입니다.',
    done: '이미 끝난 판입니다.'
  };
  var HINT_LABEL = {
    scene: ['힌트 1 · 어느 책의 어떤 장면', '힌트 2 · 인물과 장면'],
    teaching: ['힌트 1 · 앞구절과 가르침', '힌트 2 · 더 가까운 가르침']
  };

  function pad(n) { return String(n).padStart(2, '0'); }

  function asDate(v) {
    if (Array.isArray(v)) return v[0] + '-' + pad(v[1]) + '-' + pad(v[2]);
    return String(v || '');
  }

  function addDays(dateStr, k) {
    var p = dateStr.split('-').map(Number);
    var t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + k));
    return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function normalizeInput(s) {
    return String(s || '').normalize('NFC').replace(/[\s\u200b\u00b7\u318d.,，。!！?？"'“”‘’()（）\[\]{}<>《》「」『』~\-–—]/g, '');
  }

  function isHangul(ch) {
    var c = ch.codePointAt(0);
    return c >= 0xAC00 && c <= 0xD7A3;
  }

  function isHanja(ch) {
    var c = ch.codePointAt(0);
    return c >= 0x4E00 && c <= 0x9FFF;
  }

  function compactReading(s) {
    return Array.from(normalizeInput(s)).filter(isHangul).join('');
  }

  function compactHanja(s) {
    return Array.from(normalizeInput(s)).filter(isHanja).join('');
  }

  function choseongOf(s) {
    return Array.from(compactReading(s)).map(function (ch) {
      return CHO[Math.floor((ch.codePointAt(0) - 0xAC00) / 588)];
    });
  }

  function markChoseong(guess, answer) {
    var g = guess.slice();
    var a = answer.slice();
    var res = [];
    var i;
    var left = {};
    for (i = 0; i < g.length; i++) res.push('gray');
    for (i = 0; i < g.length; i++) {
      if (g[i] === a[i]) res[i] = 'green';
      else if (a[i]) left[a[i]] = (left[a[i]] || 0) + 1;
    }
    for (i = 0; i < g.length; i++) {
      if (res[i] === 'green') continue;
      if (left[g[i]]) {
        res[i] = 'yellow';
        left[g[i]] -= 1;
      }
    }
    return res;
  }

  function bookOf(data, id) {
    var list = (data && data.books) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function idiomById(data, id) {
    var list = (data && data.idioms) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function bookLabel(data, idiom) {
    return (idiom.books || []).map(function (id) {
      var b = bookOf(data, id);
      return b ? b.title : id;
    }).join(' · ');
  }

  function hintKind(data, idiom) {
    var kinds = (idiom.books || []).map(function (id) {
      var b = bookOf(data, id);
      return (b && b.hintKind) || 'scene';
    });
    if (kinds.length && kinds.every(function (k) { return k === 'teaching'; })) return 'teaching';
    return 'scene';
  }

  function findReadingByHanja(data, hj) {
    var list = (data && data.idioms) || [];
    for (var i = 0; i < list.length; i++) {
      var idiom = list[i];
      if (idiom.hanja === hj) return idiom.reading;
      var aliases = idiom.aliases || [];
      for (var j = 0; j < aliases.length; j++) {
        if (aliases[j].hanja === hj) return aliases[j].reading;
      }
    }
    return '';
  }

  function matchDetail(idiom, input) {
    var key = compactReading(input);
    var hj = key.length === 0 ? compactHanja(input) : '';
    if (key.length === 4 && key === compactReading(idiom.reading)) return { via: 'reading' };
    if (hj && hj === idiom.hanja) return { via: 'hanja' };
    var aliases = idiom.aliases || [];
    for (var i = 0; i < aliases.length; i++) {
      if (key.length === 4 && key === compactReading(aliases[i].reading)) return { via: 'alias', alias: aliases[i] };
      if (hj && aliases[i].hanja && hj === aliases[i].hanja) return { via: 'alias', alias: aliases[i] };
    }
    return null;
  }

  function initialState() {
    return { rows: [], phase: 'guess', solved: false, help: 0 };
  }

  function helpLevel(state) {
    var n = state && state.help;
    if (n === 1 || n === 2 || n === 3) return n;
    return 0;
  }

  /* 힌트 2 · 첫 글자 */
  function revealChar(idiom) {
    var chars = Array.from(compactReading(idiom && idiom.reading));
    return { index: 0, char: chars[0] || '' };
  }

  /* 힌트 3 · 짝구가 없으면 첫 글자를 뺀 나머지 가운데 가장 어려운 한자 */
  function hardChar(idiom) {
    var syl = Array.from(compactReading(idiom && idiom.reading));
    var hj = Array.from(compactHanja(idiom && idiom.hanja));
    var idx = idiom && Number.isInteger(idiom.hardChar) ? idiom.hardChar : syl.length - 1;
    if (idx < 1 || idx >= syl.length) idx = syl.length - 1;
    return { index: idx, char: syl[idx] || '', hanja: hj.length === syl.length ? hj[idx] : '' };
  }

  /* 함께 보여 줄 성어가 아직 열리지 않은 날의 퀴즈 정답이면 그날이 올 때까지 숨긴다. */
  function idiomPublic(data, ref, today) {
    if (!ref) return false;
    var t = asDate(today);
    var days = (data && data.days) || [];
    for (var i = 0; i < days.length; i++) {
      var day = days[i];
      var daily = idiomById(data, day.daily);
      var game = idiomById(data, day.game);
      var isDaily = daily && ((ref.id && daily.id === ref.id) || daily.reading === ref.reading);
      var isGame = game && ((ref.id && game.id === ref.id) || game.reading === ref.reading ||
        (game.aliases || []).some(function (a) { return a.reading === ref.reading; }));
      if (isDaily && day.date > t) return false;
      if (isGame && !quizOpen(day.date, t)) return false;
    }
    return true;
  }

  function relatedHtml(data, idiom, today) {
    var list = (idiom && idiom.related) || [];
    var pair = idiom && idiom.pairHalf;
    var html = '';
    var rows = '';
    list.forEach(function (r) {
      if (!idiomPublic(data, r, today)) return;
      if (pair && pair.reading === r.reading) return;
      rows += '<li class="pul gosa-related-item"><span class="gosa-rel">' + esc(r.relation || '비슷') + '</span> ' +
        '<b>' + esc(r.reading) + '</b>' + (r.hanja ? '(' + esc(r.hanja) + ')' : '') + ' · ' + esc(r.meaning || '') + '</li>';
    });
    if (rows) {
      html += '<div class="gosa-related" data-gosa-related><div class="pul"><span class="lab">함께 알아 둘 성어</span></div>' +
        '<ul class="gosa-related-list">' + rows + '</ul></div>';
    }
    if (pair && idiomPublic(data, pair, today)) {
      var rel = '';
      list.forEach(function (r) { if (r.reading === pair.reading && r.relation) rel = r.relation; });
      html += '<div class="pul gosa-pair" data-gosa-pair><span class="lab">짝구' + (rel ? ' · ' + esc(rel) : '') + '</span>' +
        '이어지는 네 글자는 <b>' + esc(pair.reading) + '</b>' + (pair.hanja ? '(' + esc(pair.hanja) + ')' : '') + '입니다. ' +
        '여덟 글자로는 <b>' + esc(pair.fullReading || '') + '</b>' + (pair.fullHanja ? '(' + esc(pair.fullHanja) + ')' : '') + '. ' +
        esc(pair.explain || '') + '</div>';
    }
    return html;
  }

  function cloneState(state) {
    var s = state || initialState();
    return {
      rows: (s.rows || []).map(function (r) {
        return {
          text: r.text,
          syllables: (r.syllables || []).slice(),
          chos: (r.chos || []).slice(),
          marks: (r.marks || []).slice(),
          correct: !!r.correct,
          via: r.via || '',
          aliasReading: r.aliasReading || '',
          aliasHanja: r.aliasHanja || ''
        };
      }),
      phase: s.phase || 'guess',
      solved: !!s.solved,
      help: helpLevel(s)
    };
  }

  function useHelp(state) {
    var next = cloneState(state);
    if (next.phase === 'reveal' || next.help >= 3) return next;
    next.help += 1;
    return next;
  }

  function gameSolved(date) {
    var st = readState(date);
    return !!(st && (st.solved || st.phase === 'reveal'));
  }

  function submitGuess(data, idiom, state, raw) {
    var next = cloneState(state);
    if (next.phase === 'reveal') return { state: next, error: 'done' };
    var norm = normalizeInput(raw);
    if (!norm) return { state: state, error: 'empty' };
    var hit = matchDetail(idiom, norm);
    var syl = Array.from(compactReading(norm));
    var readingForGrade = '';
    if (hit) {
      readingForGrade = hit.via === 'alias' ? hit.alias.reading : idiom.reading;
      syl = Array.from(compactReading(readingForGrade));
    } else if (syl.length === 4 && compactReading(norm) === norm) {
      readingForGrade = syl.join('');
    } else if (syl.length === 0) {
      var hj = compactHanja(norm);
      if (hj.length !== 4 || hj !== norm) return { state: state, error: 'need-four' };
      readingForGrade = findReadingByHanja(data, hj);
      if (!readingForGrade) return { state: state, error: 'hanja-unknown' };
      syl = Array.from(compactReading(readingForGrade));
    } else {
      return { state: state, error: 'need-four' };
    }
    var text = syl.join('');
    if (next.rows.some(function (r) { return r.text === text; })) return { state: state, error: 'duplicate' };
    var answerChos = choseongOf(idiom.reading);
    var row = {
      text: text,
      syllables: syl,
      chos: choseongOf(text),
      marks: hit ? ['green', 'green', 'green', 'green'] : markChoseong(choseongOf(text), answerChos),
      correct: !!hit,
      via: hit ? hit.via : '',
      aliasReading: hit && hit.alias ? hit.alias.reading : '',
      aliasHanja: hit && hit.alias ? (hit.alias.hanja || '') : ''
    };
    next.rows.push(row);
    if (hit) {
      next.phase = 'reveal';
      next.solved = true;
      return { state: next, error: '' };
    }
    if (next.phase === 'guess') {
      if (next.rows.length >= 4) next.phase = 'bonus';
    } else if (next.phase === 'bonus') next.phase = 'hint1';
    else if (next.phase === 'hint1') next.phase = 'hint2';
    else if (next.phase === 'hint2') next.phase = 'reveal';
    return { state: next, error: '' };
  }

  function buttonVisible(ymd, today, start) {
    var s = asDate(ymd);
    var t = asDate(today);
    var a = start || START;
    return s >= a && s <= t;
  }

  function visibleDays(data, today) {
    var t = asDate(today);
    var start = (data && data.start) || START;
    return ((data && data.days) || []).filter(function (d) {
      return d && d.date >= start && d.date <= t;
    }).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function shiftTarget(dateStr, dir, todayStr, start) {
    var today = asDate(todayStr);
    var from = asDate(dateStr);
    var begin = start || START;
    if (dir > 0) {
      if (from < begin) return begin;
      if (from >= today) return null;
      return addDays(from, 1);
    }
    if (from > today) return today;
    if (from <= begin) return null;
    return addDays(from, -1);
  }

  function dayByDate(data, date) {
    var list = (data && data.days) || [];
    for (var i = 0; i < list.length; i++) if (list[i].date === date) return list[i];
    return null;
  }

  function figureHtml(idiom) {
    if (!idiom.image) return '';
    var src = idiom.image.indexOf('gosa/') === 0 ? idiom.image : 'gosa/' + idiom.image;
    return '<figure class="gosa-fig"><img src="' + esc(src) + '" alt="' + esc(idiom.alt || idiom.reading) + '"></figure>';
  }

  function idiomBody(data, idiom, head, no, kind, today) {
    var alias = '';
    (idiom.aliases || []).forEach(function (a) {
      alias += '<p class="gosa-note">' + esc(a.reading) + (a.hanja ? '(' + a.hanja + ')' : '') + '도 같은 말입니다.</p>';
    });
    return '<section class="card gosa" data-gosa="' + esc(kind || 'daily') + '" data-reading="' + esc(idiom.reading) + '">' +
      '<div class="head"><div class="book">' + esc(head) + '<span class="hz">' + esc(bookLabel(data, idiom)) + '</span></div>' +
      (no ? '<div class="no">' + esc(no) + '</div>' : '') + '</div>' +
      figureHtml(idiom) +
      '<div class="orig">' + esc(idiom.hanja) + '</div>' +
      '<div class="eum"><span class="lab">음</span>' + esc(idiom.reading) + '</div>' +
      '<div class="pul"><span class="lab">뜻</span>' + esc(idiom.meaning) + '</div>' +
      '<div class="pul"><span class="lab">이야기</span>' + esc(idiom.story) + '</div>' +
      alias + relatedHtml(data, idiom, today || '9999-12-31') + '</section>';
  }

  function cellsHtml(chos, marks) {
    return chos.map(function (ch, i) {
      var mark = marks ? marks[i] : '';
      var cls = mark ? ' gosa-cell ' + mark : ' gosa-tile';
      var extra = mark ? ' data-mark="' + mark + '" title="' + esc(ch + ', ' + (MARK_NAME[mark] || '')) + '"' : '';
      return '<span class="' + cls.trim() + '" data-cho="' + esc(ch) + '"' + extra + '>' + esc(ch) + '</span>';
    }).join('');
  }

  function rowsHtml(rows) {
    return rows.map(function (r) {
      var note = '';
      if (r.correct && r.via === 'alias' && r.aliasReading) {
        note = '<p class="gosa-note">' + esc(r.aliasReading) + (r.aliasHanja ? '(' + r.aliasHanja + ')' : '') + '도 같은 말입니다.</p>';
      }
      return '<div class="gosa-guess"><div class="gosa-row" role="group" aria-label="' + esc(r.text) + '">' +
        cellsHtml(r.chos, r.marks) + '</div><div class="gosa-guess-word">' + esc(r.text) + '</div>' + note + '</div>';
    }).join('');
  }

  function lockedHtml(reason, text) {
    return '<section class="card gosa" data-gosa="locked" data-reason="' + esc(reason) + '">' +
      '<div class="head"><div class="book">오늘의 고사성어</div></div>' +
      '<div class="theme-sub">' + esc(text) + '</div></section>';
  }

  function renderDay(data, date, today, state, error) {
    var day = asDate(date);
    var now = asDate(today);
    var start = (data && data.start) || START;
    if (day > now) return lockedHtml('future', '이 날은 아직 열리지 않았습니다. 고사성어는 한국 시간으로 그날까지 보여 줍니다.');
    if (day < start) return lockedHtml('before', '이 날은 고사성어가 시작되기 전입니다.');
    var entry = dayByDate(data, day);
    if (!entry) return lockedHtml('empty', '이 날은 고사성어가 아직 없습니다.');
    var daily = idiomById(data, entry.daily);
    var game = idiomById(data, entry.game);
    if (!daily || !game) return lockedHtml('empty', '이 날은 고사성어가 아직 없습니다.');
    var st = state || initialState();
    var html = idiomBody(data, daily, '오늘의 고사성어', day, 'daily', now);
    html += gameHtml(data, game, st, error || '', now);
    return html;
  }

  function gameHtml(data, idiom, state, error, today) {
    var chos = choseongOf(idiom.reading);
    var kind = hintKind(data, idiom);
    var labels = HINT_LABEL[kind] || HINT_LABEL.scene;
    var phase = state.phase || 'guess';
    var left = Math.max(0, 4 - (state.rows || []).length);
    var prompt = '떠오른 사자성어를 넣어 보세요. 남은 기회는 ' + left + '번입니다.';
    if (phase === 'bonus') prompt = '네 번 안에 못 맞혔어요. 정답을 한 번 넣어 보세요.';
    else if (phase === 'hint1' || phase === 'hint2') prompt = '힌트를 보고 정답을 넣어 보세요.';
    else if (phase === 'reveal') prompt = state.solved ? '맞혔어요.' : '힌트까지 썼어요. 정답을 엽니다.';
    var help = helpLevel(state);
    var hints = '';
    if (help >= 1 && phase !== 'reveal') {
      hints += '<div class="gosa-hint" data-help="1"><div class="lab">힌트 1 · 초성</div><div class="pul" style="border:0;padding:0;margin:0">정답의 초성은 ‘' + esc(chos.join(' ')) + '’입니다.</div></div>';
    }
    if (help >= 2 && phase !== 'reveal') {
      var one = revealChar(idiom);
      hints += '<div class="gosa-hint" data-help="2"><div class="lab">힌트 2 · 첫 글자</div><div class="pul" style="border:0;padding:0;margin:0">정답의 첫 글자는 ‘' + esc(one.char) + '’입니다.</div></div>';
    }
    if (help >= 3 && phase !== 'reveal') {
      var pair = idiom.pairHalf;
      if (pair && idiomPublic(data, pair, today || '9999-12-31')) {
        hints += '<div class="gosa-hint" data-help="3" data-help-kind="pair"><div class="lab">힌트 3 · 짝구</div><div class="pul" style="border:0;padding:0;margin:0">원래 여덟 글자가 한 짝인 성어입니다. 이어지는 네 글자는 ‘' + esc(pair.reading) + (pair.hanja ? '(' + esc(pair.hanja) + ')' : '') + '’입니다.</div></div>';
      } else {
        var hard = hardChar(idiom);
        hints += '<div class="gosa-hint" data-help="3" data-help-kind="hard"><div class="lab">힌트 3 · 어려운 한자</div><div class="pul" style="border:0;padding:0;margin:0">정답의 ' + (hard.index + 1) + '번째 글자는 ‘' +
          (hard.hanja ? esc(hard.hanja) + '(' + esc(hard.char) + ')' : esc(hard.char)) + '’입니다.</div></div>';
      }
    }
    if (phase === 'hint1' || phase === 'hint2' || phase === 'reveal') {
      hints += '<div class="gosa-hint"><div class="lab">' + esc(labels[0]) + '</div><div class="pul" style="border:0;padding:0;margin:0">' + esc(idiom.hint1) + '</div></div>';
    }
    if (phase === 'hint2' || phase === 'reveal') {
      hints += '<div class="gosa-hint"><div class="lab">' + esc(labels[1]) + '</div><div class="pul" style="border:0;padding:0;margin:0">' + esc(idiom.hint2) + '</div></div>';
    }
    var helpBtn = '';
    if (phase !== 'reveal' && help < 3) {
      helpBtn = '<button type="button" class="gosa-help" data-gosa-help>' + (help === 0 ? '힌트 보기' : '힌트 보기 · ' + (help + 1) + '단계') + '</button>';
    }
    var form = '';
    if (phase !== 'reveal') {
      form = '<form class="gosa-form" data-gosa-form>' +
        '<input data-gosa-input name="idiom" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="30" placeholder="사자성어 네 글자" aria-label="사자성어">' +
        '<button type="submit">넣기</button></form>';
    }
    var err = error ? '<p class="gosa-msg gosa-err" role="alert">' + esc(ERR[error] || error) + '</p>' : '';
    var reveal = '';
    if (phase === 'reveal') {
      reveal = '</section>' + idiomBody(data, idiom, '사자성어', state.solved ? '맞힘' : '정답', 'answer', today) +
        '<button type="button" class="gosa-retry" data-gosa-retry>다시 풀기</button>';
    }
    var msgCls = phase === 'reveal' && state.solved ? 'gosa-msg gosa-ok' : 'gosa-msg';
    return '<section class="card gosa gosa-game" data-gosa="game" data-phase="' + esc(phase) + '">' +
      '<div class="head"><div class="book">사자성어 맞추기</div><div class="no">초성</div></div>' +
      '<p class="theme-sub gosa-lead">초성 네 개를 보고, 떠오른 사자성어를 넣습니다. 색은 글자 전체가 아니라 초성입니다. ㄲ·ㄸ·ㅃ·ㅆ·ㅉ도 ㄱ·ㄷ·ㅂ·ㅅ·ㅈ과 다르게 봅니다.</p>' +
      '<div class="gosa-tiles" aria-label="초성 ' + esc(chos.join(' ')) + '">' + cellsHtml(chos) + '</div>' +
      '<p class="gosa-legend"><i class="green"></i>자리가 같음<i class="yellow"></i>다른 자리<i class="gray"></i>없음</p>' +
      rowsHtml(state.rows || []) +
      '<p class="' + msgCls + '">' + esc(prompt) + '</p>' +
      helpBtn + hints + err + form + (reveal || '</section>');
  }

  function quizOpen(date, today, solvedDates) {
    if (date < today) return true;
    if (date > today) return false;
    if (solvedDates && typeof solvedDates.has === 'function') return solvedDates.has(date);
    if (Array.isArray(solvedDates)) return solvedDates.indexOf(date) >= 0;
    return gameSolved(date);
  }

  function attachReview(el, data, date, today) {
    var review = (typeof globalThis !== 'undefined' && globalThis.GosaReview) ||
      (typeof window !== 'undefined' && window.GosaReview) || null;
    if (!review || typeof review.attach !== 'function') return;
    review.attach(el, { data: data, date: date, today: today });
  }

  function renderIndex(data, today, opts) {
    opts = opts || {};
    var now = asDate(today);
    var days = visibleDays(data, now);
    var items = days.map(function (d) {
      var idiom = idiomById(data, d.daily);
      if (!idiom) return '';
      var md = d.date.slice(5).replace('-', '.');
      var html = '<li><a href="#gosa-day/' + esc(d.date) + '" data-date="' + esc(d.date) + '">' +
        '<span class="n">' + esc(md) + '</span>' + esc(idiom.reading) +
        '<span class="b">' + esc(bookLabel(data, idiom)) + '</span></a></li>';
      var game = idiomById(data, d.game);
      if (!game) return html;
      if (quizOpen(d.date, now, opts.solvedDates)) {
        html += '<li><a href="#gosa-day/' + esc(d.date) + '/quiz" data-date="' + esc(d.date) + '" data-quiz="1">' +
          '<span class="n">' + esc(md) + '</span>' + esc(game.reading) +
          '<span class="gosa-badge">퀴즈</span>' +
          '<span class="b">' + esc(bookLabel(data, game)) + '</span></a></li>';
      } else if (d.date === now) {
        html += '<li><a href="#gosa-day/' + esc(d.date) + '/quiz" data-date="' + esc(d.date) + '" data-quiz="pending">' +
          '<span class="n">' + esc(md) + '</span>사자성어 맞추기' +
          '<span class="gosa-badge">퀴즈</span></a></li>';
      }
      return html;
    }).join('');
    return '<section class="card gosa" data-gosa="index">' +
      '<div class="head"><div class="book">고사성어 목차<span class="hz">오늘의 고사성어</span></div><div class="no">' + days.length + '일</div></div>' +
      '<div class="theme-sub">오늘까지 올라온 고사성어입니다. 성어를 누르면 그날 이야기와 게임을 봅니다. 퀴즈 성어는 지난 날이거나, 오늘 퀴즈를 푼 뒤에만 이름이 보입니다.</div>' +
      '<ul class="gosa-index">' + items + '</ul></section>';
  }

  function load(url) {
    if (cache) return Promise.resolve(cache);
    var req = url || DATA_URL;
    return fetch(req).then(function (r) {
      if (!r.ok) throw new Error('load');
      return r.json();
    }).then(function (j) {
      cache = j;
      return j;
    });
  }

  function storageKey(date) { return 'hanmadi_gosa_v1_' + date; }

  function readState(date) {
    try {
      var raw = localStorage.getItem(storageKey(date));
      if (!raw) return initialState();
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.rows) || typeof s.phase !== 'string') return initialState();
      return cloneState(s);
    } catch (e) {
      return initialState();
    }
  }

  function writeState(date, state) {
    try { localStorage.setItem(storageKey(date), JSON.stringify(state)); } catch (e) {}
  }

  function mount(el, opts) {
    opts = opts || {};
    var today = asDate(opts.today);
    var token = String(Date.now()) + Math.random();
    el.dataset.gosaToken = token;
    function alive() { return el.dataset.gosaToken === token; }
    return load(opts.dataUrl).then(function (data) {
      if (!alive()) return data;
      if (opts.mode === 'index') {
        el.innerHTML = renderIndex(data, today);
        return data;
      }
      var date = asDate(opts.date);
      var entry = dayByDate(data, date);
      var game = entry && date <= today && date >= ((data && data.start) || START) ? idiomById(data, entry.game) : null;
      var state = game ? readState(date) : initialState();
      var error = '';
      function paint(focus) {
        if (!alive()) return;
        el.innerHTML = renderDay(data, date, today, state, error);
        var form = el.querySelector('[data-gosa-form]');
        if (form && game) {
          form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var input = form.querySelector('input');
            var res = submitGuess(data, game, state, input ? input.value : '');
            error = res.error || '';
            if (!res.error) {
              state = res.state;
              writeState(date, state);
            }
            paint(true);
          });
        }
        var help = el.querySelector('[data-gosa-help]');
        if (help && game) {
          help.addEventListener('click', function () {
            state = useHelp(state);
            error = '';
            writeState(date, state);
            paint(false);
          });
        }
        var retry = el.querySelector('[data-gosa-retry]');
        if (retry) {
          retry.addEventListener('click', function () {
            state = initialState();
            error = '';
            writeState(date, state);
            paint(true);
          });
        }
        if (opts.jump === 'quiz') {
          var gameBox = el.querySelector('[data-gosa="game"]');
          if (gameBox && gameBox.scrollIntoView) gameBox.scrollIntoView({ block: 'start' });
        }
        if (focus) {
          var field = el.querySelector('[data-gosa-input]');
          if (field) field.focus();
        }
        attachReview(el, data, date, today);
      }
      paint(false);
      return data;
    }).catch(function () {
      if (!alive()) return;
      el.innerHTML = lockedHtml('error', '고사성어를 불러오지 못했습니다. 잠시 뒤에 다시 열어 주세요.');
    });
  }

  return {
    START: START,
    asDate: asDate,
    choseongOf: choseongOf,
    markChoseong: markChoseong,
    matchDetail: matchDetail,
    initialState: initialState,
    useHelp: useHelp,
    revealChar: revealChar,
    hardChar: hardChar,
    idiomPublic: idiomPublic,
    relatedHtml: relatedHtml,
    submitGuess: submitGuess,
    buttonVisible: buttonVisible,
    visibleDays: visibleDays,
    shiftTarget: shiftTarget,
    idiomById: idiomById,
    bookLabel: bookLabel,
    hintKind: hintKind,
    renderDay: renderDay,
    renderIndex: renderIndex,
    quizOpen: quizOpen,
    gameSolved: gameSolved,
    load: load,
    mount: mount
  };
});
