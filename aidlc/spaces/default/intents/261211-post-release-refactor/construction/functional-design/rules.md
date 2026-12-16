# 보존할 동작

```yaml
rules:
  - id: BR1.1
    statement: 설정 화면·연결 시험·프롬프트는 같은 공급자 키를 사용한다.
    category: policy
    applies_to: Profile
    trigger: 설정 읽기 또는 저장
    logic: Ollama 선택 시 Ollama 키를 사용하고 나머지는 API 키를 사용한다. 연결 시 기존 URL 기본값을 적용한다. 별도 인증 헤더가 없으면 API는 기본 환경변수명을 사용하고 Ollama는 설정한 경우에만 사용한다.
    violation: 유효하지 않은 주소·헤더 또는 필요한 환경변수 누락은 기존 오류 경로로 전달한다.
    source: FR1
  - id: BR2.1
    statement: 사용자가 입력한 질문과 전송용 첨부를 구분한다.
    category: validation
    applies_to: Conversation
    trigger: 프롬프트 제출
    logic: 맨 앞의 @note는 현재 편집기의 문서 전체를, @selection은 선택 영역을 사용한다. 명시적 지시가 없으면 열 때 선택한 텍스트만 자동 첨부한다. 성공 시 첨부를 제외한 질문과 생성된 답변을 이력에 추가한다.
    violation: 빈 질문은 전송하지 않는다. 명시적 선택 첨부가 비어 있으면 안내하고 입력창을 유지한다.
    source: FR2
  - id: BR2.2
    statement: 후속 질문에는 같은 편집기·파일·연결의 대화만 사용한다.
    category: constraint
    applies_to: Conversation
    trigger: 후속 질문 열기 및 제출
    logic: 공급자·원본 URL·원본 환경변수명·원본 헤더 규칙으로 연결을 비교한다. 모델만 바뀌면 대화는 유지한다.
    violation: 비교에 실패하면 후속 질문을 보내지 않고 새 질문을 안내한다.
    source: FR2
  - id: BR3.1
    statement: 현재 표시할 알림은 카드마다 최대 한 시점을 선택한다.
    category: calculation
    applies_to: AlarmOccurrence
    trigger: Windows 알림 검사
    logic: 완료 상태 또는 유효한 시간이 없는 카드는 제외한다. 예정 시각에서 사전 알림 분을 뺀 시각이 이전 검사 초과 현재 검사 이하이거나 이미 표시 중인 키인 후보 중 현재 검사 이하인 가장 최근 것을 고른다. 날짜 없는 카드는 현재 검사 시각에 사전 간격을 더한 현지 날짜의 카드 시각을 사용하고, 그 상한을 넘으면 현지 달력상 전날을 사용한다.
    violation: 대상에서 빠진 알림은 표시 목록에서 제거한다.
    source: FR3
```

| 규칙 | 검증 예 |
|---|---|
| BR1.1 | 기존 두 프로필을 번갈아 선택해 저장·연결 시험·요청이 각각 같은 프로필을 읽는지 확인한다. |
| BR2.1, BR2.2 | 노트 첨부 후 이력에는 질문만 남고 헤더 변경과 모델 변경은 서로 다른 대화 재사용 결과를 낸다. |
| BR3.1 | 같은 카드의 두 알림이 서로 다른 검사 구간에 속하면 각각 한 번, 같은 구간이면 최근 시점만 새 알림으로 판정한다. |
