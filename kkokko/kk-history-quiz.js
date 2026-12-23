/* 매일 꼬꼬상식 — 오늘의 역사 퀴즈.
   전역 이름은 KKokkoHistoryQuiz 하나. 오늘의 소사(history.json)와 데이터를 섞지 않습니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokkoHistoryQuiz = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u) ? u : '#'; }
  function shortDate(str) {
    var a = String(str || '').split('-').map(Number);
    if (a.length < 3 || !a[0]) return '';
    return a[1] + '월 ' + a[2] + '일';
  }
  function listOf(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    return Array.isArray(data.entries) ? data.entries : [];
  }

  function pick(data, opts) {
    opts = opts || {};
    var today = opts.today;
    var cardDate = opts.cardDate;
    var view = opts.view;
    var list = listOf(data).filter(function (e) {
      return e && typeof e.date === 'string' && (!today || e.date <= today);
    }).sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    if (!list.length) return null;
    if (view === 'day') {
      var want = cardDate || today;
      return list.filter(function (e) { return e.date === want; })[0] || null;
    }
    var exact = today ? list.filter(function (e) { return e.date === today; })[0] : null;
    if (exact) return exact;
    return list[list.length - 1];
  }

  function pairsHtml(item) {
    if (item.kind === 'years' && Array.isArray(item.pairs) && item.pairs.length) {
      return '<ul class="kk-hq-pairs">' + item.pairs.map(function (p) {
        return '<li><strong>' + esc(String(p.year)) + '년</strong> 무슨 일이었을까요?</li>';
      }).join('') + '</ul>';
    }
    if (item.kind === 'order' && Array.isArray(item.events) && item.events.length) {
      return '<ol class="kk-hq-events">' + item.events.map(function (ev) {
        return '<li><span class="kk-hq-lab">' + esc(ev.label) + '</span> ' + esc(ev.text) + '</li>';
      }).join('') + '</ol>';
    }
    return '';
  }

  function html(item, opts) {
    opts = opts || {};
    if (!item) return '';
    var today = opts.today;
    var isToday = !!(today && item.date === today);
    var label = isToday ? '오늘의 역사 퀴즈' : shortDate(item.date) + '의 역사 퀴즈';
    var kind = item.kind === 'order' ? '역사 순서 묶기' : '비슷한 연도 짝짓기';
    var choices = Array.isArray(item.choices) ? item.choices : [];
    var buttons = choices.map(function (choice, i) {
      return '<button type="button" class="kk-hq-choice" data-kk-hq-choice="' + i + '">' + esc(choice) + '</button>';
    }).join('');
    var hints = Array.isArray(item.hints) ? item.hints : [];
    var sources = Array.isArray(item.sources) ? item.sources : [];
    var srcHtml = sources.length
      ? '<p class="kk-hq-src">출처: ' + sources.map(function (s) {
          return '<a href="' + esc(safeUrl(s.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title || '출처') + '</a>';
        }).join(' · ') + '</p>'
      : '';
    return '<section class="kk-hq" id="kk-history-quiz" aria-label="' + esc(label) + '">' +
      '<h3 class="kk-hq-title">' + esc(label) + '</h3>' +
      (item.title ? '<h4 class="kk-hq-head">' + esc(item.title) + '</h4>' : '') +
      '<p class="kk-hq-kind">' + esc(kind) + '</p>' +
      (item.prompt ? '<p class="kk-hq-prompt">' + esc(item.prompt) + '</p>' : '') +
      pairsHtml(item) +
      '<div class="kk-hq-hints">' +
        '<button type="button" class="kk-hq-hint-btn" data-kk-hq-hint="1">힌트 1</button>' +
        '<button type="button" class="kk-hq-hint-btn" data-kk-hq-hint="2" hidden>힌트 2</button>' +
        (hints[0] ? '<p class="kk-hq-hint" data-kk-hq-hint-text="1" hidden>' + esc(hints[0]) + '</p>' : '') +
        (hints[1] ? '<p class="kk-hq-hint" data-kk-hq-hint-text="2" hidden>' + esc(hints[1]) + '</p>' : '') +
      '</div>' +
      '<div class="kk-hq-quiz" data-date="' + esc(item.date) + '" data-answer="' + esc(String(item.answer)) + '">' +
        '<div class="kk-hq-choices">' + buttons + '</div>' +
        '<p class="kk-hq-result" hidden></p>' +
        (item.explain ? '<p class="kk-hq-explain" hidden>' + esc(item.explain) + '</p>' : '') +
      '</div>' +
      srcHtml +
      '</section>';
  }

  function storeKey(date) { return 'kkokko_daily_history_quiz_' + date; }

  function loadState(date) {
    try {
      var raw = localStorage.getItem(storeKey(date));
      if (!raw) return { hints: 0, picked: null };
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return { hints: 0, picked: null };
      return {
        hints: Math.max(0, Math.min(2, +s.hints || 0)),
        picked: s.picked == null || s.picked === '' ? null : Number(s.picked)
      };
    } catch (e) {
      return { hints: 0, picked: null };
    }
  }

  function saveState(date, state) {
    try { localStorage.setItem(storeKey(date), JSON.stringify(state)); } catch (e) {}
  }

  function bindQuiz(node) {
    if (!node || typeof node.querySelector !== 'function') return;
    var box = node.querySelector('.kk-hq-quiz');
    if (!box) return;
    var date = box.getAttribute('data-date');
    var answer = Number(box.getAttribute('data-answer'));
    var result = box.querySelector('.kk-hq-result');
    var explain = box.querySelector('.kk-hq-explain');
    var hint1Btn = node.querySelector('[data-kk-hq-hint="1"]');
    var hint2Btn = node.querySelector('[data-kk-hq-hint="2"]');
    var hint1 = node.querySelector('[data-kk-hq-hint-text="1"]');
    var hint2 = node.querySelector('[data-kk-hq-hint-text="2"]');
    var state = loadState(date);

    function paintHints() {
      if (hint1) hint1.hidden = state.hints < 1;
      if (hint2) hint2.hidden = state.hints < 2;
      if (hint1Btn) hint1Btn.hidden = state.hints >= 1;
      if (hint2Btn) hint2Btn.hidden = state.hints !== 1;
    }

    function paintAnswer(picked) {
      var buttons = box.querySelectorAll('[data-kk-hq-choice]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].disabled = true;
        if (Number(buttons[i].getAttribute('data-kk-hq-choice')) === answer) buttons[i].classList.add('kk-hq-answer');
        if (Number(buttons[i].getAttribute('data-kk-hq-choice')) === picked && picked !== answer) buttons[i].classList.add('kk-hq-wrong');
      }
      if (result) {
        result.hidden = false;
        result.textContent = picked === answer ? '맞혔어요. 잘 기억하셨어요.' : '다시 생각해 보면, 표시된 보기가 답이에요.';
        result.className = 'kk-hq-result' + (picked === answer ? ' kk-hq-ok' : ' kk-hq-no');
      }
      if (explain) explain.hidden = false;
    }

    paintHints();
    if (state.picked != null && !isNaN(state.picked)) paintAnswer(state.picked);

    node.addEventListener('click', function (ev) {
      var hintBtn = ev.target && ev.target.closest ? ev.target.closest('[data-kk-hq-hint]') : null;
      if (hintBtn && !hintBtn.hidden) {
        var n = Number(hintBtn.getAttribute('data-kk-hq-hint'));
        if (n === 1 && state.hints < 1) state.hints = 1;
        if (n === 2 && state.hints < 2) state.hints = 2;
        saveState(date, state);
        paintHints();
        return;
      }
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-kk-hq-choice]') : null;
      if (!btn || btn.disabled) return;
      var picked = Number(btn.getAttribute('data-kk-hq-choice'));
      state.picked = picked;
      saveState(date, state);
      paintAnswer(picked);
    });
  }

  function setJumpVisible(on) {
    if (typeof document === 'undefined') return;
    var a = document.querySelector('.kks-history-quiz-jump');
    if (!a) return;
    if (on) a.removeAttribute('hidden');
    else a.setAttribute('hidden', '');
  }

  var jumpBound = false;
  function bindJump() {
    if (jumpBound || typeof document === 'undefined') return;
    jumpBound = true;
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a.kks-history-quiz-jump') : null;
      if (!a) return;
      ev.preventDefault();
      var t = document.getElementById('kk-history-quiz');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* 오늘의 수학 퀴즈 바로 아래에 붙입니다. */
  function attach(el, data, result) {
    if (!el) return null;
    var old = el.querySelector('.kk-hq');
    if (old) old.parentNode.removeChild(old);
    var item = pick(data, {
      today: result && result.today,
      cardDate: result && result.cardDate,
      view: result && result.view
    });
    if (!item) {
      setJumpVisible(false);
      return null;
    }
    var box = document.createElement('div');
    box.innerHTML = html(item, { today: result && result.today });
    var node = box.firstElementChild;
    var mathQuiz = el.querySelector('.kk-mq');
    var math = el.querySelector('.kk-math');
    var history = el.querySelector('.kk-history');
    var news = el.querySelector('.kk-news');
    var card = el.querySelector('.kk-card');
    if (mathQuiz) mathQuiz.insertAdjacentElement('afterend', node);
    else if (math) math.insertAdjacentElement('afterend', node);
    else if (history) history.insertAdjacentElement('afterend', node);
    else if (news) news.insertAdjacentElement('afterend', node);
    else if (card) card.insertAdjacentElement('afterend', node);
    else el.appendChild(node);
    setJumpVisible(true);
    bindJump();
    bindQuiz(node);
    return item;
  }

  return { pick: pick, html: html, attach: attach, shortDate: shortDate, setJumpVisible: setJumpVisible };
});
