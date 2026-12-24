/* 사자성어 되새김 전시.
   오늘까지 공개된 성어만 쓰고, 오늘 퀴즈 정답은 푼 뒤에만 넣는다. */
(function (root, factory) {
  var gosa = root && root.Gosa;
  if (!gosa && typeof require === 'function') {
    try { gosa = require('./gosa.js'); } catch (e) { gosa = null; }
  }
  var api = factory(gosa);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GosaReview = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Gosa) {
  var NEED = 5;
  var TILES = 20;
  var COLORS = [
    { id: 'c1', bg: '#1f6b4a', fg: '#ffffff', name: '초록' },
    { id: 'c2', bg: '#1d5f8f', fg: '#ffffff', name: '파랑' },
    { id: 'c3', bg: '#8a3d6d', fg: '#ffffff', name: '자주' },
    { id: 'c4', bg: '#b35a12', fg: '#ffffff', name: '주황' },
    { id: 'c5', bg: '#4f3d86', fg: '#ffffff', name: '보라' }
  ];
  var session = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function compactReading(s) {
    return Array.from(String(s || '').normalize('NFC')).filter(function (ch) {
      var c = ch.codePointAt(0);
      return c >= 0xAC00 && c <= 0xD7A3;
    }).join('');
  }

  function isCleanReading(idiom) {
    var reading = compactReading(idiom && idiom.reading);
    return reading.length === 4 && reading === String(idiom.reading || '');
  }

  function quizIsOpen(date, today, solvedDates) {
    if (Gosa && typeof Gosa.quizOpen === 'function') return Gosa.quizOpen(date, today, solvedDates);
    if (date < today) return true;
    if (date > today) return false;
    if (solvedDates && typeof solvedDates.has === 'function') return solvedDates.has(date);
    if (Array.isArray(solvedDates)) return solvedDates.indexOf(date) >= 0;
    return false;
  }

  function idiomHref(entry) {
    if (!entry || !entry.date) return '#gosa';
    return entry.kind === 'quiz'
      ? '#gosa-day/' + entry.date + '/quiz'
      : '#gosa-day/' + entry.date;
  }

  function eligibleIdioms(data, today, solvedDates) {
    if (!Gosa) return [];
    var now = Gosa.asDate(today);
    var days = Gosa.visibleDays(data, now);
    var out = [];
    days.forEach(function (day) {
      var daily = Gosa.idiomById(data, day.daily);
      if (daily && isCleanReading(daily)) {
        out.push({
          id: daily.id,
          reading: daily.reading,
          date: day.date,
          kind: 'daily',
          hintUse: daily.hintUse || '',
          href: idiomHref({ date: day.date, kind: 'daily' })
        });
      }
      var game = Gosa.idiomById(data, day.game);
      if (game && isCleanReading(game) && quizIsOpen(day.date, now, solvedDates)) {
        out.push({
          id: game.id,
          reading: game.reading,
          date: day.date,
          kind: 'quiz',
          hintUse: game.hintUse || '',
          href: idiomHref({ date: day.date, kind: 'quiz' })
        });
      }
    });
    return out;
  }

  function rngOrRandom(rng) {
    return typeof rng === 'function' ? rng : Math.random;
  }

  function shuffle(list, rng) {
    var rand = rngOrRandom(rng);
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function pickEntries(pool, rng) {
    if (!pool || pool.length < NEED) return [];
    return shuffle(pool, rng).slice(0, NEED);
  }

  function buildTiles(entries, rng) {
    var tiles = [];
    (entries || []).forEach(function (entry, idiomIndex) {
      Array.from(entry.reading).forEach(function (ch, pos) {
        tiles.push({
          id: 't' + idiomIndex + '-' + pos,
          ch: ch,
          locked: false,
          color: null,
          idiomId: null
        });
      });
    });
    return shuffle(tiles, rng).map(function (tile, index) {
      return {
        id: 't' + index,
        ch: tile.ch,
        locked: false,
        color: null,
        idiomId: null
      };
    });
  }

  function initialBoard(pool, rng) {
    var entries = pickEntries(pool, rng).map(function (entry, index) {
      return {
        id: entry.id,
        reading: entry.reading,
        date: entry.date,
        kind: entry.kind,
        hintUse: entry.hintUse || '',
        href: entry.href || idiomHref(entry),
        color: COLORS[index]
      };
    });
    return {
      entries: entries,
      tiles: buildTiles(entries, rng),
      selected: [],
      solved: {},
      message: '타일 네 개를 순서대로 눌러 사자성어를 만드세요.',
      wrong: false,
      hint: null,
      done: false
    };
  }

  function cloneBoard(board) {
    var src = board || initialBoard([]);
    return {
      entries: (src.entries || []).map(function (entry) {
        return {
          id: entry.id,
          reading: entry.reading,
          date: entry.date,
          kind: entry.kind,
          hintUse: entry.hintUse || '',
          href: entry.href,
          color: entry.color
        };
      }),
      tiles: (src.tiles || []).map(function (tile) {
        return {
          id: tile.id,
          ch: tile.ch,
          locked: !!tile.locked,
          color: tile.color || null,
          idiomId: tile.idiomId || null
        };
      }),
      selected: (src.selected || []).slice(),
      solved: Object.assign({}, src.solved || {}),
      message: src.message || '',
      wrong: !!src.wrong,
      hint: src.hint ? { idiomId: src.hint.idiomId, text: src.hint.text, first: src.hint.first } : null,
      done: !!src.done
    };
  }

  function tileById(board, id) {
    var tiles = (board && board.tiles) || [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].id === id) return tiles[i];
    return null;
  }

  function selectedReading(board) {
    return (board.selected || []).map(function (id) {
      var tile = tileById(board, id);
      return tile ? tile.ch : '';
    }).join('');
  }

  function findMatch(board, reading) {
    var entries = (board && board.entries) || [];
    for (var i = 0; i < entries.length; i++) {
      if (!board.solved[entries[i].id] && entries[i].reading === reading) return entries[i];
    }
    return null;
  }

  function remainingEntries(board) {
    return ((board && board.entries) || []).filter(function (entry) {
      return !board.solved[entry.id];
    });
  }

  function applyMatch(board, entry) {
    var next = cloneBoard(board);
    var color = entry.color || COLORS[0];
    next.selected.forEach(function (id) {
      var tile = tileById(next, id);
      if (!tile) return;
      tile.locked = true;
      tile.color = color;
      tile.idiomId = entry.id;
    });
    next.solved[entry.id] = color.id;
    next.selected = [];
    next.wrong = false;
    next.hint = null;
    next.done = remainingEntries(next).length === 0;
    next.message = next.done
      ? '다섯 성어를 모두 찾았습니다. 흐린 성어만 뜻을 열어 보세요.'
      : '찾았습니다. 같은 색으로 남겨 둡니다.';
    return next;
  }

  function selectTile(board, tileId) {
    var next = cloneBoard(board);
    if (next.done) return next;
    var tile = tileById(next, tileId);
    if (!tile || tile.locked) return next;
    var at = next.selected.indexOf(tileId);
    next.wrong = false;
    if (at >= 0) {
      next.selected.splice(at, 1);
      next.message = next.selected.length
        ? '고른 글자: ' + selectedReading(next)
        : '타일 네 개를 순서대로 눌러 사자성어를 만드세요.';
      return next;
    }
    if (next.selected.length >= 4) return next;
    next.selected.push(tileId);
    if (next.selected.length < 4) {
      next.message = '고른 글자: ' + selectedReading(next);
      return next;
    }
    var reading = selectedReading(next);
    var hit = findMatch(next, reading);
    if (hit) return applyMatch(next, hit);
    next.selected = [];
    next.wrong = true;
    next.message = '아직 이 판의 성어가 아닙니다. 다시 골라 보세요.';
    return next;
  }

  function hintText(entry) {
    var text = String((entry && entry.hintUse) || '').trim();
    if (text && entry.reading && text.indexOf(entry.reading) < 0) return text;
    return '남은 성어 하나가 어떤 때 쓰이는지 떠올려 보세요. 시작 글자 타일을 표시했습니다.';
  }

  function useHint(board) {
    var next = cloneBoard(board);
    if (next.done) return next;
    var left = remainingEntries(next);
    if (!left.length) return next;
    var entry = left[0];
    next.hint = {
      idiomId: entry.id,
      text: hintText(entry),
      first: Array.from(entry.reading)[0] || ''
    };
    next.wrong = false;
    next.message = '힌트를 열었습니다. 표시된 시작 글자부터 이어 보세요.';
    return next;
  }

  function colorById(id) {
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].id === id) return COLORS[i];
    return null;
  }

  function tileHtml(board, tile) {
    var selectedAt = board.selected.indexOf(tile.id);
    var selected = selectedAt >= 0;
    var color = tile.color || (tile.locked && tile.idiomId && board.entries.filter(function (e) { return e.id === tile.idiomId; })[0] || {}).color;
    var hintOn = !!(board.hint && !tile.locked && board.hint.first && tile.ch === board.hint.first);
    var cls = 'gosa-review-tile';
    if (tile.locked) cls += ' locked';
    if (selected) cls += ' selected';
    if (hintOn) cls += ' hint';
    var style = '';
    if (tile.locked && color) {
      style = ' style="background:' + esc(color.bg) + ';color:' + esc(color.fg) + ';border-color:' + esc(color.bg) + '"';
    }
    var order = selected ? '<span class="gosa-review-ord">' + (selectedAt + 1) + '</span>' : '';
    return '<button type="button" class="' + cls + '" data-review-tile="' + esc(tile.id) + '"' +
      (tile.locked ? ' disabled' : '') +
      ' aria-pressed="' + (selected ? 'true' : 'false') + '"' +
      ' aria-label="' + esc(tile.ch + (tile.locked ? ', 맞춤' : selected ? ', ' + (selectedAt + 1) + '번째 선택' : '')) + '"' +
      style + '>' + order + esc(tile.ch) + '</button>';
  }

  function exhibitLead() {
    return '스무 개의 한글 타일에서 오늘까지 배운 사자성어 다섯 개를 찾습니다. ' +
      '성어가 백 개 넘게 쌓이면 정식으로 열 되새김 게임의 미리보기이며, 지금도 바로 풀어 볼 수 있습니다.';
  }

  function renderUnavailable() {
    return '<section class="card gosa gosa-review" data-gosa="review" data-review="wait">' +
      '<div class="head"><div class="book">사자성어 되새김<span class="hz">미리보기</span></div>' +
      '<div class="no"><span class="gosa-badge">전시</span></div></div>' +
      '<p class="theme-sub gosa-lead">' + esc(exhibitLead()) + '</p>' +
      '<p class="gosa-msg">오늘까지 공개된 성어가 다섯 개가 되면 이 판이 열립니다.</p></section>';
  }

  function solvedListHtml(board) {
    if (!board.done) return '';
    var items = board.entries.map(function (entry) {
      var color = entry.color || COLORS[0];
      return '<li class="gosa-review-solved" data-review-solved="' + esc(entry.id) + '">' +
        '<span class="gosa-review-chip" style="background:' + esc(color.bg) + ';color:' + esc(color.fg) + '">' +
        esc(entry.reading) + '</span>' +
        '<a class="gosa-review-mean" href="' + esc(entry.href) + '" data-review-mean="' + esc(entry.id) + '">뜻 보러 가기</a></li>';
    }).join('');
    return '<div class="gosa-review-done" data-review-done="1">' +
      '<ul class="gosa-review-list">' + items + '</ul></div>';
  }

  function renderBoard(board) {
    if (!board || !board.entries || board.entries.length < NEED || !board.tiles || board.tiles.length !== TILES) {
      return renderUnavailable();
    }
    var hint = '';
    if (board.hint) {
      hint = '<div class="gosa-hint" data-review-hint="1"><div class="lab">힌트 · 쓰임</div>' +
        '<div class="pul" style="border:0;padding:0;margin:0">' + esc(board.hint.text) + '</div></div>';
    }
    var shake = board.wrong ? ' gosa-review-shake' : '';
    var hintBtn = board.done ? '' : '<button type="button" class="gosa-help" data-review-hint-btn>힌트 보기</button>';
    return '<section class="card gosa gosa-review" data-gosa="review" data-review="play">' +
      '<div class="head"><div class="book">사자성어 되새김<span class="hz">미리보기</span></div>' +
      '<div class="no"><span class="gosa-badge">전시</span></div></div>' +
      '<p class="theme-sub gosa-lead">' + esc(exhibitLead()) + '</p>' +
      '<div class="gosa-review-board' + shake + '" role="group" aria-label="한글 타일 스무 개">' +
      board.tiles.map(function (tile) { return tileHtml(board, tile); }).join('') +
      '</div>' +
      '<p class="gosa-msg' + (board.wrong ? ' gosa-err' : board.done ? ' gosa-ok' : '') + '" data-review-msg role="status">' +
      esc(board.message) + '</p>' +
      hint + hintBtn +
      '<button type="button" class="gosa-retry" data-review-new>새 판 섞기</button>' +
      solvedListHtml(board) +
      '</section>';
  }

  function todaySolvedDates(today) {
    if (Gosa && typeof Gosa.gameSolved === 'function' && Gosa.gameSolved(today)) return [today];
    return [];
  }

  function ensureSession(data, today, rng) {
    var solved = todaySolvedDates(today);
    var pool = eligibleIdioms(data, today, solved);
    var key = today + '|' + pool.map(function (e) { return e.id; }).join(',');
    if (session && session.today === today && session.board) {
      var stillOk = session.board.entries.every(function (entry) {
        return pool.some(function (item) { return item.id === entry.id; });
      });
      if (stillOk) {
        session.key = key;
        session.pool = pool;
        return session;
      }
    }
    session = {
      key: key,
      today: today,
      pool: pool,
      board: pool.length >= NEED ? initialBoard(pool, rng) : null
    };
    return session;
  }

  function bind(section, data, today) {
    if (!section) return;
    section.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!btn || !section.contains(btn)) return;
      var current = ensureSession(data, today);
      if (btn.hasAttribute('data-review-new')) {
        current.board = current.pool.length >= NEED ? initialBoard(current.pool) : null;
        paintSection(section, data, today);
        return;
      }
      if (!current.board) return;
      if (btn.hasAttribute('data-review-hint-btn')) {
        current.board = useHint(current.board);
        paintSection(section, data, today);
        return;
      }
      var tileId = btn.getAttribute('data-review-tile');
      if (!tileId) return;
      current.board = selectTile(current.board, tileId);
      paintSection(section, data, today);
    });
  }

  function paintSection(section, data, today) {
    var current = ensureSession(data, today);
    var html = current.board ? renderBoard(current.board) : renderUnavailable();
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var next = wrap.firstChild;
    section.replaceWith(next);
    bind(next, data, today);
    if (current.board && current.board.wrong) {
      current.board.wrong = false;
    }
  }

  function attach(el, opts) {
    opts = opts || {};
    if (!el || !opts.data) return null;
    var today = Gosa ? Gosa.asDate(opts.today) : String(opts.today || '');
    var date = Gosa ? Gosa.asDate(opts.date || today) : String(opts.date || today);
    var start = (opts.data && opts.data.start) || (Gosa && Gosa.START) || '2026-12-16';
    if (date < start || date > today) return null;
    var current = ensureSession(opts.data, today, opts.rng);
    var html = current.board ? renderBoard(current.board) : renderUnavailable();
    el.insertAdjacentHTML('beforeend', html);
    var section = el.querySelector('[data-gosa="review"]');
    bind(section, opts.data, today);
    return current.board;
  }

  return {
    NEED: NEED,
    TILES: TILES,
    COLORS: COLORS,
    eligibleIdioms: eligibleIdioms,
    pickEntries: pickEntries,
    buildTiles: buildTiles,
    initialBoard: initialBoard,
    selectTile: selectTile,
    useHint: useHint,
    renderBoard: renderBoard,
    renderUnavailable: renderUnavailable,
    idiomHref: idiomHref,
    attach: attach,
    isCleanReading: isCleanReading
  };
});
