# 대화

## 쓰는 법

- **전체 대화** 아래 입력칸에 글을 쓰고 **전송** 또는 Enter. 줄바꿈은 Shift+Enter, 한글 조합 중 Enter는 보내지 않습니다.
- 입력칸 오른쪽 웃는 얼굴 버튼으로 이 방에서 쓸 수 있는 이모티콘을 고릅니다. 글과 함께 보낼 수 있습니다.
- 위로 올려 읽는 중이면 **최신 대화 ↓** 버튼에 새 메시지 수가 보입니다.
- 길이·금칙어·전송 가능 여부는 보내기 직전에 서버 규칙으로 다시 확인합니다.

## 기기 저장

- 대화 내용, 미디어 정보, 쓰던 글, 읽던 위치를 이 브라우저(IndexedDB)에 계정·아티스트별로 저장합니다. 사진·영상 원본 파일은 저장하지 않습니다.
- 다시 열면 저장된 대화를 먼저 보여 주고 새 대화만 받아옵니다. 다 받은 기록은 처음부터 다시 받지 않습니다.
- 입력칸 오른쪽 **대화 저장 설정**에서 자동 저장을 끄거나 이 계정의 기기 기록을 지울 수 있습니다. 로그아웃해도 기록은 지워지지 않습니다.
- 비공개 창, 사이트 데이터 삭제, 저장 공간 부족이면 기록이 남지 않을 수 있습니다. 오프라인 사용은 안 됩니다.

## 전송이 불확실할 때

전송은 누를 때 한 번만 요청합니다. 네트워크가 끊겨 결과를 모르면 쓰던 글을 남겨 두고 다시 보내지 않습니다. 서버 목록에서 같은 메시지가 확인되거나 **전송 확인**을 누르면 보류가 풀립니다.

## 개발 메모

| 용도 | 주소 (기존 Fromm 로그인 사용) |
| --- | --- |
| 전송 규칙 | GET `/v2/chat/fanChatRooms/{fanRoomId}` → `data.chatRoom.sendChatRules` |
| 이모티콘 | GET `/v2/chat/emoticons/{hostRoomId}`, `/v2/chat/emoticons/{hostRoomId}/emoticon/{packId}` |
| 글 전송 | POST `/v2/chat/message/{hostRoomId}/replies` `{code, chatRoomId, content, emoticonItemId?}` |
| 대화 목록 | GET `/v2/chat/message/{hostRoomId}/messages` |
| 실시간 알림 | GET `/v2/auth/signin/firebase/secure/reader` → Firebase SDK 10.12.2(`vendor/firebase/`) |

- 실시간 알림은 "새 글 있음" 신호로만 쓰고, 실제 대화는 위 목록 API로 받습니다. 알림 연결이 안 되면 3초마다, 연결 중에는 60초마다 확인합니다.
- 같은 밀리초에 메시지가 몰려 서버 위치 표시가 앞으로 가지 않으면 "다 받았다"로 처리하지 않습니다.
- 테스트: `node --test test/conversation.test.cjs`, `node test/conversation.browser.cjs`, `node test/conversation-state.browser.cjs`, `node test/conversation-emoticons.browser.cjs` (합성 데이터).
- 실제 계정에서의 수신·전송은 자동 검사로 확인하지 않았습니다.
