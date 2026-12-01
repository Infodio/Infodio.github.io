# 인포디오 CMS 사용자 매뉴얼

VitePress 기반 인포디오 매뉴얼입니다. Node.js 22 이상을 사용합니다.

```sh
npm ci
npm run docs:dev
npm test
npm run docs:validate
npm run docs:build
npm run docs:preview
```

빌드 결과는 `docs/.vitepress/dist`입니다. 기존 `base: /`, 문서 URL, 역할 선택 홈, 역할별 홈, 테마 CSS, Vue 레이아웃, 로고와 원본 ZIP을 유지합니다.

## Notion 동기화

AI 없이 Node.js 스크립트가 동일한 규칙으로 변환합니다. Notion 공식 Markdown API의 `Notion-Version: 2026-12-01`, `markdown_version=v2`를 사용하며, heading 블록 ID 매핑을 위한 페이지 메타데이터와 하위 컨테이너를 포함한 블록 목록도 조회합니다.

공개 승인된 원본은 다음 세 페이지의 **본문 전체만**입니다.

| 역할 | Notion 페이지 ID |
| --- | --- |
| 슈퍼관리자 | `4298a89588a1811982e5e9682b30e677` |
| 프로젝트 관리자 | `4298a89588a181dba70bd10cbdc301ee` |
| 파트너 | `4298a89588a181ac92f2e170837f00a2` |

`notion.config.json`에 페이지 승인, 원본 제목, 장 제목과 기존 파일 경로, 메뉴 순서가 있습니다. 새 장이나 장 제목 변경은 이 설정에 직접 반영합니다. URL은 제목으로 자동 생성하지 않습니다. 다른 페이지를 승인하려면 코드의 허용 목록도 검토해야 합니다.

Integration에 위 페이지의 읽기 권한을 부여하고 로컬 환경에 `NOTION_API_TOKEN`을 설정하세요. 토큰을 파일, 명령 이력, 문서에 넣거나 채팅으로 공유하지 마세요. PowerShell에서는 다음처럼 숨김 입력으로 현재 프로세스에 설정할 수 있습니다.

```powershell
$notionSecret = Read-Host 'Notion token' -AsSecureString
$env:NOTION_API_TOKEN = [System.Net.NetworkCredential]::new('', $notionSecret).Password
npm run notion:discover
npm run notion:sync -- --dry-run
npm run notion:sync
Remove-Item Env:NOTION_API_TOKEN
```

- `notion:discover`: 세 본문의 제목과 하위 페이지 참조를 보고합니다. 하위 페이지 본문은 가져오지 않습니다. 보고서에는 내부 제목과 URL이 있을 수 있으므로 공개하지 마세요.
- `--dry-run`: 실제 API 조회·이미지 다운로드·임시 문서 검증·빌드까지 수행하고 변경·삭제 목록만 출력합니다. 생성 결과는 기존 파일에 반영하지 않습니다.
- `notion:sync`: 같은 검증을 통과한 결과만 반영하고 `notion.manifest.json`을 갱신합니다. 변경 보고와 diff를 확인한 뒤 소스와 manifest를 함께 커밋하세요.

별도 하위 페이지에는 공개 승인을 상속하지 않습니다. 본문에 하위 페이지·비공개 페이지 참조가 있으면 공개 원본에서 참조를 정리해야 동기화가 성공합니다. 승인된 세 페이지의 링크는 역할별 홈으로, 확인 가능한 heading 블록 링크는 장별 앵커로 바꿉니다. 해석할 수 없는 블록 링크는 실패합니다.

## 변환 및 보호 규칙

기존 Markdown/GFM 표·목록·코드 블록을 유지하고 Notion 콜아웃은 인용문으로, 토글은 details/summary로 변환합니다. 열은 읽기 순서로 펼치고 색상은 제거합니다. 지원하지 않는 XML 블록, 실행 가능한 템플릿 문법, 불완전 응답은 조용히 버리지 않고 실패합니다. styled table, equation, 중첩 토글 등 추가 형식이 필요한 경우 fixture와 변환 규칙을 함께 보완하세요.

이미지는 HTTPS로 받아 PNG/JPEG/GIF/WebP 시그니처와 20 MiB 제한을 확인한 뒤 `docs/public/images/notion/<내용 해시>.<확장자>`에 저장합니다. API 인증 헤더는 이미지 요청에 전달하지 않습니다. 허용된 Notion 첨부·Unsplash 호스트 외 이미지, 리다이렉트, SVG는 검토 전 차단합니다.

