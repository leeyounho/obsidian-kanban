# 빌드 및 검증

프로젝트 루트에서 기존 의존성과 Node 24를 사용한다. 새 작업 환경에서는 먼저 npm install로 의존성을 설치한다. 테스트와 번들 생성에는 외부 AI 서비스나 인증정보가 필요하지 않다.

1. `npm run typecheck`로 타입을 검사한다.
2. `npm run build`로 main.js와 styles.css를 생성한다.
3. `node --test tests/post-release-refactor.test.mjs`로 세 영역의 테스트를 실행한다.
4. Windows 테스트 볼트에 번들과 manifest.json을 복사하고 플러그인을 다시 로드한다. 기존 보드의 설정, 노트·카드의 단축키·입력기·취소, 알림과 점멸을 확인한다.

자식 프로세스 시작 시 EPERM이 발생하면 자식 프로세스 실행이 가능한 환경에서 같은 명령을 실행한다. 검사 범위는 [구현 계획](../code-generation/code-generation-plan.md), [단위 테스트 지침](../code-generation/unit-test-instructions.md), [구현 결과](../code-generation/code-summary.md)를 따른다.
