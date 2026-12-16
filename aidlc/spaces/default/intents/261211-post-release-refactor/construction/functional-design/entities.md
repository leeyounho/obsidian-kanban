# 데이터와 소유권

연결 프로필, 대화 및 알림 시점은 [승인된 요구사항](../../inception/requirements-analysis/requirements.md)의 FR1, FR2, FR3에 각각 대응한다.

```yaml
entities:
  - name: Profile
    description: 공급자별로 기존 설정에서 읽는 연결 정보
    attributes:
      provider: {type: enum, values: [api, ollama], required: true, unique: true}
      url: {type: text, required: false}
      keyEnvironmentName: {type: text, required: false}
      headerRules: {type: text, required: false}
    constraints: 원래 저장값과 연결 시 적용하는 기본값을 구별한다.
    relationships: 프로필 하나를 여러 편집기의 대화가 참조할 수 있다.
  - name: Conversation
    description: 편집기별 마지막 성공 대화
    attributes:
      file: {type: fileReference, required: true}
      connectionIdentity: {type: text, required: true}
      messages: {type: orderedMessages, required: true}
    constraints: 대화는 편집기 메모리에만 두고 파일이 바뀌면 해제한다.
    relationships: 각 대화는 한 파일과 한 연결 식별값에 속한다.
  - name: AlarmOccurrence
    description: 특정 카드의 한 예정 시각과 사전 알림 간격
    attributes:
      boardPath: {type: text, required: true}
      cardId: {type: text, required: true}
      scheduled: {type: instant, required: true}
      leadMinutes: {type: integer, required: true}
    constraints: 네 속성의 조합이 표시 중인 알림을 식별한다.
    relationships: 카드 하나에서 여러 알림 시점이 나온다.
```

프로필의 기존 저장 키는 그대로 사용한다. 대화와 표시 중인 알림은 실행 중인 편집기와 창이 각각 소유한다.
