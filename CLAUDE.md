# mjmap — 작업 규칙 및 가이드

## 작업 규칙
1. 파일 수정 후 결과 출력하기 전에 검증하고 알려주기
2. 수정하기 전 수정 계획을 먼저 세우고 수정여부 확인 후 진행
3. 확실하지 않은 정보는 미리 알려주기
4. 작업 완료 후 작업내용 가이드(readme) 업데이트

## 프로젝트 요약
네이버 지도 위에 경기도 공공데이터(지역화폐·푸드트럭·특화거리), Opinet 주유소 가격,
블루리본 식당·카페, 대형카페를 겹쳐 보는 정적 웹앱. 빌드 도구 없음 (순수 HTML/CSS/JS).
- 프론트: `index.html` + `css/styles.css` + `js/` (common + 카테고리별 config/api/detail)
- 서버: `proxy.py` (표준 라이브러리만) — API 키 주입 + CORS 중계. `coordinates.py` 좌표 변환
- 정적 데이터: `js/bluer/data.json`(블루리본), `js/cafe/large_cafes.json`(대형카페)
- 상세 구조·사용법은 README.md 참고. 새 카테고리 추가 절차도 README 에 있음

## 배포
- 프론트: `main` 푸시 → GitHub Pages 자동 반영 (https://stepersjmj-hash.github.io/mjmap/)
- 프록시: 시놀로지 NAS Docker (`SYNOLOGY_SETUP.md`). NAS 폴더는 git 클론이 아니고 SSH 는 꺼져 있음.
  코드 변경 시 `proxy.py`·`coordinates.py`·`Dockerfile`·`docker-compose.yml` 을 NAS 공유 폴더 `docker/mjmap-proxy` 에 복사
  (`.env` 는 건드리지 않음) → Container Manager 프로젝트 `mjmap-proxy` 중지 → 작업 → 빌드.
  빌드 로그에 `Step 1/10 …` 이 없으면 예전 이미지를 재사용한 것 (`pull_policy: build` 가 이를 막음)
- `.env` 는 절대 커밋하지 않음 (`.env.example` 만 공개)

## 반복 작업
- **블루리본 데이터 갱신**: `data/bluer_raw.json` 교체 → `python scripts/geocode_bluer.py`
  → `js/bluer/data.json` / `data_failed.json` 확인 (Kakao REST 키 필요, README "블루리본 데이터 갱신")
- **홈 화면·바로가기 아이콘 재생성**: `python scripts/make_icons.py` → `icons/icon-{180,192,512}.png`
  (Pillow 필요). 디자인은 스크립트 상단 BG/INK/좌표 상수. `index.html` head 와
  `manifest.webmanifest` 가 이 파일들을 참조
- **로컬 실행**: `start-local.bat` (프록시 8080 + 정적 3000). 키는 중앙 저장소 `keys` 에서
  `mjkey run` 이 `.mjkey` 에 적힌 것만 넣는다 (이 PC 에는 `.env` 를 두지 않음 — 2026-12-24).
  직접 실행은 `mjkey run -- python proxy.py`. mjkey 도 `.env` 도 없으면 `/api/*` 는 500.
  NAS Docker 는 그대로 NAS 의 `.env` 를 쓴다

## 함정
- 정적 JSON 은 브라우저 캐시 + JS 메모리 캐시(`_BLUER_CACHE` 등)가 있어 수정 후 하드 리프레시 필요
- Opinet 은 해외 IP 차단 → 프록시는 한국 IP(NAS)에서만 정상
- 경기도 API 가 응답 없이 멈추는 경우가 있음 (2027-01-02 로컬·NAS 모두 확인, 원인 미확정) → 프록시는 `ThreadingHTTPServer` 로 요청을 따로 처리해 다른 카테고리를 막지 않음. 단일 스레드 `HTTPServer` 로 되돌리지 말 것
- 네이버 앱 바로가기는 추가 시점의 아이콘을 저장함 → 아이콘 바꾸면 바로가기 삭제 후 재등록
- 알려진 데이터 이슈(미해결): `large_cafes.json` 에 `id` 중복 95건, 블루리본 `리본수` 가 빈값/1 만 있고 2·3리본 없음 — 수집 단계 확인 필요

## 커밋 메시지
한국어 짧은 명령형 (예: "대형카페 추가", "json 업데이트"). 영문 conventional 스타일도 혼용됨
