/* 밴드용 카드 PNG. 화면의 실제 카드 내용을 읽어
   한지 톤·카드 색·맑은 고딕 계열 글씨로 2배 해상도 캔버스에 그린다. */
(function (root) {
  'use strict';

  var SCALE = 2;
  var PAGE_W = 720;
  var PAD_X = 28;
  var PAD_TOP = 32;
  var PAD_BOTTOM = 28;
  var CARD_GAP = 14;
  var CARD_R = 16;
  var CARD_PAD_X = 16;
  var CARD_PAD_TOP = 16;
  var CARD_PAD_BOTTOM = 14;
  var LEFT_BAR = 8;
  var FONT = '"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';
  var FONT_EN = 'Georgia,"Times New Roman",serif';
  var FONT_LAB = 'sans-serif';
  var HOME = 'hanmadi-daily.github.io';
  var COPY_OK = '밴드용 카드 이미지가 복사됐습니다 (Ctrl+V로 붙여넣기)';
  var SAVE_OK = '밴드용 카드 이미지가 저장됐습니다';
  var MOBILE_SAVE_OK = '이미지가 저장됐습니다 (밴드에서 사진 첨부)';
  var FAIL = '카드 이미지를 만들지 못했습니다. 다시 눌러 주세요';
  var COPY_LABEL = '밴드용 카드 복사';
  var SHARE_LABEL = '밴드로 공유';
  var SHARE_TITLE = '오늘의 한마디';
  var SAVE_LABEL = '이미지 저장';

  var PALETTE = {
    bg: '#f4ecdc',
    card: '#fffaf0',
    ink: '#3b2f24',
    sub: '#7a6a58',
    accent: '#8a4b2a',
    line: '#e6d8bf',
    seal: '#b03a2e',
    lab: '#b8946a',
    eum: '#6b5a46',
    note: '#6b5a46'
  };

  var KIND = {
    mx: { bg: '#fff7ef', border: '#e2c3a6', left: '#a0522d', book: '#a0522d', lab: '#b9774f' },
    cg: { bg: '#f3f8ef', border: '#c6dbbb', left: '#4f7d3a', book: '#3f6b2c', lab: '#6d955a' },
    zg: { bg: '#f1f5fb', border: '#c3d2e6', left: '#3f5f8f', book: '#34507c', lab: '#6580ab' },
    we: { bg: '#f7f2fa', border: '#d8c8e3', left: '#7a4f96', book: '#6a3f86', lab: '#9171a8' },
    memo: { bg: '#fff4e0', border: '#d9a05b', left: '#d9a05b', book: '#b03a2e', lab: '#b8946a', thick: true },
    theme: { bg: '#fbf6e8', border: '#dcc9a0', left: '#8a4b2a', book: '#8a4b2a', lab: '#b8946a' },
    gosa: { bg: '#f8f1e4', border: '#e0c9a4', left: '#8a4b2a', book: '#8a4b2a', lab: '#b8946a' },
    'tk-east': { bg: '#f6f3ea', border: '#d3cbb8', left: '#5c5346', book: '#5c5346', lab: '#7a7264' },
    'tk-ko': { bg: '#fff6e4', border: '#e6c98a', left: '#b8872a', book: '#8a6414', lab: '#c9a44a' },
    'tk-en': { bg: '#f3f6f8', border: '#c5d0d6', left: '#4a6670', book: '#3d5560', lab: '#6a8490' },
    'tk-maxim': { bg: '#eef7f5', border: '#b7d4cc', left: '#2f6f62', book: '#2a5c52', lab: '#4f8a7c' }
  };

  var toastTimer = 0;
  var copyBtnTimer = 0;
  var saveBtnTimer = 0;
  var cachedBlob = null;
  var cachedKey = '';
  var precacheTimer = 0;
  var sceneWatching = false;

  function pad2(n) { return String(n).padStart(2, '0'); }

  function shown(el) {
    if (!el) return false;
    if (el.closest && el.closest('.hidden')) return false;
    var st = root.getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  }

  function nodeText(el) {
    if (!el) return '';
    return String(el.innerText || el.textContent || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function labeledText(el) {
    if (!el) return '';
    var clone = el.cloneNode(true);
    clone.querySelectorAll('.lab').forEach(function (n) { n.remove(); });
    return nodeText(clone);
  }

  function skipCard(card) {
    if (!shown(card)) return true;
    if (card.querySelector('.theme-index,.gosa-index')) return true;
    var g = card.getAttribute('data-gosa');
    return g === 'game' || g === 'index' || g === 'review';
  }

  function kindOf(card) {
    var list = card.classList;
    var keys = ['mx', 'cg', 'zg', 'we', 'memo', 'gosa', 'tk-east', 'tk-ko', 'tk-en', 'tk-maxim', 'theme'];
    for (var i = 0; i < keys.length; i++) {
      if (list.contains(keys[i])) return KIND[keys[i]];
    }
    return { bg: PALETTE.card, border: PALETTE.line, left: PALETTE.accent, book: PALETTE.accent, lab: PALETTE.lab };
  }

  function themeTitle() {
    var jump = document.getElementById('themeTodayBtn');
    if (jump && shown(jump)) {
      var m = String(jump.textContent || '').match(/오늘의 주제\s*·\s*(.+?)\s*▶/);
      if (m) return m[1].trim();
    }
    var title = document.querySelector('#themeBox .theme-title');
    return title && shown(title) ? nodeText(title) : '';
  }

  function fileDate() {
    var hash = String(location.hash || '');
    var h = hash.match(/(\d{4}-\d{2}-\d{2})/);
    if (h) return h[1];
    var dateText = nodeText(document.getElementById('date'));
    var m = dateText.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (m) return m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]);
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      var g = function (ty) { return parts.find(function (x) { return x.type === ty; }).value; };
      return g('year') + '-' + g('month') + '-' + g('day');
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
  }

  function filename() {
    return '오늘의한마디_' + fileDate() + '.png';
  }

  function parseItem(rootEl) {
    var chap = rootEl.querySelector(':scope > .chap');
    var orig = rootEl.querySelector(':scope > .orig');
    var en = rootEl.querySelector(':scope > .en');
    var eum = rootEl.querySelector(':scope > .eum');
    var puls = Array.prototype.map.call(rootEl.querySelectorAll(':scope > .pul'), function (pul) {
      var lab = pul.querySelector('.lab');
      return { lab: lab ? nodeText(lab) : '', text: labeledText(pul), plain: !lab };
    });
    var src = rootEl.querySelector(':scope > .src');
    var notes = Array.prototype.map.call(rootEl.querySelectorAll(':scope > .gosa-note, :scope > .theme-sub'), nodeText).filter(Boolean);
    var fig = rootEl.querySelector(':scope > .gosa-fig img, :scope > figure img');
    var fullBox = rootEl.querySelector(':scope > .theme-full');
    var full = null;
    if (fullBox && shown(fullBox)) {
      full = parseItem(fullBox);
    }
    return {
      chap: chap ? nodeText(chap) : '',
      orig: orig ? nodeText(orig) : '',
      en: en ? nodeText(en) : '',
      eum: eum ? labeledText(eum) : '',
      eumLab: eum && eum.querySelector('.lab') ? nodeText(eum.querySelector('.lab')) : (eum ? '음' : ''),
      puls: puls,
      src: src ? nodeText(src) : '',
      notes: notes,
      image: fig || null,
      full: full
    };
  }

  function parseCard(card) {
    var head = card.querySelector(':scope > .head');
    var bookEl = head ? head.querySelector('.book') : null;
    var hzEl = bookEl ? bookEl.querySelector('.hz') : null;
    var hz = hzEl ? nodeText(hzEl) : '';
    var book = '';
    if (bookEl) {
      book = nodeText(bookEl);
      if (hz) book = book.replace(hz, '').replace(/\s+/g, ' ').trim();
    }
    var noEl = head ? head.querySelector('.no') : null;
    var titleEl = head ? head.querySelector('.theme-title') : null;
    var introEls = card.querySelectorAll(':scope > .theme-sub');
    var intros = Array.prototype.map.call(introEls, nodeText).filter(Boolean);
    var items = Array.prototype.map.call(card.querySelectorAll(':scope > .item'), parseItem);
    return {
      kind: kindOf(card),
      book: book,
      hz: hz,
      no: noEl ? nodeText(noEl) : '',
      title: titleEl ? nodeText(titleEl) : '',
      intros: intros,
      items: items.length ? items : [parseItem(card)]
    };
  }

  function collectScene() {
    var cards = Array.prototype.slice.call(document.querySelectorAll(
      '#memoTop .card, #themeBox .card, #gosaBox .card, #cards .card, #memoBottom .card'
    ));
    var parsed = [];
    cards.forEach(function (card) {
      if (skipCard(card)) return;
      parsed.push(parseCard(card));
    });
    return {
      title: '오늘의 한마디',
      hanja: '一日一言',
      date: nodeText(document.getElementById('date')),
      theme: themeTitle(),
      cards: parsed,
      footer: HOME
    };
  }

  function isHangul(ch) {
    var c = ch.codePointAt(0);
    return c >= 0xAC00 && c <= 0xD7A3;
  }

  function isHanja(ch) {
    var c = ch.codePointAt(0);
    return (c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3400 && c <= 0x4DBF) || (c >= 0xF900 && c <= 0xFAFF);
  }

  function tokenize(text) {
    var chars = Array.from(String(text || ''));
    var tokens = [];
    var buf = '';
    var kind = '';
    function flush() {
      if (buf) tokens.push({ text: buf, kind: kind });
      buf = '';
      kind = '';
    }
    chars.forEach(function (ch) {
      var next;
      if (ch === '\n') next = 'nl';
      else if (/\s/.test(ch)) next = 'sp';
      else if (isHanja(ch)) next = 'hanja';
      else if (isHangul(ch)) next = 'hangul';
      else if (/[A-Za-z0-9]/.test(ch)) next = 'latin';
      else next = 'punct';
      if (next === 'nl' || next === 'hanja' || next === 'punct') {
        flush();
        tokens.push({ text: ch, kind: next });
        return;
      }
      if (kind && kind !== next) flush();
      kind = next;
      buf += ch;
    });
    flush();
    return gluePunct(tokens);
  }

  function gluePunct(tokens) {
    var close = /^[.,!?;:。，、！？；：」』”’"'）)\]}》〉…]+$/;
    var merged = [];
    tokens.forEach(function (tok) {
      var prev = merged[merged.length - 1];
      if (tok.kind === 'punct' && prev && prev.kind === 'punct') {
        prev.text += tok.text;
        return;
      }
      merged.push({ text: tok.text, kind: tok.kind });
    });
    var out = [];
    merged.forEach(function (tok) {
      var prev = out[out.length - 1];
      if (tok.kind === 'punct' && close.test(tok.text) && prev && prev.kind !== 'nl' && prev.kind !== 'sp') {
        prev.text += tok.text;
        return;
      }
      out.push(tok);
    });
    return out;
  }

  function setFont(ctx, font, color, spacing) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing || '0px';
  }

  function measure(ctx, text) {
    return ctx.measureText(text).width;
  }

  function wrapTokens(ctx, text, maxWidth) {
    var tokens = tokenize(text);
    var lines = [];
    var line = '';
    function pushLine() {
      lines.push(line.replace(/[ \t]+$/g, ''));
      line = '';
    }
    function breakLong(token) {
      var chars = Array.from(token);
      var chunk = '';
      chars.forEach(function (ch) {
        var trial = chunk + ch;
        if (chunk && measure(ctx, trial) > maxWidth) {
          if (line) pushLine();
          line = chunk;
          pushLine();
          chunk = ch;
        } else {
          chunk = trial;
        }
      });
      return chunk;
    }
    tokens.forEach(function (tok) {
      if (tok.kind === 'nl') {
        pushLine();
        return;
      }
      if (tok.kind === 'sp') {
        if (line) line += tok.text;
        return;
      }
      var trial = line + tok.text;
      if (!line || measure(ctx, trial) <= maxWidth) {
        if (!line && measure(ctx, tok.text) > maxWidth) {
          line = breakLong(tok.text);
        } else {
          line = trial;
        }
        return;
      }
      pushLine();
      if (measure(ctx, tok.text) > maxWidth) line = breakLong(tok.text);
      else line = tok.text;
    });
    if (line || !lines.length) pushLine();
    return lines;
  }

  function wrapFirstWidth(ctx, text, firstWidth, restWidth) {
    var tokens = tokenize(text);
    var lines = [];
    var line = '';
    var width = firstWidth;
    function pushLine() {
      lines.push(line.replace(/[ \t]+$/g, ''));
      line = '';
      width = restWidth;
    }
    function breakLong(token, maxW) {
      var chars = Array.from(token);
      var chunk = '';
      chars.forEach(function (ch) {
        var trial = chunk + ch;
        if (chunk && measure(ctx, trial) > maxW) {
          if (line) pushLine();
          line = chunk;
          pushLine();
          chunk = ch;
        } else {
          chunk = trial;
        }
      });
      return chunk;
    }
    tokens.forEach(function (tok) {
      if (tok.kind === 'nl') {
        pushLine();
        return;
      }
      if (tok.kind === 'sp') {
        if (line) line += tok.text;
        return;
      }
      var trial = line + tok.text;
      if (!line || measure(ctx, trial) <= width) {
        if (!line && measure(ctx, tok.text) > width) line = breakLong(tok.text, width);
        else line = trial;
        return;
      }
      pushLine();
      if (measure(ctx, tok.text) > width) line = breakLong(tok.text, width);
      else line = tok.text;
    });
    if (line || !lines.length) pushLine();
    return lines;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawLines(ctx, lines, x, y, lineH) {
    lines.forEach(function (ln, i) {
      ctx.fillText(ln, x, y + i * lineH);
    });
    return lines.length * lineH;
  }

  function loadImage(img) {
    if (!img) return Promise.resolve(null);
    if (img.complete && img.naturalWidth) return Promise.resolve(img);
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        resolve(img.naturalWidth ? img : null);
      }
      img.addEventListener('load', finish);
      img.addEventListener('error', function () { resolve(null); });
      setTimeout(finish, 4000);
    });
  }

  function waitImages(scene) {
    var jobs = [];
    scene.cards.forEach(function (card) {
      card.items.forEach(function (item) {
        if (item.image) jobs.push(loadImage(item.image));
        if (item.full && item.full.image) jobs.push(loadImage(item.full.image));
      });
    });
    return Promise.all(jobs);
  }

  function badgeSize(ctx, label) {
    setFont(ctx, '12px ' + FONT_LAB, '#fff');
    var w = Math.ceil(measure(ctx, label) + 12);
    return { w: w, h: 18 };
  }

  function layoutLabeled(ctx, label, text, maxW, font, color, lineH, labColor) {
    setFont(ctx, font, color);
    if (!label) {
      var plain = wrapTokens(ctx, text, maxW);
      return { lines: plain, height: plain.length * lineH, badge: null, firstIndent: 0 };
    }
    var badge = badgeSize(ctx, label);
    badge.color = labColor;
    badge.label = label;
    setFont(ctx, font, color);
    var indent = badge.w + 6;
    var firstW = Math.max(40, maxW - indent);
    var lines = wrapFirstWidth(ctx, text, firstW, maxW);
    return { lines: lines, height: Math.max(badge.h + 2, lines.length * lineH), badge: badge, firstIndent: indent, lineH: lineH };
  }

  function itemHeight(ctx, item, innerW, kind) {
    var h = 0;
    if (item.image && item.image.naturalWidth) {
      var ih = Math.round(innerW * item.image.naturalHeight / item.image.naturalWidth);
      h += ih + 12;
    }
    if (item.chap) {
      setFont(ctx, '15px ' + FONT, PALETTE.sub);
      h += wrapTokens(ctx, item.chap, innerW).length * 24 + 8;
    }
    if (item.orig) {
      setFont(ctx, '25px ' + FONT, PALETTE.ink, '1px');
      h += wrapTokens(ctx, item.orig, innerW).length * 42.5;
    }
    if (item.en) {
      setFont(ctx, 'italic 20px ' + FONT_EN, PALETTE.ink);
      h += wrapTokens(ctx, item.en, innerW).length * 31;
    }
    if (item.eum) {
      var eum = layoutLabeled(ctx, item.eumLab || '음', item.eum, innerW, '18px ' + FONT, PALETTE.eum, 28.8, kind.lab);
      h += 8 + eum.height + 6;
    }
    item.puls.forEach(function (pul, idx) {
      if (pul.plain) {
        setFont(ctx, '20px ' + FONT, PALETTE.ink);
        h += (idx ? 8 : 0) + wrapTokens(ctx, pul.text, innerW).length * 32;
      } else {
        var block = layoutLabeled(ctx, pul.lab || '풀이', pul.text, innerW, '19px ' + FONT, PALETTE.ink, 33.25, kind.lab);
        h += 8 + 8 + block.height;
      }
    });
    if (item.full) {
      h += 10 + 12 + itemHeight(ctx, item.full, innerW - 24, kind) + 10;
    }
    if (item.src) {
      setFont(ctx, '14px ' + FONT, PALETTE.sub);
      h += 6 + wrapTokens(ctx, item.src, innerW).length * 22;
    }
    item.notes.forEach(function (note) {
      setFont(ctx, '16px ' + FONT, PALETTE.note);
      h += 8 + wrapTokens(ctx, note, innerW).length * 25.6;
    });
    return h;
  }

  function cardInnerWidth() {
    return PAGE_W - PAD_X * 2 - CARD_PAD_X * 2 - 4;
  }

  function cardHeight(ctx, card) {
    var innerW = cardInnerWidth();
    var h = CARD_PAD_TOP + CARD_PAD_BOTTOM;
    if (card.book || card.no) h += 28;
    if (card.hz) h += 20;
    if (card.title) {
      setFont(ctx, '16px ' + FONT, PALETTE.sub);
      h += wrapTokens(ctx, card.title, innerW).length * 25.6 + 4;
    }
    if (card.book || card.no || card.title) h += 10;
    card.intros.forEach(function (intro) {
      setFont(ctx, '14px ' + FONT, PALETTE.sub);
      h += wrapTokens(ctx, intro, innerW).length * 22.4 + 8;
    });
    card.items.forEach(function (item, i) {
      if (i) h += 16;
      h += itemHeight(ctx, item, innerW, card.kind);
      if (card.items.length > 1 && i < card.items.length - 1) h += 10;
    });
    return Math.ceil(h);
  }

  function headerHeight(ctx, scene) {
    var h = 30;
    h += 22;
    if (scene.date) h += 32;
    if (scene.theme) {
      setFont(ctx, '16px ' + FONT, PALETTE.sub);
      h += wrapTokens(ctx, '오늘의 주제 · ' + scene.theme, PAGE_W - PAD_X * 2).length * 25.6 + 6;
    }
    h += 8;
    return h;
  }

  function drawBadge(ctx, badge, x, y) {
    ctx.save();
    ctx.fillStyle = badge.color || PALETTE.lab;
    roundRectPath(ctx, x, y + 2, badge.w, badge.h, 6);
    ctx.fill();
    setFont(ctx, '12px ' + FONT_LAB, '#fff');
    ctx.textBaseline = 'middle';
    ctx.fillText(badge.label, x + 6, y + 2 + badge.h / 2 + 0.5);
    ctx.restore();
  }

  function drawLabeled(ctx, block, x, y, font, color) {
    if (block.badge) drawBadge(ctx, block.badge, x, y);
    setFont(ctx, font, color);
    block.lines.forEach(function (ln, i) {
      var lx = x + (i === 0 ? block.firstIndent : 0);
      ctx.fillText(ln, lx, y + i * block.lineH);
    });
    return block.height;
  }

  function drawItem(ctx, item, x, y, innerW, kind) {
    var start = y;
    if (item.image && item.image.naturalWidth) {
      var ih = Math.round(innerW * item.image.naturalHeight / item.image.naturalWidth);
      ctx.save();
      roundRectPath(ctx, x, y, innerW, ih, 12);
      ctx.clip();
      ctx.fillStyle = '#efe4d0';
      ctx.fillRect(x, y, innerW, ih);
      ctx.drawImage(item.image, x, y, innerW, ih);
      ctx.restore();
      y += ih + 12;
    }
    if (item.chap) {
      setFont(ctx, '15px ' + FONT, PALETTE.sub);
      var chapLines = wrapTokens(ctx, item.chap, innerW);
      y += drawLines(ctx, chapLines, x, y, 24) + 8;
    }
    if (item.orig) {
      setFont(ctx, '25px ' + FONT, PALETTE.ink, '1px');
      var origLines = wrapTokens(ctx, item.orig, innerW);
      y += drawLines(ctx, origLines, x, y, 42.5);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    if (item.en) {
      setFont(ctx, 'italic 20px ' + FONT_EN, PALETTE.ink);
      var enLines = wrapTokens(ctx, item.en, innerW);
      y += drawLines(ctx, enLines, x, y, 31);
    }
    if (item.eum) {
      y += 8;
      var eum = layoutLabeled(ctx, item.eumLab || '음', item.eum, innerW, '18px ' + FONT, PALETTE.eum, 28.8, kind.lab);
      y += drawLabeled(ctx, eum, x, y, '18px ' + FONT, PALETTE.eum) + 6;
    }
    item.puls.forEach(function (pul) {
      if (pul.plain) {
        y += 8;
        setFont(ctx, '20px ' + FONT, PALETTE.ink);
        var plain = wrapTokens(ctx, pul.text, innerW);
        y += drawLines(ctx, plain, x, y, 32);
      } else {
        y += 8;
        ctx.strokeStyle = PALETTE.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + innerW, y);
        ctx.stroke();
        y += 8;
        var block = layoutLabeled(ctx, pul.lab || '풀이', pul.text, innerW, '19px ' + FONT, PALETTE.ink, 33.25, kind.lab);
        y += drawLabeled(ctx, block, x, y, '19px ' + FONT, PALETTE.ink);
      }
    });
    if (item.full) {
      y += 10;
      var boxH = 12 + itemHeight(ctx, item.full, innerW - 24, kind) + 10;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.strokeStyle = PALETTE.line;
      ctx.setLineDash([5, 4]);
      roundRectPath(ctx, x, y, innerW, boxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawItem(ctx, item.full, x + 12, y + 12, innerW - 24, kind);
      y += boxH;
    }
    if (item.src) {
      y += 6;
      setFont(ctx, '14px ' + FONT, PALETTE.sub);
      var srcLines = wrapTokens(ctx, item.src, innerW);
      y += drawLines(ctx, srcLines, x, y, 22);
    }
    item.notes.forEach(function (note) {
      y += 8;
      setFont(ctx, '16px ' + FONT, PALETTE.note);
      var noteLines = wrapTokens(ctx, note, innerW);
      y += drawLines(ctx, noteLines, x, y, 25.6);
    });
    return y - start;
  }

  function drawCard(ctx, card, x, y, w, h) {
    var kind = card.kind;
    ctx.save();
    ctx.shadowColor = 'rgba(90,60,30,.08)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    roundRectPath(ctx, x, y, w, h, CARD_R);
    ctx.fillStyle = kind.bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, CARD_R);
    ctx.clip();
    ctx.fillStyle = kind.left;
    ctx.fillRect(x, y, LEFT_BAR, h);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, CARD_R);
    ctx.strokeStyle = kind.border;
    ctx.lineWidth = kind.thick ? 2 : 1;
    ctx.stroke();
    ctx.restore();

    var innerX = x + LEFT_BAR + CARD_PAD_X;
    var innerW = cardInnerWidth();
    var cy = y + CARD_PAD_TOP;
    if (card.book || card.no) {
      setFont(ctx, '700 19px ' + FONT, kind.book);
      if (card.book) ctx.fillText(card.book, innerX, cy);
      if (card.no) {
        setFont(ctx, '13px ' + FONT, PALETTE.sub);
        var noW = measure(ctx, card.no);
        ctx.fillText(card.no, x + w - CARD_PAD_X - noW, cy + 4);
      }
      cy += 26;
    }
    if (card.hz) {
      setFont(ctx, '16px ' + FONT, PALETTE.sub);
      ctx.fillText(card.hz, innerX, cy);
      cy += 20;
    }
    if (card.title) {
      setFont(ctx, '16px ' + FONT, PALETTE.sub);
      var titleLines = wrapTokens(ctx, card.title, innerW);
      cy += drawLines(ctx, titleLines, innerX, cy, 25.6) + 4;
    }
    if (card.book || card.no || card.title) {
      ctx.save();
      ctx.strokeStyle = PALETTE.line;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(innerX, cy);
      ctx.lineTo(innerX + innerW, cy);
      ctx.stroke();
      ctx.restore();
      cy += 10;
    }
    card.intros.forEach(function (intro) {
      setFont(ctx, '14px ' + FONT, PALETTE.sub);
      var introLines = wrapTokens(ctx, intro, innerW);
      cy += drawLines(ctx, introLines, innerX, cy, 22.4) + 8;
    });
    card.items.forEach(function (item, i) {
      if (i) cy += 8;
      cy += drawItem(ctx, item, innerX, cy, innerW, kind);
      if (card.items.length > 1 && i < card.items.length - 1) {
        cy += 10;
        ctx.save();
        ctx.strokeStyle = PALETTE.line;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(innerX, cy);
        ctx.lineTo(innerX + innerW, cy);
        ctx.stroke();
        ctx.restore();
        cy += 8;
      }
    });
  }

  function drawHeader(ctx, scene, y) {
    ctx.textAlign = 'center';
    setFont(ctx, '700 22px ' + FONT, PALETTE.accent, '2px');
    ctx.textAlign = 'center';
    ctx.fillText(scene.title, PAGE_W / 2, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    y += 30;
    setFont(ctx, '14px ' + FONT, PALETTE.sub);
    ctx.textAlign = 'center';
    ctx.fillText(scene.hanja, PAGE_W / 2, y);
    y += 22;
    if (scene.date) {
      setFont(ctx, '700 20px ' + FONT, PALETTE.ink);
      ctx.textAlign = 'center';
      ctx.fillText(scene.date, PAGE_W / 2, y);
      y += 32;
    }
    if (scene.theme) {
      setFont(ctx, '16px ' + FONT, PALETTE.sub);
      ctx.textAlign = 'center';
      var themeLines = wrapTokens(ctx, '오늘의 주제 · ' + scene.theme, PAGE_W - PAD_X * 2);
      themeLines.forEach(function (ln, i) {
        ctx.fillText(ln, PAGE_W / 2, y + i * 25.6);
      });
      y += themeLines.length * 25.6 + 6;
    }
    ctx.textAlign = 'left';
    return y + 8;
  }

  function makeCanvas(scene) {
    var probe = document.createElement('canvas');
    var pctx = probe.getContext('2d');
    var headH = headerHeight(pctx, scene);
    var heights = scene.cards.map(function (card) { return cardHeight(pctx, card); });
    var bodyH = heights.reduce(function (sum, h, i) { return sum + h + (i ? CARD_GAP : 0); }, 0);
    var footH = 36;
    var cssH = Math.ceil(PAD_TOP + headH + bodyH + footH + PAD_BOTTOM);
    var canvas = document.createElement('canvas');
    canvas.width = PAGE_W * SCALE;
    canvas.height = cssH * SCALE;
    var ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, PAGE_W, cssH);

    var y = drawHeader(ctx, scene, PAD_TOP);
    var cardW = PAGE_W - PAD_X * 2;
    scene.cards.forEach(function (card, i) {
      drawCard(ctx, card, PAD_X, y, cardW, heights[i]);
      y += heights[i] + CARD_GAP;
    });
    y += 8;
    setFont(ctx, '13px ' + FONT, PALETTE.sub);
    ctx.textAlign = 'center';
    ctx.fillText(scene.footer, PAGE_W / 2, y);
    ctx.textAlign = 'left';
    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('png'));
        }, 'image/png');
        return;
      }
      try {
        var data = canvas.toDataURL('image/png');
        var bin = atob(data.split(',')[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      } catch (err) {
        reject(err);
      }
    });
  }

  function renderPng() {
    var scene = collectScene();
    if (!scene.cards.length) return Promise.reject(new Error('empty'));
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return fontsReady.then(function () { return waitImages(scene); }).then(function () {
      return canvasToBlob(makeCanvas(scene));
    });
  }

  function sceneKey() {
    return filename() + '|' + nodeText(document.getElementById('date')) + '|' + themeTitle();
  }

  function rememberBlob(blob) {
    cachedBlob = blob;
    cachedKey = sceneKey();
    return blob;
  }

  function currentCachedBlob() {
    if (cachedBlob && cachedKey === sceneKey()) return cachedBlob;
    return null;
  }

  function schedulePrecache() {
    if (!isMobileDevice()) return;
    clearTimeout(precacheTimer);
    precacheTimer = setTimeout(function () {
      renderPng().then(rememberBlob).catch(function () {});
    }, 30);
  }

  function watchScene() {
    if (sceneWatching || typeof MutationObserver !== 'function') return;
    sceneWatching = true;
    var obs = new MutationObserver(function () { schedulePrecache(); });
    ['cards', 'themeBox', 'gosaBox', 'memoTop', 'memoBottom', 'date'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, subtree: true, characterData: true });
    });
    root.addEventListener('hashchange', schedulePrecache);
  }

  function isMobileDevice() {
    var nav = root.navigator || {};
    var ua = String(nav.userAgent || '');
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) return true;
    if (/Whale/i.test(ua) && /Mobile|Android|iPhone|iPad/i.test(ua)) return true;
    if (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1) return true;
    try {
      if (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) return true;
    } catch (e) {}
    return false;
  }

  function copyIdleLabel() {
    return isMobileDevice() ? SHARE_LABEL : COPY_LABEL;
  }

  function applyCopyLabel() {
    var btn = document.getElementById('bandCopyBtn');
    if (!btn || copyBtnTimer) return;
    btn.textContent = copyIdleLabel();
  }

  function pngFile(blob) {
    return new File([blob], filename(), { type: 'image/png' });
  }

  function probePngFile() {
    try {
      return new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'probe.png', { type: 'image/png' });
    } catch (e) {
      return null;
    }
  }

  function canShareFiles(file) {
    var nav = root.navigator || {};
    if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
    var target = file || probePngFile();
    if (!target) return false;
    try {
      return nav.canShare({ files: [target] }) === true;
    } catch (err) {
      return false;
    }
  }

  function canClipboardImage() {
    return !!(root.ClipboardItem && navigator.clipboard && typeof navigator.clipboard.write === 'function');
  }

  function writeClipboard(blobOrPromise) {
    var item;
    try {
      item = new ClipboardItem({ 'image/png': blobOrPromise });
    } catch (e) {
      return Promise.resolve(blobOrPromise).then(function (blob) {
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      });
    }
    return navigator.clipboard.write([item]);
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name || filename();
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function showToast(msg) {
    var toast = document.getElementById('bandToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'bandToast';
      toast.className = 'band-toast hidden';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.add('hidden'); }, 2000);
  }

  function flashButton(btn, okText, idleText, timerName) {
    if (!btn) return;
    btn.textContent = okText;
    if (timerName === 'copy') {
      clearTimeout(copyBtnTimer);
      copyBtnTimer = setTimeout(function () { btn.textContent = idleText; }, 2000);
    } else {
      clearTimeout(saveBtnTimer);
      saveBtnTimer = setTimeout(function () { btn.textContent = idleText; }, 2000);
    }
  }

  function saveBlob(blob, toastMsg) {
    downloadBlob(blob, filename());
    showToast(toastMsg || SAVE_OK);
    flashButton(document.getElementById('bandCopyBtn'), '저장됨', copyIdleLabel(), 'copy');
  }

  function failCopy() {
    showToast(FAIL);
    flashButton(document.getElementById('bandCopyBtn'), isMobileDevice() ? '공유 실패' : '복사 실패', copyIdleLabel(), 'copy');
  }

  function restoreCopyButton() {
    var btn = document.getElementById('bandCopyBtn');
    if (!btn) return;
    clearTimeout(copyBtnTimer);
    copyBtnTimer = 0;
    btn.textContent = copyIdleLabel();
  }

  function sharePng(blob) {
    var file;
    try {
      file = pngFile(blob);
    } catch (e) {
      saveBlob(blob, MOBILE_SAVE_OK);
      return Promise.resolve();
    }
    if (!canShareFiles(file)) {
      saveBlob(blob, MOBILE_SAVE_OK);
      return Promise.resolve();
    }
    var sharePromise;
    try {
      sharePromise = navigator.share({ files: [file], title: SHARE_TITLE });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        restoreCopyButton();
        return Promise.resolve();
      }
      saveBlob(blob, MOBILE_SAVE_OK);
      return Promise.resolve();
    }
    return Promise.resolve(sharePromise).then(function () {
      flashButton(document.getElementById('bandCopyBtn'), '공유됨', copyIdleLabel(), 'copy');
    }).catch(function (err) {
      if (err && err.name === 'AbortError') {
        restoreCopyButton();
        return;
      }
      saveBlob(blob, MOBILE_SAVE_OK);
    });
  }

  function onMobileShare() {
    var ready = currentCachedBlob();
    if (ready) {
      sharePng(ready);
      schedulePrecache();
      return;
    }
    renderPng().then(function (blob) {
      rememberBlob(blob);
      return sharePng(blob);
    }).catch(failCopy);
  }

  function onDesktopCopy() {
    var blobPromise = renderPng();
    if (canClipboardImage()) {
      writeClipboard(blobPromise).then(function () {
        showToast(COPY_OK);
        flashButton(document.getElementById('bandCopyBtn'), '복사됨', COPY_LABEL, 'copy');
      }).catch(function () {
        blobPromise.then(function (blob) { saveBlob(blob); }).catch(failCopy);
      });
      return;
    }
    blobPromise.then(function (blob) { saveBlob(blob); }).catch(failCopy);
  }

  function onCopy() {
    if (isMobileDevice()) {
      onMobileShare();
      return;
    }
    onDesktopCopy();
  }

  function onSave() {
    renderPng().then(function (blob) {
      downloadBlob(blob, filename());
      showToast(SAVE_OK);
      flashButton(document.getElementById('bandSaveBtn'), '저장됨', SAVE_LABEL, 'save');
    }).catch(function () {
      showToast(FAIL);
      flashButton(document.getElementById('bandSaveBtn'), '저장 실패', SAVE_LABEL, 'save');
    });
  }

  function init() {
    var copyBtn = document.getElementById('bandCopyBtn');
    var saveBtn = document.getElementById('bandSaveBtn');
    applyCopyLabel();
    if (copyBtn) copyBtn.onclick = onCopy;
    if (saveBtn) saveBtn.onclick = onSave;
    if (isMobileDevice()) {
      watchScene();
      schedulePrecache();
    }
  }

  var api = {
    collectScene: collectScene,
    renderPng: renderPng,
    filename: filename,
    init: init,
    isMobileDevice: isMobileDevice,
    COPY_OK: COPY_OK,
    SAVE_OK: SAVE_OK,
    MOBILE_SAVE_OK: MOBILE_SAVE_OK,
    SHARE_LABEL: SHARE_LABEL
  };
  root.HanmadiBandCard = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);
