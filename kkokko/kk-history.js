/* 매일 꼬꼬상식 — 오늘의 소사.
   전역 이름은 KKokkoHistory 하나. 꼬리물기 사슬·카드·스무고개·별난 뉴스와 데이터를 섞지 않습니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokkoHistory = api;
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
  function byYear(a, b) {
    var ya = Number(a && a.year) || 0;
    var yb = Number(b && b.year) || 0;
    return ya - yb;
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

  function itemHtml(it) {
    if (!it) return '';
    var meta = '';
    if (it.era) meta += '<span class="kk-history-era">' + esc(it.era) + '</span>';
    if (it.approx) {
      var approx = '이즈음';
      if (it.lunar) approx += ' · ' + it.lunar;
      meta += '<span class="kk-history-approx">' + esc(approx) + '</span>';
    } else if (it.lunar) {
      meta += '<span class="kk-history-approx">' + esc(it.lunar) + '</span>';
    }
    var src = it.source_url
      ? ' <a class="kk-history-src" href="' + esc(safeUrl(it.source_url)) + '" target="_blank" rel="noopener noreferrer">출처</a>'
      : '';
    return '<li class="kk-history-item">' +
      (meta ? '<div class="kk-history-meta">' + meta + '</div>' : '') +
      '<p><strong>' + esc(String(it.year)) + '년</strong> ' + esc(it.text) + src + '</p>' +
      '</li>';
  }

  function html(item, opts) {
    opts = opts || {};
    if (!item) return '';
    var today = opts.today;
    var isToday = !!(today && item.date === today);
    var label = isToday ? '오늘의 소사' : shortDate(item.date) + '의 소사';
    var korea = (item.korea || []).slice().sort(byYear);
    var world = (item.world || []).slice().sort(byYear);
    var koreaHtml = korea.map(itemHtml).join('');
    var worldHtml = world.map(itemHtml).join('');
    return '<section class="kk-history" id="kk-history" aria-label="' + esc(label) + '">' +
      '<h3 class="kk-history-title">' + esc(label) + '</h3>' +
      (koreaHtml
        ? '<div class="kk-history-group"><h4 class="kk-history-group-title">우리 역사</h4><ul class="kk-history-list">' + koreaHtml + '</ul></div>'
        : '') +
      (worldHtml
        ? '<div class="kk-history-group"><h4 class="kk-history-group-title">세계</h4><ul class="kk-history-list">' + worldHtml + '</ul></div>'
        : '') +
      '</section>';
  }

  function setJumpVisible(on) {
    if (typeof document === 'undefined') return;
    var a = document.querySelector('.kks-history-jump');
    if (!a) return;
    if (on) a.removeAttribute('hidden');
    else a.setAttribute('hidden', '');
  }

  var jumpBound = false;
  function bindJump() {
    if (jumpBound || typeof document === 'undefined') return;
    jumpBound = true;
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a.kks-history-jump') : null;
      if (!a) return;
      ev.preventDefault();
      var t = document.getElementById('kk-history');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function attach(el, data, result, opts) {
    if (!el) return null;
    var old = el.querySelector('.kk-history');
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
    var news = el.querySelector('.kk-news');
    if (news) news.insertAdjacentElement('afterend', node);
    else {
      var card = el.querySelector('.kk-card');
      if (card) card.insertAdjacentElement('afterend', node);
      else el.appendChild(node);
    }
    setJumpVisible(true);
    bindJump();
    return item;
  }

  return { pick: pick, html: html, attach: attach, shortDate: shortDate, setJumpVisible: setJumpVisible };
});
