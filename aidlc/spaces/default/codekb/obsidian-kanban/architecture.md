## Architecture Analysis

### System Overview

하나의 Obsidian 플러그인이 보드의 Markdown 저장, Preact 화면, 데스크톱 편집기 확장을 연결한다.

### Architectural Style

파일별 StateManager를 여러 KanbanView가 공유한다. 일반 노트와 카드 편집기는 같은 CodeMirror AI 확장을 사용한다. Windows 알림은 플러그인이 열린 관리자 집합을 주기적으로 읽는다.

### Component Relationships

```mermaid
flowchart LR
  Plugin --> View
  View --> StateManager
  StateManager --> ListFormat
  Plugin --> AiPrompt
  AiPrompt --> Connection
  Settings --> Connection
```

플러그인은 뷰와 편집기 확장을 등록한다. 뷰는 보드 관리자를 통해 파서를 사용하며 AI 단축키와 설정 화면은 같은 연결 모듈을 호출한다.

### Data Flow

Markdown은 AST, 보드 구조, 날짜와 파일 참조가 결합된 상태 순서로 변환된다. 변경 시 관리자는 직렬화한 내용을 뷰에 전달하여 저장하고 같은 파일을 보는 뷰를 갱신한다.

### Key Design Decisions

AI 대화는 편집기 인스턴스에 보관한다. 연결 정보와 파일이 일치해야 후속 질문을 보낼 수 있다. 모델과 추론 수준은 연결 일치 판정에 포함되지 않는다.

### Improvement Opportunities

편집기의 요청 조립과 Windows 알림 시각 계산은 UI 없이 입력과 결과를 비교할 수 있다. 구체적인 분리 지점은 code-quality-assessment.md에 있다.

## Interaction Diagrams

```mermaid
sequenceDiagram
  participant E as Editor
  participant P as AiPrompt
  participant V as Vault
  participant A as API
  E->>P: Submit
  P->>V: Read configured instructions
  P->>A: Send messages
  A-->>P: Stream text
  P->>E: Insert at mapped position
```

사용자가 제출하면 설정된 지시 파일을 읽고 모델에 메시지를 보낸다. 도착한 조각을 편집 중 이동한 삽입 위치에 반영한다. 취소하면 이미 삽입한 텍스트가 남는다.