`notion.manifest.json`은 최초 27개 장 파일과 자동 메뉴 파일의 현재 해시를 기준으로 시작합니다. 자동 생성 대상으로 승인된 장 본문은 첫 동기화에서 교체됩니다. 그 외 기존 파일과 기존 이미지는 삭제하지 않습니다. 관리 파일의 수동 수정·누락·미관리 파일과의 충돌이 있으면 중단하며 강제 덮어쓰기 옵션은 없습니다.

장 삭제는 모든 원본 조회가 완료된 경우에만 감지합니다. manifest 소유 파일과 사용하지 않는 생성 이미지만 제거합니다. 인증 오류, 접근 불가, 보관된 원본, 잘린 응답은 삭제로 처리하지 않습니다. 삭제된 장을 수동 홈이나 메뉴가 참조하면 검증이 실패하므로 해당 수동 링크를 먼저 정리해야 합니다.

검증은 문서·이미지 경로, 동일/다른 문서의 앵커, 홈 frontmatter 링크, 메뉴를 검사합니다. 최종 VitePress 빌드로 Vue/Markdown 컴파일 오류를 확인합니다. 외부 사이트의 가용성은 검사하지 않습니다. 반영 중 파일 작업 오류에는 원본을 복구하지만 프로세스 강제 종료까지 원자적으로 보장하지 않으므로 변경 전 커밋을 권장합니다.

## 한 저장소로 통합 및 배포

최종 소스 저장소는 `https://github.com/Infodio/Infodio.github.io`, 브랜치는 `main`입니다. 운영 URL은 기존 `https://infodio.github.io/`와 경로를 유지합니다. 현재 작업에서는 원격 push, 운영 배포, 기존 저장소 파일 변경을 수행하지 않습니다.

이전 시 기존 저장소 이력을 보존하는 브랜치에서 이 프로젝트의 `docs`, `scripts`, `tests`, `.github`, package 파일, Notion 설정·manifest, README, DESIGN.md, `.gitignore`를 복사합니다. `node_modules`, `.notion-stage-*`, cache, dist, 토큰은 복사하지 않습니다. 원본 ZIP은 비공개 정보 여부를 확인한 후 별도 보관하세요. 기존 루트 빌드 결과는 소스와 충돌 여부를 검토한 뒤 후속 커밋에서 정리하며 `.git`과 사용자 설정을 일괄 삭제하지 마세요. 기존 CNAME이 있다면 `docs/public/CNAME`으로 보존합니다.

저장소 설정에서 다음을 준비합니다.

1. Secrets and variables → Actions: `NOTION_API_TOKEN` 등록.
2. Pages → Build and deployment → Source: GitHub Actions 선택.
3. Actions → Notion 동기화 및 배포 → Run workflow 실행.

`deploy` 기본값은 `false`입니다. 동기화·테스트·검증·빌드가 성공한 Pages 아티팩트만 생성합니다. `deploy=true`인 경우에만 build 성공 후 deploy job이 실행됩니다. 같은 저장소 배포이므로 별도 PAT·SSH 배포 키 없이 GitHub 제공 `GITHUB_TOKEN`과 OIDC를 사용합니다. 배포 job만 `pages: write`, `id-token: write` 권한을 갖습니다.

Actions 동기화 결과는 자동으로 소스 브랜치에 커밋하지 않습니다. 실행별 `synced-manual-source` 아티팩트에 생성 문서와 이미지·매핑·manifest를 90일간 보관하므로 변경 이력을 확인하거나 소스에 반영할 수 있습니다. 다음 실행은 커밋된 소스·매핑·manifest를 기준으로 다시 동기화합니다. 영구 변경 내역은 로컬 동기화 결과와 manifest를 함께 커밋해 관리합니다. 실패 시 이전 배포가 유지되며 이전 소스 커밋으로 복구할 수 있습니다.

## 변경 내역 및 검증 범위

- 명시적 공개 승인·장/경로 매핑과 해시 manifest 추가.
- 결정적 Notion 변환, 로컬 이미지, 자동 사이드바, 충돌·삭제 감지 추가.
- 링크·앵커·이미지 검증, Node 테스트, 수동 Actions 배포 추가.
- 테마·홈·기존 문서 URL은 유지. 새 의존성은 추가하지 않았습니다.

실제 Notion API 동기화는 로컬 토큰과 Integration 접근 권한이 있어야 검증할 수 있습니다. 샘플 응답 테스트와 기존 사이트 빌드 성공을 실제 원본 연동 성공으로 간주하지 않습니다.

