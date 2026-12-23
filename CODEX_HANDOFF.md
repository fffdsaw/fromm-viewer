# 현재 작업 상태

2026-12-10까지의 전체 기록은 [docs/development/handoffs/HISTORY.md](docs/development/handoffs/HISTORY.md)에 있습니다.

## 배포된 상태

- 사이트: https://fffdsaw.github.io/fromm-viewer/ (main을 GitHub Pages가 배포)
- 확장프로그램 1.1.1 (`downloads/chrome_extension.zip`, 원본 `chrome_extension/`)
- 폴더 바로 열기 도우미 (`downloads/Fromm-Folder-Helper-Mac.zip`, `downloads/Fromm-Folder-Helper-Windows.cmd`, 원본 `helpers/folder/`)
- Windows LIVE 도구 0.5.0 (Release `native-live-0.5.0`, 예비용)
- 최근 병합: PR #224 (전체 대화 움찔거림, 저장 결과창, 투표 탭 저장 막대; 병합 커밋 6c55f4b, 2026-12-23, Pages 배포·확인 성공, Windows 확인은 사용자 대기), PR #223 (PC LIVE 녹화 버튼; 병합 커밋 0274939, 2026-12-23, Pages 배포·확인 성공, 실제 방송·Windows 확인은 사용자 대기), PR #222 (전체 대화 깜빡임, 내 애칭, 투표 화면, 새로고침 뒤 읽던 자리; 병합 커밋 f96e31a, 2026-12-22, Pages 배포·확인 성공), PR #221 (목록이 길어져도 느려지지 않게, 줄인 사진; 병합 커밋 20e0399, 2026-12-22, Pages 배포·확인 성공), PR #220 (캔버스 켰을 때 스크롤, 새로고침 버튼 유리, 설정 슬라이더, 은은한 광택; 병합 커밋 aa79e46, 2026-12-22, Pages 배포·확인 성공), PR #219 (새 메시지 알림: 연결되는 동안·끊겼을 때·가려진 탭에서도 바로; 병합 커밋 3721751, 2026-12-22, Pages 배포·확인 성공), PR #218 (PC 목록을 캔버스로 그리기; 병합 커밋 91a3d7b, 2026-12-22, Pages 배포·확인 성공), PR #217 (채널 메뉴 유리, 글만 있는 게시물, LIVE 경과 시간·댓글창, 맨 위로 화살표 색; 병합 커밋 61339aa), PR #216 (PC LIVE 커서 숨김, 댓글 한 줄씩, 방송 경과 시간; 병합 커밋 3554df7), PR #215 (LIVE 영상을 덮던 방송자 ID 이름표 제거, 병합 커밋 aeec0f1), PR #214 (Mac 웹 LIVE 검은 화면 → 확장 1.1.1), PR #213 (PC 사진·영상 CORS로 불러오기 → 맨 위로 검정·상단바 비침 지연 고침, 누른 새로고침 유리 유지, 사이드바 렌즈 넓힘; 병합 커밋 3b82533, Pages 배포·확인 성공), 그 전 PR #212 (WebGL 유리 원래대로 + 영상 포스터·사이드바 아티스트 줄 투시·누름 빛 끔·어두운 화면 위 흰 아이콘, 병합 커밋 1ad8854, Pages 배포·확인 성공), 그 전 PR #211 (WebGL 유리 몸통은 CSS 흐림·테두리만 WebGL, 맨 위로 검정·사이드바 투시 수정, 병합 커밋 8f1e312), PR #210·#209 (카드 밖 유리 전부 WebGL, 슬라이더 Apple 크기), PR #208 (PC 유리를 liquid-glass WebGL로: 머리 막대·설정 스위치·조절 막대, 병합 커밋 153ea36), 그 전 PR #207 (리퀴드 글라스 리뷰 후속, 병합 커밋 2e4be30), 그 전 PR #206 (PC 리퀴드 글라스 느낌, 병합 커밋 dc084fa), PR #205 (PC 렌즈 높이를 아티스트 줄 하나로 고정), 그 전전 PR #204 (PC 사이드바 가장자리·렌즈가 아티스트까지·안 읽은 표시 숫자만·이름표 없음; 병합 커밋 d45da7e), 그 전 PR #203 (음성 버튼 유리 켬, 눌림 효과, 파일 이름 `261209_01`, 크게 보기 미리 받기·병목 개선; 병합 커밋 7f89ff2, Pages 배포·확인 성공), 그 전 PR #202 (저장소 정리 js/·css/·downloads/, 폴더 저장 NotFoundError, 유리 끔 음성 버튼, 사진 실제 확장자, PC ⌘A 전체선택)

## 최근 병합: 스크롤 움찔거림, 저장 결과창 닫을 때 선택됨, 투표 탭의 저장 막대 (PR #224, 병합 커밋 6c55f4b, 2026-12-23, 검사 10/10, Pages 배포 확인)

