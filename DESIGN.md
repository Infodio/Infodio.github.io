# Design

## Source of truth
- Status: Active
- Last refreshed: 2026-11-24
- Surfaces: 매뉴얼 첫 화면, 문서, 메뉴, 검색.
- Evidence: 사용자 제공 기린 로고, docs/index.md, docs/.vitepress/config.mjs.

## Brand
- 친근한 기린 로고와 노랑·주황. 차분하고 명료한 운영 도구.
- 토스 스타일의 여백과 정보 위계를 참고하되 브랜드 로고와 색상을 유지한다.
- 과한 그라데이션, 장식, 애니메이션은 피한다.

## Product goals
- 운영자가 필요한 안내를 빠르게 찾는다.
- 문서 본문과 검색, 장별 주소를 유지한다. 앱 기능 추가는 범위 밖이다.
- 성공 기준: 11개 장 접근, 이미지 표시, 모바일 탐색, 빌드 성공.

## Personas and jobs
- 행사 운영자: 프로젝트 생성, 콘텐츠 등록, 운영 문제 해결.
- 데스크톱에서 설정하며 모바일에서도 설명을 확인한다.

## Information architecture
- 첫 화면: 슈퍼관리자·프로젝트 관리자·파트너 역할 선택 → 역할별 홈 → 역할별 문서.
- 역할 선택은 매뉴얼 탐색 기준이며 로그인이나 접근 권한 검증 기능은 없다.
- 문서: 왼쪽 장 목록, 본문, 오른쪽 페이지 목차.

## Design principles
- 제목을 명확히, 본문을 편하게, 행동은 적게.
- VitePress 기본 탐색과 접근성을 재사용한다.

## Visual language
- 노랑 #ffda24, 주황 #fa841b, 링크 #a9470a, 본문 #242b36.
- Pretendard Variable(본문·제목·강조), 큰 제목, 1.8 본문 행간.
- 8px 간격 기반, 카드 반경 20px, 그림자 최소화.
- 로고는 원본 이미지 사용. Pretendard Variable은 jsDelivr 웹폰트로 로드하며 font-display: swap을 사용한다.
- 다크모드는 어두운 중성 배경과 밝은 주황 링크.

## Components
- 기본 Hero, Features, 메뉴, 검색, 문서 레이아웃 재사용.
- theme/style.css가 색상과 간격을 소유한다.
- 버튼 hover/focus, 카드 경계, 선택 메뉴를 구분한다.

## Accessibility
- WCAG AA를 목표로 진한 텍스트 색상과 키보드 포커스를 유지한다.
- 로고 대체 텍스트 제공. 모션을 추가하지 않는다.

## Responsive behavior
- 모바일은 카드 한 열, 작은 제목, 기본 접이식 탐색을 사용한다.
- 터치 환경에서도 hover 없이 링크와 버튼을 식별한다.

## Interaction states
- 검색의 빈 결과, 로딩, 오류 처리는 기본 테마를 사용한다.
- 정적 문서에 별도 저장·성공·비활성 상태는 없다.
- 폰트 로딩이 지연되거나 실패하면 시스템 기본 글꼴로 본문을 표시한다.

## Content voice
- 짧고 직접적인 한국어. 원문 용어와 본문을 보존한다.

## Implementation constraints
- VitePress 기본 테마 확장과 CSS만 사용. 새 의존성 없음.
- 검증: 정적 빌드, 원문·이미지 보존, 가능하면 브라우저 화면 확인.

## Open questions
- 배포 주소 미정. 현재 base는 /.
