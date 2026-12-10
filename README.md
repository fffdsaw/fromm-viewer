# Fromm Viewer

Fromm 계정으로 대화·사진·영상·음성을 보고 저장하는 웹 뷰어입니다. 투표 결과와 LIVE·Replay·Channel 영상도 볼 수 있습니다. 해당 계정의 구독·이용 권한이 필요합니다.

**[Viewer 열기](https://fffdsaw.github.io/fromm-viewer/)**

## 다운로드

| 파일 | 용도 |
| --- | --- |
| [Chrome 확장프로그램 1.1.0](https://raw.githubusercontent.com/fffdsaw/fromm-viewer/main/downloads/chrome_extension.zip) | 필수. PC Chrome·Edge |
| 폴더 바로 열기 도우미 [Mac](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Mac.zip) · [Windows](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Windows.cmd) | 선택. 저장한 파일을 Finder·탐색기에서 바로 보여 줌 |
| [Windows LIVE 도구 0.5.0](https://github.com/fffdsaw/fromm-viewer/releases/download/native-live-0.5.0/fromm-native-live-windows-x64.zip) | 예비. 웹에서 LIVE가 안 열릴 때만 |

휴대폰·Safari는 확장프로그램을 설치할 수 없어 일부 기능만 됩니다.

## 설치

1. 확장 ZIP을 계속 둘 폴더에 압축 해제합니다.
2. 주소창에 `chrome://extensions`(Edge는 `edge://extensions`)를 열고 **개발자 모드**를 켭니다.
3. **압축해제된 확장프로그램을 로드** → `manifest.json`이 있는 `chrome_extension` 폴더를 고릅니다.
4. **Fromm Stream Nexus Proxy 1.1.0**이 켜져 있는지 확인합니다. 예전 Fromm 확장은 끕니다.
5. Viewer를 열거나 새로고침합니다.

**업데이트:** 같은 폴더에 새 파일을 덮어쓰고, 확장 카드의 **새로고침**을 누른 뒤 Viewer를 강력 새로고침(Windows **Ctrl+F5**, Mac **⌘+Shift+R**)합니다. 확장은 자동으로 업데이트되지 않습니다. 설치한 폴더는 옮기거나 지우지 마세요.

## 로그인

**가입 이메일** → **이메일 확인** → **비밀번호** → **로그인** 순서로 진행한 뒤, 왼쪽에서 아티스트를 고릅니다. 이메일·접근 토큰·기기 ID는 이 브라우저에 저장되고, 비밀번호는 저장하지 않습니다. 이메일 확인이 안 되면 확장이 켜져 있는지 확인하고 새로고침하세요.

## 기능

| 기능 | 안내 |
| --- | --- |
| 대화 읽기·실시간 수신·전송, 검색, 날짜 이동 | [대화](docs/guides/CONVERSATION.md) |
| 내 글에 온 답장 찾기 | [답장](docs/guides/MY-REPLIES.md) |
| 사진·영상·음성 선택과 여러 개 저장 | [선택](docs/guides/DIRECT-SELECTION.md) · [저장](docs/guides/MEDIA-BULK-SAVE.md) |
| 저장 후 폴더 바로 열기 (PC) | [폴더 바로 열기](docs/guides/FOLDER-OPEN.md) |
| 투표 결과 보기 (참여는 안 됨) | [투표](docs/guides/VOTES.md) |
| Replay·Channel 영상·사진, 화질·속도·회전 | [Channel](docs/guides/CHANNEL-VIDEOS.md) · [플레이어](docs/guides/VIDEO-QUALITY.md) |
| LIVE 시청·댓글 | [웹 LIVE](docs/guides/WEB-LIVE.md) · [LIVE 플레이어](docs/guides/LIVE-PLAYER-UI.md) |

전체 문서 목록은 [docs](docs/README.md)에 있습니다.

## 폴더 구조

| 위치 | 내용 |
| --- | --- |
| `index.html`, `js/`, `css/`, `assets/`, `vendor/` | 사이트 화면 (GitHub Pages) |
| `downloads/` | 확장 ZIP, 폴더 도우미 설치 파일 |
| `chrome_extension/` | 확장프로그램 원본 |
| `helpers/folder/` | 폴더 도우미 원본 (`node helpers/folder/build.cjs`로 설치 파일 생성) |
| `native-live/` | Windows LIVE 도구 (예비) |
| `test/`, `.github/workflows/` | 자동 검사·배포 확인 |
| `docs/` | 기능 안내와 개발 기록 |

## 개발

```sh
node --test test/*.test.cjs native-live/test/*.test.cjs   # 유닛 테스트
node test/folder-open.browser.cjs                         # 화면 테스트 예시 (Playwright)
```

작업 규칙은 [AGENTS.md](AGENTS.md), 현재 상태는 [CODEX_HANDOFF.md](CODEX_HANDOFF.md)에 있습니다.
