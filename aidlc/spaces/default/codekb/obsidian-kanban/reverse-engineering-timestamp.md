# Reverse Engineering Timestamp

## Run Record

- Date: 2026-12-11
- Commit: 46d16b180fcdaf4d591b787844f9778698bc24f1

## Scope of Analysis

```yaml
scope_version: 1
kind: partial
intent: post-release-refactor
fingerprint: aaa3ef771e4670399768b8a346f8d338dc129616
analyzed:
  paths:
    - manifest.json
    - package.json
    - src/editorAiConnection.ts
    - src/components/Editor/aiPrompt.ts
    - src/settings/EditorAiSettings.ts
    - src/settingHelpers.ts
  components:
    - 편집기 AI
shallow:
  paths:
    - src/main.ts
    - src/StateManager.ts
    - src/KanbanView.tsx
    - src/parsers/
    - src/Settings.ts
    - src/lang/
    - src/dnd/
    - docs/
```
