## Summary

- Builds: AI 공급자 설정 키 통합, 프롬프트 조립 분리, Windows 카드 알림 시각 계산 분리
- Touches: src/editorAiConnection.ts, src/settings/EditorAiSettings.ts, src/components/Editor/aiPrompt.ts, src/main.ts 및 세 계산 모듈과 tests/post-release-refactor.test.mjs
- Tests: 고정 입력 단위 테스트 9개, 타입 검사, 프로덕션 빌드 및 Obsidian 동작 확인

## 구현 순서

- [x] Step 1. 작업 트리 상태를 확인하고 변경 전 타입 검사와 빌드 결과를 기록한다. Node 24 내장 테스트 실행기를 사용하고 타입 전용 import를 지운 뒤 직접 불러올 수 있는 계산 모듈로 구성한다. NFR2
- [x] Step 2. src/editorAiProfile.ts에서 API·Ollama별 기존 키와 기본값을 한 번만 정의한다. 설정 화면, 연결 요청 및 대화 식별이 같은 키를 사용하도록 연결한다. 사용자 지정 환경변수명을 기본값보다 우선한다. BR1.1, BR2.2
- [x] Step 3. 테스트 파일에 프로필 선택, 기존 사용자 지정값·기본값, 헤더·모델 변경 시 이력 식별 사례를 추가해 실행한다. FR1, NFR1
- [x] Step 4. src/components/Editor/aiRequest.ts로 입력과 첨부의 조립을 추출한다. 전체 문서 읽기는 명시적 노트 첨부 시에만 수행한다. 편집기에는 세션 검증, 전송, 편집 위치 갱신, 취소와 이력 확정을 둔다. BR2.1, BR2.2
- [x] Step 5. 노트 첨부, 명시적·자동 선택, 빈 입력·빈 선택에 대한 테스트를 추가해 실행한다. FR2
- [x] Step 6. src/cardAlarm.ts로 카드별 시각 계산과 시점 선택을 추출한다. 현지 날짜 보정과 표시 키 구성을 보존한다. 기존 타이머는 완료 카드 필터링·표시 목록·점멸·정리를 관리한다. BR3.1
- [x] Step 7. 검사 경계와 재검사, 여러 사전 시점, 자정 경계 테스트를 추가해 실행한다. FR3, NFR2
- [x] Step 8. 전체 대상 테스트, 타입 검사, 릴리스 빌드를 실행한다. 테스트 볼트에서 확인 가능한 항목과 환경상 미검증 항목을 실행 결과와 구분해 기록한다. NFR1, NFR2

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "org",
  "ordering": "implement each applicable testable layer, then write and run that layer's tests.",
  "scope": "refactor",
  "test_strategy": "minimal",
  "project_type": "brownfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:0d8b164a5bff2fb518cf2ac27a960cbd6832c6fafd6d7d614ae84333bd43b828",
  "contract_sha256": "sha256:0dee2cfbc94226c7ee8301c26c6f7af074674b22285ec8dbda397dbb28e59908"
}
```
