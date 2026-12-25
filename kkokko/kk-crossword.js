/* 매일 꼬꼬상식 — 주간 종합 낱말퀴즈(테스트).
   전역 이름은 KKokkoCrossword 하나. 지난 주 꼬꼬상식 낱말로 되새김질합니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokkoCrossword = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function choseong(ch) {
    var code = String(ch || '').charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return ch || '';
    return CHO[Math.floor(code / 588)];
  }

  function storageKey(weekId, boardId) {
    return 'kkokko_crossword_' + weekId + '_' + boardId;
  }

  function isOpen(ch) { return ch && ch !== '.'; }

  function cellAt(board, r, c) {
    if (!board || r < 0 || c < 0 || r >= board.size || c >= board.size) return null;
    var ch = board.grid[r].charAt(c);
    return isOpen(ch) ? ch : null;
  }

  function wordAt(board, r, c, dir) {
    var words = board.words || [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w.dir !== dir) continue;
      var dr = dir === 'down' ? 1 : 0;
      var dc = dir === 'across' ? 1 : 0;
      for (var k = 0; k < w.answer.length; k++) {
        if (w.row + dr * k === r && w.col + dc * k === c) return w;
      }
    }
    return null;
  }

  function wordsThrough(board, r, c) {
    return {
      across: wordAt(board, r, c, 'across'),
      down: wordAt(board, r, c, 'down')
    };
  }

  function numberMap(board) {
    var map = {};
    (board.words || []).forEach(function (w) {
      map[w.row + ',' + w.col] = w.num;
    });
    return map;
  }

  function emptyFill(board) {
    var fill = [];
    for (var r = 0; r < board.size; r++) {
      var row = [];
      for (var c = 0; c < board.size; c++) row.push('');
      fill.push(row);
    }
    return fill;
  }

  function loadState(weekId, board) {
    var state = { fill: emptyFill(board), solved: false, showCho: false };
    try {
      var raw = localStorage.getItem(storageKey(weekId, board.id));
      if (!raw) return state;
      var saved = JSON.parse(raw);
      if (saved && Array.isArray(saved.fill) && saved.fill.length === board.size) state.fill = saved.fill;
      state.solved = !!saved.solved;
      state.showCho = !!saved.showCho;
    } catch (e) {}
    return state;
  }

  function saveState(weekId, board, state) {
    try {
      localStorage.setItem(storageKey(weekId, board.id), JSON.stringify({
        fill: state.fill,
        solved: !!state.solved,
        showCho: !!state.showCho
      }));
    } catch (e) {}
  }

  function boardSolved(board, fill) {
    for (var r = 0; r < board.size; r++) {
      for (var c = 0; c < board.size; c++) {
        var ans = cellAt(board, r, c);
        if (!ans) continue;
        if ((fill[r][c] || '') !== ans) return false;
      }
    }
    return true;
  }

  function pick(data, opts) {
    opts = opts || {};
    if (!data || !Array.isArray(data.boards) || !data.boards.length) return null;
    var today = opts.today;
    if (opts.view === 'day') return null;
    if (today && data.week_end && today < data.week_end) return null;
    return data;
  }

  function html(data, opts) {
    opts = opts || {};
    if (!data) return '';
    var tabs = data.boards.map(function (b, i) {
      return '<button type="button" class="kk-cw-tab' + (i === 0 ? ' kk-cw-tab-on' : '') + '" data-kk-cw-tab="' + esc(b.id) + '">' + esc(b.label) + '</button>';
    }).join('');
    return '<section class="kk-cw" id="kk-crossword" aria-label="' + esc(data.title || '주간 종합 낱말퀴즈') + '">' +
      '<h3 class="kk-cw-title">' + esc(data.title || '주간 종합 낱말퀴즈') +
        (data.badge ? ' <span class="kk-cw-badge">' + esc(data.badge) + '</span>' : '') +
      '</h3>' +
      '<p class="kk-cw-intro">' + esc(data.intro || '') + '</p>' +
      '<div class="kk-cw-tabs" role="tablist">' + tabs + '</div>' +
      '<div class="kk-cw-clue" data-kk-cw-clue>칸을 누르면 문제가 나와요.</div>' +
      '<div class="kk-cw-grid-wrap"><div class="kk-cw-grid" data-kk-cw-grid></div></div>' +
      '<label class="kk-cw-type-lab" for="kk-cw-type">글자 넣기</label>' +
      '<input id="kk-cw-type" class="kk-cw-type" data-kk-cw-type type="text" inputmode="text" autocomplete="off" maxlength="8" placeholder="한글을 입력하세요">' +
      '<div class="kk-cw-tools">' +
        '<button type="button" class="kk-cw-btn" data-kk-cw-cho>초성 힌트</button>' +
        '<button type="button" class="kk-cw-btn" data-kk-cw-letter>한 글자 힌트</button>' +
        '<button type="button" class="kk-cw-btn" data-kk-cw-check-word>단어 확인</button>' +
        '<button type="button" class="kk-cw-btn" data-kk-cw-check-all>전체 확인</button>' +
        '<button type="button" class="kk-cw-btn" data-kk-cw-reset>초기화</button>' +
      '</div>' +
      '<p class="kk-cw-msg" data-kk-cw-msg hidden></p>' +
      '<div class="kk-cw-done" data-kk-cw-done hidden>참 잘 맞혔어요. 이번 주 꼬꼬상식을 다시 떠올려 보셨네요.</div>' +
      '</section>';
  }

  function setJumpVisible(on) {
    if (typeof document === 'undefined') return;
    var a = document.querySelector('.kks-crossword-jump');
    if (!a) return;
    if (on) a.removeAttribute('hidden');
    else a.setAttribute('hidden', '');
  }

  var jumpBound = false;
  function bindJump() {
    if (jumpBound || typeof document === 'undefined') return;
    jumpBound = true;
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a.kks-crossword-jump') : null;
      if (!a) return;
      ev.preventDefault();
      var t = document.getElementById('kk-crossword');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function bind(node, data) {
    var boardId = data.boards[0].id;
    var board = data.boards[0];
    var state = loadState(data.id, board);
    var sel = firstOpen(board);
    var dir = wordsThrough(board, sel.r, sel.c).across ? 'across' : 'down';
    var gridEl = node.querySelector('[data-kk-cw-grid]');
    var clueEl = node.querySelector('[data-kk-cw-clue]');
    var msgEl = node.querySelector('[data-kk-cw-msg]');
    var doneEl = node.querySelector('[data-kk-cw-done]');
    var typeEl = node.querySelector('[data-kk-cw-type]');

    function firstOpen(b) {
      for (var r = 0; r < b.size; r++) {
        for (var c = 0; c < b.size; c++) {
          if (cellAt(b, r, c)) return { r: r, c: c };
        }
      }
      return { r: 0, c: 0 };
    }

    function currentWord() {
      var pair = wordsThrough(board, sel.r, sel.c);
      return pair[dir] || pair.across || pair.down;
    }

    function paint() {
      var nums = numberMap(board);
      var word = currentWord();
      var htmlGrid = '';
      gridEl.style.gridTemplateColumns = 'repeat(' + board.size + ', 1fr)';
      for (var r = 0; r < board.size; r++) {
        for (var c = 0; c < board.size; c++) {
          var ans = cellAt(board, r, c);
          if (!ans) {
            htmlGrid += '<div class="kk-cw-cell kk-cw-block" aria-hidden="true"></div>';
            continue;
          }
          var inWord = false;
          if (word) {
            var dr = word.dir === 'down' ? 1 : 0;
            var dc = word.dir === 'across' ? 1 : 0;
            for (var k = 0; k < word.answer.length; k++) {
              if (word.row + dr * k === r && word.col + dc * k === c) inWord = true;
            }
          }
          var cls = 'kk-cw-cell';
          if (inWord) cls += ' kk-cw-inword';
          if (sel.r === r && sel.c === c) cls += ' kk-cw-sel';
          var num = nums[r + ',' + c] ? '<span class="kk-cw-num">' + nums[r + ',' + c] + '</span>' : '';
          var val = state.fill[r][c] || '';
          var hint = (!val && state.showCho) ? '<span class="kk-cw-cho">' + esc(choseong(ans)) + '</span>' : '';
          htmlGrid += '<button type="button" class="' + cls + '" data-kk-cw-r="' + r + '" data-kk-cw-c="' + c + '">' +
            num + hint + '<span class="kk-cw-letter">' + esc(val) + '</span></button>';
        }
      }
      gridEl.innerHTML = htmlGrid;
      if (word) {
        clueEl.textContent = (word.dir === 'across' ? '가로 ' : '세로 ') + word.num + '. ' + word.clue;
      }
      var solved = boardSolved(board, state.fill);
      state.solved = solved;
      doneEl.hidden = !solved;
      saveState(data.id, board, state);
    }

    function say(text, ok) {
      msgEl.hidden = !text;
      msgEl.textContent = text || '';
      msgEl.className = 'kk-cw-msg' + (ok === true ? ' kk-cw-ok' : ok === false ? ' kk-cw-no' : '');
    }

    function moveNext() {
      var word = currentWord();
      if (!word) return;
      var dr = word.dir === 'down' ? 1 : 0;
      var dc = word.dir === 'across' ? 1 : 0;
      var idx = word.dir === 'across' ? sel.c - word.col : sel.r - word.row;
      if (idx < word.answer.length - 1) {
        sel = { r: word.row + dr * (idx + 1), c: word.col + dc * (idx + 1) };
      }
    }

    function putLetter(ch) {
      if (!ch) return;
      state.fill[sel.r][sel.c] = ch;
      moveNext();
      paint();
      if (typeEl) typeEl.value = '';
    }

    function switchBoard(id) {
      var next = data.boards.filter(function (b) { return b.id === id; })[0];
      if (!next) return;
      board = next;
      boardId = next.id;
      state = loadState(data.id, board);
      sel = firstOpen(board);
      dir = wordsThrough(board, sel.r, sel.c).across ? 'across' : 'down';
      var tabs = node.querySelectorAll('[data-kk-cw-tab]');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('kk-cw-tab-on', tabs[i].getAttribute('data-kk-cw-tab') === boardId);
      }
      say('');
      paint();
    }

    paint();

    node.addEventListener('click', function (ev) {
      var tab = ev.target.closest ? ev.target.closest('[data-kk-cw-tab]') : null;
      if (tab) {
        switchBoard(tab.getAttribute('data-kk-cw-tab'));
        return;
      }
      var cell = ev.target.closest ? ev.target.closest('[data-kk-cw-r]') : null;
      if (cell) {
        var r = Number(cell.getAttribute('data-kk-cw-r'));
        var c = Number(cell.getAttribute('data-kk-cw-c'));
        if (sel.r === r && sel.c === c) {
          var pair = wordsThrough(board, r, c);
          if (pair.across && pair.down) dir = dir === 'across' ? 'down' : 'across';
        } else {
          sel = { r: r, c: c };
          var now = wordsThrough(board, r, c);
          if (!now[dir]) dir = now.across ? 'across' : 'down';
        }
        paint();
        if (typeEl) typeEl.focus();
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-kk-cw-cho]')) {
        state.showCho = !state.showCho;
        say(state.showCho ? '빈칸에 초성을 보여 드려요.' : '초성 힌트를 접었어요.');
        paint();
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-kk-cw-letter]')) {
        var w = currentWord();
        if (!w) return;
        var dr = w.dir === 'down' ? 1 : 0;
        var dc = w.dir === 'across' ? 1 : 0;
        for (var i = 0; i < w.answer.length; i++) {
          var rr = w.row + dr * i, cc = w.col + dc * i;
          if (state.fill[rr][cc] !== w.answer.charAt(i)) {
            state.fill[rr][cc] = w.answer.charAt(i);
            say('한 글자를 채워 드렸어요.');
            paint();
            return;
          }
        }
        say('이 단어는 이미 맞아요.', true);
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-kk-cw-check-word]')) {
        var cw = currentWord();
        if (!cw) return;
        var ok = true;
        var drow = cw.dir === 'down' ? 1 : 0;
        var dcol = cw.dir === 'across' ? 1 : 0;
        for (var j = 0; j < cw.answer.length; j++) {
          if (state.fill[cw.row + drow * j][cw.col + dcol * j] !== cw.answer.charAt(j)) ok = false;
        }
        say(ok ? '이 단어는 맞아요.' : '아직 다른 글자가 있어요.', ok);
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-kk-cw-check-all]')) {
        var all = boardSolved(board, state.fill);
        say(all ? '모두 맞혔어요.' : '아직 비었거나 다른 칸이 있어요.', all);
        paint();
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-kk-cw-reset]')) {
        state.fill = emptyFill(board);
        state.solved = false;
        state.showCho = false;
        say('이 판을 비웠어요.');
        paint();
      }
    });

    if (typeEl) {
      typeEl.addEventListener('input', function () {
        var v = String(typeEl.value || '').normalize('NFC');
        var last = '';
        for (var i = 0; i < v.length; i++) {
          if (/[가-힣]/.test(v.charAt(i))) last = v.charAt(i);
        }
        if (last) putLetter(last);
      });
      typeEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Backspace' && !typeEl.value) {
          ev.preventDefault();
          if (state.fill[sel.r][sel.c]) state.fill[sel.r][sel.c] = '';
          else {
            var word = currentWord();
            if (word) {
              var dr = word.dir === 'down' ? -1 : 0;
              var dc = word.dir === 'across' ? -1 : 0;
              var nr = sel.r + dr, nc = sel.c + dc;
              if (cellAt(board, nr, nc)) {
                sel = { r: nr, c: nc };
                state.fill[nr][nc] = '';
              }
            }
          }
          paint();
        } else if (ev.key === 'ArrowRight') { sel.c = Math.min(board.size - 1, sel.c + 1); if (!cellAt(board, sel.r, sel.c)) sel.c--; paint(); }
        else if (ev.key === 'ArrowLeft') { sel.c = Math.max(0, sel.c - 1); if (!cellAt(board, sel.r, sel.c)) sel.c++; paint(); }
        else if (ev.key === 'ArrowDown') { sel.r = Math.min(board.size - 1, sel.r + 1); if (!cellAt(board, sel.r, sel.c)) sel.r--; paint(); }
        else if (ev.key === 'ArrowUp') { sel.r = Math.max(0, sel.r - 1); if (!cellAt(board, sel.r, sel.c)) sel.r++; paint(); }
      });
    }
  }

  function attach(el, data, result) {
    if (!el) return null;
    var old = el.querySelector('.kk-cw');
    if (old) old.parentNode.removeChild(old);
    var item = pick(data, {
      today: result && result.today,
      view: result && result.view
    });
    if (!item) {
      setJumpVisible(false);
      return null;
    }
    var box = document.createElement('div');
    box.innerHTML = html(item, { today: result && result.today });
    var node = box.firstElementChild;
    var hq = el.querySelector('.kk-hq');
    var slot = el.querySelector('.kk-game-slot');
    if (hq) hq.insertAdjacentElement('afterend', node);
    else if (slot) slot.insertAdjacentElement('beforebegin', node);
    else el.appendChild(node);
    setJumpVisible(true);
    bindJump();
    bind(node, item);
    return item;
  }

  return {
    pick: pick,
    html: html,
    attach: attach,
    choseong: choseong,
    cellAt: cellAt,
    wordAt: wordAt,
    boardSolved: boardSolved,
    setJumpVisible: setJumpVisible
  };
});
