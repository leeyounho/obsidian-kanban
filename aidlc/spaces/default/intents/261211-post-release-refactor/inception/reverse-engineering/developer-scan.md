## Developer Code Scan Results

### Scan Coverage

- **Analyzed deeply**
  - manifest.json
  - package.json
  - src/editorAiConnection.ts
  - src/components/Editor/aiPrompt.ts
  - src/settings/EditorAiSettings.ts
  - src/settingHelpers.ts
- **Skimmed only**: 태그 차이 전체의 파일 목록, main.ts의 Windows 타이머, Settings.ts의 사용자 설정, MarkdownEditor·Item·파서·번역 변경, 뷰와 상태 관리자의 저장 경로, 빌드 설정과 릴리스 작업. docs/, dnd/는 구조 수준으로 확인했다.
- **Left out**: node_modules/, test-vault/, .idea/, 빌드 번들 및 배포 ZIP.

### Packages Found

obsidian-custom-kanban 2.0.56은 TypeScript 단일 플러그인이다. 2.0.52 태그 db3e1d4와 HEAD 46d16b1 간 src/ 변경은 15개 파일이다.

### Build System

esbuild.config.mjs가 main.ts와 styles.less를 빌드한다. Obsidian과 CodeMirror는 런타임 외부 의존성이다.

### APIs Discovered

ListFormat이 보드를 Markdown으로 읽고 쓴다. 데스크톱 AI는 모델 목록을 조회하는 GET과 채팅을 스트리밍하는 POST를 사용한다. 노트와 카드가 같은 편집기 확장을 공유한다.

### Frameworks & Libraries

Preact ^10.8.2, TypeScript ^5.3.3, CodeMirror 6 계열과 Obsidian API를 사용한다. 파서에서는 mdast와 micromark 계열을 사용한다.

### Test Coverage

프로젝트 지침과 package.json 기준으로 자동 테스트 스크립트와 커버리지 목표가 없다. 런타임 검증은 이번 스캔 범위 밖이다.

### Code Quality Indicators

.eslintrc.js와 prettier.config.cjs가 있으며 태그 릴리스 빌드는 .github/workflows/release.yml에 정의돼 있다. README.md가 AI 사용법과 설치를 다룬다.

### Technical Debt Signals

공급자 선택 키가 전송·대화·설정 화면에 분산돼 있다. 프롬프트 submit 핸들러에 편집 상태와 요청 조립이 결합돼 있다. Windows 타이머에 지역 날짜 계산과 알림창 갱신이 함께 있다.

## Handoff Summary

- **Intent-relevant finding**: AI 편집기·연결·설정의 신규 3개 파일이 추가 933줄을 차지한다. src/components/Editor/aiPrompt.ts:208, src/editorAiConnection.ts:60, src/settings/EditorAiSettings.ts:91이 후보의 출발점이다. Windows 알림은 src/main.ts:88에서 독립적으로 다룰 수 있다.
- **Risks / follow-up**: 프로필별 설정·취소 후 텍스트·자정 경계·보드 재개방을 보존한다. archiveHeadings 및 기존 진행 표식을 유지한다. 변경 비교는 커밋 간 최종 트리 기준이며 로컬 AD 상태인 src/editorAiCli.ts는 별도다.
