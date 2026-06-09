import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { SHELTERS } from './places.js';

// ── 地図の初期化 ────────────────────────────────────────────────
const map = L.map('map').setView([35.0116, 138.4912], 14);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

let currentMarker   = null;
let routeLayer      = null;
let arDest          = null;
let arrowLayers     = [];
let currentPosition = null;
let activeStepIndex = -1;

// ── 避難所マーカー ──────────────────────────────────────────────
const shelterColors = { school: '#1565c0', center: '#6a1b9a', park: '#2e7d32', city: '#e65100' };

function addShelterMarker(s) {
  const color = shelterColors[s.type] || '#555';
  const icon  = L.divIcon({
    className: '',
    html: `<div style="width:34px;height:42px;position:relative;background:${color};border:2px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,0.4)"><span style="position:absolute;top:4px;left:5px;transform:rotate(45deg);font-size:16px">🏫</span></div>`,
    iconSize: [34, 42], iconAnchor: [17, 42], popupAnchor: [0, -44],
  });
  L.marker([s.lat, s.lng], { icon })
    .addTo(map)
    .bindPopup(`
      <div style="font-family:sans-serif;min-width:170px">
        <b>🏫 ${s.name}</b><br>
        <small style="color:#666">${s.address}</small><br>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button onclick="routeToShelterNamed(${s.lat},${s.lng},'${s.name}')"
            style="flex:1;padding:5px 8px;background:#e53935;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px">
            🏃 ルート表示
          </button>
          <button onclick="openAR(${s.lat},${s.lng},'${s.name}')"
            style="flex:1;padding:5px 8px;background:#7b1fa2;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px">
            📷 ARナビ
          </button>
        </div>
      </div>
    `);
}

SHELTERS.forEach(addShelterMarker);
showStatus(`避難所 ${SHELTERS.length} 件を読み込みました`);

// ── 住所検索（Nominatim） ───────────────────────────────────────
async function searchLocation() {
  const query = document.getElementById('location-input').value.trim();
  if (!query) { alert('住所や地名を入力してください'); return; }
  showStatus('検索中...', 0);
  try {
    const url  = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&accept-language=ja`;
    const res  = await fetch(url, { headers: { 'Accept-Language': 'ja' } });
    const data = await res.json();
    if (!data.length) { showStatus('場所が見つかりませんでした'); return; }
    const { lat, lon, display_name } = data[0];
    setCurrentPosition(+lat, +lon, display_name.split(',')[0]);
    showStatus('場所を表示しました');
  } catch {
    showStatus('検索に失敗しました');
  }
}

// ── GPS ────────────────────────────────────────────────────────
function useGPS() {
  if (!navigator.geolocation) { alert('GPSに対応していません'); return; }
  showStatus('GPS取得中...', 0);
  navigator.geolocation.getCurrentPosition(
    pos => {
      setCurrentPosition(pos.coords.latitude, pos.coords.longitude, 'あなたの現在地');
      showStatus('現在地を表示しました');
    },
    () => showStatus('GPS取得失敗：ブラウザの位置情報許可を確認してください')
  );
}

function setCurrentPosition(lat, lon, label) {
  currentPosition = { lat, lon };
  if (currentMarker) map.removeLayer(currentMarker);
  currentMarker = L.circleMarker([lat, lon], {
    radius: 11, fillColor: '#2979ff', color: 'white', weight: 2.5, fillOpacity: 1
  }).addTo(map).bindPopup(`<b>📍 ${label}</b>`).openPopup();
  map.setView([lat, lon], 15);
  document.getElementById('travel-mode').classList.add('visible');
}

// ── 最寄り避難所へのルート ──────────────────────────────────────
function showRouteToNearest() {
  if (!currentPosition) {
    alert('先に現在地を設定してください（「📍 GPS」ボタン または 住所検索）');
    return;
  }
  const nearest = SHELTERS.reduce((best, s) => {
    const d = Math.hypot(s.lat - currentPosition.lat, s.lng - currentPosition.lon);
    return d < Math.hypot(best.lat - currentPosition.lat, best.lng - currentPosition.lon) ? s : best;
  });
  routeToShelterNamed(nearest.lat, nearest.lng, nearest.name);
}

function routeToShelterNamed(lat, lng, name) {
  arDest = { lat, lng, name };
  routeToShelter(lat, lng);
}

// ── OSRM でルート計算 ───────────────────────────────────────────
async function routeToShelter(destLat, destLon) {
  if (!currentPosition) { alert('先に現在地を設定してください'); return; }
  map.closePopup();
  showStatus('経路を計算中...', 0);

  const mode    = document.getElementById('travel-mode').value;
  const profile = mode === 'car' ? 'driving' : 'foot';
  const url = `https://router.project-osrm.org/route/v1/${profile}/` +
              `${currentPosition.lon},${currentPosition.lat};${destLon},${destLat}` +
              `?steps=true&geometries=geojson&overview=full`;

  try {
    const res  = await fetch(url);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes.length) { showStatus('経路が見つかりませんでした'); return; }
    const route = data.routes[0];
    drawRoute(route);
    buildStepPanel(route);
    showStatus('経路を表示しました');
    document.getElementById('ar-btn').style.display = '';
  } catch {
    showStatus('経路取得に失敗しました。通信を確認してください');
  }
}

// ── ルート描画 + 矢印 ───────────────────────────────────────────
function drawRoute(route) {
  if (routeLayer) map.removeLayer(routeLayer);
  arrowLayers.forEach(l => map.removeLayer(l));
  arrowLayers = [];

  const coords = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
  routeLayer = L.polyline(coords, { color: '#e53935', weight: 5, opacity: 0.85 }).addTo(map);
  map.fitBounds(routeLayer.getBounds(), { padding: [40, 40] });
  placeArrows(coords);
}

