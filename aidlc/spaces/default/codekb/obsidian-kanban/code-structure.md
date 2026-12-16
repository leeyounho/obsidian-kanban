# 코드 구성

| 위치 | 책임 |
|---|---|
| src/main.ts, KanbanView.tsx, StateManager.ts | 수명 주기와 명령, 호스트 파일 뷰, 파일별 상태 및 저장 |
| src/components/ | Kanban과 Lane·Item·Table 렌더링, Editor와 MarkdownRenderer, 화면 컨텍스트와 보드 타입 |
| src/dnd/, src/DragDropApp.tsx | 드래그 관리자와 보드 간 이동 UI |
| src/parsers/ | Markdown 해석, 보드 목록 형식, 제목·날짜·링크의 파생 값 |
| src/helpers/ | 보드 조작, 패치, Markdown 렌더와 유틸리티 |
| src/Settings.ts, src/settings/, src/settingHelpers.ts | 설정 모델, 플랫폼·보드별 UI, 기본값과 선택 값 |
| src/editorAiConnection.ts | 지시 파일 결합, 공급자별 HTTP 요청과 응답 |
| src/explorerPins.ts, src/lang/, src/styles.less | 파일 탐색기 고정, 번역, 스타일 |
| docs/, README.md | 사용자 가이드와 설치 설명 |

편집기 AI 변경의 진입점은 src/main.ts의 일반 편집기 등록과 src/components/Editor/MarkdownEditor.tsx의 카드 확장 등록이다. 폴더 경계와 별개로 두 경로를 함께 검증해야 한다.
