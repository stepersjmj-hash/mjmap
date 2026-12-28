// ============================================================
// app.js — 엔트리포인트 (부트스트랩만)
// 전체 앱 로직은 js/common 과 카테고리별 폴더(money/gas/truck/street/bluer/cafe)에 분리됨.
// 로드 순서 (index.html 의 <script> 태그 순서와 일치해야 함):
//   common/config → money/config → gas/config → truck/config → street/config → bluer/config → cafe/config →
//   common/state → common/api → money/api → gas/api → truck/api → street/api →
//   bluer/api → bluer/detail → cafe/api → cafe/detail →
//   common/map → common/markers → gas/markers →
//   common/favorites → common/ui → app
// ============================================================

checkSetup();