- 화면 테스트 117개를 CI 설정으로 돌려 113개 통과(커밋 380983c). `video-quality`와 `video-playlist`는 다른 시험과 겹쳐 느려졌을 때만 실패하고 다시 돌리면 통과(`video-playlist`는 이전 배포 코드도 같은 줄에서 실패, 조용할 때는 둘 다 통과). `select-all-shortcut`과 `liquid-glass`는 전부터 있던 것(아래 PR #223 기록).
- 유리를 강제로 켠 목록 테스트 26개 중 25개 통과. `chat-loading-latest`는 휠 뒤 0.12초에 자리를 읽는데 이 컴퓨터에서는 아직 스크롤 전일 때가 있음(이전 배포 코드도 같음, 떠난 자리와 돌아온 자리는 두 코드 모두 0.4px 차이).

### 전체 대화를 위로 스크롤하다 멈출 때 글이 움찔거림 (커밋 3dd9a5f)

- 사용자 보고(2026-12-23): 전체 대화에서 스크롤하고 멈추면 위아래로 살짝 움찔거림.
- 원인: 화면 위쪽의 글 줄은 가까워질 때까지 80px로 자리만 잡고 있다가 실제 높이로 바뀜(`.msg` content-visibility). 읽던 자리를 지키려고 페이지는 바로 그만큼 스크롤되지만(`alignMediaLayout`), 캔버스 그림은 스크롤 중에 0.2초까지 모아 그려서(`hold`, PR #221) 그동안 옛 그림이 12~25px 어긋나 보였다가 돌아옴. 높이를 모르던 사진이 위에서 뜰 때도 같음. 캔버스를 끄면 없음.
- 수정(`js/web-canvas-stage.js`): 그릴 때마다 그림 속 줄의 자리를 기억하고, 화면에 보이는 줄이 그 자리와 0.5px 넘게 달라지면(또는 목록이 새로 만들어지면) 모으지 않고 같은 프레임에 다시 그림. 보이는 줄이 안 움직이는 작은 변화는 전처럼 모아 그림.
- 측정(합성 대화 400개, 휠로 위로 3200px): 보이는 글이 거꾸로 튄 횟수가 글만 6 → 0, 사진 섞임 5 → 0. 다시 그린 횟수는 42 → 47~49. 아래로 스크롤할 때는 전에도 없었음. Chrome 159에서도 0.
- 시험: `test/canvas-stage-scroll.browser.cjs`에 추가(배포된 코드에서는 실패, 고친 코드는 통과). 유닛 358개 중 355 통과·0 실패(3 건너뜀).
- 남은 한계: 실제 Windows 화면에서는 아직 확인하지 못함.

### 저장 결과창을 닫으려고 카드를 누르면 그 카드가 선택됨 (사용자 영상 2026-12-23)

- 원인: PC에서 창 밖을 누르면 창을 닫으면서 누름을 그대로 뒤로 전달했음(다음 저장을 한 번에 누르게 하려던 동작).
- 수정(`index.html`): 창을 닫은 누름(`saveNoticePress`)은 목록의 카드를 고르지 않음. 이미 고른 것도 그대로 둠. 두 번 누르면 전처럼 크게 보기, 끌면 전처럼 여러 개 선택, 버튼·탭은 전처럼 한 번에 눌림. 휴대폰은 그대로.
- 영상의 첫 번째 닫기에서 파일 이름 줄이 약 1.1초 남아 보였음(두 번째는 바로 사라짐). 닫는 애니메이션은 모든 줄이 같이 사라지게 되어 있고 여기서는 재현되지 않아 고치지 않음.

### 투표 탭에 "저장 ×" 막대가 깨져서 남음 (사용자 사진 2026-12-23)

- 원인: 다른 탭에서 고른 것이 있으면 막대가 따라오는데, PC에서 숨기는 조건(`syncMediaDock`)에 LIVE와 전체 대화만 있고 투표가 없었음.
- 수정(`js/web-glowme.js`): 투표에서도 숨김. 미디어로 돌아오면 고른 것과 막대가 그대로 있음.
- 두 가지 모두 `test/direct-selection.browser.cjs`에 추가(배포된 코드에서는 실패).

## 최근 병합: PC LIVE 녹화 버튼 (PR #223, 병합 커밋 0274939, 2026-12-23, 검사 10/10, Pages 배포 확인)

- 사용자 요청(2026-12-23): 시안 A "영상 아래 조작줄 버튼으로 만들어줘", "녹화전(녹화아이콘 만있음) 녹화시작(녹화아이콘+텍스트) 라 비율이 늘어나는게 불가피하잖아 이건어떻게하려구?"
- 버튼(새 `js/web-live-record.js`, PC·브라우저 재생만): 조작줄의 맨 왼쪽. 시간은 아이콘 왼쪽에 겹쳐 펼치고 그 자리(`padding-left:64px`)는 늘 비워 두어, 시작·정지 때 다른 버튼·제목·댓글이 움직이지 않음(테스트가 좌표로 확인). 제목 둘째 줄 끝에 "녹화 중 03:12". 다른 탭에서는 상단바 LIVE 점이 네모로 바뀜.
- 녹화: 받은 영상·소리 트랙을 `MediaRecorder`로 바로 기록(댓글·버튼·음량·회전은 안 들어감). 형식은 `avc3` MP4: 방송 중 화면 크기가 바뀌어도 이어짐(`avc1`은 그 뒤가 깨지고, WebM은 길이가 안 나옴. Chrome 159에서 확인). 소리는 AAC, 없으면 Opus.
- 마무리: Chrome의 MP4는 조각 방식이고 길이 칸이 0이라 일부 플레이어(Windows 11 미디어 플레이어)에서 길이·이동이 안 된다는 보고가 있음. 끝낼 때 다시 압축하지 않고 일반 목차(`moov`)를 붙이고 앞부분 16바이트만 고쳐 일반 MP4로 만듦(`FrommRecordMp4`). 크기가 끝까지 같으면 이름표를 `avc1`로. 모르는 구조면 Chrome이 만든 파일 그대로 둠. 컴퓨터가 바쁘거나 소리·영상이 잠깐 안 오면 Chrome이 빈 조각(0장, 시각 0)을 넣으므로 건너뜀(처음에는 이것을 오류로 봐 마무리가 빠졌음; 전체 시험 중 발견, 고친 뒤 부하를 건 채 12번 연속 정상).
- 저장: LIVE 저장 폴더가 있으면 거기(아티스트별 폴더 포함)에 바로 쓰고, 폴더가 없거나 쓸 수 없으면 다운로드 폴더. 이름은 `YYMMDD 제목 녹화.mp4`, 같은 이름이 있으면 2, 3… (덮어쓰지 않음). 녹화 중에는 Chrome이 `.crswap` 임시 파일을 같은 폴더에 둠.
- 연결: 녹화 중에는 다른 탭으로 가도 PiP처럼 연결을 유지(`keepsStage`), 소리만 끔. 재연결 등으로 트랙이 바뀌면 다음 번호 파일로 자동으로 이어 감(60초까지 기다림). LIVE가 끝나면 자동 저장. 브라우저 탭을 닫으려 하면 Chrome이 먼저 물어보고, 이때 LIVE 연결을 끊지 않음(`beforeunload`).
- 테스트: 새 `test/live-record.browser.cjs`(로컬 WebRTC로 만든 합성 방송: 좌표, 파일 구조·길이·전체 해독·이동, 크기 변경, 탭 이동, 재연결, 종료, 터치 화면 제외), 새 `test/live-record-mp4.test.cjs`(3시간·4GB 초과 위치값, 조각 경계, 모르는 구조). `channel-videos.yml`·`pages-verify.yml`에 추가.
- 측정(Chrome 159, 실제 창, 720x1280): 녹화 중 탭을 21초 숨김 → 받은 769장을 모두 기록.
- 결과: 화면 테스트 117개를 CI 설정으로 돌려 114개 통과(커밋 f862163). `live-record`는 위의 빈 조각 문제로, 고친 뒤(e2ceed9) 기본·유리 강제·Chrome 159 모두 통과. `liquid-glass`는 CI에 없는 예전 시험. `select-all-shortcut`은 배포된 코드에서도 똑같이 실패: 그래픽 카드가 없는 이 컴퓨터에서는 미디어 목록을 다시 그리는 데 약 1.5초가 걸리는데 시험은 1.2초만 기다림(자리는 정확히 돌아옴, PR #222의 CI에서는 통과). 유닛 358개 중 355 통과·0 실패(3 건너뜀).
- 남은 한계: 실제 방송과 Windows에서는 아직 확인하지 못함. Chrome이 갑자기 꺼지거나 PC 전원이 나가면 그 파일은 남지 않음. 여러 명이 각자 영상을 보내는 방송은 첫 번째 화면만. Windows LIVE 도구로 재생하는 동안에는 녹화할 수 없음(버튼이 꺼지고 이유를 알려 줌). 자동 녹화는 만들지 않기로 함(사용자 결정 2026-12-23: 지금 방식 유지). LIVE는 Agora 실시간 전송이라 들어가기 전 부분은 받을 수 없고, 전체는 다시보기가 올라온 뒤 저장.

## 최근 병합: 전체 대화 깜빡임, 메시지 속 내 애칭, 투표 화면, 새로고침 뒤 자리 (PR #222, 병합 커밋 f96e31a, 2026-12-22, 검사 10/10, Pages 배포 확인)

- 사용자 보고(2026-12-22): "1. 전체대화 스크롤할때 깜빡거림 2. 전에있던 내애칭 없어짐 3. 투표 탭 커서올렸을때 블러가 너무각짐", "투표 성세 스크롤바가 테마랑 안맞음 사진다운 버튼이 너무구버전임".
- 깜빡임(`js/web-canvas-stage.js`): 화면 배율이 125·150·225%이면 창 2.5개 높이가 반 화소로 끝나는 창 크기가 있고, 캔버스가 다음 구간으로 옮길 때마다 높이가 1화소씩 바뀜. 캔버스는 크기를 정하면(같은 값이라도) 그림이 지워지는데, 스크롤 중 작은 변화를 모으는 `HOLD`(0.2초) 때문에 그동안 목록이 비어 있었음(사용자 영상에서 빈 구간이 30fps로 1~7장). PR #220에서 생긴 문제이고 PR #221과는 무관.
  - 고침: 캔버스 높이를 화면 화소 단위로 맞춤(크기가 안 바뀜), 크기는 달라졌을 때만 정함, 지워진 캔버스(`s.empty`)는 모으지 않고 바로 그림.
  - 재현 주의: Playwright의 `deviceScaleFactor`는 캔버스의 실제 화소(`devicePixelContentBoxSize`)를 바꾸지 않아 나타나지 않음 → `--force-device-scale-factor`로 띄워야 함.
  - 측정(Chrome 159, 이 컴퓨터가 느려 페이지 시계를 늦춰서 빠른 PC와 같은 비율로): 배율 1.25에서 28장 중 9장, 1.5에서 18장 중 3장이 비었음 → 둘 다 0장.
- 내 애칭(새 `js/web-fan-nickname.js`, PC만): 서버는 본문에 애칭을 넣지 않고 `hasNick`(맨 앞에 붙임)이나 `@@@`(그 자리에 넣음)으로 표시만 함. 실험용 저장소의 `preview-nickname.js`에만 있던 기능인데 실험용을 운영 기준으로 다시 만들 때 빠졌고 운영에는 옮긴 적이 없음.
  - 애칭은 방 목록의 `nick`, 없으면 이미 받아 오던 방 상세(`/v2/chat/fanChatRooms/{id}`, 전송 규칙)에서 읽음(추가 요청 없음). 그 방의 저장된 대화 정보(`fanNick`)에 같이 적어 두어 새로고침 직후에도 보임. 보이는 글·검색·답장 인용·알림에만 넣고 메시지 원본과 저장된 메시지는 그대로.
- 투표: 목록에서 커서를 올린 줄을 둥근 바탕으로(PC), 상세 창 스크롤 막대를 테마 색으로. 사진 저장 버튼은 시안 A(사용자 선택): PC에서 사진 오른쪽 위의 둥근 버튼(`.vote-photo`로 사진과 버튼을 묶음). 사진을 못 불러오면 예전처럼 아래에 글자와 함께 남음.
- 새로고침 뒤 읽던 자리가 12~25px 어긋남(`js/web-view-state.js`): 창에서 먼 글은 높이를 80px로 잡아 두었다가 가까워지면 제 높이가 됨(`.msg`의 `content-visibility:auto`). 자리를 되돌린 뒤 4초까지만 맞추고, 그 뒤에 읽던 글을 붙잡는 보정(`alignMediaLayout`)은 사진·영상이 있는 대화에서만 켜져 있었음. 유리·캔버스를 켜면 이 컴퓨터에서 화면이 느리게 그려져 4초를 넘겼던 것.
  - 고침: 글만 있는 대화에도 같은 보정(PC만). 최신 글을 따라갈 때 맨 아래로 다시 보내는 부분은 예전처럼 사진이 있을 때만.
  - 측정: 새로고침 18번 모두 0.2px 이내(고치기 전에는 1~2번 만에 12~25px). 글만 있는 구간에서 위로 240px씩 24번 스크롤: 한 번에 평균 21~22px(최대 37px) 덜 올라가던 것이 0.2px(최대 0.5px). 캔버스를 꺼도 같았음.
- 테스트: 새 `test/fan-nickname.browser.cjs`(`conversation.yml`에 추가), `canvas-stage-scroll.browser.cjs`에 배율 125% 검사(고치기 전 코드에서는 실패: 크기 17번 바뀜, 빈 장 4), `votes.browser.cjs`에 둥근 바탕·스크롤 막대 색·사진 위 저장 버튼(PC)과 사진이 없을 때, `conversation.browser.cjs`에 위쪽 글의 높이가 나중에 바뀌어도 읽던 글이 그대로인지(고치기 전 코드에서는 52px 밀려 실패). `votes`가 커서 바탕을 보는 곳은 PC에서 `::before`로 옮김.
- CI: 커밋 28d2b13의 `Conversation / chromium`에서 `conversation-rich-media-live`가 실패("late mixed-media layout drift 1060px at 900", Chrome·Edge는 통과). 앱이 아니라 테스트의 순서 문제: 휠은 브라우저가 따로 처리해 페이지에 보통 0.15초 뒤에 반영되는데 0.09초만 기다리고 `scrollIntoView`를 불러, 휠 900px이 그 위에 더해져 재려던 글이 화면 밖(1282px)에 있었음. 기다리는 시간을 0으로 하면 고치기 전 앱 코드도 똑같이 실패(15번 중 7번).
  - 고침: 휠이 페이지에 다 반영될 때까지 기다림(`turn()`), 재려는 글이 화면 안에 있는지도 확인. 예전·새 앱 코드에서 24번씩 모두 통과.
  - 같이 잰 것: 글만 있는 구간에서 휠 120px에 글이 95~131px 움직이던 것이 120px로.
- 결과(커밋 40f944f, 유리·캔버스를 강제로 켬): 화면 테스트 85개 모두 통과, Chrome 159에서 `long-lists`·`canvas-stage`·`canvas-stage-scroll`·`canvas-stage-players` 통과. 유닛 300개 중 298 통과·0 실패(2 건너뜀). 공백 검사 통과.
- 최종 결과(커밋 e123fde, 유리·캔버스를 강제로 켬): 화면 테스트 86개 중 82개 바로 통과, Chrome 159에서 4개 통과. 나머지 4개:
  - `conversation-unread-rail`: 조용할 때 다시 돌려 통과. `small-player-layout`: 400초 제한을 넘긴 것, 시간을 늘리니 351초에 통과(CI 설정에서도 통과).
  - `conversation-rich-media-live`: 강제 설정에서만 실패(`pushSubscriptions` 2, 1이어야 함). PR #221 코드에서도 똑같이 실패하고 CI 설정에서는 통과. 원인은 아직 모름.
  - `card-preview`: 재생 단추가 0.15초 동안 흐려지기 전에 테스트가 보면 실패. 이 컴퓨터는 한 장이 0.2초라 2장째에 봄(예전 코드도 간격이 같음). 단추는 정상으로 흐려짐.
- 남은 한계: 실제 계정에서 애칭이 어느 항목으로 오는지는 여기서 볼 수 없음(실험용에서 쓰던 것과 같은 항목을 읽음). 인용된 원문에 표시(`hasNick`)가 없으면 인용 칸에는 애칭이 안 붙음. 휴대폰 화면은 바꾸지 않음.

## 최근 병합: 사진이 쌓일수록 스크롤이 느려짐 (PR #221, 병합 커밋 20e0399, 2026-12-22, 검사 10/10, Pages 배포 확인)

- 사용자 보고: "왜 채널의 부드러움을 못따라오지? 방식은 똑같잖아", "그냥 내예상은 사진이 싸이면서 느려지는듯?" → 재 보니 맞음.
- 원인 두 가지(합성 데이터, 이 환경은 소프트웨어 그래픽이라 비율만 참고):
  1. 전체 대화·사진·영상·음성·미디어 목록은 내리는 동안 더하기만 함. 브라우저가 화면 밖 카드까지 매 프레임 훑음: 휠 20번에 드는 브라우저 자체 일이 카드 240개 2.0초 → 1,440개 5.7초, 전체 대화 240줄 1.4초 → 1,440줄 3.1초. 캔버스를 꺼도 늘어남.
  2. 썸네일이 없는 사진은 원본을 그대로 보여 줌. 캔버스로 그리면 원본(1,200만 화소)을 화면 담당 스레드가 풂: 장당 34~52ms, 24장 874ms. 실제 메시지에 썸네일이 있는지는 여기서 확인 못 함(있으면 2는 아무 일도 하지 않음).
- 고침(새 `js/web-long-lists.js`, PC만):
  1. 창 2.5개 높이보다 멀어진 카드·사진 메시지 줄은 높이를 그대로 두고(`.list-far`, `css/conversation.css`; 카드는 사진 칸 1.45:1 + 제목 칸이라 폭을 저절로 따라가고, 대화 줄은 그때 높이를 적어 둠) 속은 브라우저가 건너뜀(`content-visibility:auto`, 화면 읽기·페이지 찾기는 그대로 됨). 가까워지면 캔버스가 닿기 전에 되돌림. 재생 중인 줄, 사진을 아직 못 받은 대화 줄은 그대로 둠. 창 너비가 바뀌면 대화 줄은 되돌리고 다시 잼. 글만 있는 줄은 원래 방식 그대로.
  2. 120만 화소가 넘고 보이는 크기보다 훨씬 큰 JPEG·PNG는 워커 최대 3개가 보이는 크기의 약 1.5배 사본을 만들어 목록에 그림(캔버스가 켜져 있을 때만). 멈춰 있을 때 화면 안에 도착한 사진은 원본을 바로 보여 주고 사본으로 바꿈, 그 밖에는 사본이 될 때까지 그리지 않음. 창 2.5개 앞까지 미리 받음. 크게 보기·저장은 원본, 우클릭하면 원본으로 돌려놓음(브라우저 메뉴로 저장·복사). 못 만들면 예전처럼 원본.
  - 사본을 기다리는 동안 카드의 로딩 반짝임이 목록 전체를 매 프레임 다시 그리게 해서 멈춰 둠. 준비 안 된 사진은 `visibility:hidden`(원본이 도착할 때마다 다시 그리지 않게).
- 결과(같은 측정): 사진 카드 1,440개 5.7초 → 1.8초, 전체 대화 1,440줄 3.2초 → 1.4초(240줄과 같음). 1,200만 화소 사진 탭: 화면 담당 스레드가 사진을 푸는 시간 874ms → 약 13ms, 가장 긴 멈춤 432 → 250ms(작은 창 244 → 123ms), 휠 20번 중 빈 사진이 보인 횟수 2 → 0~1(작은 창 9 → 0), 처음 열 때 1.47 → 1.57초(작은 창 0.3 → 0.4초).
- 만들다 고친 것: 처음에는 사본 대기가 길어 첫 화면이 5초 걸림 → 워커에 3장씩 맡기고, 가까운 사진부터, 화면 안 사진은 원본을 먼저 보여 줌.
- 테스트: 새 `test/long-lists.browser.cjs`(줄 위치가 0.6px 안에서 그대로, 창 근처에 빈 줄 없음, 선택 유지, 창 너비 변경, 재생 중인 줄, 사본의 크기·모양, 우클릭·크게 보기는 원본, 작은 사진 그대로, 캔버스 끔, 휴대폰은 변화 없음; `channel-videos.yml`에 추가). 예전 코드에서는 실패. 회전 정보(EXIF 1·3·6·8)가 있는 사진의 사본은 Chrome 158·159에서 원본과 같은 모양(따로 확인).
- CI: PR #221 첫 실행에서 `conversation-rich-media-live`가 실패. 사진·음성 줄이 80px 임시 높이가 아닌지를 `content-visibility: visible`로 확인하고 있었음 → 멀어진 줄은 건너뛰어도 되고, 대신 높이가 그 줄 자신의 높이와 0.6px 안에서 같은지 확인하게 바꿈. 늦게 온 사진에도 읽던 위치 0px. 같은 실행의 `glass-settings`("closing settings restores the page layout exactly")는 실제 문제였음: 설정 창을 여닫을 때 스크롤 막대가 사라졌다 돌아오며 폭이 바뀌는데, 멀리 있는 카드가 넓었을 때의 높이를 한순간 쥐고 있어 목록이 3.4px 길었음 → 카드 높이가 폭을 CSS로 바로 따라가게 함(새 테스트에도 넣음).
- CI: 커밋 86c7eca의 `browser`(Chrome 159)에서 새 `long-lists`가 "a card is chosen"으로 실패 → 테스트 문제: 카드 선택은 두 번 누르기를 잠깐 기다린 뒤 되므로 선택될 때까지 기다리게 함. 같은 테스트를 Chrome 159로 부하 중에 돌려 두 가지를 더 찾음: (1) 스크롤 직후 아직 다음 화면을 그리기 전 상태를 읽어 "빈 카드"로 셈 → 그려지는 화면마다 재면 12번 이동·37장 모두 빈 카드 0, 테스트는 그려진 뒤를 봄. (2) `FrommLongLists.report().failed`가 탭을 바꿔 사라진 사진까지 실패로 셈(3건 모두 그 경우) → 남아 있는 사진만 셈. 고친 뒤 158·159 통과, 예전 코드에서는 실패.
- CI: 커밋 2c101cc의 `Conversation / chrome`에서 `artist-order`("the list opens with the same height animation…")가 실패(앞 두 커밋에서는 통과). 펼침은 0.2초인데 클릭 뒤 밖에서 물어보는 사이 끝남: main 코드에서도 3번 중 1번 놓침, 애니메이션은 6번 모두 시작 → 클릭 다음 화면에서 페이지 안에서 확인하게 함. 애니메이션을 없앤 사본에서는 실패함을 확인.
- CI: 커밋 19d5882의 `browser`에서 `canvas-stage`("media boxes as without the canvas")가 카드 120장 중 96장으로 실패. 테스트가 0.75초 동안 높이가 같으면 다 불러온 것으로 봤는데 느린 실행기는 한 화면에 1초까지 걸림 → 실제로 목록의 모든 카드가 붙었는지를 함께 봄. main 코드와 비교: 8번 모두 120장까지 붙음, 걸린 시간도 같음(캔버스 끔 0.5~0.7초, 켬 0.9~1.1초).
- 부하를 주고 돌리다 찾은 앱 쪽 약점: 처음 보이는 사진들의 줄인 사진이 4초를 넘기면(작업기 시동과 겹침) 버려지고 원본이 계속 남았음 → 4초가 지나면 원본을 보여 주되, 늦게 온 줄인 사진도 그때 바꿔 넣음. `FrommLongLists.report().late`가 그 횟수. 새 테스트에 느린 컴퓨터 경우(작업기 답을 6초 늦춤)를 넣음, 158·159와 동시에 3개 실행에서 통과.
- CI: 커밋 8c25ab8의 `browser`에서 `canvas-stage-scroll`("held only while the page scrolls", rest 1)이 실패. 휠을 멈춘 뒤 0.9초면 멈춘 것으로 봤는데 느린 실행기는 아직 스크롤 중: main 코드에서도 같은 값이 나왔고 그때 마지막 스크롤은 0.18초 전. 이 화면(글만 있는 대화)에서 새 모듈이 다루는 줄은 0개 → 1초 동안 스크롤이 없고 화면이 몇 번 그려진 뒤에 재도록 함. CI 실행기의 한 화면 시간은 이 변경 전후가 비슷(가운데값 0.1~1.1초 / 0.4~0.7초).
- CI: 커밋 ae1851d의 `browser`에서 `video-playlist`(다시보기 시작, "Resulting promise was garbage collected")가 실패. 이 PR이 건드리지 않는 코드이고 재현되지 않음(메모리 정리를 강제로 켜고 예전 226번·새 224번, 테스트 전체 6번 모두 통과) → PR에 적고 한 번 다시 돌려 통과. 원인은 모름.
- 최종 전체 화면 테스트(유리·캔버스를 강제로 켬): 83개 중 74개 바로, 6개는 조용할 때 다시 돌려 통과. `player-settings`·`video-list-autoload`·`live-chat-probe`는 강제 설정에서 실패하고 CI와 같은 설정에서는 통과(같은 날 다음 실행에서는 강제 설정에서도 통과했고, 뒤의 둘은 이 코드로 다시 돌려도 통과 → 늘 실패하는 것이 아니라 가끔 실패함, 원인은 모름). Chrome 159에서 4개 통과. 유닛 300개 중 298 통과·0 실패.
- 찾았지만 이 PR에서 고치지 않은 것(예전 코드에도 있음, PR #222에서 고침): 캔버스·유리를 켜고 새로고침하면 가끔 읽던 자리가 12~25px 어긋남(27번 중 예전 2, 새 것 1, 끄면 0).
- 남은 한계: 실제 Windows에서의 느낌은 사용자가 확인해야 함(`FrommLongLists.report()`: rows 전체, whole 속까지 그리는 줄, copies 사본 수, failed). 영상 탭의 큰 포스터 그림은 줄이지 않음. 사진을 지금보다 창 하나만큼 더 일찍 받음.

## 최근 병합: 캔버스 켰을 때 스크롤이 뻑뻑함, 새로고침 버튼 유리, 설정 슬라이더, 은은한 광택 (PR #220, 병합 커밋 aa79e46, 2026-12-22, 검사 10/10, Pages 배포 확인)

- 사용자 요청(2026-12-22): "이게 근데 확실이 스크롤이 쫌뻑뻑한느낌이네", "끄니까 확실히 더 가볍네 켯을때 고칠수있는방법없나", "1.흐림 높이면 새로고칭은 적용안되서 따로놀음 상단바랑 묶고 2.유리효과 광택 높였을때 저테두리에 굴곡지는 모습 안보이고 광택만 은은하게 들어가게 못하나? 3.그리고 슬라이더 조절바 딱딱안맞음 맨끝까지밀었는데 4퍼남고", "지금부터는 운영에만" (실험용 저장소는 건드리지 않음).
- 스크롤(`js/web-canvas-stage.js`):
  - 원인 두 가지. (1) 캔버스가 창에 고정돼 있어 휠 한 칸마다 화면 코드가 돌아 다시 그려야 목록이 움직였음. (2) 캔버스 안 상자를 `scrollTop`으로 맞췄는데, 스크롤된 상자 위에서는 Chrome이 휠을 굴릴 때마다 어느 상자를 움직일지 화면 코드에 물어봄(추적 기록 `FindScrollTargetOnMainThread`). 그래서 (1)만 고쳐서는 실제 앱에서 그대로였음.
  - 고침: 캔버스를 페이지 위에 놓고(`position:absolute`, 창 높이의 최대 2.5배, 2400만 화소까지) 브라우저가 페이지와 함께 스스로 움직이게 함. 창이 캔버스 끝에 가까워질 때만(가는 쪽으로 창의 0.62배 미만 남으면) 다음 구간으로 옮기고 한 번 다시 그림. 상자는 `overflow:clip`이고 목록은 음수 여백으로 밀어 둠.
  - 다시 그리기 줄임(사용자 2026-12-22: "채널은 스크롤이 많이 부드러워졌는데 다른탭들은 그대로인듯", 그때 사이트는 아직 예전 방식): 탭별로 재 보니 휠 한 번에 움직이는 것과 별개로, 마우스가 사진 위에 있으면 버튼 테두리 빛(`glass-edge-light`)이 매 프레임 바뀌고 글 목록은 아래 줄이 하나씩 배치되면서 긴 캔버스 전체를 프레임마다 다시 그렸음. 스크롤하는 동안의 작은 변화는 마지막으로 그린 뒤 200ms(`HOLD`)에 모아 그림. 새 구간, 고정된 목록, 목록 안에서 재생 중인 영상은 바로 그림. 사진 목록 2400px 휠: 51회 → 26회(이 환경은 한 프레임이 약 150ms라 실제 PC에서는 차이가 더 큼), 마우스가 목록 밖이면 6회.
  - 다시보기·채널 영상 목록(`video-list-actions`)은 예전처럼 창에 고정(`.pinned`): 목록 안 도구 막대가 창에 붙어 있어 어차피 매번 다시 그려야 함.
  - 옮긴 뒤 다시 그리기 전의 캔버스에는 앞 구간 그림이 남아 있음 → `canvas.pictureOff`(그 차이)를 머리 막대 유리와 `dom-snapshot.js`가 더해서 읽음.
  - `js/web-canvas-observe.js`: 여백 330px 이하의 감시는 그대로 창 기준(상자가 그만큼은 넘게 뻗음), 그보다 큰 것과 고정된 목록은 상자 기준. 큰 여백은 최대 창 하나만큼 더 일찍 알게 됨(미리 불러오기).
- 새로고침 버튼: (1) 유리를 껐다 켜거나 재생 화면에 갔다 오면 예전 카드 유리가 뒤늦게 꺼지며 머리 막대의 `data-glass-host`를 지워 CSS 흐림막이 새 유리를 덮음 → 캔버스가 켜질 때 카드 유리를 먼저 정리(`FrommCardGlass.sync`). (2) 버튼은 밑의 머리 막대 유리를 찍어 보여 주는데 흐림·밝기·테마가 바뀌거나 사진이 늦게 떠도(버튼이 막대보다 먼저 그려진 프레임) 다음 스크롤까지 옛 그림이었음 → 막대 유리가 새 그림을 찍을 때마다 직후에 버튼도 다시 찍게 알림.
- 슬라이더(`vendor/liquid-glass-webgl/controls.js`, `css/settings-panel.css`): 손잡이가 양 끝 약 10% 값에서 모두 끝에 붙어 그려졌음 → 최솟값부터 최댓값까지 고르게 움직이고, 브라우저의 보이지 않는 손잡이도 같은 너비(38px)로 맞춤.
- 광택(사용자 선택: 시안 A 은은하게): 설정 > 광택이 라이브러리 자체 빛(`light`)을 올려 테두리에 흰 줄·주변 비춤·안쪽 그늘이 생겼음 → `engine.js`에 `tune.sheen`(왼쪽 위에서 고르게 내려오는 흰빛, 최대 16%)을 더하고 광택은 이것만 올림(`sheenOf`, `js/web-webgl-glass.js`). 머리 막대·메뉴·저장 카드·설정 창·검색 패널·둥근 버튼·맨 위로·사이드바 렌즈 모두. 광택 0의 모습은 그대로. 머리 막대 테두리의 주변 비춤(`reflection`)은 이제 쓰이지 않아 `web-canvas-stage.js`에서 뺌(스크롤 때 그리던 그림 하나 줄어듦).
  - 측정(광택 0과 60의 화소 차이, classic): 예전 = 최대 61단계 어두워지고 217단계 밝아짐, 새 것 = 어두워지는 점 0, 최대 38단계, 위에서 아래로 고르게 옅어짐. 밝은 테마에서는 원래 유리가 하얘서 거의 안 보임.
- CI: PR #220 첫 실행에서 `Conversation / msedge`의 `lightbox-browse`(사진 넘기기)가 실패. 원인은 테스트: 키를 누르기 전 프레임(앞 사진)까지 기록함 → 키를 누른 뒤부터 기록. `canvas-stage`의 머리 막대 아래 훑기도 고정 1초 대신 격자를 다 볼 때까지 기다림.
- 측정(이 환경은 소프트웨어 그래픽이라 초당 프레임은 비교 불가): 실제 앱 화면, 합성 대화 300개, 실제 마우스 휠(Xvfb), Chrome 159. 화면 코드를 1.5초 붙잡아 둔 동안 움직인 그림 수 32장 중 새 방식 16, 예전 0, 캔버스 끔 15~16. 2400px 스크롤에서 캔버스 다시 그린 횟수 4회(예전 9~10회, 이 환경의 프레임 수만큼). 같은 자리의 화면은 예전 방식과 화소까지 같음.
- 테스트: 새 `test/canvas-stage-scroll.browser.cjs`(휠이 화면 코드를 기다리지 않음, 구간 옮김 횟수와 자리, 처음·끝·점프·창 크기, 새로고침 버튼 그림, 유리 껐다 켬; `channel-videos.yml`에 추가). 고치기 전 코드와 각 수정을 뺀 사본에서는 실패. `canvas-stage.browser.cjs`는 "상자의 scrollTop = scrollY" 대신 "목록이 빈 상자와 같은 자리, 캔버스가 창을 덮음"을 봄. `canvas-stage-players`에 목록 도구 막대 자리와 작은 여백 감시 추가. `artist-folder-settings`에 슬라이더 값별 손잡이 자리와 끝까지 밀기 추가(예전 코드에서 실패). `canvas-stage`(머리 막대)와 `webgl-surfaces`(메뉴·카드·설정 창·렌즈·둥근 버튼)에 광택 검사 추가: 어두워지는 점 없음, 이웃 화소끼리 튀는 줄 없음, 위가 밝고 아래로 옅어짐(예전 광택으로 되돌린 사본에서 실패). `canvas-stage`의 "맨 위로가 사라짐"은 2초 고정 대기 대신 사라질 때까지 기다림(새·예전 코드 모두 이 환경에서 최대 3초).
- 결과(이 환경): 유닛 354개 중 351 통과·0 실패(3 건너뜀), 공백 검사 통과. 최종 코드로 `canvas-stage`(158·159), `canvas-stage-scroll`(158·159), `canvas-stage-players`·`artist-folder-settings`·`glass-settings`·`webgl-surfaces`(158) 통과. 광택을 넣기 직전 코드로 화면 테스트 전체 111개를 유리·캔버스를 강제로 켜고 돌림: 실패는 강제 설정 때문이거나(예전 유리를 보는 테스트, axe-core 없음, 셸 언어 설정), 바쁠 때 한 번 흔들린 것(`desktop-member-latest`, `video-playlist`: 다시 돌리면 통과)이었고 같은 테스트를 CI와 같은 조건으로 다시 돌려 모두 통과(`liquid-glass` 하나만 실패: CI에 없는 옛 비교 테스트로, 배포된 main에서도 똑같이 실패).
- 남은 한계: 실제 Windows에서의 느낌은 사용자가 확인해야 함. 스크롤 막대를 아주 빠르게 끌면 다시 그리기 전 잠깐 빈 바탕이 보일 수 있음(캔버스가 없을 때도 비슷). 화면 안에서 움직이는 그림(로딩 반짝임, 재생 중인 음성 파형)이 있을 때 다시 그리는 넓이는 최대 2.5배.

## 최근 병합: 새 메시지 알림이 늦음·안 뜸·다른 탭에서 안 들림 (PR #219, 병합 커밋 3721751, 2026-12-22, 검사 10/10, Pages 배포 확인)

- 사용자 요청(2026-12-22): "새매세지 알림 음이 처음들어갔을때 바로안뜨고 쫌있어야됨 , 프러팅 알림은안뜸 , 다른사이트에 가있음 알림음도 안들림".
- 원인(`js/web-unread.js`, 합성 데이터로 재현. 사용자 계정에서 어느 것이 걸렸는지는 `FrommUnread.report()`로 확인 필요):
  - 방마다 첫 실시간 응답(그 방의 아티스트 메시지 전체)에 들어 있는 새 메시지는 소리 없이 숫자만 올림 → 연결되는 동안 온 것, 자리를 비운 사이 온 것이 조용함.
  - 연결이 안 되거나 끊기면 목록 API 확인이 3분마다였고, 탭이 가려지면 아예 안 함. 끊김(`fromCache`)은 알아채지 못함.
  - 소리 파일을 울릴 때 처음 불러옴: Chrome은 가려진 탭에서 페이지의 첫 소리 파일을 불러오지 않아 재생이 시작되지 않음(Chrome 159 실제 가려진 탭에서 확인: 미리 불러온 것은 1ms 뒤 재생, 아닌 것은 끝내 대기. 80초 가려진 뒤에도 같음).
  - 같은 방의 두 번째 알림부터는 `renotify`가 없어 앞 알림을 조용히 바꾸기만 함.
  - 창이 옆에 보이기만 해도(초점은 다른 창) 열린 방은 "보는 중"으로 쳐서 안 알림.
- 고침: 어느 길로 오든 이 브라우저가 안 본 것이면 알림(`take`), 한 번 알린 메시지는 `told`(계정별 저장소)로 다시 안 알림. 알림을 켠 PC는 실시간이 최신이 아닌 방만 10초마다 확인(가려져 있어도; 가려진 탭의 페이지 타이머는 5분 뒤 1분에 한 번으로 느려지고 worker 타이머는 7분 동안 그대로인 것을 확인해 worker로 돌림, 429면 1분 쉼). 소리 파일은 보이는 동안 미리 불러옴. 첫 클릭 전이라 소리가 막히면 브라우저 알림이 대신 소리를 내고, 1분 안에 누르면 그때 울림. 브라우저 알림에 아티스트 사진·글(사진·영상·음성은 종류)을 넣음. 설정에서 브라우저 알림을 켜면 예시 알림이 뜸.
- 휴대폰: 10초 확인·미리 불러오기·초점 판단·첫 클릭 소리는 PC만. 첫 응답의 새 메시지를 알리는 것과 다시 안 알리는 것은 같이 적용됨.
- 테스트: 새 `test/unread-alerts.browser.cjs`(`conversation.yml`에 추가) 여섯 상황, 고치기 전 코드에서는 모두 실패. Chromium 158과 Chrome 159 통과.
- 남은 한계: 실제 계정·실제 Windows/Mac 알림창은 확인 못 함. Viewer 탭이 닫혀 있으면 알릴 수 없음(앱이나 서버 푸시가 필요). 알림 창 모양은 운영체제 것이라 바꿀 수 없음.

## 최근 병합: PC 목록을 캔버스로 그리기(HTML-in-Canvas), 실험용에서 운영으로 (PR #218, 병합 커밋 91a3d7b, 2026-12-22, Pages 배포 확인)

- 사용자 요청(2026-12-22): "지금까지 실험용에 적용했던거 운영에 적용해보자", "다옮기면 병합배포까지다해줘 라이브도 맥라이브도 들어가는거지?" → 병합·배포까지 승인됨(모든 검사 통과 뒤). 목적은 Windows에서 스크롤할 때 머리 막대 유리가 부드럽게 따라오는 것.
- 무엇: PC Chrome 157 이상 + 그래픽 카드 + 유리 효과 켬일 때만. 목록(`#timeline`)을 창 크기 `<canvas content="drawable">` 안 상자로 옮기고 브라우저가 직접 그림(`drawElementImage`). 원래 자리에는 같은 높이의 빈 상자가 남아 페이지 스크롤은 그대로. 머리 막대 WebGL 유리는 페이지를 자바스크립트로 다시 그리는 대신 이 캔버스에서 그림을 가져옴. 휴대폰·태블릿·다른 브라우저·그래픽 카드 없음·유리 끔은 예전 그대로.
  - 끄기: 콘솔에서 `localStorage.setItem('fromm.canvasStage.v1','off')` 후 새로고침(다시 켜기 `removeItem`). 수치: `FrommCanvasStage.report()` / `.reset()`.
- 파일: 새 `js/web-canvas-stage.js`(실험용 `overrides/preview-hic.js`), `js/web-canvas-observe.js`(실험용 `preview-observe.js`: 모든 스크립트보다 먼저, 페이지의 `IntersectionObserver`가 캔버스 안 상자를 기준으로 재게 함). `vendor/liquid-glass-webgl/`(엔진의 색수차 `radialSplit`·`reflection` 값, 유리들이 `fromm-canvas-painted` 뒤 다시 찍음, 화살표 밝기를 워커가 읽음 `FrommCanvasTone`), `js/web-glass-light.js`(머리 막대 아래가 글인지 사진인지 여러 프레임에 나눠 셈), `js/web-card-glass.js`(캔버스가 켜지면 쉼), `js/web-webgl-glass.js`(맨 위로 버튼 유리가 한 번 숨은 뒤 멈추던 것). 모듈 버전 `webgl8-20261222`.
- 옮기면서 찾아 고친 것(실험용에도 있던 문제, 실험용 저장소는 안 고침):
  - LIVE·다시보기 재생·채널 재생 화면은 캔버스에 넣지 않음: `index.html`의 `.main:has(> .live-timeline > …)` 배치가 목록이 `.main` 바로 아래 있어야 함. `moveBefore`로 옮겨 재생 중인 영상·초점이 끊기지 않음. LIVE(맥 LIVE 포함)는 지금 운영 방식 그대로.
  - 스크롤이 두 배로 됨: 채팅의 자리 지키기(`js/web-view-state.js` `alignMediaLayout`)가 스크롤 이벤트에서 캔버스 상자보다 먼저 불려 "밀렸다"고 보고 한 번 더 스크롤. 상자가 capture 단계에서 가장 먼저 따라가게 함.
  - 보내는 중 말풍선(`#conversationPending`, 목록 바로 뒤)이 페이지 높이에 안 들어가 입력창 뒤에 가려짐 → 목록 뒤에 오는 것까지 높이에 넣음.
  - 브라우저가 스스로 스크롤한 뒤(초점, 찾기) `scrollY`가 한 프레임 늦음 → 읽는 순간 맞춤.
  - 브라우저가 목록 끝 카드를 보이게 할 때 페이지 끝을 창 높이만큼 넘어갔다가 되돌아옴 → 상자가 페이지와 같은 곳에서 끝나게 함.
  - 머리 막대 위 12px 띠와 모서리로 지나가는 사진이 보임 → 운영의 페이지색 띠를 그대로 둠(6개 테마에서 캔버스 켬/끔 화면 비교).
  - 채팅 사진이 화면에 들어온 뒤에야 불러와짐(그릴 수 있는 캔버스 안에서는 `loading="lazy"`가 미리 불러오지 않음, Chrome 158·159) → 1250px 앞에서 불러옴. 갤러리 사진은 원래도 화면에 들어올 때 불러옴.
  - 채널 영상 카드 미리보기가 시작 안 함(목록에 들어온 영상을 CORS로 다시 불러오며 재생이 취소됨) → `js/web-card-preview.js`가 처음부터 CORS로, `blob:`/스트림은 건드리지 않음, 다시 불러올 때 재생 이어감(`index.html` 오류 처리 포함).
- 테스트: 새 `test/canvas-stage.browser.cjs`(모든 탭, 유리 그림이 목록과 어긋나는 프레임 수, 화살표 색, 애니메이션 멈춤, 끄기), `test/canvas-stage-players.browser.cjs`(캔버스 켬/끔을 나란히: LIVE·전체 화면·다시보기·채널 재생 배치, 영상 이어짐, 자리·초점, 사진 미리 불러오기, 휠, 보내는 중 말풍선, 머리 막대 위 띠, 휴대폰은 그대로). `channel-videos.yml`에서 설치된 Chrome(`PLAYWRIGHT_CHANNEL=chrome`)으로 실행: Playwright 1.62.1의 Chromium 151에는 이 기능이 없음. 다른 화면 테스트는 CI에서 그래픽 카드가 없어 캔버스 없이 돎.
- 결과(이 환경): 유닛 354개 중 351 통과·0 실패(3 건너뜀), 공백 검사 통과. 새 화면 테스트 `canvas-stage-players` 통과(Chromium 158), 다섯 가지 수정을 하나씩 되돌린 사본에서는 모두 실패(휠 240px에 480px 움직임, 보내는 중 말풍선이 화면 아래 31px 밖 등). 대화·미디어·사진·투표·다시보기·채널 여섯 탭 화면을 캔버스 켬/끔으로 비교: 다른 픽셀 0~2개.
- 전체 화면 테스트 점검(이 환경, 유리와 캔버스를 강제로 켬): CI 화면 테스트 107개 중 71 통과, 36 실패. 실패한 36개를 캔버스만 끄고 다시 돌려 비교: 24개는 끈 상태에서도 실패(대부분 WebGL 유리를 강제로 켜면 CSS 유리를 기다리는 테스트), 6개는 `axe-core`가 없어서였고, 나머지 6개는 위의 "끝을 넘어감"(`video-list-autoload`, 고친 뒤 통과), 느린 소프트웨어 그래픽에서의 타이밍(`artist-order`, `reply-anchor-context`, `media-action-dock`, `video-download-engine`: 유리 한 장에 약 0.18초), 재생 화면을 실제와 다른 구조로 끼워 넣는 테스트(`player-settings`: `live-timeline` 표시 없이). CI에서는 이 테스트들이 캔버스 없이 원래 조건으로 돎.
- CI에서 `canvas-stage-players`가 멈춤(커밋 ae87f22, `channel-videos.yml`의 browser 작업이 평소 28분인데 1시간 넘게 진행 중): 이 환경의 설치용 Chrome 159에서 부하를 주고 재현. 추적 기록을 보면 캔버스 켠 창과 끈 창을 동시에 띄웠을 때 소프트웨어 그래픽 프로세스가 두 창을 화면에 내보내는 일만으로 꽉 차서 두 페이지가 모두 차례를 못 받음(끈 창도 같이 멈춤). 창을 하나씩 돌리게 바꿈 → 같은 부하에서 4번 모두 통과(47~54초). 멈춰도 끝나도록 그 단계에 `timeout-minutes: 60`. 휠 검사는 세 번까지 시도(휠 도중 사진이 자리를 잡으면 캔버스를 꺼도 약 50px 다르게 움직이는 일이 가끔 있음), 따라가기를 한 프레임 늦춘 사본은 여전히 480px로 실패.
- 남은 한계: Windows 그래픽 카드에서의 수치는 아직 없음(사용자가 `FrommCanvasStage.report()`로 확인). 이 환경은 소프트웨어 그래픽이라 속도 비교를 할 수 없음.

## 최근 병합: 채널 메뉴 유리 한 겹·아래 그림 따라 비침, 다른 WebGL 유리의 예전 CSS 테두리 제거, 글만 있는 아티스트 게시물, LIVE 경과 시간·댓글창, 맨 위로 화살표 색, Windows 폴더 표시 파일 숨김 (PR #217, 병합 커밋 61339aa, 2026-12-21, Pages 배포 확인)

- 사용자 요청(우선순위 낮은 목록): 1 채널탭 아티스트 게시물 중 글만 있는 것도 보이기(시안 승인) 2 게시물 댓글(뺌) 3 채널 메뉴가 2중 유리 같고 안 그림이 바깥보다 1~2초 늦음(A+B 시안 승인) 4 세부 분류(뺌). 이어서 "다른 우리효과들도 예전 CSS 테두리를 지워줘".
  - 참고: 사용자가 올린 PC 앱(fromm_pc.exe, 다른 사람이 만든 PyQt 앱)은 실행하지 않고 풀어서 읽기만 함(저장소·커밋에 넣지 않음). 앱은 글만 있는 게시물도 보여 줌. 댓글은 `GET /comments?postId=&limit=&sort=` (다음 쪽 `commentId`), 세부 분류는 `GET /media/posts/labels` + `/media/posts?labelId=`(우리 웹은 0 = 전체 고정). 2·4번을 다시 할 때 참고.
- 3 메뉴 유리:
  - 원인: 2중 = WebGL 카드 유리가 그린 테두리 위에 예전 CSS 테두리·안쪽 선이 남아 겹침. 늦음 = WebGL 카드 유리는 열 때 찍은 페이지 그림을 계속 쓰고 스크롤·움직임·사진 불러옴·테마 바뀜 때만 다시 찍음 → 메뉴 아래 내용이 바뀌어도 안이 안 바뀜(재현: 열린 메뉴 아래 노란 상자가 안에 끝내 안 보임).
  - 고침: `js/web-webgl-glass.js`에 `menu` 종류(채널 메뉴·설정 미리보기 메뉴: 가장자리 휨 bevel ×0.4, 바깥 선 하나 `MENU_DARK`). 채널 메뉴는 열려 있는 동안 0.1초마다 페이지 그림을 다시 찍음(`vendor/liquid-glass-webgl/card-glass.js`의 `follow`, 그림 1장 약 3ms, `FrommWebglGlass.following`으로 개수 확인). 모듈 버전 `webgl6-20261215` → `webgl7-20261220`.
- 다른 유리의 예전 테두리: 6개 테마로 조사. 남아 있던 곳 = 상단바(glow 말고 다른 테마의 테두리), 저장 결과 카드, 설정 창, 설정 미리보기 카드·메뉴, 검색·날짜 패널(glow는 안쪽 선과 `::before` 테두리도), 채널 메뉴. `css/glowme.css`에서 WebGL이 그릴 때만 CSS 테두리·안쪽 선을 지우고 바깥 그림자는 테마별 원래 값 유지. 사이드바 렌즈·둥근 버튼·맨 위로는 원래 없음. 전후 비교 그림을 사용자에게 보냄.
- 1 글만 있는 게시물(PC만, 휴대폰은 그대로):
  - `index.html`: `channelArtistText`(보이는 멤버 게시물인데 첨부가 하나도 없고 글이 있으면 글 전체, 줄바꿈 유지), `channelArtistCards`가 `type:"text"` 카드(`artist:<id>:text`, 제목 = 첫 줄, `_artistText`)를 만듦. 숨김·공식·빈 글은 카드 없음. `channelArtistCardShown`(PC에서만 글 카드 보임)을 `visibleChannelPosts`와 아티스트 목록 불러오기(새로 보이는 카드가 없으면 다음 쪽 계속)에 씀. 저장 선택·전체선택(`downloadSelectionScope`)·카드 미리보기에서 글 카드 제외. `fetchChannelArtistPost`로 게시물 하나 받기를 나눔(`fetchChannelArtistMedia`가 사용).
  - `js/web-channel-photos.js`: `renderChannelTextCard`(사진 자리에 어두운 남색 판, 글 앞부분 가운데 정렬 최대 5줄, 빈 줄 접음, 오른쪽에 "글", 저장 버튼 없음), `FrommChannelPhotos.openText`(`<dialog>`: 작성자, 날짜 · 채널, 글 전체, 길면 창 안 스크롤, "글 복사", ×·Esc·바깥 클릭으로 닫힘, 닫으면 카드로 초점, 채널을 떠나면 닫힘). 목록의 글을 바로 보여 주고 게시물을 한 번 더 받아 더 긴 글이면 바꿈(실패하면 목록 글 그대로). 댓글은 넣지 않음.
  - `css/channel-photos.css` 글 카드·창 모양(시안 그대로). `js/web-card-preview.js` 대상에서 글 카드 제외. 버전 `?v=text-post-20261220`(사진 모듈·CSS·카드 미리보기).
- 이어서(같은 PR, 2026-12-21 사용자 요청: 앱과 웹 LIVE 경과 시간 비교 그림, LIVE 댓글창을 채팅 입력창처럼, "전송버튼은 지금 유리처럼 유지하고 전송글씨만 배경에따라 잘보이게", "맨위로 버튼이 배경색에따라 화살표 색이 바뀌는게 한템포늦음", "라이브 경과시간은 시작 시각 기준으로"):
  - LIVE 경과 시간: `index.html` `liveStartedTime`이 방 정보의 `startedAt` → `startAt` → 안쪽의 startedAt/startAt → 방 자신의 `createdAt` 순으로 씀. 예전에는 세 이름 중 데이터에 먼저 적힌 것을 집어서, `createdAt`이 앞에 있거나 진행자 계정 정보 안의 `createdAt`이 먼저 나오면 그 시각부터 셌음(node로 확인). 앱과 2분쯤 다른 원인은 아직 확정 못 함(앱은 실제 송출 시작 시각을 쓰는 듯). 다음 방송에서 사용자 콘솔 확인 필요.
  - LIVE 댓글창(PC만, 휴대폰 그대로): `js/web-live-chat-probe.js` 입력칸과 이모지 버튼을 `.live-comment-shell`로 묶음(DOM 순서 입력칸 → 이모지 → 전송, 채팅 입력창과 같음). PC는 채팅 입력창 모양(테마별 `--theme-card`·`--theme-text`·`--theme-line`, 둥근 20px, 오른쪽 안 이모지 버튼 `--theme-accent`, 초점 테두리 테마 색). 휴대폰은 `display:contents` + 이모지 `order:-1`로 예전과 같은 자리. 전송 버튼은 투명 유리 그대로, 글씨만 흰색 + 댓글과 같은 그림자(예전엔 밝은 테마 5개에서 테마 글자색(어두움)이라 어두운 유리 위에서 안 보임). 전송 버튼 아래는 항상 댓글 아래 어두운 막(높이에서 약 70% 검정)이라 어느 영상·테마에서도 흰 글씨가 더 잘 보임. 버전 `?v=live-comment-bar-20261221`.
  - 맨 위로 화살표 색: `vendor/liquid-glass-webgl/lens-glass.js` 색을 정하는(`tone`) 렌즈는 페이지 그림을 그래픽 카드가 아니라 메모리에 둠(`willReadFrequently`) → 밝기 읽기가 기다림 없이 끝나 새 그림마다 같은 프레임에 읽음. 예전엔 그래픽 카드에서 읽어 오느라 멈칫해서 0.16초에 한 번만 읽었음(60fps에서 32~144ms 늦음). 읽기가 평균 2ms를 넘으면(그래도 카드에 두는 브라우저) 예전처럼 0.16초 간격으로 돌아감. 채팅 최신 메시지 화살표(`#conversationNew`)도 같음.
  - Windows 폴더 표시 파일(사용자 질문 "맨오른쪽 파일 왜뜨는거임?" → "응", 2026-12-21): 저장 폴더의 `.fromm-viewer-folder`(폴더 바로 열기가 폴더를 알아보는 무작위 번호 파일)가 Windows 탐색기에 보임(Finder는 점으로 시작하는 이름을 숨기지만 탐색기는 안 숨김). 웹은 파일 속성을 못 바꾸므로 `helpers/folder/folder-helper.ps1`이 번호가 맞은 폴더(link 성공, reveal 확인)의 표시 파일에 숨김 속성을 붙임(`Hide-Marker`, 실패해도 그대로 진행). 도우미 버전 1.0.0 → 1.0.1, `node helpers/folder/build.cjs`로 `downloads/Fromm-Folder-Helper-Windows.cmd` 다시 만듦(Mac ZIP은 그대로). 이미 설치한 사용자는 설치 파일을 한 번 더 받아 실행해야 적용(웹이 도우미 버전을 확인해 안내하지는 않음). 숨긴 파일은 Windows가 그 자리에 덮어쓰기를 막을 수 있어, 표시 파일이 깨져 웹이 새로 써야 하는 드문 경우는 실제 Windows에서 확인하지 않음.
- 이어서 테스트:
  - `test/live-ui-pip.browser.cjs`: `createdAt`이 앞에 있어도, 진행자 정보 안에 createdAt/startedAt이 있어도 방의 `startedAt`부터, 시작 시각이 없으면 방의 `createdAt`. 예전 코드는 01:00:00을 보여 실패.
  - `test/live-chat-probe.browser.cjs`: PC 1440 = 이모지 버튼이 입력칸 안 오른쪽 2px, 입력칸 오른쪽 여백 42px, 전송까지 6px, 키보드 순서 입력칸·이모지·전송, 6개 테마에서 입력칸·이모지 색과 초점 테두리가 채팅 입력창과 같고 전송 글씨 흰색·그림자·유리 그대로. 휴대폰 320 = 이모지가 입력칸 왼쪽 6px(예전 그대로). 예전 코드에서 실패 확인.
  - `test/folder-helper.test.cjs`: 버전을 Mac 1.0.0 / Windows 1.0.1로 나눔. Windows(CI windows-latest)에서 연결한 폴더의 표시 파일은 숨김, 번호가 안 맞은 폴더의 파일은 그대로. 옮긴 폴더 단계는 표시 파일을 지우고 새로 씀(Windows는 숨긴 파일을 그 자리에서 덮어쓰지 못함).
  - 새 `test/scroll-top-tone.browser.cjs`(`channel-videos.yml`에 추가): WebGL 유리를 켜고 검은·흰 띠 위를 가짜 시계로 16ms(60fps 한 프레임)·8px씩 스크롤 → 화살표가 같은 프레임에 바뀜(4번 모두 0ms), 어두운 띠 위에서 흰 화살표. 예전 코드는 [64,112,144,32]ms로 실패.
- 테스트:
  - `test/webgl-surfaces.browser.cjs`: 테두리 없음(상단바 Aqua, 저장 카드, 설정 창·미리보기 카드·메뉴, 검색 패널), 채널 메뉴(테두리 없음, 따라 찍기 1개, 메뉴 아래에 넣은 노란 상자가 3초 안에 메뉴 안에 보임, 닫으면 0). main에서는 상단바 단계에서, `follow:0`이면 노란 상자 단계에서 실패 확인.
  - 새 `test/channel-text-posts.browser.cjs`(`channel-videos.yml`에 추가): 글만 있는 첫 쪽 → 다음 쪽까지 받음, 숨김·공식·빈 글 없음, 카드 미리보기 글(빈 줄 접음)·"글"·작성자, 저장 버튼·선택 없음, 전체선택(⌘/Ctrl+A)에서 빠짐, 올려 두어도 영상 미리보기·게시물 요청 없음, 클릭으로 창(작성자·날짜 · 채널, 받아 온 긴 글, 560px·스크롤, 초점), 창 안 Ctrl+A는 카드 선택 안 함, 글 복사, Esc·바깥 클릭·×, Enter로 열기, 요청 실패 시 목록 글 유지, 멤버 선택 적용, 채널을 떠나면 닫힘, 390 폭은 글 카드 없음. 예전 코드에서 실패 확인.
- 결과(이 환경): Node 22.23.5, Playwright(전역 설치), Chromium. 유닛 298 통과·0 실패(2 건너뜀). 화면 테스트 통과: `channel-text-posts`, `webgl-surfaces`, `channel-videos`, `card-preview`, `channel-player`, `collection-header`, `video-list-autoload`, `select-all-shortcut`, `direct-selection`, `selection-gestures`, `artist-order`, `artist-save-folders`, `capsule-states`, `pc-view-switch`, `channel-photos-performance`, `glowme-integration`, 메뉴 커밋(ec694fe)에서 `card-glass`, `glass-controls(-clear)`, `glass-light`, `glass-scroll-reuse`, `glass-settings(-startup)`, `glowme-phase3(-a11y)`, `header-glass`, `liquid-glass-convex`, `live-optics-settings`, `menu-settings-queue`, `search-calendar-panel`, `settings-themes`, `theme-followups`, `lightbox-browse`, `video-playlist`, `conversation-controls`. 실패 2개는 main에서도 같은 환경 문제: `channel-photos`(저장 이름 `download`), `liquid-glass`(`syncSelection`). CI에서 다시 확인.

## 최근 병합: PC LIVE 커서 숨김, 댓글 한 줄씩, 방송 경과 시간 (PR #216, 병합 커밋 3554df7, 2026-12-20, 검사 10/10, Pages 배포 확인)

- 배포 확인: Pages 배포와 Verify GitHub Pages 성공. 실제 사이트 `index.html`·`js/web-live-controls.js`·`js/web-live-chat-probe.js`가 main과 같음(`live-cursor-idle`, `live-elapsed` 있음).

- 커서(사용자 승인, 병합·배포까지): PC LIVE에서 버튼 줄이 3초 뒤 사라져도 커서가 남음. 다시보기 커서 규칙(`css/glowme.css` `.modern-video-stage:has(>.modern-video-controls.mvc-hidden)`)이 LIVE 화면(`.live-stage.live-player-stage`, 영상은 `#liveVideoGrid` 안 깊숙이)에 걸리지 않았음. 이름표와는 무관.
  - 고침: `js/web-live-controls.js`가 버튼 줄에 `mvc-hidden`을 붙일 때 LIVE 화면에 `live-cursor-idle` 클래스도 붙이고(보일 때 뗌, 정리 때 뗌), `index.html` PC 미디어 쿼리에서 `.live-player-stage.live-cursor-idle`와 그 안 모든 요소에 `cursor:none!important`(음량 막대의 `cursor:pointer`보다 앞서야 함). 스크립트 버전 `?v=live-idle-cursor-20261220`.
  - 교훈(PR #216 첫 CI): 처음엔 `.live-player-stage:has(>.live-player-controls.mvc-hidden) *` CSS로 했더니 페이지 전체 스타일 계산이 무거워져, WebGL 유리를 켠 설정 화면에서 `artist-order`의 "목록이 열리며 애니메이션" 검사가 세 브라우저 모두 실패(애니메이션이 아직 시작 전). 로컬 측정: 그 규칙만 빼면 6/6 정상, 넣으면 2/6. 경과 시간의 `:has(.live-elapsed:not([hidden]))`도 같은 이유로 `live-head-timed` 클래스로 바꿈. `:has()`와 `*`를 함께 쓰지 말 것.
  - 테스트: `live-ui-pip`(1280×800, 영상 칸 전체), `live-fit-comments`(PC 폭은 댓글 위까지 커서 없음, 390 폭은 `text` 커서 유지). 규칙을 빼면 두 테스트 모두 실패하는 것 확인.
- 댓글 한 줄씩(사용자 승인): 웹은 1초마다 받은 댓글을 한 번에 그려 2~3줄씩 점프. 사용자 화면 녹화로 잼: 앱은 약 2초마다 묶음으로 받아 0.1초 간격으로 한 줄씩(미끄러짐 없이 정확히 한 줄) 올림.
  - 고침(`js/web-live-chat-probe.js`, `?v=live-comments-step-20261220`): 새로 받은 댓글은 대기 줄에 넣고 `releasePace`로 0.1초마다 한 줄. 10개 넘게 밀리면 0.05초마다 여러 줄(묶음마다 1초 안에 다 나감, 속도는 도착 때 정해 끝까지 유지). 첫 페이지(최근 기록), 숨겨진 탭, 내 댓글은 바로. 위로 올려 보는 중이면 자리 유지 + "+N".
  - 테스트: 단위(`releasePace`), `live-chat-probe.browser.cjs`(5개 동시 도착 → 한 줄씩 60~400ms 간격, 맨 아래 따라감). 예전 코드에서는 간격 0,0,0,0으로 실패 확인.
- 방송 경과 시간(사용자가 시안 C 선택: 앱처럼 제목 아래 둘째 줄): PC에서 제목 아래 줄 맨 앞에 빨간 점 + `HH:MM:SS`, 그 뒤에 가수 · 시작 시각. 머리줄 약 6px 높아짐. 휴대폰은 그대로(경과 시간 없음). 가짜 재방송(mock)에는 없음.
  - 고침(`index.html`, CRLF 유지): `liveStartedTime()`(시작 라벨과 공용), `liveElapsedText`, `syncLiveElapsed`(초가 바뀌는 순간에 맞춘 `setTimeout`, LIVE 머리줄이 없어지면 멈춤), `renderLiveEntrances`가 `data-start`를 넣음과 `.live-head-text`의 `live-head-timed` 클래스(둘째 줄 배치)를 넣음.
  - 테스트(`live-ui-pip`): 데스크톱 머리줄 배치(경과 시간이 제목 아래 왼쪽 정렬, 같은 줄에 가수·시작, 높이 ≤ 60), 휴대폰은 경과 시간 폭 0, 21분 49초 전 시작 → `00:21:49` → 1초 뒤 `00:21:50`, mock은 숨김, LIVE를 떠나면 타이머 0. 예전 `index.html`에서 실패 확인.
  - 확인 필요: 앱은 22:09에 00:21:49(약 21:47부터)인데 웹 시작 시각(`startedAt`/`startAt`/`createdAt`)은 21:35로 보여 12분 차이. 사용자 콘솔 결과로 앱이 세는 기준 필드를 확인해야 함. 기기 시계가 틀리면 그만큼 틀림.
- 사용자 확인 대기:
  - PiP 왼쪽 위 사이트 주소: Chrome이 그리는 것이라 사이트에서 못 숨김. Chrome 코드상 같은 사이트면 판정이 같고, 창 안을 한 번 클릭해야(또는 미디어 참여도가 높아야) 재생바와 같이 사라짐. 리플레이는 버튼을 눌러서 사라졌을 가능성. 사용자 확인 대기.

## 최근 병합: Mac 웹 LIVE 실제 방송 확인, 영상을 덮던 방송자 ID 이름표 제거 (PR #215, 병합 커밋 aeec0f1, 2026-12-20, 검사 10/10, Pages 배포 확인)

- 배포 확인: 실제 사이트 `index.html`이 main과 같고 `live-video-label` 없음. 사용자는 다음 방송 때 Mac에서 영상이 선명한지 확인(Cmd+Shift+R).

- 사용자 Mac(실제 사이트, 확장 1.1.1, 2026-12-20 방송 중) `FrommDiag().recentLiveEvents`: `enter-succeeded` → `encryption-configured`(64바이트 키, `secretSend:"plain"`) → `join-succeeded`(278ms) → 영상·소리 `subscribe-succeeded` → `video-first-frame-rendered`(1280×720, `mediaVerified:true`) → `audio-play-requested`, 탭에 소리 아이콘. 1.1.1 고침과 긴 키 웹 재생이 실제 방송에서 처음 확인됨.
- 새로 보인 문제: 영상 전체가 흐리고 어둡게 덮이고, 왼쪽 위에 윗부분이 잘린 방송자 ID 글자. 진단에 `video-visibility` `visible:false`, `COVERED`.
- 원인: `ensureLiveTile`이 영상 칸에 이름표 div(`.live-video-label`, 글자 = 방송자 uid)를 넣는데, Agora 플레이어용 규칙 `.live-video-tile > div { width:100%!important; height:100%!important }`가 이름표에도 걸림 → 이름표가 칸 전체(옆 12px 빼고, `bottom:12px`라 위로 12px 밀림)를 덮고 반투명 검정 + `backdrop-filter: blur(8px)`. Windows는 LIVE 도구 재생이라 이 칸이 안 보여 숨어 있었음.
- 고침(`index.html`, CRLF 유지): 이름표 만들기와 `.live-video-label` 규칙 삭제(방송자 ID는 화면에 보일 필요 없음).
- 테스트(`test/live-ui-pip.browser.cjs`): `ensureLiveTile`로 만든 칸에 Agora처럼 플레이어 div와 실제 `<video>`를 넣고, 방송자 ID 글자가 없고, 영상 가운데 점의 맨 위 요소가 영상이고, 칸 안에 흐림 효과가 없는지 봄. 고치기 전 `index.html`에서는 실패("the host ID is not shown over the LIVE video"). 유닛 297 통과·0 실패, `live-ui-pip`·`live-long-key`·`live-fit-comments`·`conversation-rich-media-live`·`replay-live-hosts`·`native-diagnostics` 화면 테스트, `native-live/test/web-live.test.cjs`(14) 통과.

## 최근 병합: Mac 웹 LIVE 검은 화면 → 확장 1.1.1 (PR #214, 병합 커밋 7b38ba7, 2026-12-16, Pages 배포 확인, 실제 방송 확인 대기)

- 배포 확인: 실제 사이트가 `manifest.json` 1.1.1, `rules.json`의 Agora 제외 3개, `web-native-live.js?v=live-ext111-20261216`, `downloads/chrome_extension.zip`(1.1.1), `dom-snapshot.js`(`armed`)를 줌. 병합 전 검사 14/14 성공.
- 다음 방송 때 사용자가 확인: Mac(1.1.1 깔고 웹 LIVE가 보이고 들리는지), Windows(탭 스피커 아이콘이면 브라우저 재생, 콘솔 `FrommDiag().recentLiveEvents`에 `web-long-key-fallback`이 있으면 PC LIVE 도구로 넘어감).

- 사용자 Mac 콘솔(방송 중, 실제 사이트): `sua-ap-web-3.agora.io/api/v1?action=stringuid`, `sua-web-2.ap.sd-rtn.com/...` POST가 CORS로 막힘: "Request header field x-packet-uri is not allowed by Access-Control-Allow-Headers in preflight response".
- 원인: 확장 `rules.json` 규칙 4(우리 페이지가 연 모든 https 요청의 응답에 ACAO·ACAM `GET, HEAD, OPTIONS`·정해진 ACAH를 덮어씀)가 Agora의 자체 CORS 응답까지 바꿈 → Agora API 호출 전부 실패 → 웹 입장 실패. Windows는 PC LIVE 도구로 넘어가 가려졌고, Mac은 넘어갈 곳이 없어 검은 화면.
- 고침: 규칙 4 `excludedRequestDomains`에 `agora.io`, `sd-rtn.com`, `agoraio.cn` 추가(하위 도메인 포함). 확장 1.1.1(`manifest.json`), `downloads/chrome_extension.zip` 다시 만듦(파일 4개, 원본과 같음), `js/web-native-live.js`가 1.1.1을 받아들임(PC LIVE 인사·지표 목록), 꼬리표 `live-ext111-20261216`, `test/video-startup.test.cjs` 기대값, README·WEB-LIVE·FOLDER-OPEN 문서.
- 확인(이 환경): 실제 확장을 Chromium에 싣고 가짜 Agora 서버(로컬 HTTPS, Agora처럼 POST·x-packet-uri 허락)로 시험: 1.1.0 규칙은 막힘, 1.1.1 규칙은 200. CORS 없는 사진 서버는 둘 다 확장이 허락을 붙여 200(사진 경로 그대로). 유닛 297 통과·0 실패, `live-long-key`·`live-fit-comments`·`live-ui-pip`·`native-diagnostics`·`folder-open` 화면 테스트와 `native-live/test/web-live.test.cjs`(14) 통과.
- 남은 것: 사용자가 1.1.1 확장을 깔고(사이트의 ZIP) 방송 중 Mac에서 실제로 보이고 들리는지 확인. 입장 뒤 다른 단계(긴 키 해독, 자동 재생)에서 또 막힐 수 있음. Mac은 실패해도 상태 글자가 안 보임(오류 표시 개선은 별도).

## 진행 중: 상단바 스크롤 지연(미디어 화면) 실제 PC 측정, 렌즈 굴절 시안 (브랜치 claude/lucid-keller-1ce1mk)

- #213 배포 뒤 사용자 확인: 새로고침 불투명은 해결. 남은 것: 1) 사진 위 맨 위로 버튼이 구슬처럼 뒤집혀 보임 2) 넓힌 사이드바 렌즈에서 양 끝(프로필·빨간 숫자)이 잘림 4) 상단바 비침 지연은 전체 대화는 덜하고 미디어처럼 사진이 많을 때 심함, 채널 탭은 덜함.
- 1·2 원인: 작은 렌즈인데 휘는 테두리(bevel 62×0.9 단위 = 높이의 약 70%)와 가운데 확대(magnify .12). 시안 A(bevel×.45, refract 22, magnify 0~.04)·B(bevel×.6, refract 28, magnify .03~.06) 사용자에게 보냄, 선택 대기. 시안 장면: 스크래치 `exp` 워크트리가 localStorage `fromm.mock.optics`를 읽게 바꾼 것(커밋 안 함).
- 4 실제 PC(Windows, 그래픽 카드) 측정 결과(커밋 41f33b2의 합성 측정, 2026-12-15): 미디어+유리에서 frameP95 41.7ms, 50ms 넘는 프레임 22개, 상단바 그림 P95 98ms. 유리를 켜서 늘어난 메인 스레드 시간은 getImageData 약 1초, restore 약 0.7초. 유리 끔 24.9ms/1개, 전체 대화 8.4ms/0개. DPR 1도 비슷(배율 문제 아님).
- 원인과 고침(이 브랜치, 커밋 전 로컬 확인):
  - getImageData = `isClean`이 새 사진마다 1×1 읽기 캔버스에 그려 읽어 보는 검사 → 큰 사진 전체를 메인 스레드에서 풀어냄(로컬 1,741ms). CORS(crossorigin)로 불러진 사진·영상은 검사 없이 그림(실패한 CORS는 오류라 불러진 것 = 그릴 수 있음).
  - 그 다음 무거운 것 = 실제로 그릴 때 큰 사진 풀기(restore, 로컬 829ms). 사진 파일을 브라우저 캐시에서 다시 읽어 `createImageBitmap(blob, resize)`로 메인 스레드 밖에서 줄이고, 보이는 부분만 잘라 둔 작은 사본으로 그림(`smallOf`). 사진이 화면 가까이 오면(IntersectionObserver, 위아래 반 화면) 미리 만듦. 최대 96MB, 오래 안 쓴 것부터 버림. 회전 정보(EXIF) 있는 사진은 createImageBitmap 자르기가 엉뚱한 곳을 잘라서 OffscreenCanvas로 자름. GIF·SVG·작은 사진(512² 미만)·두 배 이상 크지 않은 사진은 그대로.
  - 맨 위로 버튼 밝기 읽기(toneOf)는 160ms에 한 번만(그래픽 카드에서 읽어 오기 멈춤).
  - 로컬(SwiftShader, DPR 2, 1,400장) 상단바 그림 평균 37.2ms → 24.1ms(검사 없앰) → 8~10ms(작은 사본). 사본 76장 89.9MB, 다시 만든 것 0.
  - 남은 것: 캐시 금지(no-store) 서버면 사본 만들 때 사진을 한 번 더 받음(로컬 확인). 실제 사진 서버 캐시 머리글은 아직 모름(실제 사이트 측정에서 출력). web-glass-light의 elementsFromPoint(상단바 아래 36점, 120ms마다)도 미디어에서 무거운 편(PC 유리 끔 302ms).
- 사용자 Mac(M2 Pro, DPR 2, 합성 사진, 커밋 a0215f0) 미디어+유리: 50ms 넘는 프레임 54, frameP95 65.8ms, 상단바 그림 P95 20.5ms, 상단바가 따라오기 P95 124ms·최대 158ms(작은 사본 끄면 176·217ms). 전체 대화는 frameP95 9.3ms.
- HTML-in-Canvas(크롬 157부터 기본): 실험용 저장소 `fffdsaw/fromm-viewer-preview`에서만 시험 중(main `8664909`, 배포 확인). 미디어 탭에서 목록을 `<canvas content="drawable">` 안으로 옮기고 상단바 WebGL 유리가 그 캔버스 그림을 바로 씀(자바스크립트 다시 그리기 없음). 이 운영 저장소 코드는 그대로. 사용자 Mac 결과(`FrommPreviewHic.report()`)를 기다림. 다른 서버 사진은 CORS일 때만 그려지고(허락 없으면 빈칸), 영상 기본 재생 막대는 그려지지 않음.
- 측정 도구: `test/perf/scroll-measure.cjs`(공용: 상단바가 페이지를 따라오는 데 걸린 시간 lag, 움직이는 동안 프레임 간격, 무거운 호출의 위 두 단계, 작은 사본 개수·MB), `header-glass-scroll.perf.cjs`(합성: 사진 24종 1080~4032px, 미디어 유리/유리+사본 끔/끔, 대화 유리/끔; `PERF_FORCE_ON=1`은 그래픽 카드 없이 스크립트 확인용), `header-glass-live.perf.cjs`(실제 사이트: 임시 프로필 Chrome 창에서 사용자가 직접 로그인, 숫자만 저장, 사진 캐시 머리글 출력).
  - 실행: `npm i playwright@1.62.1` 후 `node test/perf/header-glass-scroll.perf.cjs` 또는 `node test/perf/header-glass-live.perf.cjs` (설치된 Chrome, 창 보임).
- 버전 꼬리표: webgl5-20261215 → `webgl6-20261215`.
- PR #214 Edge 검사(대화 패널 글자 대비)가 한 번 실패. 진짜 원인: 검색어를 넣은 뒤 결과 개수(`#chatMatchPosition`, "1 / 3")가 0.3초 동안 서서히 나타나는데, 느린 Windows 실행기에서 그 중간에 대비를 재서 1.42:1이 나옴. main도 CPU를 6배 느리게 하면 똑같이 실패(이 변경 탓 아님). 고침: `test/search-calendar-panel.browser.cjs`가 패널 애니메이션이 끝난 뒤 대비를 잼(검사 내용은 그대로). 느리게 4번: 대비 검사 4/4 통과. 같은 느린 조건에서 패널 접힘/펼침 시간 검사(90·91줄)는 가끔 실패: main에서도 같고 CI에서는 아직 안 남, 그대로 둠.
- 같이 바꾼 것(처음엔 위 실패 원인으로 의심했으나 아니었음, 그래도 유리 끈 컴퓨터에서 쓸데없는 일이라 유지): 유리가 꺼져 있어도 `dom-snapshot.js`가 실리면서 큰 사진마다 작은 사본을 만들던 것을, 유리가 처음 그릴 때(drawDom·drawAround) 시작하게 함. 이미 실린 사진은 그때 한 번 훑음. `smallCopies.armed`로 확인(`test/webgl-surfaces.browser.cjs`: 유리 끔 false, 그린 뒤 true). 꼬리표는 그대로(Pages 캐시 10분).

## 최근 병합: 사진·영상 CORS 불러오기 + 사이드바 렌즈 넓힘 + 새로고침 유리 (PR #213, 병합 커밋 3b82533, Pages 배포 확인, 실제 Mac 확인 대기)

- 사용자 결정(2026-12-15): PC는 이제 Chrome 전용("크롬 원툴"). 다른 브라우저는 쓸 수 있게만 두고(유리는 흐림만) 따로 맞추지 않음. 모바일은 그대로.
- 사용자 콘솔 확인(2026-12-15): 영상 서버(contents.frommyarti…)도 CORS 허락(6/6). 사진·프로필은 앞서 허락 확인.
- #212 배포 뒤 사용자 보고(실제 Mac): 1) 영상 화면에서 맨 위로 버튼이 그냥 검정 2) 사이드바 렌즈를 조금 넓혀 아티스트 사진이 유리 안에 다 들어오게 3) 상단 새로고침을 누르면 불투명해졌다가 다른 곳을 누르면 돌아옴 4) 상단바에 비치는 게 스크롤할 때 1~2초씩 늦음
- 원인과 고침:
  - 1·4: 사이트의 `<img>`·`<video>`에 crossorigin이 없어 유리(dom-snapshot)가 그 화면을 못 그림. 사진은 CORS 사본을 한 번 더 내려받은 뒤에야 그려서 늦었고(사본 200장이 넘으면 전부 지워 다시 받음), 포스터 없는 영상(preload=metadata, 첫 장면)은 아예 못 그려 아래의 어두운 `.thumb`가 비쳐 검정.
    → `index.html` `frommMediaCors()`/`mediaCorsAttr()`: PC이고 WebGL 유리가 꺼져 있지 않으면 사진 카드·대화 사진·영상(카드, 대화)·영상 목록 썸네일·사이드바 프로필에 `crossorigin="anonymous" data-media-cors`. CORS로 실패하면 문서 error 리스너(캡처)가 사이트 자체 복구(onerror)보다 먼저 crossorigin을 떼고 한 번 다시 불러옴.
    → `vendor/liquid-glass-webgl/dom-snapshot.js` CORS 사본: 200장에서 전부 지우던 것을 400장까지 오래된 것부터 하나씩 지움.
  - 2: `js/web-glowme.js` 렌즈가 WebGL일 때만 줄보다 양옆 6px, 위아래 2px 크게(CSS 렌즈는 그대로 줄 크기, 기존 테스트 유지).
  - 3: 누르는 동안 버튼이 납작해지는데(scale 1.04×.88) `js/web-webgl-glass.js` `wantedOwn()`이 그린 크기로 재서 둥근 버튼이 아니라고 보고 유리를 뗌 → 다른 변화가 있을 때까지 CSS 배경(불투명)이 보임. offsetWidth/Height(배치 크기)로 잼.
- 로컬 확인: 느린 사진 서버(0.9초) 장면에서 스크롤 뒤 머리 막대에 사진이 비치기까지 1.4초→0.09초, 2.8초→1.6초(남은 것은 사진 자체 도착 시간). 사진 요청이 URL당 최대 2번→1번. 포스터 없는 영상 위 맨 위로: 검정→영상이 비침. CORS 없는 서버: 영상·사진 모두 crossorigin 없이 다시 불러와짐.
- 테스트: `test/webgl-surfaces.browser.cjs`에 누른 버튼 유리 유지, 렌즈가 줄보다 6/6/4px 큼, 사진 CORS로 그려짐, CORS 없는 사진의 재시도 확인 추가(배포 코드에서는 앞의 둘이 실패함을 확인).
- 버전 꼬리표: webgl4-20261215 → `webgl5-20261215`.
- 남은 것: 재생 중인 영상을 유리가 매 장면 따라 그리지는 않음(스크롤·불러오기 때 다시 찍음). 실제 Mac에서 확인 필요.

## 이전 병합: WebGL 유리 원래대로 + 고침 (PR #212, 병합 커밋 1ad8854, Pages 배포 확인, 실제 Mac 확인 대기)

- 배경: PR #211 배포 뒤 사용자 확인(실제 Mac): 맨 위로가 아직 뿌옇다(어두운 화면 위 흰 원), 사이드바에 사진은 안 비침, 새로고침을 누르면 불투명해짐, 사이드바 렌즈가 아티스트 줄에서 빈 알약. (맥 LIVE 안 됨·윈도우 폴더 바로 열기 안 됨도 말함: 두 기능 코드는 PR #207 이후 안 바뀜, 증상 물어봄.)
- 사용자 콘솔 확인(2026-12-15): 사진·프로필 서버(contents.frommyarti…)가 CORS를 허락함(새로받기·저장본 모두). → #211의 "CORS 때문" 진단은 틀렸음. 섞어 쓰기의 흰 막(30%)이 어두운 화면에서 뿌옇게 보였음.
- 사용자 지시 "WebGL로해봐": #211의 섞어 쓰기(엔진 `uSeeThrough`, `see`, `missing`, `[data-webgl-see]`)를 걷어 내고 몸통까지 WebGL. #211에서 남긴 것: 막대 최댓값 제한, 사진이 올라오거나 전환이 끝나면 다시 찍기, 유리 바탕색 `headerFill`, scope 렌즈는 scope만 그림.
- 진짜 원인과 고침:
  - 맨 위로 흰색(#211 전엔 검정): 영상 칸은 `<video poster>`인데 `dom-snapshot.js`가 표지를 안 그렸음 → 표지를 CORS 사본으로 그림(재생 전이거나 화면을 못 그릴 때).
  - 아티스트 줄 빈 알약: 사이드바 렌즈의 scope가 위쪽 메뉴(`.glowme-nav`)뿐이었음 → `#sidebar` 전체. 목록(`#rooms`) 안에서 스크롤하면 다시 찍음.
  - 누르면 불투명: 렌즈의 누름 빛(`pointerLight`)을 끔(`lens-glass.js` 새 옵션 `press`). 제 환경(소프트웨어 WebGL)에서는 증상이 재현되지 않아 실제 Mac 확인 필요.
  - 머리 막대 둥근 버튼: `plain`(바탕색만) 대신 막대 그림을 휘게 함(따로 놀지 않게).
  - 새로: 맨 위로·최신 화살표(`drop`)는 아래가 어두우면 아이콘이 흰색(`lens-glass.js` `tone` → 버튼의 `data-webgl-under`, css/glowme.css).
- 테스트 `webgl-surfaces`: 바탕 투명으로 되돌림 + 아티스트 줄 위 렌즈에 글자가 그려지는지(지금 사이트 코드에선 0으로 실패 확인).
- 버전 꼬리표 `webgl4-20261215`.

## 병합됨(되돌릴 예정): WebGL 유리 섞어 쓰기 (PR #211, 병합 커밋 8f1e312)

- 배경: PR #209·#210 배포 뒤 사용자가 실제 Mac(그래픽카드)에서 확인: 사이드바 렌즈에 사이드바 뒤 사진이 비침("투시"), 맨 위로 버튼이 뒤가 밝아도 까맣거나 하얗게 막힘, 새로고침 버튼이 막대와 따로 놂, 높은 설정(굴절 80·두께 60·색수차 100%·밝기 60%·광택 60%)에서 판이 회색으로 막히고 사이드바 렌즈가 안 읽힘.
- 원인 두 가지:
  - 유리는 페이지를 그림으로 찍어 휘게 하는데, 사진이 나타나는 중(투명→보임)이거나 아직 안 올라온 순간에 찍으면 사진 자리의 어두운 바탕(`.thumb`, `.gallery-image` 바탕 rgb(9,11,15))이 찍히고, 스크롤·이동 전까지 다시 안 찍었음 → 맨 위로가 까맣게.
  - 미디어 서버 사진에 CORS 허락이 없으면 그림에 아예 못 들어감(같은 어두운 바탕).
  - 사이드바 렌즈는 사이드바 영역에 `document.body`를 그려 사이드바 뒤 사진까지 찍었음.
- 사용자 선택 "1번 섞어 쓰기": 몸통은 브라우저 CSS 흐림(`backdrop-filter`), WebGL은 테두리 휘어짐·무지개빛·그림자.
  - `engine.js`: 새 값 `uSeeThrough`(1이면 테두리 안쪽 몸통을 비움). 비우는 폭은 테두리 폭과 반지름 중 작은 것 기준(맨 위로처럼 작은 렌즈는 테두리가 반지름보다 넓음), 0.15→1배로 부드럽게.
  - `dom-snapshot.js`: 새 옵션 `missing`(못 그리는 사진·영상 자리를 이 색으로).
  - `lens-glass.js`·`card-glass.js`: 새 옵션 `see`(몸통 비움, 주변 비춤 끔, `missing` = 유리색). 사진·영상이 올라오거나 아래 무엇이든 전환·애니메이션이 끝나면(자기 안쪽 제외) 그림을 다시 찍음. 사이드바 렌즈(`see` 아님)는 `scope` 영역(사이드바)만 그림.
  - `js/web-webgl-glass.js`: 사이드바 렌즈 말고 전부 `see`. 바탕색은 아래 색 대신 유리색(`headerFill`). `[data-webgl-see]` + CSS 변수 `--webgl-tint`·`--webgl-blur`·`--webgl-sat`(css/glowme.css). 막대 범위: 굴절·두께는 기본값에서 최대여도 1.5배까지, 밝기는 투명 범위 안에서만.
  - 테스트 `webgl-surfaces`: 머리 막대 버튼 바탕 흰색 0.12, 저장 카드 바탕 흰색 0.6 + 흐림 14px, 사이드바 렌즈는 `data-webgl-see` 없음.
- 시안 비교 그림: 맨 위로(검정→밝은 유리), 사이드바 렌즈(사진 비침→사이드바만), 설정 창.

## 병합됨: 카드 밖 유리 전부 WebGL로 (PR #209 4f29ef3, PR #210 a532598, 배포 확인)

- 사용자 지시: 시안(사이드바 렌즈·슬라이더 손잡이·카드 버튼·맨 위로·모핑 메뉴·저장 알림창·상단 버튼·설정창) 승인 후 "일단 시안대로 진행해줘".
- `js/web-webgl-glass.js`(새): PC + 그래픽카드(WebGL 허용)일 때 Meapri 유리 대신 WebGL 유리를 돌려줌. `js/web-glass-material.js`의 `createGlass`가 먼저 물어봄(같은 함수 이름 update·destroy·suspend 등을 흉내 냄).
  - 렌즈+무지개빛(색수차): 사이드바 움직이는 렌즈, 맨 위로(`#scrollTopBtn`), 대화 최신 화살표(`#conversationNew`), 설정 미리보기 렌즈.
  - 판(프로스트)+휘는 가장자리+무지개빛: 모핑 메뉴(`.morph-menu-skin`), 저장 결과 카드, 설정 미리보기 메뉴·카드.
  - 렌즈, 무지개빛 없음, 뒤 그림 없이 유리색만(`plain`): 머리 막대의 둥근 버튼(`#scanBtn` 등, 이 파일이 직접 붙임), 검색 버튼·화살표, 사이드바 설정 버튼.
  - 판, 무지개빛 없음: 설정 창(`#glassSettingsDialog`), 검색·날짜 창(`#chatToolsPanel`).
  - 카드에 붙은 재생·다운 버튼은 WebGL 아님(수십 개라 버벅임). 대신 `css/glowme.css` 끝: 올리면 1.1배, 누르면 0.88배(통통 튀며 돌아옴), 음성 카드 다운 올림이 검게 변하던 것 고침. 큰·작은 플레이어 버튼은 그대로.
  - WebGL이 붙은 곳은 `[data-webgl-glass]`(유리 붙은 요소)·`[data-webgl-host]`(얼굴을 가진 버튼)로 CSS 바탕·테두리·그림자를 끔.
- 설정 막대 연결(`look()`): 굴절→휘는 정도, 유리 두께→테두리 두께, 흐림→흐림, 채도→채도, 유리 밝기→판의 흰 정도·렌즈 뿌연 정도, 광택→빛. 색수차는 무지개빛 있는 곳에만: 0%면 시안 세기, 100%면 3배. 사이드바·맨 위로도 이제 막대를 따름(예전 Meapri 전용 값 대신). 설정 창의 "맨 위로 … (굴절 절반)" 글자는 그대로 둠(WebGL에서는 절반 아님).
- 슬라이더 손잡이: Apple 크기(사용자 지시) — 쉴 때 38×24px(`R_REST` 101.3×64단위), 누를 때 57×36px(`R_LENS` 152×96단위). Apple은 수치를 공개하지 않아 iPhone 화면 기준 짐작값.
- `fromm.webglGlass.v1` = 'controls'(테스트용): 스위치·슬라이더·상단 바 카드만 WebGL, 나머지 새 WebGL 유리는 끔. 소프트웨어 WebGL(GitHub 러너)에서 설정창 시트 한 장 그리는 데 약 0.8초가 걸려 슬라이더·스위치 애니메이션이 사실상 멈추기 때문. `artist-folder-settings`, `artist-order`, `card-glass`가 이걸 씀. 새 유리 전체('on')는 `webgl-surfaces`가 확인.
- PR #209는 CI가 끝나기 전에 병합됨 → 위 테스트들이 CI에서 실패했고 PR #210에서 고침.
- 슬라이더 줄: 12px → 6px(`R_LINE` 16단위; 배율은 `R_TRACK` 32 그대로). 굴절·모서리·테두리 폭은 누를 때 렌즈 높이에 맞춰 줄임(`R_PRESS_SCALE` = 96/120). 테스트 `artist-folder-settings`: 쉬는 손잡이 중심은 끝에서 50.65단위, 누르면 위아래로 3px 이상 커짐.
- 버전 꼬리표 전체 `webgl2-20261211`. (섞어 쓰기 시안에서 `webgl3-20261211`로 올림)
- 테스트 바뀜: `glass-controls`(카드 버튼은 누르면 제자리에서 작아짐), `artist-folder-settings`(쉬는 손잡이 31.5단위, 소프트웨어 WebGL이라 기다림 15초). 전체 브라우저 테스트에서 실패는 main에서도 실패하는 `channel-photos`, `votes`, `liquid-glass`뿐.
- 판 유리(`still`)는 포인터가 움직여도 뒤 그림을 다시 찍지 않음(바뀜·스크롤·크기 변화 때만). 설정 창 열고 3초 마우스 움직여도 1장.
- 테스트: 새 `test/webgl-surfaces.browser.cjs`(되돌리기 'off'면 없음, 'on'이면 각 곳에 WebGL, 막대가 미리보기를 바꿈, 유리 끔이면 전부 사라짐, 카드 버튼 1.1/0.88배·밝은 올림, 휴대폰은 그대로).

## 최근 병합: PC 유리를 WebGL 라이브러리로 (PR #208, 병합 커밋 153ea36, Pages 배포 확인, 사용자 테스트 대기)

- 사용자 지시: "일단 지금 버전은 백업하고 WebGL로 바꿔보자", 라이브러리 Card·Switch·Tabs·Slider 화면을 보여 주며 "WebGL로 바꾸고 시안대로 코드 넣어서 해줘". 백업 = main 2e4be30(태그 푸시는 프록시가 막음).
- 라이브러리(github.com/bilalgursen/liquid-glass, MIT) 코드를 `vendor/liquid-glass-webgl/`에 넣음(README 참고).
  - PC 머리 막대: `js/web-card-glass.js` → `mountCardGlass`. 준비되면 `data-glass-ready`, CSS 막대 서리(`::after`)는 투명으로(`css/glowme.css` 끝, `:root:root`로 테마 규칙보다 우선), 그림자는 라이브러리 카드 두 겹.
  - 설정 창 스위치·조절 막대: `js/web-artist-folder-switch.js`를 라이브러리 Switch/RangeSlider로 다시 씀(예전 2D 그리기 삭제). 끌어서 켜기는 옮기지 않음(클릭·누름만).
  - 켜지는 조건: 브라우저가 WebGL을 그래픽카드로 그릴 때만(`js/web-webgl-glass-gate.js`, `failIfMajorPerformanceCaveat`·렌더러 이름). 그래픽카드 없이 소프트웨어로 그리면(SwiftShader 등, 유리 한 장면 100ms 이상) CSS 유리 그대로.
  - 꺼지는 조건: 유리 끔, 투명도 줄이기·고대비, 모바일, 소프트웨어 WebGL, IntersectionObserver 없음, `localStorage['fromm.webglGlass.v1']==='off'`(되돌리기 스위치). `'on'`이면 소프트웨어여도 강제로 켬(테스트용).
  - 머리 막대 유리는 페이지가 다 뜬 뒤 한가할 때(requestIdleCallback) 켬. 캔버스 크기는 CSS가 막대 크기를 바로 따라가게 함(창 크기 바꿀 때 한 프레임 가로 넘침 방지).
  - 유리 꺼짐·GPU 없음일 때 대화 저장·재생목록 자동재생 스위치는 CSS 스위치(`css/settings-panel.css`, 예전엔 맨 체크박스가 될 뻔함).
  - 머리 막대가 라이브러리 카드처럼 흰 유리라 테마 색이 머리 막대에 거의 안 묻음.
  - Tabs(사이드바 렌즈)는 아직 안 바꿈: 라이브러리 렌즈는 "선택이 바뀔 때 이동"이고 우리 렌즈는 "마우스를 따라감"이라 사용자에게 먼저 물어보기로 함.
- 테스트: `header-glass`, `glass-settings`는 되돌리기 스위치를 켜고 CSS 막대를 그대로 확인. 새 `test/card-glass.browser.cjs`가 WebGL 막대 확인. `artist-folder-settings`·`live-optics-settings`는 새 얼굴(캔버스 `glassFace.state()/settled()`)로 다시 씀. `glass-controls`는 기준 모습을 얼굴이 멈춘 뒤에 잼(소프트웨어 WebGL이 느려 420ms 안에 안 멈춤).
- 테스트 더: GPU가 없는 이 환경·GitHub 러너에서는 기본이 CSS 유리. WebGL 모습을 보는 테스트(`card-glass`, `artist-folder-settings`, `video-playlist`)는 `'on'`으로 강제. 프레임 시간을 재는 `glowme-search-dock`, `search-calendar-panel`은 `'off'`. `glowme-phase3-navigation`은 타임라인 높이가 멈춘 뒤 시작.
- index.html은 줄바꿈이 CRLF/LF 섞여 있음: 파이썬 텍스트 모드로 고치면 전부 LF로 바뀌어 소스 비교 유닛 테스트 3개가 깨짐. 바이트로 고칠 것.
- 이 환경에서 main도 실패하는 화면 테스트: `channel-photos`, `votes`(저장 파일 이름 `download`).
- 버전 꼬리표 전체 `webgl-20261211`(`css/settings-panel.css` 포함). (다음 작업에서 `webgl2-20261211`로 올림)

## 그 전 병합: 리퀴드 글라스 리뷰 후속 수정 (PR #207, 병합 커밋 2e4be30, 배포 확인, 사용자 테스트 대기)

- 코드 리뷰(엑스트라 수준) 지적 중 화면 의도를 바꾸지 않는 것만 고침:
  - `test/rail-lens-refraction.browser.cjs`: 주석 안에 들어가 실행되지 않던 "세 배율 되돌리기" 줄을 살림. 되돌린 값이 원래 세 배율과 같은지 확인. 마지막 PASS 문구도 새 동작으로.
  - `js/web-glowme.js`: 아티스트 목록 맨 아래에서 렌즈가 늘어날 때, 늘어난 아래 끝이 목록 밖(계정 줄)으로 나가지 않게 위로 올림(`lensPose.limit`). 사이드바 밖으로 나가면 늘어난 모양을 `scale(1, 1)`로 되돌림(테마 변경 때 유리 크기를 잘못 재던 문제).
  - `js/web-artist-folder-switch.js`: 설정 창이 닫힐 때 슬라이더의 늘어남 값도 초기화(다시 열고 누를 때 출렁이던 문제).
  - `vendor/meapri/assets/convex-edge.js`: 실제 곡선과 맞지 않던 주석 정정(동작 변화 없음).
  - 버전 꼬리표 `liquid-look-20261211` → `liquid-fix-20261211`.
- `artist-folder-settings`의 스위치 투명 순간 확인(75줄·123줄 `waitForClearThumb`)은 투명한 프레임이 토글당 1~3개뿐이라 자주 시간 초과(PR #206 이전 코드도 같음). PR #207 CI에서 chromium이 두 번 연달아 걸리고 세 번째 통과.
- 사용자가 써 보고 정하기로 한 것(손대지 않음): 카드가 열려 줄 높이가 바뀔 때 렌즈가 출렁임, 슬라이더 RGB 갈라짐이 가로라 안 보임, 스위치 가장자리 살구색 선, 따뜻한 빛이 세로 메뉴·설정 미리보기 카드에도 들어감.

## 그 전 병합: PC 리퀴드 글라스 느낌 (PR #206, 병합 커밋 dc084fa, 배포 확인)

- 배경: 사용자가 WebGL 유리 라이브러리(liquidglass.onemorethink.dev, React·Tailwind·WebGL2, 페이지를 직접 다시 그려 굴절)를 보고 "제일 리퀴드 글라스에 가깝다"고 함. 우리 사이트(빌드 도구 없음, 사진이 많은 목록)에는 엔진 교체 대신 지금 엔진(Meapri SVG 굴절)에 보이는 방식만 가져오기로 함. 사용자 지시: "옛날에 정한 거 무시하고 일단 해봐", 카드(헤더 가장자리가 뒤를 휘게 하기)와 유리 밖 주변 색 비추기는 제외. 사용자가 직접 테스트한 뒤 다시 말하기로 함.
- 사이드바 렌즈(`js/web-rail-lens.js`): 렌즈 전체가 유리(예전엔 가장자리 띠만, CSS mask 해제). 두께 있는 테두리가 안쪽으로 휨(`RAIL_LENS.rimShift` 6px, 곡선 지수 1.8), 가운데 1.08배 확대(`magnify`), 빛 그림 `railSpecularMap`(비스듬할수록 밝은 테두리, 위 왼쪽에서 오는 빛, 아래쪽 옅은 따뜻한 빛), 밑그림자(`css/glowme.css` 끝). 예전의 "멈추면 가운데 깨끗" 동작(`--rail-crossing`)은 없앰. 색수차는 사이드바 고정값 88→18(확대된 글자가 무지개로 번지지 않게).
- 움직임(`js/web-glowme.js` `paintRailLight`): 위치는 여전히 커서를 바로 따라가고, 움직이는 속도만큼 세로로 늘어났다가(최대 1.24배) 살짝 출렁이며 돌아옴(`stepStretch`/`settleRailLight`).
- 상단 버튼·맨 위로 버튼 등 볼록 유리(`vendor/meapri/assets/convex-edge.js`): 테두리 굴절이 가장자리에서 가장 세고 안쪽으로 줄어드는 모양(peakShift band×0.36, 접힘 없는 한계 안), 반사광 띠를 3.2px까지 넓히고 비스듬한 쪽을 더 밝게, 아래쪽 옅은 따뜻한 빛.
- 설정 창 스위치·조절 막대(`js/web-artist-folder-switch.js`): 부드러운 그림자(`lensShadow`, 투명 유리일 때는 사라짐), 비스듬할수록 밝은 테두리, 휘는 곳의 옅은 빨강·파랑 갈라짐. 조절 막대는 잡으면 더 크게(16→50) 부풀고 끄는 속도만큼 옆으로 늘어났다 돌아옴.
- 버전 꼬리표: 유리 모듈 전체와 `web-glowme.js`, `css/glowme.css`를 `liquid-look-20261211`로.
- 테스트 바뀐 기대값(예전 결정을 확인하던 것): 렌즈가 늘어나지 않음 → 늘어남은 제한(1.3배 미만)·멈추면 원래 크기로, 가운데 글자 그대로 → 확대됨, 사이드바 색수차 값, 조절 막대 렌즈 크기(테두리 위치 16~18→22~24), 렌즈 크기는 멈춘 뒤 측정. `rail-lens-refraction`의 "RGB 갈라짐 픽셀" 검사는 1배 화면에서 잡히지 않는 옅은 갈라짐이라 세 배율이 다른지로 확인.
- 결과(이 환경, Node 22.23.5 · Playwright 1.63.0 · Chromium): 유닛 350 통과·0 실패. 유리·사이드바 화면 테스트 32개 통과(`rail-lens-refraction`, `rail-glyph-lens`, `rail-lens-spinner`, `glass-controls`, `glass-controls-clear`, `menu-settings-queue`, `media-action-dock`, `conversation-header-rail`, `glass-settings`, `glass-settings-startup`, `artist-folder-settings`, `liquid-glass-convex`, `header-glass`, `glass-light`, `capsule-materialize`, `capsule-states`, `live-optics-settings`, `glass-scroll-reuse`, `rail-startup`, `rail-focus`, `pc-layout`, `glowme-phase3`, `unified-actions`, `small-player-layout` 등). `artist-folder-settings`는 한 번 123줄(알려진 시간 민감 단계)에서 시간 초과, 다시 두 번 통과.

## 그 전 병합: PC 렌즈 높이 하나로 (브랜치 `claude/lucid-keller-1ce1mk`, PR #205, 병합 커밋 339309f, 배포 확인)

- 사용자 보고(남은 한계 2번): 렌즈 높이가 가리킨 줄을 따라가서, 탭(36px)에서 아티스트(40px)로 넘어갈 때 렌즈가 살짝 커졌습니다.
- 시안 A(아티스트 줄 높이 40px)·B(탭 줄 높이 36px)를 보여드렸고 사용자가 A를 골랐습니다. B는 36px 렌즈 안에 32px 프로필 사진이 위아래 2px만 남아 답답해 보였습니다.
- 고친 것: PC에서 렌즈 높이도 폭처럼 아티스트 줄 크기로 고정(`js/web-glowme.js`의 `paintRailLight`, `size=ref.height`). 렌즈는 커서를 가운데로 따라가므로 탭 위에서는 위아래로 2px씩 더 큽니다. 휴대폰·태블릿은 그대로 탭에서만, 탭 높이. 버전 꼬리표 `js/web-glowme.js?v=rail-lens-20261211`.
- 테스트: `conversation-header-rail`에 "탭 위 렌즈 높이 = 아티스트 줄 높이, 탭·아티스트에서 같은 크기" 검사 추가(수정 전 코드에서 "on a kind the lens is an artist row wide and high"로 실패 확인). 렌즈 위쪽 끝이 탭 위쪽 끝과 같다고 보던 `rail-lens-refraction`, `rail-glyph-lens`, `glass-controls`, `menu-settings-queue`, `media-action-dock`, `glass-settings-startup`은 렌즈 가운데 = 줄 가운데로, 높이는 렌즈 자신의 높이로 비교하게 바꿈.
- 결과(이 환경, Node 22.23.5 · Playwright 1.63.0 · Chromium): 유닛 350 통과·0 실패(건너뜀 3). 렌즈·사이드바·유리 화면 테스트 15개(`conversation-header-rail`, `rail-lens-refraction`, `rail-glyph-lens`, `rail-lens-spinner`, `rail-startup`, `rail-focus`, `pc-layout`, `glowme-phase3`, `glowme-phase3-review`, `glass-controls`, `glass-light`, `glass-settings`, `glass-settings-startup`, `menu-settings-queue`, `media-action-dock`) 통과. GitHub Actions(b8dfd05): PR #205 검사 10개 모두 성공. `Conversation / chromium`은 첫 실행에서 `artist-folder-settings`(123줄, 유리 스위치 동그라미 3초 대기)가 시간 초과로 실패했고, 다시 돌리니 통과했습니다. PR #204 때(실행 48569526195)도 같은 줄에서 똑같이 실패한 적이 있어 이번 변경과는 관계없는, 시간에 민감한 검사입니다. 이어서 인계 커밋(9b8153f)에서 `glass-controls-clear`(900 PWA)가 "global sliders cannot change the sidebar preset"으로 실패했습니다. 원인: PC 아티스트 줄 높이는 창에 맞춰 40~46px로 다시 맞춰지는데(`fitArtistRail`) 카드가 열리는 중에도 바뀌어, 이제 그 크기를 따르는 렌즈의 굴절 지도가 비교 전후로 달라졌습니다(예전에는 탭 높이를 따라 영향이 없었음). 고친 것: 아티스트 목록(`#rooms`) 크기가 바뀌어도 렌즈를 다시 맞추고(`lensResize`), 이 테스트는 카드가 다 열리고 렌즈 높이·지도 크기가 현재 아티스트 줄과 맞은 뒤에 비교합니다. 이 환경에서 렌즈·유리 화면 테스트 11개 다시 통과(`glass-controls-clear` 2번).

## 그 전 병합: PR #204 (병합·배포 완료, 병합 커밋 d45da7e)


- 사이드바 가장자리(사용자 보고 "커서 붙여도 가끔 안 뜸", bf1a5fb): 재현해 보니 ① 가장자리 띠(`#railEdge`)가 헤더 높이 아래(98~150px)부터 시작해 헤더 높이에서는 반응이 없었고, ② 창이 화면 왼쪽 끝에 붙어 있지 않을 때 빠르게 창 밖으로 나가면 띠를 건너뛰었습니다. 띠를 창 위 12px부터로 바꾸고(`css/glowme.css`, `--pc-rail-edge-top` 제거), 창이 화면 끝에서 떨어져 있을 때 왼쪽으로 나가는 움직임도 가장자리로 쳐서 카드를 띄웁니다(돌아와 카드 위에 오면 유지, 내용 위로 오면 닫힘). 화면 끝에 붙은 창에서 커서가 화면 끝에 멈춰 있으면 브라우저가 움직임을 알려주지 않아 고칠 수 없습니다(위아래로 조금 움직이면 뜸). `test/conversation-header-rail.browser.cjs`가 수정 전 코드에서 "the left edge at the header height brings the card in"으로 실패함을 확인.
- 렌즈(사용자 선택 가안, 구분선은 유지): PC에서 대화 종류 탭의 움직이는 유리 렌즈가 구분선을 지나 아티스트 목록까지 이어서 따라갑니다. 폭은 탭·아티스트 모두 아티스트 줄 폭, 높이는 가리킨 줄 높이(2026-12-11에 아티스트 줄 높이로 고정, 위 진행 중 참고). 아티스트 위에서는 렌즈만 표시(줄 자체 hover 배경 없음, `#sidebar.rail-lens-artists`), 목록 아래 끝을 넘지 않게 멈추고, 목록을 스크롤하면 커서 아래 줄로 옮깁니다. 렌즈를 아티스트 위에 그리려고 PC에서 `.glowme-nav`에 `z-index:2`. 휴대폰·태블릿은 그대로 탭에서만(`js/web-glowme.js`의 `lensOnArtists`).
- 안 읽은 표시(사용자 요청): PC 아티스트 사진 둘레의 빨강·주황 그라데이션 링을 없애고 옆 개수만 남김(사진은 다른 아티스트처럼 얇은 테두리). `test/pc-view-switch.browser.cjs` 기대값을 새 모양으로 바꿈.
- 이름표(사용자 선택 가안): PC에서는 아티스트 줄에 `title`을 넣지 않아 Chrome 기본 이름표가 안 뜹니다. 화면 읽기용 `aria-label`은 그대로, 휴대폰은 `title` 유지, 창 크기가 바뀌면 맞춰 넣고 뺌.
- 버전 꼬리표(당시): `js/web-glowme.js?v=rail-lens-20261210`, `css/glowme-controls.css?v=rail-lens-20261210`, `css/glowme.css?v=rail-edge-20261210`.
- 시안에서 본 한계: 렌즈가 구분선 위를 지날 때 선이 굴절돼 하늘색·분홍 줄무늬처럼 보입니다. 구분선 없는 안도 시안으로 보여드렸으나 사용자가 구분선 있는 쪽을 골랐습니다.
- 결과(이 환경, Node 22.23.5 · Playwright 1.63.0 · Chromium): 유닛 `test/` 297 통과·0 실패(건너뜀 2), `native-live` 포함 350 통과·0 실패. 화면 테스트 `conversation-header-rail`(렌즈가 탭→구분선→아티스트로 이어짐, 아티스트 줄 폭, 이름표 없음, 휴대폰 title 유지 검사 추가) 통과. 사이드바·유리 관련 화면 테스트 19개(`pc-view-switch`, `conversation-unread-rail`, `rail-focus`, `glowme-phase3`, `rail-startup`, `collection-header`, `pc-layout`, `glass-light`, `glass-settings-startup`, `glass-controls`, `rail-glyph-lens`, `rail-lens-refraction`, `rail-lens-spinner`, `media-action-dock`, `menu-settings-queue`, `glass-settings`, `chat-loading-latest`, `uiux-cards-sidebar`, `settings-themes`) 모두 통과. GitHub Actions(0b34579): PR #204 검사 10개 모두 성공.

## 그 전전 병합: PR #203 (병합·배포 완료)

음성 버튼(유리 켬)·눌림 효과·파일 이름·크게 보기 미리 받기

- 사용자 보고(2026-12-10): 유리 효과를 켜도 밝은 테마에서 전체대화 음성 카드의 재생·다운 동그라미가 안 보이고 ↓에 어두운 그림자가 번짐. PR #202는 유리 끔만 고쳤습니다. 원인은 유리 켬 때의 흰 테두리(`#ffffffa0`, `--voice-glass-rim`)와 사진용 `text-shadow`.
- 시안 A안 선택: 테두리를 테마 글자색 28%로, 그림자 없음 — 유리 켬·끔 모두 (`css/themes.css`). `test/small-player-layout.browser.cjs`가 유리 켬·끔 둘 다 검사하고 수정 전 CSS에서 "glow voice rim drawn (glass on)"으로 실패하는 것을 확인했습니다.
- 눌림 효과(사용자 요청): PC 상단 새로고침(`#scanBtn`, `#channelRefresh`)과 저장 결과 ✕(`#saveResultClose`)가 Channel 앨범 버튼처럼 마우스를 올리면 살짝 커지고(1.04) 누르는 동안 납작해집니다(1.04×0.88). 상단 버튼은 "움직이지 않기"(`transform:none!important`)로 고정돼 있어 이 세 버튼만 더 구체적인 규칙으로 풉니다(`css/glowme-controls.css`, 움직임 줄이기 설정이면 전환 없음, 휴대폰 그대로). 새 `test/press-effect.browser.cjs`(워크플로 channel-videos에 추가).
- 파일 이름(사용자 요청, 설정 화면 없이 기본 이름만 바꿈):
  - 채팅 사진·영상·음성 `2026-12-09_1.jpg` → `261209_01.jpg`. 번호는 두 자리, 100번째부터 저절로 세 자리(`261209_123`). 순서 매기기는 안에서 그대로 `YYYY-MM-DD_N`으로 하고(`mediaSequenceStem`), 저장·표시 때만 `frommSaveStem`으로 바꿉니다. `normalizeFrommBackupStem`이 `261209_01`과 예전 `2026-12-09_1`을 같은 항목으로 읽어서, 예전 이름으로 받은 파일도 다시 받지 않습니다.
  - 아티스트·미디어(채널 사진) `261209_제목_001` → `261209_제목_01`(100장부터 세 자리). 이미 받은 사진은 예전 세 자리 이름과 서버가 알려준 형식의 이름까지 같이 확인합니다(`channelPhotoSaveHandle`의 legacy 목록). 영상(`261209 제목.mp4`)과 라이브는 번호가 없어 그대로입니다.
  - 이미 저장된 파일 이름은 바꾸지 않습니다. 카드 제목·저장 결과 창에도 새 이름이 보입니다.
  - CI에서 `background-media`가 기록을 다 불러온 뒤 카드 제목을 예전 형식(`2026-10-20_999`)으로 되돌리는 것을 잡아, 제목을 다시 쓰는 두 곳(`index.html`)도 `frommSaveStem`을 거치게 고쳤습니다(99d5c86). 이 테스트의 main 대비 이름 비교는 같은 항목인지(`normalizeFrommBackupStem`)로 봅니다.
- 크게 보기 미리 받기(사용자 결정 "나안만"): PC에서 마우스가 대화 사진이나 미디어 카드 사진 위에 0.15초 머물면 원본을 미리 받기 시작합니다(`js/web-lightbox-browse.js`의 `hoverWarm`). 이웃 사진 미리 받기와 같은 `warm` 목록을 써서 더블클릭한 크게 보기가 그 요청을 그대로 이어 받습니다. 화면 모양(원본만, 썸네일 대신 표시 없음)은 그대로이고, 스쳐 지나가면 받지 않으며, 최근 3장만 기억하고, 크게 보기가 열려 있거나 데이터 절약 모드·휴대폰이면 하지 않습니다. 새 `test/lightbox-hover-warm.browser.cjs`(워크플로 conversation에 추가): 원본을 1.5초 늦게 주는 조건에서 미리 받은 사진 52ms, 안 받은 사진 1531ms에 뜸. 수정 전 코드에서는 "resting on a photo starts its original"로 실패함을 확인.
- 크게 보기 들어갈 때·넘길 때 병목 점검과 개선(사용자 요청 "데이터 많이 써도 상관없어"):
  - 찾은 병목: ① 보고 있는 원본이 숨겨진 상태로 받기 시작해 '낮음' 우선순위였고, 진행 중 요청은 나중에 우선순위를 올려도 바뀌지 않음(Chromium에서 확인). ② 옆 사진은 앞뒤 1장씩만 미리 받아 빨리 넘기면 따라가지 못함. ③ 크게 보기를 연 동안에도 카드 썸네일 미리 받기 대기열(`drainPreviewQueue`, 최대 60장, 2개씩)이 계속 돌아 회선을 나눠 씀. ④ 지난 커밋에서 스크립트 버전 꼬리표(`?v=`)를 안 올려 브라우저가 예전 `web-lightbox-browse.js`를 쓸 수 있었음. 중복 다운로드는 없었고(같은 주소는 한 번만 요청), 동영상 미리 받기나 서비스워커가 원본을 막는 곳도 없었음.
  - 고친 것: PC 크게 보기 원본은 `fetchPriority='high'`(`openImageLightbox`), 미리 받기는 앞 3장·뒤 3장을 가까운 순서·넘기는 방향 우선으로, 보고 있는 사진을 받는 동안에는 옆 1장만 같이, 다 받은 뒤에는 2장씩(`warmAround`). 마우스 올림 미리 받기도 '높음'. 크게 보기가 열린 동안(PC) 썸네일 대기열은 멈추고 닫으면 이어감. 버전 꼬리표 `lightbox-warm-20261210`.
  - 측정(합성, 이 환경): 원본마다 서버 대기 1.5초인 조건에서 1초씩 보며 6번 넘기기 — 예전 0.01~0.5초 빈 화면이 섞임 → 모두 0.02초 이하. 회선 4MB/s·사진 3MB 조건 — 열기 2.7초 → 1.9초, 넘기기는 한 번 0.7초 외 모두 0.1초 이하. "보고 있는 사진만 먼저" 방식은 열기 1.1초였지만 처음 두 번 넘길 때 0.9초씩 비어서, "옆 1장만 같이" 방식을 골랐습니다.
  - 테스트: `test/lightbox-hover-warm.browser.cjs`에 요청 순서·우선순위·범위·중복 없음·썸네일 대기열 멈춤 검사 추가(수정 전 코드에서 "the photo in view starts with only the next one beside it" 단계에서 실패). `test/lightbox-browse.browser.cjs`의 "다음 1장만 미리 받기" 기대값을 새 범위(앞쪽 사진들도 요청)로 바꿈.
- 보류·취소(사용자 결정): 전체선택 화면 표시(시안 가~자안)는 하지 않음. 파일 이름 형식 설정 화면은 "굳이"라 하지 않음.
- 테스트: `test/media-bulk-save.test.cjs`에 새 이름·두 자리→세 자리·예전/새 이름 모두 건너뛰기 검사를 추가하고, 새로 저장되는 이름의 기대값을 바꿨습니다(이미 있던 파일로 쓰는 예전 이름은 그대로 두어 예전 이름 인식을 계속 검사). `channel-photos`, `channel-videos.test`, `photo-real-format`도 새 이름으로(예전 `_002.jpg`는 건너뛰는지 확인).
- 결과(이 환경, Node 22.23.5 · Playwright 1.63.0 · Chromium): 병목 개선 뒤 유닛 298 통과·0 실패, `lightbox-hover-warm`(3번 반복)·`lightbox-browse`(단독 2번·동시 실행)·`media-preview-opening`·`background-media`(main 비교 포함)·`chat-download-selection`·`chat-history-progressive` 통과. `conversation-rich-media-live`는 동시 실행 한 번 "late mixed-media layout drift"로 실패했고 단독 2번·동시 실행 재시도 통과(예전 코드도 같은 조건 통과, 시간에 민감한 테스트). 마우스 올림 미리 받기 때: 유닛 298 통과·0 실패, 화면 테스트 `lightbox-hover-warm`·`media-preview-opening`·`background-media`(main 비교 포함)·`chat-download-selection`·`media-action-dock`·`pc-layout` 통과. `lightbox-browse`는 3개 동시 실행 때 한 번 "the save notice shows above the dark view"(0.4초 기다림)로 실패했고 단독으로는 두 번 다 통과(수정 전 코드도 단독 통과). 그 전: 유닛 297 통과·0 실패. 음성·눌림 관련 화면 테스트 29개 모두 통과(새 `press-effect` 포함). 이름 변경 뒤 저장 관련 화면 테스트 12개 중 11개 통과, `channel-photos`는 새 이름 확인(110·150줄)을 지난 뒤 아래 알려진 환경 문제(`download` 이름)로 실패.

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
- LIVE 64바이트 키 웹 재생: Mac Chrome에서 실제 방송 1회 확인(2026-12-20). Windows 웹 재생은 아직 실제 방송으로 보지 않았습니다(LIVE 도구로 넘어가는지 포함).
- 이 작업 환경에서는 `votes`, `channel-photos` 화면 테스트의 저장 파일 이름이 `download`로 나옵니다. main에서도 같아 환경 문제로 보며, CI에서는 통과합니다.
- 이 작업 환경에서는 `liquid-glass` 화면 테스트가 `FrommGlowME.syncSelection is not a function`으로 실패합니다(main에서도 같음, 2026-12-20). axe-core가 필요한 테스트는 `NODE_PATH`에 axe-core를 넣어야 돕니다.
- `artist-folder-settings`, `conversation-rich-media-live`는 시간에 민감해 CI에서 가끔 한 번 실패합니다.
- 맨 위로·최신 메시지 화살표의 페이지 그림이 메모리에 있어서, 재생 중이고 CORS로 불러온 영상 위를 스크롤로 지날 때는 프레임마다 영상 한 장면을 그래픽 카드에서 메모리로 복사합니다(그 순간만 일이 조금 늘어남). 실제 Windows에서 끊김이 보이는지는 아직 확인하지 않았습니다(이 환경은 GPU가 없어 측정 불가).
- LIVE 경과 시간이 앱과 몇 분 다른 원인(어느 시각부터 세는지)은 아직 실제 방송으로 확인하지 않았습니다.
