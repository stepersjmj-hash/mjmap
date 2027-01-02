// ============================================================
// common/map.js — 네이버 지도 SDK 로드 / 초기화 / 역지오코딩
// 의존: common/config.js, common/state.js,
//       common/ui.js (showToast/closePanel), common/favorites.js (renderFavorites),
//       common/ui.js (reloadCurrentArea — 런타임 호출 시점엔 정의됨)
// ============================================================

// 마커/클러스터/openBluerDetail 핸들러가 panel 을 여는 click 사이클에서,
// document fallback handler 가 같은 click 으로 panel 을 닫지 않도록 1회 suppress.
let _SUPPRESS_OUTSIDE_CLOSE = false;
function suppressOutsideClose() { _SUPPRESS_OUTSIDE_CLOSE = true; }

async function loadNaverScript() {
  window.navermap_authFailure = function() {
    console.error('[네이버지도] 인증 실패 — Client ID 오류 또는 Web 서비스 URL 미등록');
    alert(
      '❌ 네이버 지도 인증 실패\n\n' +
      '원인: Client ID가 잘못되었거나, 현재 주소가 Web 서비스 URL에 등록되지 않음.\n\n' +
      '해결:\n' +
      '1) NCP 콘솔 > Maps > Application > 인증정보에서 Client ID 확인\n' +
      '2) 같은 앱의 "Web 서비스 URL"에 "' + location.origin + '" 등록\n' +
      '(저장 후 반영까지 수 분 소요될 수 있음)'
    );
  };

  // 여러 URL 패턴 시도 (NCP는 경로가 모두 소문자여야 함)
  // submodules=geocoder: 역지오코딩(위경도→주소) 기능 활성화
  const sub = '&submodules=geocoder';
  const candidates = [
    { url: `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(STATE.naverKey)}${sub}`, label: 'NCP ncpKeyId (신규)' },
    { url: `https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=${encodeURIComponent(STATE.naverKey)}${sub}`, label: 'NCP ncpClientId (구버전)' },
    { url: `https://openapi.map.naver.com/openapi/v3/maps.js?clientId=${encodeURIComponent(STATE.naverKey)}${sub}`, label: 'openapi.map (Naver Developers)' }
  ];

  for (const cand of candidates) {
    try {
      console.log(`[네이버지도] ${cand.label} 진단 중: ${cand.url}`);
      const res = await fetch(cand.url, { method: 'GET', mode: 'no-cors' });
      console.log(`[네이버지도] ${cand.label} 네트워크 응답 받음, <script> 태그로 실행 시도`);
      await loadScriptTag(cand.url);
      if (typeof naver !== 'undefined' && naver.maps) {
        console.log(`[네이버지도] ✅ ${cand.label} 성공`);
        initMap();
        return;
      } else {
        console.warn(`[네이버지도] ${cand.label} 스크립트는 로드됐으나 naver 객체 없음 (인증 실패 가능성)`);
      }
    } catch (e) {
      console.error(`[네이버지도] ${cand.label} 실패:`, e.message);
    }
  }

  // 모든 URL 실패
  alert(
    '❌ 네이버 지도 스크립트 로드 실패\n\n' +
    '시도한 URL 3가지 모두 실패했습니다. F12 Console을 확인해주세요.\n\n' +
    '가장 흔한 원인:\n' +
    '1) NCP 콘솔에서 "Web Dynamic Map" 서비스가 활성화되지 않음\n' +
    '   (Application 편집 → 서비스 이용 정보 → Web Dynamic Map 체크)\n' +
    '2) 결제 수단이 등록되지 않음 (무료 쿼터여도 결제 수단 필요)\n' +
    '3) 현재 주소 "' + location.origin + '" 이 Web 서비스 URL에 미등록\n\n' +
    '참고: NCP 콘솔의 "서비스 이용 정보" 섹션에 공식 샘플 스크립트 태그가 있으니,\n' +
    '그 src URL을 그대로 복사해서 index.html line ~495의 URL과 비교해보세요.'
  );
}

function loadScriptTag(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.onload = () => setTimeout(resolve, 200); // 네이버 SDK 초기화 대기
    script.onerror = () => reject(new Error('script onerror (404 or CORS)'));
    document.head.appendChild(script);
  });
}

