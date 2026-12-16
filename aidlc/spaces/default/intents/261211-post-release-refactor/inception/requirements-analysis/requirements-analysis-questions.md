# 리팩터링 요구사항

## Q1. [제품 담당자] 이번에 어떤 부분을 정리할까요?

2.0.52와 2.0.56 사이에서 확인한 후보입니다. 선택한 영역에서는 기존 사용자 동작과 저장 형식을 유지합니다.

A. 세 후보 모두 — AI 공급자 설정 읽기, AI 프롬프트 제출 처리, Windows 카드 알림 시각 계산
B. AI 관련 두 후보 — 공급자 설정 읽기와 프롬프트 제출 처리
C. Windows 카드 알림 시각 계산
X. Other (please specify)

[Answer]: A. 세 후보 모두

## Consolidated Summary Confirmation

- AI 공급자 설정 읽기를 통합하고 기존 프로필 값을 유지합니다.
- AI 프롬프트 요청 조립과 편집기 갱신을 분리하고 첨부·취소·대화 이력 동작을 유지합니다.
- Windows 카드 알림 시각 계산을 타이머에서 분리하고 자정 경계와 중복 억제 동작을 유지합니다.

이 내용으로 요구사항을 작성할까요?

- Looks correct
- Request changes

[Answer]: Looks correct
