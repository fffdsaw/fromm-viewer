# 폴더 바로 열기 (PC Chrome·Edge)

저장 결과의 **폴더 열기**를 누르면 Finder(Mac)나 탐색기(Windows)가 열리고, 방금 저장한 파일이 선택된 상태로 보입니다. 이 기능은 선택 사항입니다. 켜지 않으면 지금처럼 그 폴더의 파일 창이 열립니다. 휴대폰 화면은 바뀌지 않습니다.

웹페이지는 보안 때문에 Finder나 탐색기를 직접 열 수 없습니다. 그래서 컴퓨터에 작은 도우미를 한 번 설치해 두고, 확장프로그램(1.1.0 이상)이 "이 파일을 보여줘" 요청만 도우미에게 전달합니다.

## 켜는 방법

1. 확장프로그램을 [1.1.0 이상](https://raw.githubusercontent.com/fffdsaw/fromm-viewer/main/downloads/chrome_extension.zip)으로 갱신합니다. 기존 폴더의 파일을 바꾼 뒤 확장 관리에서 **새로고침**을 누릅니다.
2. Viewer에서 **설정 › 일반 › 저장 위치 › 폴더 바로 열기 › 켜기**를 누릅니다.
3. 안내 창에서 **설치 파일 받기**를 누르고, 받은 파일을 실행합니다.
   - **Mac**
     - `Fromm-Folder-Helper-Mac.zip`을 더블클릭해 풉니다.
     - 나온 `Fromm-Folder-Helper-Install.command`를 더블클릭합니다.
     - "확인되지 않은 개발자" 창이 뜨면 **시스템 설정 › 개인정보 보호 및 보안 › 맨 아래 그래도 열기**를 누른 뒤 다시 실행합니다.
   - **Windows**
     - `Fromm-Folder-Helper-Windows.cmd`를 더블클릭합니다.
     - "Windows의 PC 보호" 창이 뜨면 **추가 정보 → 실행**을 누릅니다.
     - Chrome이 받기를 막으면 다운로드 목록에서 **유지**를 누릅니다.
     - 관리자 권한은 필요 없습니다.
4. Viewer 안내 창이 "도우미 연결됨"으로 바뀌면 **폴더 고르기**를 누릅니다.
5. 도우미가 띄운 폴더 선택 창에서 설정의 **기본 폴더**를 고릅니다. 다른 폴더를 고르면 다시 물어봅니다.

설정에서 탭 하나만 기본 폴더 밖의 다른 폴더로 바꿨다면, 그 폴더는 처음 **폴더 열기**를 누를 때 한 번만 더 고르면 됩니다.

## 동작 방식과 안전장치

- **폴더 표시 파일**: Viewer는 저장 폴더 안에 `.fromm-viewer-folder` 파일을 하나 만듭니다. 이 파일에는 무작위 번호만 들어 있습니다. 도우미는 고른 폴더의 이 파일 번호가 맞을 때만 그 폴더를 기억합니다. 이 파일을 지우거나 폴더를 옮기면 다시 연결해야 합니다. Windows 도우미(1.0.1부터)는 번호가 맞은 이 파일에 '숨김' 속성을 붙여, 탐색기에서 '숨긴 항목'을 켜야만 보이게 합니다(Mac Finder는 이름이 점으로 시작하는 파일을 원래 숨깁니다). 이미 설치한 도우미는 설치 파일을 한 번 더 받아 실행하면 바뀝니다.
- **도우미가 하는 일**: 기억한 폴더 **안의** 파일이나 폴더를 Finder·탐색기로 보여주는 것뿐입니다. `..` 같은 경로로 밖에 나가는 요청은 거절합니다.
- **도우미가 받는 정보**: 폴더 번호와 저장한 파일 이름뿐입니다. 로그인 정보, 대화 내용, 토큰은 보내지 않습니다.
- **확장프로그램이 거르는 것**: 공식 Viewer 페이지의 최상위 창에서 온 요청만 전달합니다. 정해진 세 가지 요청(연결 확인 `hello`, 폴더 연결 `link`, 파일 보여주기 `reveal`)과 정해진 항목만 통과시킵니다.
- **도우미가 없거나 응답하지 않을 때**: 지금처럼 파일 창이 열리고 "도우미가 응답하지 않아 파일 창으로 열었어요" 안내가 나옵니다. 설정의 줄은 **다시 설치**로 바뀝니다.
- **끄기**: 설정에서 **끄기**를 누르면 Viewer가 도우미를 더 이상 부르지 않습니다.

## 설치되는 위치와 지우는 방법

| | 도우미 파일 | 브라우저 등록 |
| --- | --- | --- |
| Mac | `~/Library/Application Support/FrommViewer/FolderHelper/` | `~/Library/Application Support/<브라우저>/NativeMessagingHosts/com.fromm.viewer.folder.json` (Chrome·Edge·Brave·Chromium 중 설치된 곳) |
| Windows | `%LOCALAPPDATA%\FrommViewer\FolderHelper\` | `HKCU\Software\<브라우저>\NativeMessagingHosts\com.fromm.viewer.folder` (Chrome·Edge·Brave·Chromium) |

지우려면 위의 도우미 폴더와 브라우저 등록 항목을 삭제합니다. 연결한 폴더 목록은 도우미 폴더의 `folders.json`에 있습니다.

## 개발자용

- 원본은 다음 두 파일입니다. 설치 파일(`downloads/`)은 `node helpers/folder/build.cjs`로 다시 만듭니다.
  - `helpers/folder/folder-helper.js`: Mac용, `osascript`의 JavaScript로 실행
  - `helpers/folder/folder-helper.ps1`: Windows용, Windows PowerShell 5.1로 실행
- 자동 검사
  - `test/folder-helper.test.cjs`: 설치 파일 최신 여부, 설치 결과, 도우미 요청·응답 규칙. GitHub의 Mac·Windows·Linux 컴퓨터에서 `.github/workflows/folder-helper.yml`로 실행합니다.
  - `test/folder-extension.test.cjs`: 확장의 전달 규칙
  - `test/folder-open.browser.cjs`: 설정 줄, 안내 창, 연결, 폴더 열기, 대체 동작
- 검사에서는 가짜 폴더만 쓰고, 실제 Finder·탐색기 창과 폴더 선택 창은 열지 않습니다.
- 한계: 실제 사용자 컴퓨터에서 Chrome이 도우미를 실행하는 과정은 자동 검사에 포함되지 않습니다.
  - 폴더 선택 창이 앞에 뜨는지
  - Mac의 보안 확인 창(Gatekeeper)
  - Windows의 보안 경고(SmartScreen)
