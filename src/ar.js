import * as THREE from 'three';
import { App } from 'locar';

// ─── URL パラメータ ────────────────────────────────────────────
const params   = new URLSearchParams(location.search);
const destLat  = parseFloat(params.get('lat'));
const destLng  = parseFloat(params.get('lng'));
const destName = decodeURIComponent(params.get('name') || '避難所');

document.getElementById('shelter-name').textContent = '🏫 ' + destName;

// ─── LocAR App ─────────────────────────────────────────────────
// App がシーン・カメラ・レンダラー・カメラ映像・デバイス方向をすべて管理する
const app = new App({ cameraOptions: { hFov: 80, near: 0.001, far: 1000 } });

// ─── 3D ビーコン（目的地の GPS 座標に配置） ───────────────────
const mat    = new THREE.MeshBasicMaterial({ color: 0xe53935 });
const shaft  = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 12, 8), mat);
shaft.position.y = 6;
const tip    = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 8), mat);
tip.position.y = 15;
const beacon = new THREE.Group();
beacon.add(shaft, tip);

// ─── コンパス方位（2D オーバーレイ矢印用） ────────────────────
let compassHeading = null;

function onOrientation(e) {
  // iOS: webkitCompassHeading、Android: e.alpha から算出
  compassHeading = e.webkitCompassHeading ??
    (e.alpha != null ? (360 - e.alpha) % 360 : null);
  updateArrow();
}
window.addEventListener('deviceorientationabsolute', onOrientation, true);
window.addEventListener('deviceorientation', onOrientation, true);

// ─── iOS コンパス許可（iOS 13+ はユーザー操作内で要求） ─────────
document.getElementById('compass-btn').addEventListener('click', async () => {
  if (typeof DeviceOrientationEvent?.requestPermission === 'function') {
    try {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (perm === 'granted') {
        window.addEventListener('deviceorientation', onOrientation, true);
        document.getElementById('compass-btn').textContent = '🧭 コンパスON';
      }
    } catch {
      setGuide('コンパスの許可に失敗しました');
    }
  } else {
    setGuide('コンパスは自動対応しています');
  }
});

// ─── ボタン ───────────────────────────────────────────────────
document.getElementById('back-btn').addEventListener('click',
  () => location.href = 'index.html');
document.getElementById('back-btn-start').addEventListener('click',
  () => location.href = 'index.html');
document.getElementById('reload-btn').addEventListener('click',
  () => location.reload());
document.getElementById('back-btn-err').addEventListener('click',
  () => location.href = 'index.html');

// ─── AR 開始（ユーザータップ内で呼ぶ → iOS 許可が通る） ──────
let currentPos = null;
let arrived    = false;

document.getElementById('start-btn').addEventListener('click', startAR, { once: true });

async function startAR() {
  document.getElementById('start-overlay').style.display = 'none';
  setGuide('カメラとGPSを初期化中...');

  let locar;
  try {
    locar = await app.start();
  } catch (e) {
    document.getElementById('error-screen').style.display = 'flex';
    return;
  }

  // 目的地に 3D ビーコンを置く（lng が先）
  locar.add(beacon, destLng, destLat);

  locar.on('gpsupdate', ev => {
    currentPos = {
      lat: ev.position.coords.latitude,
      lng: ev.position.coords.longitude,
    };
    updateArrow();
  });

  locar.on('gpserror', () =>
    setGuide('GPS取得失敗。位置情報の許可を確認してください。'));

  locar.startGps();
}

// ─── 2D オーバーレイ矢印の更新 ────────────────────────────────
function haversine(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
            Math.cos(lat1 * r) * Math.cos(lat2 * r) *
            Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

function calcBearing(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180;
  const y = Math.sin((lng2 - lng1) * r) * Math.cos(lat2 * r);
  const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) -
            Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lng2 - lng1) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

function updateArrow() {
  if (!currentPos || isNaN(destLat)) return;

  const dist = haversine(currentPos.lat, currentPos.lng, destLat, destLng);
  const brng = calcBearing(currentPos.lat, currentPos.lng, destLat, destLng);

  const distStr = dist < 1000
    ? `${Math.round(dist)} m`
    : `${(dist / 1000).toFixed(1)} km`;
  document.getElementById('distance-time').textContent =
    `距離：${distStr}　／　徒歩 約${Math.ceil(dist / 80)}分`;

  if (dist < 50 && !arrived) {
    arrived = true;
    document.body.classList.add('arrived');
    setGuide('🏫 まもなく到着です！');
    return;
  }

  const arrow = document.getElementById('arrow-svg');
  if (compassHeading !== null) {
    const angle = (brng - compassHeading + 360) % 360;
    arrow.style.transform = `rotate(${angle}deg)`;
    if      (angle < 20 || angle > 340) setGuide('↑ そのまま直進してください');
    else if (angle < 70)                setGuide('↗ やや右へ進んでください');
    else if (angle < 110)               setGuide('→ 右へ曲がってください');
    else if (angle < 160)               setGuide('↘ 大きく右へ進んでください');
    else if (angle < 200)               setGuide('⚠️ 逆方向です。引き返してください');
    else if (angle < 250)               setGuide('↙ 大きく左へ進んでください');
    else if (angle < 290)               setGuide('← 左へ曲がってください');
    else                                setGuide('↖ やや左へ進んでください');
  } else {
    setGuide('🧭 端末を8の字に動かしてコンパスを初期化してください');
  }
}

function setGuide(msg) {
  document.getElementById('guide-text').textContent = msg;
}
