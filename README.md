# Fromm Viewer

Fromm의 대화와 사진·영상·LIVE를 한곳에서 보고 저장하는 웹 뷰어입니다.<br>
해당 계정의 구독·이용 권한이 필요합니다.

**[Viewer 열기 →](https://fffdsaw.github.io/fromm-viewer/)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/photos-dark.webp">
  <img src="docs/images/photos-light.webp" alt="사진 탭에서 두 장을 골라 저장하려는 화면 (소개용으로 만든 그림)">
</picture>

## 기능

- **대화** · 실시간으로 받고 보내기, 검색, 날짜 이동
- **사진·영상·음성** · 여러 개 골라 한 번에 저장
- **LIVE** · 시청, 댓글, 녹화
- **Replay·Channel** · 다시보기와 채널 영상·사진
- **투표** · 결과 보기

## 설치

PC Chrome·Edge에서 한 번만 하면 됩니다. 휴대폰·Safari에서는 일부 기능만 됩니다.

1. [확장프로그램 1.1.1](https://raw.githubusercontent.com/fffdsaw/fromm-viewer/main/downloads/chrome_extension.zip)을 받아, 계속 둘 폴더에 압축을 풉니다.
2. 주소창에 `chrome://extensions`(Edge는 `edge://extensions`)를 열고 **개발자 모드**를 켭니다.
3. **압축해제된 확장프로그램을 로드**를 누르고 `chrome_extension` 폴더를 고릅니다.
4. Viewer를 열고 Fromm 계정으로 로그인합니다.

<details>
<summary>안 될 때</summary>

- 확장프로그램 **Fromm Stream Nexus Proxy 1.1.1**이 켜져 있는지 보고, 예전 Fromm 확장은 끈 뒤 Viewer를 새로고침하세요.
- 확장프로그램은 자동으로 업데이트되지 않습니다. 같은 폴더에 새 파일을 덮어쓰고 확장 카드의 **새로고침**을 누르세요.

</details>

<details>
<summary>선택 도구</summary>

- 폴더 바로 열기 도우미 [Mac](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Mac.zip) · [Windows](https://fffdsaw.github.io/fromm-viewer/downloads/Fromm-Folder-Helper-Windows.cmd): 저장한 파일을 Finder·탐색기에서 바로 보여 줍니다.
- [Windows LIVE 도구 0.5.0](https://github.com/fffdsaw/fromm-viewer/releases/download/native-live-0.5.0/fromm-native-live-windows-x64.zip): 웹에서 LIVE가 안 열릴 때만 씁니다.

</details>

자세한 사용법은 [기능 안내](docs/README.md)에 있습니다.
