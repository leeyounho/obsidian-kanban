# 신규 기능 설정

이 저장소에 새 기능을 추가할 때는 해당 기능의 모든 설정 항목을 Kanban 설정 화면 맨 아래의 `Custom settings` 섹션에 배치한다.

- 설정 UI는 `src/Settings.ts`의 `SettingsManager.constructUI`에 있는 기존 `Custom settings` 섹션에 추가한다.
- 전체 설정과 보드별 설정 모두 이 규칙을 따른다. 각 항목은 해당 기능이 지원하는 범위와 플랫폼에서만 표시한다.
