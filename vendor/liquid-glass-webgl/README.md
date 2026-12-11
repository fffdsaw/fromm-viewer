# liquid-glass-webgl (PC에서 카드 밖 유리 전부에 연결됨)

- 출처: https://github.com/bilalgursen/liquid-glass (MIT, `LICENSE`), 문서 https://liquidglass.onemorethink.dev/docs
- 라이브러리 코드에서 타입만 지운 것(esbuild, 내용 그대로):
  - `engine.js`, `dom-snapshot.js`: 레지스트리 `/r/card.json`의 `engine.ts`, `dom-snapshot.ts`.
  - `runtime.js`, `draw.js`, `physics.js`, `tokens.js`: 레지스트리 `/r/switch.json`·`/r/slider.json`의 `controls/glass/*`.
  - 바꾼 곳은 모듈 주소에 `?v=` 꼬리표를 붙인 것, 그리고 `dom-snapshot.js`의 `missing`(못 그리는 사진 자리 색), `engine.js`의 `uSeeThrough`(뷰 값 `seeThrough` 0–1: 테두리 안쪽 몸통을 비워 페이지의 CSS 흐림이 보이게 함, 기본 0 = 원래대로).
- 우리 연결 코드(React 없이):
  - `card-glass.js`: `glass-layer.tsx`·`glass-card.tsx`의 카드(clear, radial) 부분. 사이트의 `js/web-card-glass.js`가 PC 머리 막대(`.viewer-header`)에 붙임.
    - 우리가 더한 것: 마우스가 움직일 때 뒤 그림이 "바뀜" 표시만으로 다시 찍히는 건 48ms에 한 번까지(스크롤·크기 변화는 바로).
  - `controls.js`: `Switch.tsx`, `RangeSlider.tsx`의 움직임·그리기 함수를 그대로 옮김. 사이트의 `js/web-artist-folder-switch.js`가 설정 창 스위치·조절 막대에 붙임. 막대 색은 라이브러리 파랑 대신 우리 테마 색.
    - 우리가 바꾼 것: 조절 막대를 Apple 크기로: 쉴 때 손잡이 `R_REST` 101.3×64단위(페이지에서 38×24px), 누를 때 렌즈 `R_LENS` 152×96단위(57×36px, 1.5배). 굴절·모서리·테두리 폭은 렌즈 높이에 맞춰 줄임(`R_PRESS_SCALE` = 96/120). 그려지는 줄은 `R_LINE`(16단위 = 페이지에서 6px).
  - `card-glass.js` 더: `update({tint, blur, optics})`로 설정 막대 값이 바로 바뀜, `fill`로 바탕색을 정할 수 있음.
  - `lens-glass.js`(우리가 쓴 것): 라이브러리 Tabs 렌즈(`glass-lens.tsx`, 투명 렌즈) 값으로 아무 요소에나 렌즈를 붙임. 사이트의 `js/web-webgl-glass.js`가 씀.
    - `scope`: 사이드바처럼 렌즈가 움직이는 곳은 그 영역 그림을 한 번 찍어 두고 옮겨 그림(움직여도 새로 안 찍음).
    - `plain`: 머리 막대 위 버튼처럼 뒤가 유리색뿐인 곳은 그림 없이 바탕색만(가장 가벼움).
    - `see`: 몸통을 비우고(`seeThrough` 1) 사이트 CSS 흐림이 채움. 뒤 그림은 테두리에서만 휨. 미디어 서버 사진은 CORS 허락이 없으면 그림에 못 들어가 유리색으로 채움(`missing`). 사진이 올라오거나 아래 전환이 끝나면 다시 찍음(`card-glass.js`도 같은 옵션).
    - 렌즈 테두리의 주변 비춤(reflection)은 끔: 밝은 페이지에서 렌즈 몸통을 회색으로 만들었음.
- 끄는 방법(되돌리기): 브라우저 콘솔에서 `localStorage.setItem('fromm.webglGlass.v1','off')` 후 새로고침하면 예전 CSS·SVG 모습. 다시 켜려면 `localStorage.removeItem('fromm.webglGlass.v1')`.
- 코드 되돌릴 곳: WebGL 전 사이트는 main 2e4be30(PR #207).
