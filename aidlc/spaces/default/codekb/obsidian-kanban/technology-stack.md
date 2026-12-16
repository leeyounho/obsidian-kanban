# 기술 구성

| 요소 | 선언 버전 | 용도 |
|---|---|---|
| Custom Kanban | 2.0.56 | manifest.json의 플러그인 ID는 obsidian-custom-kanban이며 최소 앱 버전은 1.0.0 |
| TypeScript / Preact | ^5.3.3 / ^10.8.2 | 플러그인 논리와 TSX UI. React 계열 import에는 Preact 호환 패키지를 사용 |
| CodeMirror state, view, commands | 각각 ^6.0.0 | 텍스트 편집, 단축키, 툴팁과 스트리밍 삽입 |
| Obsidian API | 개발 의존성 ^1.5.7-1 | 뷰, 파일, 설정, 이벤트 및 알림 |
| esbuild / esbuild-plugin-less | ^0.19.11 / ^1.3.1 | CommonJS 번들과 CSS 빌드 |
| ESLint / Prettier | ^8.56.0 / ^3.1.1 | 정적 검사와 포맷 |

버전 범위는 package.json의 선언 기준이다. 릴리스 작업은 Node 18.x에서 npm install과 npm run build를 실행한다.