function initMap() {
  STATE.map = new naver.maps.Map('map', {
    center: new naver.maps.LatLng(STATE.centerPos.lat, STATE.centerPos.lng),
    zoom: 14,
    zoomControl: true,
    zoomControlOptions: { position: naver.maps.Position.TOP_RIGHT }
  });

  // 지도 빈 영역 클릭 시 열려있는 정보창 + 우측 사이드 패널 닫기
  naver.maps.Event.addListener(STATE.map, 'click', function() {
    if (STATE.currentInfoWindow) {
      STATE.currentInfoWindow.close();
      STATE.currentInfoWindow = null;
    }
    closePanel();
  });

  // Fallback — 일부 환경에서 naver maps 의 click 이벤트가 발동하지 않는 경우 대응.
  //   panel/header/filter chip/모달/control-stack/InfoWindow 클릭은 예외,
  //   그 외 (지도 타일, 마커 SVG 등) 클릭이면 panel 닫음.
  document.addEventListener('click', function(ev) {
    // 마커/클러스터/openBluerDetail 가 panel 을 여는 같은 click 사이클은 무시
    if (_SUPPRESS_OUTSIDE_CLOSE) { _SUPPRESS_OUTSIDE_CLOSE = false; return; }
    const panel = document.getElementById('sidePanel');
    if (!panel || !panel.classList.contains('open')) return;
    if (panel.contains(ev.target)) return;                       // panel 안 클릭 무시
    if (ev.target.closest('header')) return;                      // 헤더 버튼 무시
    if (ev.target.closest('.filter-bar')) return;                 // 필터 chip 무시
    if (ev.target.closest('.modal-bg')) return;                   // 설정 모달 무시
    if (ev.target.closest('.control-stack')) return;              // 우하단 컨트롤 버튼 무시
    if (ev.target.closest('.iw')) return;                         // InfoWindow 본문 무시
    closePanel();
  });

  // 설정 모달의 어두운 배경 클릭 시 모달 닫기 (모달 본문 클릭 시에는 유지)
  const modalBg = document.getElementById('settingsModal');
  if (modalBg) {
    modalBg.addEventListener('click', function(e) {
      if (e.target === modalBg) closeSettings();
    });
  }

  // 사용자가 지도를 직접 만지면, 늦게 도착한 자동 위치로 화면을 옮기지 않음
  const mapEl = document.getElementById('map');
  ['pointerdown', 'wheel'].forEach(type =>
    mapEl.addEventListener(type, () => { _MAP_TOUCHED = true; }, { capture: true, passive: true }));

  startWithMyLocation();
}

// ============================================================
// 현재 위치
//   Mac·PC 는 Wi-Fi 로 위치를 계산해 첫 응답이 10초를 넘거나 일시 실패(code 2·3)하기도 함
//   → 넉넉히 기다리고 자동 재시도. 권한 거부(code 1)는 재시도하지 않음
//   enableHighAccuracy: macOS Chrome 에서 일반 요청은 새 위치를 계속 기다리다 시간 초과되고,
//   고정밀 요청은 마지막으로 알던 위치를 바로 돌려줌 (2027-01-02 확인)
// ============================================================
const LOCATION_TIMEOUT_MS  = 15000;  // 시도 1회당 대기
const LOCATION_TRIES       = 3;
const LOCATION_RETRY_MS    = 1000;   // 재시도 간격
const LOCATION_MAX_AGE_MS  = 60000;  // 1분 이내에 잡힌 위치는 재사용
const LOCATION_FALLBACK_MS = 5000;   // 첫 화면: 이 시간이 지나면 기본 위치로 먼저 표시
let _MAP_TOUCHED = false;
let _LOCATING = false;

async function requestMyLocation(onRetry) {
  for (let attempt = 1; ; attempt++) {
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject,
          { enableHighAccuracy: true, timeout: LOCATION_TIMEOUT_MS, maximumAge: LOCATION_MAX_AGE_MS }));
      return { lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch (err) {
      console.warn(`[위치] ${attempt}/${LOCATION_TRIES}회 실패 (code ${err.code}): ${err.message}`);
      if (err.code === 1 || attempt >= LOCATION_TRIES) throw err;
      if (onRetry) onRetry();
      await new Promise(r => setTimeout(r, LOCATION_RETRY_MS));
    }
  }
}

// 첫 화면: 위치가 빨리 잡히면 그곳에서, 늦으면 기본 위치로 먼저 보여주고 잡히는 대로 이동
async function startWithMyLocation() {
  let initialLoad = null;
  const loadOnce = () => {
    if (!initialLoad) {
      renderFavorites();
      initialLoad = initActiveCategories();
    }
    return initialLoad;
  };
  if (!navigator.geolocation) { loadOnce(); return; }

  const fallback = setTimeout(loadOnce, LOCATION_FALLBACK_MS);
  let here;
  try {
    here = await requestMyLocation();
  } catch (err) {
    clearTimeout(fallback);
    loadOnce();
    return;
  }
  clearTimeout(fallback);
  addMyLocationMarker(here);

  if (!initialLoad) {
    if (!_MAP_TOUCHED) {
      STATE.centerPos = here;
      STATE.map.setCenter(new naver.maps.LatLng(here.lat, here.lng));
      if (STATE.autoSigun) detectSigunFromLocation(here.lat, here.lng).catch(() => {});
    }
    loadOnce();
    return;
  }
  // 이미 기본 위치로 표시한 뒤 — 사용자가 지도를 만지지 않았을 때만 이동
  await initialLoad;
  if (_MAP_TOUCHED) return;
  STATE.map.setCenter(new naver.maps.LatLng(here.lat, here.lng));
  reloadCurrentArea();
}

