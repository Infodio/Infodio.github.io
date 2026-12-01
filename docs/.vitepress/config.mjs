import { defineConfig } from "vitepress"
import { readFileSync } from 'node:fs'
const roleSidebars = JSON.parse(readFileSync(new URL('./role-sidebars.json', import.meta.url), 'utf8'))
const generatedSidebars = JSON.parse(readFileSync(new URL('./generated-sidebars.json', import.meta.url), 'utf8'))
export default defineConfig({
  vite: {
    server: {
      allowedHosts: ["modes-chargers-prostate-mumbai.trycloudflare.com"]
    }
  },
  "lang": "ko-KR",
  "title": "인포디오 CMS 매뉴얼",
  "description": "인포디오 CMS 사용자 매뉴얼",
  "base": "/",
  "lastUpdated": false,
  "themeConfig": {
    "nav": [
      {
        "text": "역할 선택",
        "link": "/"
      },
      {
        "text": "매뉴얼",
        "items": [{ "text": "슈퍼관리자", "link": "/super-admin/" }, { "text": "프로젝트 관리자", "link": "/project-admin/" }, { "text": "파트너", "link": "/partner/" }]
      }
    ],
    "sidebar": { ...roleSidebars, "/": [
      {
        "text": "사용자 매뉴얼",
        "items": [
          {
            "text": "1. 서비스 개요",
            "link": "/overview"
          },
          {
            "text": "2. CMS 시작하기",
            "link": "/getting-started"
          },
          {
            "text": "3. 프로젝트 초기 설정 및 관리",
            "link": "/project-settings"
          },
          {
            "text": "4. 홈 화면 구성 및 관리",
            "link": "/home"
          },
          {
            "text": "5. 행사 콘텐츠 등록 및 관리",
            "link": "/contents"
          },
          {
            "text": "6. 투어맵 구성 및 관리",
            "link": "/tour-map"
          },
          {
            "text": "7. 스탬프 투어 운영",
            "link": "/stamp-tour"
          },
          {
            "text": "8. 부가 서비스 설정 및 관리",
            "link": "/services"
          },
          {
            "text": "9. 안내 페이지 공개 및 운영",
            "link": "/publishing"
          },
          {
            "text": "10. 대시보드 및 이용 통계",
            "link": "/dashboard"
          },
          {
            "text": "11. 자주 묻는 질문(FAQ) 및 문제 해결",
            "link": "/faq"
          }
        ]
      }
    ] , ...generatedSidebars },
    "outline": {
      "level": [
        2,
        3
      ],
      "label": "이 페이지 목차"
    },
    "search": {
      "provider": "local",
      "options": {
        "locales": {
          "root": {
            "translations": {
              "button": {
                "buttonText": "검색",
                "buttonAriaLabel": "문서 검색"
              },
              "modal": {
                "noResultsText": "검색 결과가 없습니다",
                "resetButtonTitle": "검색 초기화",
                "footer": {
                  "selectText": "선택",
                  "navigateText": "이동",
                  "closeText": "닫기"
                }
              }
            }
          }
        }
      }
    },
    "docFooter": {
      "prev": "이전 페이지",
      "next": "다음 페이지"
    },
    "returnToTopLabel": "맨 위로",
    "sidebarMenuLabel": "메뉴",
    "darkModeSwitchLabel": "테마 변경",
    "logo": {
      "src": "/brand-logo.png",
      "alt": "인포디오"
    },
    "siteTitle": "인포디오 가이드"
  },
  "head": [
    [
      "link",
      {
        "rel": "icon",
        "type": "image/png",
        "href": "/brand-logo.png"
      }
    ]
  ]
})
