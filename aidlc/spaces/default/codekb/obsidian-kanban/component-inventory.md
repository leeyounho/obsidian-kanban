# 구성 요소

## 편집기 AI

AiPrompt가 포커스, 단축키, 첨부, 대화, 삽입 위치, 취소를 맡는다. editorAiConnection이 환경 변수와 요청 헤더를 해석하고 HTTP 스트림을 처리한다. EditorAiSettings가 프로필 선택과 연결 시험을 제공한다.

## 카드 알림

KanbanPlugin.updateCardAlarm은 열린 보드와 완료 상태를 읽고 지역 시각의 알림 후보를 계산한다. getCardAlarmLeadTimes는 선택 가능한 시간을 정규화한다. Notice와 Electron 창에는 결과가 바뀌었을 때 반영한다.

## 보드 저장과 표시

KanbanView, StateManager와 ListFormat이 Markdown 저장 경계를 이룬다. Kanban, Lane, Item, Table은 상태를 표시하며 MarkdownEditor와 MarkdownRenderer는 편집과 미리보기를 맡는다. DragDropApp과 dnd가 항목 이동을 처리한다.

## 환경 설정과 통합

SettingsManager가 전역·보드 설정을 적용한다. DateColorSettings, TagColorSettings, MetadataSettings, TagSortSettings는 기존 설정 그룹이다. explorerPins는 파일 탐색기 정렬에 연동한다. lang과 styles.less는 표시 계층 여러 곳에서 사용한다.
