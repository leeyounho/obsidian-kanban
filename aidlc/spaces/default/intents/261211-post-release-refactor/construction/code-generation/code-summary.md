# 리팩터링 구현 결과

| 영역 | 변경 파일 | 보존한 동작 |
|---|---|---|
| 공급자별 설정 | src/editorAiProfile.ts, src/editorAiConnection.ts, src/settings/EditorAiSettings.ts | 기존 API·Ollama 설정 키를 사용한다. 인증에 사용자 지정 환경변수명을 우선 적용하고 대화 식별에는 원래 저장값을 사용한다. |
| 프롬프트 | src/components/Editor/aiRequest.ts, src/components/Editor/aiPrompt.ts | 노트·선택 영역 첨부용 전송 문자열과 이력용 질문을 구분한다. 취소와 편집 위치는 기존 편집기에서 관리한다. |
| 카드 알림 | src/cardAlarm.ts, src/main.ts | 검사 구간, 자정 보정, 카드별 최신 알림 선택을 분리했다. 알림 표시와 포커스 처리는 플러그인이 담당한다. |

## 검증 결과

변경 전후 타입 검사와 프로덕션 빌드가 통과했다. 구현 후 tests/post-release-refactor.test.mjs의 단위 테스트 9개가 모두 통과했다. 재개 후 동일한 테스트와 빌드 및 타입 검사를 다시 수행해 같은 결과를 확인했다. 빌드와 테스트의 자식 프로세스 생성은 샌드박스에서 제한되어 승인된 환경에서 재실행했다.

Node의 TypeScript 모듈 자동 판별 경고가 테스트 결과에 영향을 주지 않았다. 계획한 구현 범위와 테스트 수를 유지했다. Obsidian 테스트 볼트는 확인했으나 데스크톱 창 제어 연결 실패로 실제 노트·카드 재개방, 입력기 조합, 스트리밍 취소, 작업 표시줄 점멸은 미검증이다.
