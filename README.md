# Fromm Viewer

Fromm 계정으로 대화·사진·영상·음성을 보고 저장하는 웹 뷰어입니다. LIVE·Replay·Channel과 투표 결과도 한곳에서 봅니다.

### [Viewer 열기 →](https://fffdsaw.github.io/fromm-viewer/)

| 밝은 테마 · 대화 | 어두운 테마 · 사진 |
| --- | --- |
| [![왼쪽 메뉴와 대화가 보이는 화면](docs/images/chat-light.webp)](docs/images/chat-light.webp) | [![사진 두 장을 골라 저장하려는 화면](docs/images/photos-dark.webp)](docs/images/photos-dark.webp) |

<sub>화면 속 이름·글·그림은 모두 소개용으로 만든 것입니다.</sub>

> Fromm이 만든 공식 서비스가 아닙니다. 본인 계정에 구독·이용 권한이 있는 내용만 볼 수 있습니다.

## 할 수 있는 것

| 메뉴 | 기능 |
| --- | --- |
| **대화** | 새 메시지 실시간 수신, 글·이모티콘 보내기, 검색, 달력으로 날짜 이동, 내 글에 온 답장 모아 보기 |
| **사진·영상·음성** | 여러 개 골라 한 번에 저장, 이미 받은 파일 건너뛰기\*, 달·날짜로 바로 가기\* |
| **LIVE** | 시청과 댓글, 작은 창(PiP), 녹화\*, 방송 시작 알림\* |
| **Replay·Channel** | 다시보기와 채널 영상·사진, 화질·속도·회전, 최고 화질로 저장 |
| **투표** | 결과 보기 (참여는 안 됨) |
| **화면** | 테마 6가지, 컴퓨터의 다크 모드 따라가기\* |

\* PC에서만 됩니다. 휴대폰·Safari에는 확장프로그램을 설치할 수 없어 일부 기능만 됩니다.

자세한 사용법은 [기능 안내](docs/README.md)에 있습니다.

## 다운로드

| 파일 | 용도 |
| --- | --- |
| [Chrome 확장프로그램 1.1.1](https://raw.githubusercontent.com/fffdsaw/fromm-viewer/main/downloads/chrome_extension.zip) | **필수.** PC Chrome·Edge |
| 폴더 바로 열기 도우미 [Mac](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Mac.zip) · [Windows](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Windows.cmd) | 선택. 저장한 파일을 Finder·탐색기에서 바로 보여 줌 |
| [Windows LIVE 도구 0.5.0](https://github.com/fffdsaw/fromm-viewer/releases/download/native-live-0.5.0/fromm-native-live-windows-x64.zip) | 예비. 웹에서 LIVE가 안 열릴 때만 |

## 설치

1. 확장프로그램 ZIP을 받아, 계속 둘 폴더에 압축을 풉니다.
2. 주소창에 `chrome://extensions`(Edge는 `edge://extensions`)를 열고 **개발자 모드**를 켭니다.
3. **압축해제된 확장프로그램을 로드** → `manifest.json`이 있는 `chrome_extension` 폴더를 고릅니다.
4. **Fromm Stream Nexus Proxy 1.1.1**이 켜져 있는지 확인합니다. 예전 Fromm 확장은 끕니다.
5. [Viewer](https://fffdsaw.github.io/fromm-viewer/)를 열거나 새로고침하고, Fromm 가입 이메일과 비밀번호로 로그인합니다. 비밀번호는 저장하지 않습니다.

## 안 될 때

- **로그인이 안 됨:** 확장프로그램이 켜져 있는지 확인하고 Viewer를 새로고침하세요.
- **Mac에서 LIVE가 검은 화면:** 확장프로그램이 1.1.1인지 확인하세요. 확장은 자동으로 업데이트되지 않습니다. 같은 폴더에 새 파일을 덮어쓰고 확장 카드의 **새로고침**을 누르세요.
- **화면이 예전 그대로:** Windows는 **Ctrl+F5**, Mac은 **⌘+Shift+R**로 새로고침하세요.
