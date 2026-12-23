/* 매일 꼬꼬상식 — 오늘의 수학 상식.
   전역 이름은 KKokkoMath 하나. 꼬리물기 사슬·카드·스무고개·별난 뉴스·소사와 데이터를 섞지 않습니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokkoMath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u) ? u : '#'; }
  function assetUrl(path, base) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    base = base || '';
    if (base && !/\/$/.test(base)) base += '/';
    return base + String(path).replace(/^\.\//, '');
  }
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

  /* today 이후 항목은 고르지 않습니다. 홈에서는 오늘 항목, 없으면 가장 최근 지난 항목.
     지난 날 보기에서는 그날 항목만, 없으면 숨깁니다. */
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

  function html(item, opts) {
    opts = opts || {};
    if (!item) return '';
    var today = opts.today;
    var isToday = !!(today && item.date === today);
    var label = isToday ? '오늘의 수학 상식' : shortDate(item.date) + '의 수학 상식';
    var paras = String(item.body || '').split(/\n{2,}/).map(function (p) {
      return '<p>' + esc(p) + '</p>';
    }).join('');
    var img = item.diagram
      ? '<figure class="kk-math-figure"><img src="' + esc(assetUrl(item.diagram, opts.assetBase)) + '" alt="' + esc(item.diagram_alt || item.title || '') + '" width="1200" height="675"></figure>'
      : '';
    var srcName = item.source_name || '출처';
    return '<section class="kk-math" id="kk-math" aria-label="' + esc(label) + '">' +
      '<h3 class="kk-math-title">' + esc(label) + '</h3>' +
      (item.title ? '<h4 class="kk-math-head">' + esc(item.title) + '</h4>' : '') +
      img +
      '<div class="kk-math-text">' + paras + '</div>' +
      quizHtml(item) +
      (item.source_url
        ? '<p class="kk-math-src">출처: <a href="' + esc(safeUrl(item.source_url)) + '" target="_blank" rel="noopener noreferrer">' + esc(srcName) + '</a></p>'
        : '') +
      '</section>';
  }

  function quizHtml(item) {
    var quiz = item && item.quiz;
    if (!quiz || !Array.isArray(quiz.choices) || quiz.choices.length < 2) return '';
    var kind = item.kind === 'years' ? '비슷한 해 짝짓기' : item.kind === 'order' ? '사건 순서 묶기' : '머리로 푸는 퀴즈';
    var buttons = quiz.choices.map(function (choice, i) {
      return '<button type="button" class="kk-math-choice" data-kk-math-choice="' + i + '">' + esc(choice) + '</button>';
    }).join('');
    return '<div class="kk-math-quiz" data-date="' + esc(item.date) + '" data-answer="' + esc(String(quiz.answer)) + '">' +
      '<p class="kk-math-kind">' + esc(kind) + '</p>' +
      (quiz.prompt ? '<p class="kk-math-prompt">' + esc(quiz.prompt) + '</p>' : '') +
      '<div class="kk-math-choices">' + buttons + '</div>' +
      '<p class="kk-math-result" hidden></p>' +
      (quiz.explain ? '<p class="kk-math-explain" hidden>' + esc(quiz.explain) + '</p>' : '') +
      '</div>';
  }

  function quizKey(date) { return 'kkokko_math_quiz_' + date; }

  function bindQuiz(node) {
    if (!node || typeof node.querySelector !== 'function') return;
    var box = node.querySelector('.kk-math-quiz');
    if (!box) return;
    var date = box.getAttribute('data-date');
    var answer = Number(box.getAttribute('data-answer'));
    var result = box.querySelector('.kk-math-result');
    var explain = box.querySelector('.kk-math-explain');
    function paint(picked) {
      var buttons = box.querySelectorAll('[data-kk-math-choice]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].disabled = true;
        if (Number(buttons[i].getAttribute('data-kk-math-choice')) === answer) buttons[i].classList.add('kk-math-answer');
        if (Number(buttons[i].getAttribute('data-kk-math-choice')) === picked && picked !== answer) buttons[i].classList.add('kk-math-wrong');
      }
      if (result) {
        result.hidden = false;
        result.textContent = picked === answer ? '맞혔어요.' : '다시 생각해 보면, 표시된 보기가 답이에요.';
        result.className = 'kk-math-result' + (picked === answer ? ' kk-math-ok' : ' kk-math-no');
      }
      if (explain) explain.hidden = false;
    }
    var saved = null;
    try { saved = localStorage.getItem(quizKey(date)); } catch (e) {}
    if (saved != null && saved !== '') paint(Number(saved));
    box.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-kk-math-choice]') : null;
      if (!btn || btn.disabled) return;
      var picked = Number(btn.getAttribute('data-kk-math-choice'));
      try { localStorage.setItem(quizKey(date), String(picked)); } catch (e) {}
      paint(picked);
    });
  }

  function setJumpVisible(on) {
    if (typeof document === 'undefined') return;
    var a = document.querySelector('.kks-math-jump');
    if (!a) return;
    if (on) a.removeAttribute('hidden');
    else a.setAttribute('hidden', '');
  }

  var jumpBound = false;
  function bindJump() {
    if (jumpBound || typeof document === 'undefined') return;
    jumpBound = true;
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a.kks-math-jump') : null;
      if (!a) return;
      ev.preventDefault();
      var t = document.getElementById('kk-math');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* 오늘의 소사 바로 아래에 붙입니다. 소사가 없으면 별난 뉴스, 그것도 없으면 카드 아래. */
  function attach(el, data, result, opts) {
    if (!el) return null;
    var old = el.querySelector('.kk-math');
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
    box.innerHTML = html(item, { today: result && result.today, assetBase: (opts && opts.assetBase) || (result && result.assetBase) || '' });
    var node = box.firstElementChild;
    var history = el.querySelector('.kk-history');
    var news = el.querySelector('.kk-news');
    var card = el.querySelector('.kk-card');
    if (history) history.insertAdjacentElement('afterend', node);
    else if (news) news.insertAdjacentElement('afterend', node);
    else if (card) card.insertAdjacentElement('afterend', node);
    else el.appendChild(node);
    setJumpVisible(true);
    bindJump();
    bindQuiz(node);
    return item;
  }

  return { pick: pick, html: html, attach: attach, shortDate: shortDate, setJumpVisible: setJumpVisible, quizHtml: quizHtml };
});
