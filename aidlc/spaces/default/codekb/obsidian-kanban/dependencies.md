# 의존 관계

- esbuild는 Obsidian·Electron·CodeMirror·Node 내장 모듈을 외부 의존성으로 선언한다. 앱이 제공하는 편집기 상태 타입과 런타임을 플러그인이 함께 사용한다.
- Markdown 해석과 쓰기는 mdast 및 micromark 계열에 의존한다. ListFormat은 패치 유틸리티와 Dataview API를 참조해 재해석 시 파생 필드를 유지한다.
- 편집기와 설정 화면이 editorAiConnection을 공유한다. 이 모듈은 데스크톱에서 HTTP(S), readline, process를 사용한다. 연결 시험은 편집기 메시지 처리와 같은 모델 목록·스트리밍 함수를 호출한다.
- Node의 http.validateHeaderValue를 호출하여 해석된 헤더를 검증한다. 환경변수의 이름과 헤더 규칙은 설정에 저장되며 실제 환경변수 값은 요청을 구성할 때 조회한다.
- 드래그, 테이블, 색상, 반복 일정에는 각각 box-intersect, TanStack Table, colord, rrule 등 별도 라이브러리가 있다. 태그 이후 package.json 차이는 버전 필드 한 줄이다.
