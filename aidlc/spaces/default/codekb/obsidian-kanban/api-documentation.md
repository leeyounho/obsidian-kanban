# 인터페이스

| 호출 지점 | 계약 |
|---|---|
| KanbanView.setViewData / getViewData | Obsidian이 노트 내용을 문자열로 주고받는다. |
| ListFormat.mdToBoard / boardToMd | Markdown과 보드 구조를 변환한다. 기존 보드가 있으면 생성 필드를 제외한 차이를 적용한 뒤 파생 값을 갱신한다. |
| listApiModels(settings, signal) | 설정한 채팅 URL의 접미사를 OpenAI 호환 /models 또는 Ollama /api/tags로 바꿔 GET 요청한다. 모델 ID와 지원 추론 수준을 반환한다. |
| streamAi(settings, prompt, onText, onDone, options) | 설정된 URL로 POST한다. 선택적 시스템 메시지·대화 이력·현재 요청을 이 순서로 보낸다. 반환된 함수가 요청을 취소한다. |
| getAiSystemPrompt(vault, settings) | 기본 또는 사용자가 저장한 시스템 문구 뒤에 Rules와 Skills 순서로 vault의 Markdown을 결합한다. 존재하지 않는 경로는 오류다. |

OpenAI 호환 응답은 SSE data 이벤트이고 Ollama는 줄 단위 JSON이다. 사용자 지정 헤더는 프로필별로 유지되며 빈 값은 그 헤더를 생략한다. Authorization을 명시하면 자동 Bearer 헤더를 대체한다. Ollama에서는 키 환경변수 생략을 허용한다.
