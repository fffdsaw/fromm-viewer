# liquid-glass-webgl (시험 중, 사이트에 아직 연결 안 됨)

- 출처: https://github.com/bilalgursen/liquid-glass (MIT, `LICENSE`), 문서 https://liquidglass.onemorethink.dev/docs
- `engine.js`, `dom-snapshot.js`: 레지스트리(`/r/card.json`)의 `engine.ts`, `dom-snapshot.ts`에서 타입만 지운 것(esbuild, 내용 그대로).
- `card-glass.js`: React 없이 엔진을 붙이는 우리 연결 코드. `glass-layer.tsx`·`glass-card.tsx`의 카드(clear, radial) 부분만 옮김.
- 되돌릴 곳: 이 시험 전 사이트는 main 2e4be30(PR #207)의 SVG 유리.
