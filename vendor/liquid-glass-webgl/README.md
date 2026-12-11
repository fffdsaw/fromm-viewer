# liquid-glass-webgl (PC 머리 막대·설정 스위치·조절 막대에 연결됨)

- 출처: https://github.com/bilalgursen/liquid-glass (MIT, `LICENSE`), 문서 https://liquidglass.onemorethink.dev/docs
- 라이브러리 코드에서 타입만 지운 것(esbuild, 내용 그대로):
  - `engine.js`, `dom-snapshot.js`: 레지스트리 `/r/card.json`의 `engine.ts`, `dom-snapshot.ts`.
  - `runtime.js`, `draw.js`, `physics.js`, `tokens.js`: 레지스트리 `/r/switch.json`·`/r/slider.json`의 `controls/glass/*`.
  - 바꾼 곳은 모듈 주소에 `?v=` 꼬리표를 붙인 것뿐.
- 우리 연결 코드(React 없이):
  - `card-glass.js`: `glass-layer.tsx`·`glass-card.tsx`의 카드(clear, radial) 부분. 사이트의 `js/web-card-glass.js`가 PC 머리 막대(`.viewer-header`)에 붙임.
    - 우리가 더한 것: 마우스가 움직일 때 뒤 그림이 "바뀜" 표시만으로 다시 찍히는 건 48ms에 한 번까지(스크롤·크기 변화는 바로).
  - `controls.js`: `Switch.tsx`, `RangeSlider.tsx`의 움직임·그리기 함수를 그대로 옮김. 사이트의 `js/web-artist-folder-switch.js`가 설정 창 스위치·조절 막대에 붙임. 막대 색은 라이브러리 파랑 대신 우리 테마 색.
- 끄는 방법(되돌리기): 브라우저 콘솔에서 `localStorage.setItem('fromm.webglGlass.v1','off')` 후 새로고침하면 예전 CSS·SVG 모습. 다시 켜려면 `localStorage.removeItem('fromm.webglGlass.v1')`.
- 코드 되돌릴 곳: WebGL 전 사이트는 main 2e4be30(PR #207).
