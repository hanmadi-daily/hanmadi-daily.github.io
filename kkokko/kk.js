/* 매일 꼬꼬상식 — 한마디 앱에 나중에 붙일 수 있게 만든 독립 모듈.
   - 전역 이름은 KKokko 하나뿐, CSS 클래스는 모두 kk- 로 시작합니다.
   - 데이터는 entries.json (이 폴더). 오늘(한국 시간) 이후 날짜의 항목은 화면 어디에도 그리지 않습니다.
   - 경로(hash)는 #kkokko (오늘 카드 + 꼬리 길), #kkokko/N (N일째 이야기).
   - 선택 필드 hero, hero_alt, gallery 는 그림. assetBase 로 이미지 경로 앞에 접두를 붙일 수 있습니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KKokko = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROUTE = '#kkokko';
  var FOLD_AFTER = 12;
  var CREDIT = '© 2026 일묵쌤 · 기획·엮음 일묵쌤 · 그림·글 로돌(AI)';

  function ymdInSeoul(t) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(t);
    var g = function (ty) { return +p.find(function (x) { return x.type === ty; }).value; };
    return [g('year'), g('month'), g('day')];
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(now) {
    var p = ymdInSeoul(now || new Date());
    return p[0] + '-' + pad(p[1]) + '-' + pad(p[2]);
  }
  function dateLabel(str) {
    var a = str.split('-').map(Number);
    var dt = new Date(Date.UTC(a[0], a[1] - 1, a[2]));
    return a[0] + '년 ' + a[1] + '월 ' + a[2] + '일 ' + ['일', '월', '화', '수', '목', '금', '토'][dt.getUTCDay()] + '요일';
  }
  function shortDate(str) {
    var a = str.split('-').map(Number);
    return a[1] + '월 ' + a[2] + '일';
  }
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
  function colorClass(day) { return 'kk-c' + ((day - 1) % 8); }
  function reasonOf(linkFrom) {
    var s = String(linkFrom || '');
    var cut = s.indexOf(' — ');
    return cut === -1 ? s : s.slice(cut + 3);
  }

  function revealed(entries, today) {
    return (entries || []).filter(function (e) { return e && typeof e.date === 'string' && e.date <= today; })
      .sort(function (a, b) { return a.day - b.day; });
  }

  function parseHash(hash) {
    var h = String(hash || '');
    if (h === ROUTE || h === ROUTE + '/') return { view: 'home' };
    var m = /^#kkokko\/(\d+)$/.exec(h);
    if (m) return { view: 'day', day: +m[1] };
    return null;
  }
  function handles(hash) { return parseHash(hash) !== null; }

  function heroHtml(e, base) {
    if (!e.hero) return '';
    var alt = e.hero_alt || (e.word + ' 그림');
    return '<div class="kk-hero"><img src="' + esc(assetUrl(e.hero, base)) + '" alt="' + esc(alt) + '" width="800" height="450"></div>';
  }
  function galleryHtml(e, base) {
    if (!e.gallery || !e.gallery.length) return '';
    var items = e.gallery.map(function (g) {
      var src = assetUrl(g.src, base);
      var name = g.alt || '';
      var cap = g.caption || '';
      return '<button type="button" class="kk-thumb" data-kk-zoom="' + esc(src) + '" data-kk-cap="' + esc(cap) + '" aria-label="' + esc(name + (cap ? ' — ' + cap : '') + ' 크게 보기') + '">' +
        '<img src="' + esc(src) + '" alt="' + esc(name) + '" width="200" height="200">' +
        (name ? '<span class="kk-thumb-lab">' + esc(name) + '</span>' : '') +
        '</button>';
    }).join('');
    return '<div class="kk-gal">' + items + '</div>';
  }
  function linkHtml(e, prev) {
    if (e.day === 1 || !e.link_from) {
      return '<div class="kk-link kk-start"><span class="kk-lab">출발</span>' +
        '<p class="kk-why">꼬리에 꼬리를 무는 길의 첫 단어예요.</p></div>';
    }
    var word = prev ? prev.word : '';
    return '<div class="kk-link"><span class="kk-lab">꼬리</span>' +
      '<p class="kk-how">어제 ‘' + esc(word) + '’에서 어떻게 여기로?</p>' +
      '<p class="kk-why">' + esc(reasonOf(e.link_from)) + '</p></div>';
  }
  function creditHtml() {
    return '<p class="kk-credit">' + esc(CREDIT) + '</p>';
  }

  function cardHtml(e, opts) {
    var paras = String(e.text || '').split(/\n{2,}/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    var srcs = (e.sources || []).map(function (s) {
      return '<a href="' + esc(safeUrl(s.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>';
    }).join('<span aria-hidden="true"> · </span>');
    return '<article class="kk-card' + (opts.isToday ? ' kk-today' : '') + '" data-day="' + e.day + '">' +
      '<div class="kk-chead"><span class="kk-badge">' + esc(opts.badge) + '</span><span class="kk-no">' + e.day + '일째</span></div>' +
      '<h3 class="kk-word">' + esc(e.word) + '</h3>' +
      heroHtml(e, opts.assetBase) +
      linkHtml(e, opts.prev) +
      galleryHtml(e, opts.assetBase) +
      '<div class="kk-text">' + paras + '</div>' +
      (srcs ? '<div class="kk-src">출처 · ' + srcs + '</div>' : '') +
      '</article>';
  }

  function chainHtml(list, cur, opts) {
    var total = list.length;
    var fold = !opts.expanded && total > FOLD_AFTER;
    var from = fold ? total - FOLD_AFTER : 0;
    var out = '<section class="kk-chain" aria-label="꼬리에 꼬리를 무는 길"><h3 class="kk-chain-title">꼬리에 꼬리를 무는 길</h3>';
    if (fold) out += '<button type="button" class="kk-more" data-kk-more>앞의 ' + from + '개 더 보기</button>';
    out += '<ol class="kk-path">';
    for (var i = from; i < total; i++) {
      var e = list[i];
      var side = (e.day % 2 === 1) ? 'kk-left' : 'kk-right';
      var isCur = e.day === cur.day;
      var col = colorClass(e.day);
      out += '<li class="kk-row ' + side + '">';
      if (isCur) {
        out += '<a class="kk-node kk-now ' + col + '" href="' + ROUTE + '" data-kk-top aria-current="step"><span class="kk-n">' + e.day + '</span><span class="kk-w">' + esc(e.word) + '</span><span class="kk-here">현재 위치</span></a>';
      } else {
        out += '<a class="kk-node kk-past ' + col + '" href="' + ROUTE + '/' + e.day + '"><span class="kk-n">' + e.day + '</span><span class="kk-w">' + esc(e.word) + '</span></a>';
      }
      out += '</li>';
      var nextSide = (e.day % 2 === 1) ? 'kk-arrow-r' : 'kk-arrow-l';
      out += '<li class="kk-arrow ' + nextSide + '" aria-hidden="true">' + ((e.day % 2 === 1) ? '↘' : '↙') + '</li>';
    }
    var nextSideCls = (cur.day % 2 === 1) ? 'kk-right' : 'kk-left';
    out += '<li class="kk-row ' + nextSideCls + '"><span class="kk-node kk-next" role="img" aria-label="다음 단어는 아직 비밀"><span class="kk-n">?</span><span class="kk-w">' + (opts.isToday ? '내일' : '다음') + '</span></span></li>';
    out += '</ol>';
    out += '<p class="kk-note">' + (opts.isToday ? '내일 단어는 내일 0시(한국 시간)에 열려요.' : '다음 이야기는 준비되는 대로 열려요.') + '</p>';
    out += '</section>';
    return out;
  }

  function render(entries, opts) {
    opts = opts || {};
    var today = todayStr(opts.now);
    var list = revealed(entries, today);
    var route = parseHash(opts.hash) || { view: 'home' };
    var title = opts.showTitle === false ? '' : '<h2 class="kk-title">매일 꼬꼬상식<small>꼬리에 꼬리를 무는 상식</small></h2>';
    var head = '<header class="kk-top">' + title + '<div class="kk-date">' + esc(dateLabel(today)) + '</div></header>';
    var assetBase = opts.assetBase || '';
    var result = { view: route.view, today: today, cardDate: null, assetBase: assetBase, count: list.length, redirect: null, html: '' };

    if (!list.length) {
      result.view = 'empty';
      result.html = '<div class="kk-root">' + head + '<section class="kk-card"><h3 class="kk-word">곧 시작해요</h3><div class="kk-text"><p>첫 번째 단어가 곧 열려요. 하루에 하나씩, 꼬리에 꼬리를 물고 이어집니다.</p></div></section>' + creditHtml() + '</div>';
      return result;
    }
    var cur = list[list.length - 1];
    var isToday = cur.date === today;

    if (route.view === 'day') {
      var e = list.filter(function (x) { return x.day === route.day; })[0];
      if (!e) { result.redirect = ROUTE; route = { view: 'home' }; result.view = 'home'; }
      else {
        var i = list.indexOf(e);
        var prev = list[i - 1], next = list[i + 1];
        var nav = '<nav class="kk-nav">' +
          (prev ? '<a class="kk-btn" href="' + ROUTE + '/' + prev.day + '">← ' + esc(prev.word) + '</a>' : '<span></span>') +
          '<a class="kk-btn kk-btn-main" href="' + ROUTE + '">꼬리 길로</a>' +
          (next ? '<a class="kk-btn" href="' + ROUTE + '/' + next.day + '">' + esc(next.word) + ' →</a>' : '<span></span>') + '</nav>';
        result.cardDate = e.date;
        result.html = '<div class="kk-root">' + head + nav +
          cardHtml(e, { badge: (e.day === cur.day && isToday) ? '오늘의 단어' : shortDate(e.date) + '의 단어', isToday: e.day === cur.day && isToday, prev: prev, assetBase: assetBase }) + nav + creditHtml() + '</div>';
        return result;
      }
    }
    var notice = isToday ? '' : '<p class="kk-notice">오늘 이야기는 아직 준비 중이에요. 가장 최근 이야기를 보여 드려요.</p>';
    var homePrev = list.length >= 2 ? list[list.length - 2] : null;
    result.cardDate = cur.date;
    result.html = '<div class="kk-root">' + head + notice +
      cardHtml(cur, { badge: isToday ? '오늘의 단어' : shortDate(cur.date) + '의 단어', isToday: isToday, prev: homePrev, assetBase: assetBase }) +
      (isToday ? '<div class="kk-game-slot" hidden></div>' : '') +
      chainHtml(list, cur, { expanded: !!opts.expanded, isToday: isToday }) + creditHtml() + '</div>';
    return result;
  }

  function mount(el, entries, opts) {
    opts = opts || {};
    var state = { expanded: false };
    function currentHash() {
      if (opts.getHash) return opts.getHash();
      return typeof location !== 'undefined' ? location.hash : '';
    }
    function closeZoom() {
      var z = el.querySelector('.kk-zoom');
      if (z) z.setAttribute('hidden', '');
    }
    function openZoom(src, cap) {
      var z = el.querySelector('.kk-zoom');
      if (!z) return;
      var img = z.querySelector('img');
      var c = z.querySelector('.kk-zoom-cap');
      img.src = src;
      img.alt = cap || '';
      c.textContent = cap || '';
      c.hidden = !cap;
      z.removeAttribute('hidden');
    }
    function draw() {
      var r = render(entries, { now: opts.now ? opts.now() : new Date(), hash: currentHash(), expanded: state.expanded, showTitle: opts.showTitle, assetBase: opts.assetBase });
      if (r.redirect && typeof history !== 'undefined' && history.replaceState) {
        history.replaceState(null, '', r.redirect);
        r = render(entries, { now: opts.now ? opts.now() : new Date(), hash: r.redirect, expanded: state.expanded, showTitle: opts.showTitle, assetBase: opts.assetBase });
      }
      el.innerHTML = r.html + '<div class="kk-zoom" hidden role="dialog" aria-modal="true" aria-label="그림 크게 보기"><img alt=""><p class="kk-zoom-cap"></p></div>';
      if (typeof opts.afterDraw === 'function') opts.afterDraw(el, r);
      return r;
    }
    el.addEventListener('click', function (ev) {
      var z = ev.target && ev.target.closest ? ev.target.closest('.kk-zoom') : null;
      if (z) { closeZoom(); ev.preventDefault(); return; }
      var thumb = ev.target && ev.target.closest ? ev.target.closest('[data-kk-zoom]') : null;
      if (thumb) { openZoom(thumb.getAttribute('data-kk-zoom'), thumb.getAttribute('data-kk-cap')); ev.preventDefault(); return; }
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-kk-more],[data-kk-top]') : null;
      if (!t) return;
      if (t.hasAttribute('data-kk-more')) { state.expanded = true; draw(); ev.preventDefault(); return; }
      var card = el.querySelector('.kk-card');
      if (card && card.scrollIntoView) { ev.preventDefault(); card.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') closeZoom();
      });
    }
    draw();
    return { draw: draw };
  }

  return { ROUTE: ROUTE, FOLD_AFTER: FOLD_AFTER, CREDIT: CREDIT, ymdInSeoul: ymdInSeoul, todayStr: todayStr, dateLabel: dateLabel, revealed: revealed, parseHash: parseHash, handles: handles, render: render, mount: mount };
});
