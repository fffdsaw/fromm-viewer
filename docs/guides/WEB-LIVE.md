# 웹 LIVE

LIVE 방송은 브라우저에서 바로 재생합니다. 따로 설치할 것은 없습니다(확장프로그램만 필요).

## 64바이트 키 방송 (2026-12-10)

- 예전에는 키가 긴 방송(64바이트)을 Windows LIVE 도구로만 열 수 있었습니다. 이제 Windows·Mac Chrome 웹에서 먼저 엽니다.
- 방법: Agora 웹 SDK 4.24.8(MIT)에서 한 줄만 바꾼 `vendor/agora/AgoraRTC_N-4.24.8-plainkey.js`를 씁니다. 원래 SDK는 키를 RSA로 감싸서 62바이트까지만 보낼 수 있는데, 63~256바이트 키는 감싸지 않고 그대로 보냅니다(진단 `secretSend:"plain"`). 62바이트 이하는 예전처럼 감쌉니다(`"rsa"`). 256바이트를 넘으면 접속하지 않습니다.
- **Windows**: 웹 접속 실패, 접속 후 복호화 오류(`crypt-error`), 웹이 접속하지 않을 때는 설치된 LIVE 도구로 넘어갑니다(진단 `web-long-key-fallback`).
- **Mac·휴대폰**: LIVE 도구가 없으므로 웹 오류를 그대로 보여 줍니다.
- 실제 방송 확인(2026-12-20, Mac Chrome, 확장 1.1.1): 64바이트 키 방송에 웹으로 입장(`secretSend:"plain"`), Agora 연결 0.28초, 영상 1280×720 첫 장면 표시, 소리 재생. 자동 테스트 `node test/live-long-key.browser.cjs`는 가짜 SDK와 실제 SDK 파일 로딩만 확인합니다.
- 영상 칸에 있던 방송자 ID 이름표는 없앴습니다(2026-12-20). 영상 플레이어용 규칙(`.live-video-tile > div`: 칸 전체 크기)이 이름표에도 걸려, 반투명 검정·흐림(blur 8px)이 영상 전체를 덮었습니다(진단 `video-visibility`의 `COVERED`). Windows는 그동안 LIVE 도구가 재생해서 드러나지 않았습니다.
- PC(너비 701px 이상, 마우스)에서 LIVE 버튼 줄이 3초 뒤 사라질 때 커서도 LIVE 화면 전체(댓글 위 포함)에서 숨깁니다(2026-12-20). 다시보기와 같고, 마우스를 움직이면 둘 다 다시 보입니다. 다시보기의 커서 규칙(`css/glowme.css`의 `.modern-video-stage`)은 LIVE 화면(`.live-player-stage`)에 걸리지 않았습니다. 버튼 줄이 숨을 때 `js/web-live-controls.js`가 LIVE 화면에 `live-cursor-idle` 클래스를 붙이고 CSS가 커서를 숨깁니다(`:has()` 규칙은 페이지 전체를 느리게 해서 쓰지 않음). 휴대폰과 좁은 창은 그대로입니다.

## (예비) Windows LIVE 도구

웹에서 열리지 않는 방송이 있을 때만 씁니다.

1. [LIVE 도구 0.5.0](https://github.com/fffdsaw/fromm-viewer/releases/download/native-live-0.5.0/fromm-native-live-windows-x64.zip)을 고정된 폴더에 풉니다. (GitHub의 소스 ZIP에는 실행 파일이 없습니다.)
2. `native-live/Install-Web-LIVE.cmd`를 실행합니다. 관리자 권한은 필요 없습니다.
3. Viewer를 Ctrl+F5로 새로고침합니다.

- 도구는 창 없이 뒤에서 실행되고, 영상은 Viewer에, 소리는 PC에서 나옵니다. LIVE를 떠나거나 탭을 닫으면 종료됩니다.
- 영상은 초당 30장 JPEG 목표로 전달되며, PC 성능에 따라 낮아질 수 있습니다.
- 업데이트는 자동이 아닙니다. 폴더를 옮기면 설치 명령을 다시 실행합니다.
- 함께 든 확장은 1.0.9입니다. 폴더 바로 열기까지 쓰려면 단독 확장 1.1.1로 바꾸세요(LIVE 부분은 같습니다).
- 1.1.0까지의 확장은 사진·영상용 CORS 규칙(규칙 4)이 Agora 서버 응답까지 덮어써서(GET만 허용, 정해진 머리글만) 웹 LIVE가 방송에 못 붙었습니다(콘솔: `x-packet-uri is not allowed by Access-Control-Allow-Headers`). Windows는 PC LIVE 도구로 넘어가 가려졌고, Mac은 검은 화면이었습니다. 1.1.1은 `agora.io`, `sd-rtn.com`, `agoraio.cn`을 그 규칙에서 뺍니다.

## 연결 경로와 보안

웹 → 확장(공식 Viewer 최상위 창만 허용) → Chrome Native Messaging → 로컬 도구 → Agora Native SDK. 공개 서버를 열지 않습니다. 도구는 내 로그인으로 `/enter`를 요청해 받은 값만 쓰고, 키·토큰은 메모리에만 둡니다(파일·로그에 남기지 않음).

## 진단

LIVE 화면의 **LIVE 진단**을 펼치면 측정을 시작합니다. 자세한 의미는 [LIVE 진단](LIVE-DIAGNOSTICS.md)을 보세요. 개발자용 도구 창은 `FROMM_NATIVE_DEBUG=1` 환경 변수로 브라우저를 다시 시작할 때만 보입니다.
