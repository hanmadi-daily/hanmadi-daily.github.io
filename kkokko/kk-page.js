/* 단독 페이지 시작 코드. 한마디에 붙일 때는 이 파일 대신 한마디의 경로 처리에서 KKokko.mount 를 부릅니다. */
(function () {
  'use strict';
  var root = document.getElementById('kk-root');

  var fz = 1;
  try { fz = parseFloat(localStorage.getItem('hanmadi_fz')) || 1; } catch (e) {}
  function setFz(v) {
    fz = Math.min(1.6, Math.max(0.8, Math.round(v * 10) / 10));
    document.documentElement.style.setProperty('--fz', fz);
    try { localStorage.setItem('hanmadi_fz', fz); } catch (e) {}
  }
  setFz(fz);
  document.getElementById('kks-bigger').onclick = function () { setFz(fz + 0.1); };
  document.getElementById('kks-smaller').onclick = function () { setFz(fz - 0.1); };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
  }

  function loadJson(url, fallback) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    }).catch(function (err) {
      if (fallback) return fallback;
      throw err;
    });
  }

  Promise.all([
    loadJson('entries.json'),
    loadJson('game.json', { salt: '', days: {} }),
    loadJson('news.json', { entries: [] }),
    loadJson('history.json', { entries: [] }),
    loadJson('math.json', { entries: [] }),
    loadJson('math_quiz.json', { entries: [] }),
    loadJson('history_quiz.json', { entries: [] }),
    loadJson('data/crossword.json', null)
  ]).then(function (pair) {
      var data = pair[0];
      var game = pair[1] || { salt: '', days: {} };
      var news = pair[2] || { entries: [] };
      var history = pair[3] || { entries: [] };
      var math = pair[4] || { entries: [] };
      var mathQuiz = pair[5] || { entries: [] };
      var historyQuiz = pair[6] || { entries: [] };
      var crossword = pair[7] || null;
      var entries = Array.isArray(data) ? data : data.entries;
      // 단독 페이지에서는 주소에 해시가 없어도 홈으로 본다.
      var view = KKokko.mount(root, entries, {
        showTitle: false, // 단독 페이지는 위 머리글에 이름이 이미 있다
        getHash: function () { return location.hash || KKokko.ROUTE; },
        afterDraw: function (el, r) {
          if (typeof KKokkoNews !== 'undefined') KKokkoNews.attach(el, news, r);
          if (typeof KKokkoGame !== 'undefined') KKokkoGame.attach(el, game, r);
          if (typeof KKokkoHistory !== 'undefined') KKokkoHistory.attach(el, history, r);
          if (typeof KKokkoMath !== 'undefined') KKokkoMath.attach(el, math, r);
          if (typeof KKokkoMathQuiz !== 'undefined') KKokkoMathQuiz.attach(el, mathQuiz, r);
          if (typeof KKokkoHistoryQuiz !== 'undefined') KKokkoHistoryQuiz.attach(el, historyQuiz, r);
          if (typeof KKokkoCrossword !== 'undefined') KKokkoCrossword.attach(el, crossword, r);
        }
      });
      window.addEventListener('hashchange', function () { view.draw(); window.scrollTo(0, 0); });
      // 자정이 지났을 때 열어 둔 화면이 새 날짜로 바뀌도록
      document.addEventListener('visibilitychange', function () { if (!document.hidden) view.draw(); });
    })
    .catch(function () {
      root.innerHTML = '<p style="text-align:center;margin:40px 0">이야기를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
    });
})();