function addMyLocationMarker(here) {
  if (STATE.myLocationMarker) STATE.myLocationMarker.setMap(null);
  STATE.myLocationMarker = new naver.maps.Marker({
    position: new naver.maps.LatLng(here.lat, here.lng),
    map: STATE.map,
    icon: {
      content: `<div style="width:16px;height:16px;background:#1A1713;border:3px solid #FFFDF8;border-radius:50%;box-shadow:0 0 0 8px rgba(183,110,74,0.22), 0 2px 6px rgba(26,23,19,0.3);"></div>`,
      anchor: new naver.maps.Point(11, 11)
    },
    zIndex: 1000
  });
}

async function goToMyLocation() {
  if (!navigator.geolocation) {
    showToast('위치 정보를 사용할 수 없습니다.');
    return;
  }
  if (_LOCATING) { showToast('위치를 가져오는 중...'); return; }
  _LOCATING = true;
  _MAP_TOUCHED = true;  // 첫 화면의 자동 이동과 겹치지 않게
  showToast('위치를 가져오는 중...');
  let here;
  try {
    here = await requestMyLocation(() => showToast('위치를 다시 찾는 중...'));
  } catch (err) {
    showToast(err.code === 1
      ? '위치 권한이 꺼져 있습니다. 브라우저와 기기 설정에서 허용해 주세요.'
      : '위치를 찾지 못했습니다. Wi-Fi를 켜고 잠시 후 다시 눌러 주세요.');
    return;
  } finally {
    _LOCATING = false;
  }
  STATE.centerPos = here;
  STATE.map.setCenter(new naver.maps.LatLng(here.lat, here.lng));
  STATE.map.setZoom(15);
  addMyLocationMarker(here);
  if (STATE.autoSigun !== false) {
    await detectSigunFromLocation(here.lat, here.lng).catch(() => {});
  }
  reloadCurrentArea();
}

// ============================================================
// 역지오코딩: 위경도 → 시/군구/동 (네이버 지도 SDK 내장)
// ============================================================
function detectSigunFromLocation(lat, lng) {
  return new Promise((resolve, reject) => {
    if (typeof naver === 'undefined' || !naver.maps.Service || !naver.maps.Service.reverseGeocode) {
      console.warn('[역지오코딩] naver.maps.Service.reverseGeocode 없음 — submodules=geocoder 미로드 또는 NCP에서 서비스 미활성');
      showToast('역지오코딩 기능 미사용 가능 (NCP에서 Reverse Geocoding 활성화 필요)');
      return reject(new Error('Service unavailable'));
    }
    const latlng = new naver.maps.LatLng(lat, lng);
    naver.maps.Service.reverseGeocode({
      coords: latlng,
      orders: [
        naver.maps.Service.OrderType.ADDR,
        naver.maps.Service.OrderType.ROAD_ADDR
      ].join(',')
    }, function(status, response) {
      if (status !== naver.maps.Service.Status.OK) {
        console.error('[역지오코딩] 실패, status:', status);
        showToast('역지오코딩 실패 — 설정에서 시군 직접 선택하세요.');
        return reject(new Error('reverseGeocode status not OK'));
      }
      try {
        const results = response.v2.results;
        if (!results || results.length === 0) {
          return reject(new Error('No results'));
        }
        const region = results[0].region;
        const area1 = (region.area1 && region.area1.name) || '';  // 시도 (경기도)
        const area2 = (region.area2 && region.area2.name) || '';  // 시군구 (성남시 분당구 / 수원시 영통구 / 가평군)
        const area3 = (region.area3 && region.area3.name) || '';  // 읍면동

        // SIGUN_NM 은 시/군 단위 (예: "성남시", "가평군"). 구는 공백으로 구분되어 뒤에 붙음.
        const sigun = area2.split(' ')[0];

        console.log(`[역지오코딩] ✅ ${area1} > ${area2} > ${area3} → SIGUN_NM=${sigun}`);

        if (area1 && !area1.includes('경기')) {
          showToast(`📍 현재 위치: ${area1} ${area2} (경기도 밖이라 필터 미적용)`);
          STATE.sigun = '';
        } else if (sigun) {
          STATE.sigun = sigun;
          showToast(`📍 ${area2}${area3 ? ' ' + area3 : ''} · 시군 필터: ${sigun}`);
        }
        localStorage.setItem('sigun', STATE.sigun);
        const sel = document.getElementById('sigunSelect');
        if (sel) sel.value = STATE.sigun;
        resolve({ area1, area2, area3, sigun });
      } catch (e) {
        console.error('[역지오코딩] 파싱 오류:', e);
        reject(e);
      }
    });
  });
}
