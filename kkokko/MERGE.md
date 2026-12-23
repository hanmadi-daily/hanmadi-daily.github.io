# 매일 꼬꼬상식을 한마디 앱에 붙이는 법

지금은 `kkokko/` 폴더의 **독립 페이지**입니다. 나중에 한마디(`index.html`)에 붙일 때 바꿀 곳이 최소가 되도록 만들었습니다.

## 붙이기 쉬운 이유

- 모듈은 `kk.js`(전역 `KKokko` 하나), `kk-news.js`(전역 `KKokkoNews`), `kk-history.js`(전역 `KKokkoHistory`), `kk-math.js`(전역 `KKokkoMath`), `kk-math-quiz.js`(전역 `KKokkoMathQuiz`), `kk-history-quiz.js`(전역 `KKokkoHistoryQuiz`), `kk-game.js`(전역 `KKokkoGame`), `kk.css`(클래스 모두 `kk-` 접두)이고, 데이터는 `entries.json`, `game.json`, `news.json`, `history.json`, `math.json`, `math_quiz.json`, `history_quiz.json`입니다.
- 글자 크기는 한마디의 `--fz` 와 같은 저장소 키(`hanmadi_fz`)를 씁니다. 색은 꼬꼬상식 고유 토큰(`--kk-ink` `--kk-accent` 등, 청록·산호)을 `.kk-root` 안에 두어, 한마디의 황토색에 물들지 않습니다.
- 대표 그림 경로는 상대 경로(`img/…`)입니다. 한마디 루트에 붙일 때는 `KKokko.mount(..., { assetBase: 'kkokko/' })` 를 줍니다.
- 카드 아래 작은 저작권 한 줄(`kk-credit`)은 모듈이 그립니다.
- 날짜는 한마디의 `ymdInSeoul` 과 같은 방식(Asia/Seoul)으로 계산합니다.
- 경로는 `#kkokko`(오늘 카드 + 꼬리 길)와 `#kkokko/N`(N일째 이야기). 한마디의 `#YYYY-MM-DD`, `#themes`, `#theme/…`, `#theme-day/…` 와 겹치지 않습니다.
- 서비스워커·캐시 이름은 따로(`kkokko-…`)라 지금은 한마디 캐시와 섞이지 않습니다.

## 붙이는 순서(한마디 `index.html` 기준)

1. **CSS**: `kk.css` 내용을 한마디 `<style>` 안(예: `/* THEME-CSS-END */` 아래)에 붙인다. 그대로 두면 되고 이름 충돌은 없다.
2. **자바스크립트**: `kk.js`, `kk-news.js`, `kk-history.js`, `kk-game.js` 내용을 한마디 `<script>` 안, 경로 처리 코드보다 위에 붙인다(또는 `scripts/build_themes.js` 처럼 빌드 단계에서 주입).
3. **데이터**: `entries.json` 의 `entries` 배열을 한마디 `<script>` 안 `const KK_ENTRIES=[…];` 로 넣는다(빌드로 주입하면 `kkokko/entries.json` 이 원본이 된다). `game.json` 은 `const KK_GAME={…};`, `news.json` 은 `const KK_NEWS={…};`, `history.json` 은 `const KK_HISTORY={…};` 로 같이 넣는다. 한마디의 CSP 는 `connect-src 'self'` 라 `fetch('kkokko/entries.json')` 도 되지만, 앱 안에 넣으면 오프라인에서도 바로 열린다. 스무고개 정답은 `game.json`의 해시만 쓰고, 미래 이야기를 `entries`에서 끌어와 미리 보여 주지 않는다.
4. **버튼 한 개**: 한마디 `.tools` 에 `<button id="kkBtn">꼬꼬상식</button>` 을 더하고 `document.getElementById('kkBtn').onclick=()=>{location.hash=KKokko.ROUTE;};`
5. **상자 한 개**: `<main>` 안에 `<div id="kkBox" class="hidden"></div>`.
6. **경로 처리 한 줄**: 한마디가 해시를 해석하는 곳 맨 앞에서 `if (KKokko.handles(location.hash)) { 한마디 화면 요소(#cards, #themeBox 등)를 숨기고 #kkBox 를 보이고 kkView.draw(); return; }` 처럼 가로챈다. `kkView` 는 시작할 때 `const kkView=KKokko.mount(document.getElementById('kkBox'), KK_ENTRIES, { afterDraw(el, r){ KKokkoNews.attach(el, KK_NEWS, r); KKokkoGame.attach(el, KK_GAME, r); KKokkoHistory.attach(el, KK_HISTORY, r); } });` 로 한 번만 만든다. 다른 경로로 갈 때는 `#kkBox` 를 다시 숨긴다. (`mount` 는 `showTitle:false` 를 줄 수 있고, 기본은 모듈 제목을 그린다.)
7. **돌아가기**: 지금은 카드 위에 한마디로 돌아가는 링크가 껍데기(`index.html`)에 있다. 붙인 뒤에는 한마디 머리글의 「오늘」 버튼 등으로 돌아가므로 껍데기 파일은 쓰지 않는다.
8. **캐시**: 한마디 `sw.js` 의 `PRECACHE` 를 늘릴 필요는 없다(네트워크 우선·같은 출처 모두 캐시). 붙인 날 한마디 `CACHE` 이름을 바꾼다. `kkokko/sw.js` 와 `kkokko/index.html`, `kk-page.js`, `kk-standalone.css` 는 지운다(원하면 옛 주소 `/kkokko/` 에 한마디로 보내는 짧은 `index.html` 만 남긴다).
9. **시험**: `test/kkokko.test.js` 는 `kkokko/` 폴더를 읽는다. 폴더 구조를 바꾸면 경로를 맞추고, 한마디 시험(`themes`, `corpus`)이 그대로 통과하는지 확인한다.

## 알아 둘 점

- 한마디 루트 `sw.js` 는 새 버전이 활성화될 때 **자기 `CACHE` 가 아닌 모든 캐시를 지웁니다**(`kkokko-…` 포함). 그러면 꼬꼬상식 오프라인 캐시가 한 번 비지만, 다음에 열 때 다시 채워지므로 문제는 없습니다.
- 한마디 CSP 는 `script-src 'unsafe-inline'`, 단독 페이지 CSP 는 `script-src 'self'` 입니다. 모듈을 한마디에 인라인으로 넣으면 CSP 를 건드릴 필요가 없습니다.
- 한마디의 `.hidden` 과 이름이 겹치는 것은 없습니다(모듈은 `kk-` 만 씀). 한마디의 `.card` 와도 겹치지 않습니다(`.kk-card`).
