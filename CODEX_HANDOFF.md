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

## 같은 브랜치 추가: 저장 오류·음성 버튼·사진 확장자 (2026-12-10)

- 폴더 저장 "A requested file or directory could not be found": 기억한 저장 폴더가 옮겨지거나 지워진 경우입니다. `js/web-save-folder.js`가 폴더가 아직 있는지 확인하고, 없으면 그 폴더만 잊은 뒤 "전에 고른 ○○ 폴더를 찾을 수 없어요" 문구로 다시 묻습니다. 예전 아티스트별·기본 폴더가 사라졌으면 건너뛰고, 검사 중 사라진 파일(.crswap 등)도 건너뜁니다. 남은 경우의 영어 오류는 한국어 안내로 바꿉니다.
- 사용자 확인: 폴더를 옮기지 않았는데도 같은 오류가 났습니다. 폴더 안 항목이 목록에는 있다가 읽는 순간 없는 경우(깨진 바로가기·별칭, Chrome 저장 중 임시 `.crswap`, 동기화 앱이 바꾸는 파일)도 같은 NotFoundError로 저장 전체가 멈췄습니다. 검사가 이런 항목을 건너뛰도록 한 수정이 이 경우를 고칩니다(`test/media-bulk-save.test.cjs`에 재현 검사, 수정 전 코드에서 실패 확인).
- 설정에서 "투명 유리"를 끄면 전체대화 음성 카드의 재생·다운 아이콘이 흰색이라 밝은 테마에서 안 보이던 문제: 글자색과 테두리를 테마 글자색으로 (`css/themes.css`).
- 사진 확장자: 서버가 PNG·WebP를 `image/jpeg`로 알려줘도 파일 첫 바이트로 실제 형식을 보고 이름을 짓습니다(`imageMimeFromBytes`). 채널 사진은 예전에 `.jpg`로 저장한 같은 사진을 그대로 인정해 다시 받지 않습니다. 채팅 사진은 스트리밍 저장 때 첫 조각을 먼저 읽고 이름을 정합니다(영상·음성 순서는 그대로).
- 테스트: `test/artist-save-folders.browser.cjs`(사라진 기본·예전 폴더), `test/small-player-layout.browser.cjs`(유리 끔 음성 버튼), 새 `test/photo-real-format.browser.cjs`(워크플로 media-bulk-save에 추가). 세 검사 모두 수정 전 코드에서 실패하는 것을 확인했습니다(사용자가 본 오류 문구가 그대로 재현됨).
- 결과(이 환경, Node 22.23.5 · Playwright 1.63.0 · Chromium): 유닛 294 통과·0 실패. 워크플로의 화면 테스트 102개 중 99 통과, `lightbox-browse`는 폴더 확인을 `entries()`로 바꾼 뒤(e720b55) 다시 통과, `channel-photos`·`votes`는 아래 환경 문제. CI의 media-bulk-save 실패(테스트용 가짜 폴더에 `keys()`가 없음)도 e720b55로 해결.
- 사용자 선택(2026-12-10): 2번은 PC ⌘A / Ctrl+A 단축키로 전체선택(미디어·사진·영상·음성·Channel/Replay 목록, 입력칸·열린 창·확대 보기·전체대화·휴대폰은 그대로, 다시 눌러도 해제하지 않음). 3번은 보던 곳 유지 — 지금 동작이 이미 그렇고 Channel 다녀온 뒤 미디어·전체대화가 같은 항목으로 돌아오는 것을 `test/select-all-shortcut.browser.cjs`로 고정.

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