function bearing(a, b) {
  const dLon = (b[1] - a[1]) * Math.PI / 180;
  const lat1 = a[0] * Math.PI / 180, lat2 = b[0] * Math.PI / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function distM(a, b) {
  const R = 6371000;
  const dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
  const s = Math.sin(dLat / 2) ** 2 +
            Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(s));
}

function placeArrows(coords) {
  const INTERVAL = 80;
  let accumulated = 0;
  for (let i = 1; i < coords.length; i++) {
    accumulated += distM(coords[i - 1], coords[i]);
    if (accumulated >= INTERVAL) {
      accumulated = 0;
      const ang  = bearing(coords[i - 1], coords[i]);
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;transform:rotate(${ang}deg);opacity:0.85"><svg viewBox="0 0 24 24"><polygon points="12,2 20,20 12,15 4,20" fill="#e53935" stroke="white" stroke-width="1.5"/></svg></div>`,
        iconSize: [24, 24], iconAnchor: [12, 12],
      });
      arrowLayers.push(L.marker(coords[i], { icon, interactive: false }).addTo(map));
    }
  }
}

// ── ステップパネル ──────────────────────────────────────────────
const TURN_MAP = {
  straight:       ['↑', '直進'],
  'slight right': ['↗', 'やや右'],
  right:          ['→', '右折'],
  'sharp right':  ['↪', '急右折'],
  'slight left':  ['↖', 'やや左'],
  left:           ['←', '左折'],
  'sharp left':   ['↩', '急左折'],
  uturn:          ['↩↩', 'Uターン'],
  arrive:         ['🏫', '到着'],
  depart:         ['🚶', '出発'],
};

function stepIcon(step) {
  if (step.maneuver.type === 'arrive') return ['🏫', '到着'];
  if (step.maneuver.type === 'depart') return ['🚶', '出発'];
  return TURN_MAP[step.maneuver.modifier] ?? ['↑', '進む'];
}

function buildStepPanel(route) {
  activeStepIndex = -1;
  const leg   = route.legs[0];
  const steps = leg.steps;
  document.getElementById('step-summary').textContent =
    `距離：${(leg.distance / 1000).toFixed(1)} km　　所要時間：約 ${Math.ceil(leg.duration / 60)}分`;

  const list = document.getElementById('step-list');
  list.innerHTML = '';
  steps.forEach((step, i) => {
    const [emoji, label] = stepIcon(step);
    const name  = step.name || '';
    const d     = step.distance < 1000
      ? `${Math.round(step.distance)} m`
      : `${(step.distance / 1000).toFixed(1)} km`;
    const item  = document.createElement('div');
    item.className = 'step-item';
    item.dataset.index = i;
    item.innerHTML = `
      <div class="step-arrow">${emoji}</div>
      <div class="step-info">
        <div class="step-instruction">${label}${name ? '：' + name : ''}</div>
        <div class="step-dist">${d}</div>
      </div>`;
    item.addEventListener('click', () => {
      const [lon, lat] = step.maneuver.location;
      map.setView([lat, lon], 17);
      highlightStep(i);
    });
    list.appendChild(item);
  });
  document.getElementById('step-panel').classList.add('visible');
}

function highlightStep(index) {
  document.querySelectorAll('.step-item').forEach((el, i) =>
    el.classList.toggle('active', i === index));
  activeStepIndex = index;
}

// ── ステータスバー ──────────────────────────────────────────────
let _statusTimer = null;
function showStatus(msg, duration = 3500) {
  const el = document.getElementById('status');
  el.textContent = msg;
  el.style.display = 'block';
  if (_statusTimer) clearTimeout(_statusTimer);
  if (duration > 0) _statusTimer = setTimeout(() => el.style.display = 'none', duration);
}

// ── 地図クリックで出発地指定 ────────────────────────────────────
let clickMode = false;

function toggleClickMode() {
  clickMode = !clickMode;
  const btn   = document.getElementById('click-btn');
  const mapEl = document.getElementById('map');
  if (clickMode) {
    btn.classList.add('active');
    mapEl.classList.add('click-mode');
    showStatus('地図上の出発地をクリックしてください', 0);
  } else {
    btn.classList.remove('active');
    mapEl.classList.remove('click-mode');
    showStatus('地図クリックモードを終了しました');
  }
}

map.on('click', e => {
  if (!clickMode) return;
  const { lat, lng } = e.latlng;
  setCurrentPosition(lat, lng, `指定地点 (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
  clickMode = false;
  document.getElementById('click-btn').classList.remove('active');
  document.getElementById('map').classList.remove('click-mode');
  showStatus('出発地を設定しました。「🏃 最寄り避難所へ」で経路を表示できます。');
});

// ── ARナビを開く ───────────────────────────────────────────────
function openAR(lat, lng, name) {
  if (lat !== undefined) arDest = { lat, lng, name };
  if (!arDest) { alert('先に避難所を選択するかルートを表示してください'); return; }
  location.href = `ar.html?${new URLSearchParams({ lat: arDest.lat, lng: arDest.lng, name: arDest.name })}`;
}

// ── イベントリスナー ────────────────────────────────────────────
document.querySelector('.btn-search').addEventListener('click', searchLocation);
document.querySelector('.btn-gps').addEventListener('click', useGPS);
document.getElementById('click-btn').addEventListener('click', toggleClickMode);
document.querySelector('.btn-route').addEventListener('click', showRouteToNearest);
document.getElementById('ar-btn').addEventListener('click', () => openAR());
document.getElementById('location-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') searchLocation();
});

// ポップアップ内の onclick から呼ばれるためグローバルに公開
window.routeToShelterNamed = routeToShelterNamed;
window.openAR = openAR;
