## 설치 및 이전

플러그인 이름은 **custom kanban**, ID는 `obsidian-custom-kanban`입니다. Windows에서는 `Kanban-local-windows.zip`을 풀고 `Install-Kanban.cmd`를 실행하세요. 수동 설치 시에는 `main.js`, `manifest.json`, `styles.css`를 보관함의 `.obsidian/plugins/obsidian-custom-kanban/`에 넣으세요.

기존 Kanban에서 전환하려면 커뮤니티 플러그인 설정에서 기존 플러그인을 끈 뒤 **custom kanban**을 켜세요. 보드 Markdown 파일은 그대로 열 수 있습니다. 기존 전체 설정과 파일 탐색기 고정 목록을 가져오려면 Obsidian을 닫고, 새 플러그인 폴더에 아직 `data.json`이 없을 때 기존 `.obsidian/plugins/obsidian-kanban/data.json`을 복사하세요.

## 변경 사항

- 카드에서 진행 중 표시를 켜고, 우클릭으로 반원·초록색 체크·빨간색 X를 선택할 수 있습니다. 좌클릭 기본값은 초록색 체크입니다.
- 파일 탐색기에서 노트를 폴더 상단에 고정할 수 있습니다. 고정된 노트에는 작은 핀이 표시됩니다.
- 카드 배경색을 선택할 수 있으며, 배경색에 따라 글자 대비가 조정됩니다.
- 새 옵션은 **Custom settings**에서 관리합니다. 카드 메뉴의 날짜·시간 작업은 기본으로 숨깁니다.
- 목록 너비 기본값은 400px, 보관 한도는 1,000장입니다. 한도를 따로 지정하지 않은 기존 보드도 오래된 보관 카드부터 정리되므로, 전부 유지하려면 한도를 `-1`로 설정하세요.
- 날짜와 작업 데이터의 푸터 이동은 기본으로 꺼져 있습니다. 헤더의 Markdown 열기·검색·보드 보기 버튼은 기본으로 숨기며, 여러 버튼을 연속으로 꺼도 변경 사항이 저장됩니다.
