# 현재 작업 상태

2026-12-10까지의 전체 기록은 [docs/development/handoffs/HISTORY.md](docs/development/handoffs/HISTORY.md)에 있습니다.

## 배포된 상태

- 사이트: https://fffdsaw.github.io/fromm-viewer/ (main을 GitHub Pages가 배포)
- 확장프로그램 1.1.0 (`downloads/chrome_extension.zip`, 원본 `chrome_extension/`)
- 폴더 바로 열기 도우미 (`downloads/Fromm-Folder-Helper-Mac.zip`, `downloads/Fromm-Folder-Helper-Windows.cmd`, 원본 `helpers/folder/`)
- Windows LIVE 도구 0.5.0 (Release `native-live-0.5.0`, 예비용)
- 최근 병합: PR #201 (LIVE 64바이트 키 웹 재생, 폴더 바로 열기)

## 진행 중: 저장소 정리 (브랜치 `claude/fromweb-security-audit-owlkv6`)

- 페이지 스크립트 `web-*.js`, `mobile-sync-test.js` → `js/`; 스타일 `*.css` → `css/`; 확장 ZIP·도우미 설치 파일 → `downloads/`. `index.html`, `sw.js`, `manifest.webmanifest`는 맨 위에 그대로 둡니다(사이트 주소·앱 설치 범위 유지).
- 같이 바꾼 곳: `index.html` 경로, 모듈의 `../vendor/` 동적 import, `css/glowme.css`의 `../assets/`, 도우미 빌드 출력, `.gitattributes`, 워크플로 경로·배포 확인 목록, 테스트 경로, 문서 링크.
- 옛 커밋을 읽는 테스트(`git show <옛커밋>:web-….js`, `git archive`)는 옛 경로를 그대로 씁니다.
- 테스트 서버는 `test/helpers/asset-path.cjs`로 URL을 파일 위치로 바꿉니다. 옮기기 전 HTML(비교 기준)이 맨 위 경로로 요청해도 찾아 줍니다.
- Windows LIVE 벤치마크(`native-live/src/frame-benchmark-main.cjs`)는 `js/web-native-live.js`를 먼저 찾고, 없으면 패키지의 맨 위 파일을 씁니다. 계약 테스트는 이 한 줄 차이만 허용합니다.
- README·docs 목록·기능 안내서 12개를 짧게 다시 썼습니다.
- 외부 영향: 예전 확장 ZIP 주소(`…/main/chrome_extension.zip`)는 이 정리 후 404가 됩니다. 사이트·문서의 링크는 새 주소로 바꿨습니다.

## 테스트 방법

```sh
node --test test/*.test.cjs native-live/test/*.test.cjs      # 유닛 전체
node helpers/folder/build.cjs --check                        # 도우미 설치 파일 최신 여부
git -c core.whitespace=cr-at-eol diff --check                # index.html은 CRLF
# 화면 테스트: .github/workflows/*.yml 의 node test/*.browser.cjs 목록
```

CI 기준: Node.js 22, Playwright 1.62.1, Chromium, axe-core 4.14.0.

## 알려진 한계

- 폴더 바로 열기: 실제 Mac·Windows의 Chrome에서 직접 눌러 보지 않았습니다(보안 경고 창, 폴더 선택 창 위치).
- LIVE 64바이트 키 웹 재생: 실제 방송으로 확인하지 않았습니다.
- 이 작업 환경에서는 `votes`, `channel-photos` 화면 테스트의 저장 파일 이름이 `download`로 나옵니다. main에서도 같아 환경 문제로 보며, CI에서는 통과합니다.
- `artist-folder-settings`, `conversation-rich-media-live`는 시간에 민감해 CI에서 가끔 한 번 실패합니다.
