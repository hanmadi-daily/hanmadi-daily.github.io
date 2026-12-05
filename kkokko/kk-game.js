/* 매일 꼬꼬상식 — 내일 단어 스무고개.
   전역 이름은 KKokkoGame 하나. 정답은 소금 친 SHA-256 해시만 읽습니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokkoGame = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var START_LEFT = 20;
  var STORAGE_PREFIX = 'kkokko_smu_';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function normalize(s) {
    return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, '').trim().toLowerCase();
  }

  function hexOf(buf) {
    var a = new Uint8Array(buf);
    var out = '';
    for (var i = 0; i < a.length; i++) out += a[i].toString(16).padStart(2, '0');
    return out;
  }

  function getCrypto() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    return null;
  }

  function hashAnswer(salt, word) {
    var payload = String(salt) + '\n' + normalize(word);
    var c = getCrypto();
    if (!c) return Promise.reject(new Error('no crypto.subtle'));
    var bytes = new TextEncoder().encode(payload);
    return c.subtle.digest('SHA-256', bytes).then(hexOf);
  }

  function checkAnswer(salt, hashes, guess) {
    if (!guess || !normalize(guess)) return Promise.resolve(false);
    return hashAnswer(salt, guess).then(function (h) {
      return (hashes || []).indexOf(h) !== -1;
    });
  }

  function freshState() {
    return { left: START_LEFT, hintCount: 1, won: false, fail: false, guess: '', used: 0 };
  }

  function loadState(date) {
    try {
      var raw = localStorage.getItem(STORAGE_PREFIX + date);
      if (!raw) return freshState();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return freshState();
      return {
        left: Math.max(0, Math.min(START_LEFT, +s.left || 0)),
        hintCount: Math.max(1, +s.hintCount || 1),
        won: !!s.won,
        fail: !!s.fail,
        guess: typeof s.guess === 'string' ? s.guess : '',
        used: Math.max(0, +s.used || 0)
      };
    } catch (e) {
      return freshState();
    }
  }

  function saveState(date, state) {
    try {
      localStorage.setItem(STORAGE_PREFIX + date, JSON.stringify({
        left: state.left,
        hintCount: state.hintCount,
        won: !!state.won,
        fail: !!state.fail,
        guess: state.guess || '',
        used: state.used || 0
      }));
    } catch (e) {}
  }

  function revealHint(state, totalHints) {
    if (state.won || state.fail || state.left <= 0) return state;
    if (state.hintCount >= totalHints) return state;
    state.hintCount += 1;
    state.left -= 1;
    if (state.left <= 0) state.fail = true;
    return state;
  }

  function applyWrong(state) {
    if (state.won || state.fail || state.left <= 0) return state;
    state.left -= 1;
    if (state.left <= 0) state.fail = true;
    return state;
  }

  function applyWin(state, word) {
    state.won = true;
    state.fail = false;
    state.guess = word;
    state.used = START_LEFT - state.left;
    return state;
  }

  function winMessage(state) {
    if (state.used <= 0) return '딩동댕! 한 고개도 안 쓰고 맞히셨어요!';
    return '딩동댕! ' + state.used + '고개 만에 맞히셨어요!';
  }

  function boxHtml(day, state, message, kind) {
    var hints = (day.hints || []).slice(0, state.hintCount);
    var hintLis = hints.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('');
    var canHint = !state.won && !state.fail && state.left > 0 && state.hintCount < (day.hints || []).length;
    var canGuess = !state.won && !state.fail && state.left > 0;
    var msg = message || '';
    if (!msg && state.won) msg = winMessage(state) + (state.guess ? ' 정답은 ‘' + state.guess + '’예요.' : '');
    if (!msg && state.fail) msg = '내일 0시에 정답이 열려요.';
    var msgCls = state.won ? ' kk-game-ok' : (state.fail || kind === 'no' ? ' kk-game-no' : '');
    var form = canGuess
      ? '<form class="kk-game-form" action="#">' +
        '<label class="kk-game-lab" for="kk-game-q">내일 단어</label>' +
        '<input id="kk-game-q" name="q" type="text" inputmode="text" autocomplete="off" maxlength="40" placeholder="내일 단어는?">' +
        '<button type="submit" class="kk-btn kk-btn-main">맞춰 보기</button>' +
        '</form>'
      : '';
    var more = canHint
      ? '<button type="button" class="kk-btn" data-kk-hint>실마리 하나 더</button>'
      : '';
    return '<section class="kk-game" aria-label="내일 단어 스무고개">' +
      '<h3 class="kk-game-title">내일 단어 스무고개</h3>' +
      '<p class="kk-game-sub">내일 카드는 0시에 열려요. 그 전에 단어를 맞춰 보세요.</p>' +
      '<p class="kk-game-left" aria-live="polite">남은 고개 <strong>' + state.left + '</strong></p>' +
      '<div class="kk-game-hints"><h4>실마리</h4><ol>' + hintLis + '</ol></div>' +
      '<div class="kk-game-actions">' + more + form + '</div>' +
      (msg ? '<p class="kk-game-msg' + msgCls + '" aria-live="polite">' + esc(msg) + '</p>' : '') +
      '</section>';
  }

  function paint(slot, day, state, message, kind) {
    slot.innerHTML = boxHtml(day, state, message, kind);
    slot.hidden = false;
  }

  function bind(slot, salt, date, day, state) {
    var hintBtn = slot.querySelector('[data-kk-hint]');
    if (hintBtn) {
      hintBtn.addEventListener('click', function () {
        revealHint(state, (day.hints || []).length);
        saveState(date, state);
        var note = state.fail ? '' : '실마리를 하나 더 열었어요. 고개가 하나 줄었어요.';
        paint(slot, day, state, note, state.fail ? 'no' : '');
        bind(slot, salt, date, day, state);
      });
    }
    var form = slot.querySelector('.kk-game-form');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var input = slot.querySelector('#kk-game-q');
        var guess = input ? String(input.value || '').trim() : '';
        if (!normalize(guess)) {
          paint(slot, day, state, '단어를 한 글자라도 적어 주세요.', 'no');
          bind(slot, salt, date, day, state);
          var again = slot.querySelector('#kk-game-q');
          if (again) again.focus();
          return;
        }
        var btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        checkAnswer(salt, day.hashes, guess).then(function (ok) {
          if (ok) {
            applyWin(state, guess);
            saveState(date, state);
            paint(slot, day, state);
          } else {
            applyWrong(state);
            saveState(date, state);
            var note = state.fail ? '' : '아니에요. 한 고개 깎였어요.';
            paint(slot, day, state, note, 'no');
          }
          bind(slot, salt, date, day, state);
        }).catch(function () {
          paint(slot, day, state, '지금은 답을 확인할 수 없어요. 잠시 뒤 다시 눌러 주세요.', 'no');
          bind(slot, salt, date, day, state);
        });
      });
    }
  }

  function mountDay(slot, salt, date, day) {
    var state = loadState(date);
    if (state.hintCount < 1) state.hintCount = 1;
    if (state.hintCount > (day.hints || []).length) state.hintCount = (day.hints || []).length;
    paint(slot, day, state);
    bind(slot, salt, date, day, state);
  }

  function attach(el, game, result) {
    if (!el) return;
    var slot = el.querySelector('.kk-game-slot');
    if (!slot) return;
    var today = result && result.today;
    var home = result && (result.view === 'home' || result.view === 'empty');
    var day = game && game.days && today ? game.days[today] : null;
    if (!home || !day || !day.hints || !day.hints.length || !day.hashes || !day.hashes.length) {
      slot.innerHTML = '';
      slot.hidden = true;
      return;
    }
    mountDay(slot, game.salt, today, day);
  }

  return {
    START_LEFT: START_LEFT,
    STORAGE_PREFIX: STORAGE_PREFIX,
    normalize: normalize,
    hashAnswer: hashAnswer,
    checkAnswer: checkAnswer,
    freshState: freshState,
    loadState: loadState,
    saveState: saveState,
    revealHint: revealHint,
    applyWrong: applyWrong,
    applyWin: applyWin,
    winMessage: winMessage,
    attach: attach
  };
});
