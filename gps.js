// Persist in-progress walks locally. Only completed walks are eligible for sync.
const GPS = {
  active: false, paused: false, generation: 0, photos: [], elapsed: 0,
  points: [],          // {lat, lng, accuracy, speed, at}
  startedAt: null,
  distanceM: 0,
  watchId: null,
  wakeLock: null,
  error: null,
  routeId: null,
  title: null          // 结束时用户填的路线名
};

const GPS_MIN_ACCURACY = 50;     // 精度差于 50m 的点丢掉
const GPS_MIN_STEP_M = 3;        // 小于 3m 的移动当作抖动

/* ---------------- 几何 ---------------- */
function haversineM(a, b) {
  const R = 6371000;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ---------------- 读数换算 ---------------- */
function gpsElapsedMs() {
  if (!GPS.startedAt) return 0;
  return GPS.elapsed + (GPS.paused ? 0 : Date.now() - GPS.resumedAt);
}

function gpsElapsedText() {
  const s = Math.floor(gpsElapsedMs() / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function gpsPaceText() {
  const km = GPS.distanceM / 1000;
  const min = gpsElapsedMs() / 60000;
  if (km < 0.05 || min < 0.2) return '—';
  const pace = min / km;
  const p = Math.floor(pace);
  const s = Math.round((pace - p) * 60);
  return `${p}'${String(s).padStart(2, '0')}"/km`;
}

function gpsDistanceText() {
  const m = GPS.distanceM;
  if (m < 1000) return { v: Math.round(m), unit: 'm' };
  return { v: (m / 1000).toFixed(2), unit: 'km' };
}

/* ---------------- 定位权限 ---------------- */
async function gpsCheckPermission() {
  if (!navigator.geolocation) {
    return { ok: false, reason: '这台设备或浏览器不支持定位。' };
  }
  if (!window.isSecureContext) {
    return { ok: false, reason: '浏览器只在 HTTPS 下允许定位。请用 https:// 打开这个页面。' };
  }
  try {
    if (navigator.permissions) {
      const st = await navigator.permissions.query({ name: 'geolocation' });
      if (st.state === 'denied') {
        return {
          ok: false,
          reason: '定位权限被关掉了，记不了轨迹。到 Safari 的「网站设置 → 位置」或手机「设置 → 隐私 → 定位服务」里给这个网站打开，再回来点一次。'
        };
      }
    }
  } catch {}
  return { ok: true };
}

/* ---------------- Wake Lock ---------------- */
async function gpsRequestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      const lock = await navigator.wakeLock.request('screen');
      if (!GPS.active || GPS.paused) { await lock.release(); return; }
      GPS.wakeLock = lock;
      lock.addEventListener('release', () => { if (GPS.wakeLock === lock) GPS.wakeLock = null; });
    }
  } catch (e) {
    // 有些浏览器不支持或被拒绝，不影响记录
    console.warn('wakeLock', e && e.message);
  }
}

async function gpsReleaseWakeLock() {
  const lock = GPS.wakeLock; GPS.wakeLock = null;
  try { if (lock) await lock.release(); } catch {}
}

/* 回到前台时重新申请 wake lock */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && GPS.active && !GPS.paused) {
    gpsRequestWakeLock();
  }
});

/* ---------------- 开始 / 结束 ---------------- */
function draftKey() { return 'draft-' + walkOwner(); }

function gpsSnapshot() {
  return {
    id: draftKey(), owner: GPS.owner, draft: true, elapsed: gpsElapsedMs(),
    route_id: GPS.routeId, started_at: new Date(GPS.startedAt).toISOString(),
    distance_m: GPS.distanceM, points: GPS.points, photos: GPS.photos.slice(),
    note: GPS.title, mood: state.mood,
    weather: state.weather ? [state.weather.forecast, state.weather.airC != null ? Math.round(state.weather.airC) + '°C' : ''].join(' ').trim() : null
  };
}

function saveDraft() {
  if (!GPS.active || !GPS.points.length) return Promise.resolve();
  return TrackStore.saveLocal(gpsSnapshot()).catch(() => {
    GPS.error = '本机空间不足，暂时无法自动保存';
    gpsOnUpdate();
  });
}

function stopWatch() {
  GPS.generation++;
  if (GPS.watchId != null) navigator.geolocation.clearWatch(GPS.watchId);
  GPS.watchId = null;
  gpsReleaseWakeLock();
}

function watchWalk() {
  const generation = ++GPS.generation;
  GPS.paused = false;
  GPS.resumedAt = Date.now();
  GPS.error = null;
  GPS.breakSegment = true;
  GPS.watchId = navigator.geolocation.watchPosition(
    pos => { if (generation === GPS.generation) gpsOnPoint(pos); },
    err => {
      if (generation !== GPS.generation) return;
      if (err.code === 1) {
        pauseWalk();
        if (!GPS.points.length) {
          gpsDiscard();
          gpsShowFatal('定位未获允许，这次没有开始记录。可以继续浏览路线，或在浏览器设置中允许位置后重试。');
          return;
        }
        GPS.error = '定位已关闭，可保存已有路段';
      } else GPS.error = '定位信号弱，请到开阔的地方再试';
      gpsOnUpdate();
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
  );
  gpsRequestWakeLock();
  gpsOnUpdate();
}

function pauseWalk() {
  if (!GPS.active || GPS.paused) return;
  GPS.elapsed = gpsElapsedMs();
  GPS.paused = true;
  stopWatch();
  saveDraft();
  gpsOnUpdate();
}

async function gpsStart(routeId = null, draft = null) {
  const generation = ++GPS.generation;
  if (!draft) {
    const perm = await gpsCheckPermission();
    if (generation !== GPS.generation) return;
    if (!perm.ok) throw new Error(perm.reason);
  }
  Object.assign(GPS, {
    owner: walkOwner(), active: true, paused: true, points: draft?.points || [],
    startedAt: draft ? Date.parse(draft.started_at) : Date.now(), elapsed: draft?.elapsed || 0,
    distanceM: draft?.distance_m || 0, photos: draft?.photos || [], error: null,
    title: draft?.note || '', routeId: draft?.route_id || routeId
  });
  if (!draft) watchWalk();
}

function gpsOnPoint(pos) {
  if (!GPS.active || GPS.paused) return;
  const c = pos.coords;
  if (c.accuracy && c.accuracy > GPS_MIN_ACCURACY) return;

  const p = {
    lat: c.latitude,
    lng: c.longitude,
    accuracy: c.accuracy || null,
    speed: c.speed != null && c.speed >= 0 ? c.speed : null,
    at: new Date(pos.timestamp || Date.now()).toISOString()
  };

  const prev = GPS.points[GPS.points.length - 1];

  // 第一个点无论如何都留下 —— 站着不动也要有起点，
  // 否则整趟记录会因为没有点而被丢掉。
  if (!prev || GPS.breakSegment) {
    p.segmentStart = !!prev;
    GPS.breakSegment = false;
    GPS.points.push(p);
    saveDraft();
    GPS.error = null;
    if (typeof gpsOnUpdate === 'function') gpsOnUpdate();
    return;
  }

  const step = haversineM(prev, p);
  if (step < GPS_MIN_STEP_M) {
    // 抖动：不增加点数，但把最新的精度/时间更新到最后一个点上，
    // 这样「最后定位时间」是真实的。
    prev.at = p.at;
    if (p.accuracy != null) prev.accuracy = p.accuracy;
    return;
  }
  GPS.distanceM += step;

  GPS.points.push(p);
  GPS.error = null;

  if (GPS.points.length % 5 === 0) saveDraft();

  if (typeof gpsOnUpdate === 'function') gpsOnUpdate();
}

async function gpsStop(title) {
  if (!GPS.active || !GPS.points.length) throw new Error('还没有位置，无法保存轨迹。');
  pauseWalk();
  const rec = gpsSnapshot();
  const localId = 'local-' + (crypto.randomUUID?.() || (GPS.startedAt + '-' + Math.random().toString(36).slice(2)));
  const row = await TrackStore.saveLocal({
    ...rec, id: localId, draft: false, note: title || null,
    ended_at: new Date().toISOString(), minutes: Math.max(1, Math.round(rec.elapsed / 60000)),
    distance_m: Math.round(rec.distance_m)
  });
  GPS.active = false;
  await TrackStore.deleteLocal(rec.id).catch(() => {});
  if (row.route_id && !state.visited.has(row.route_id)) toggleVisited(row.route_id);
  return { ...row, uid: localId, localId, source: 'local' };
}

function gpsDiscard() {
  stopWatch();
  GPS.active = false;
  GPS.points = []; GPS.photos = []; GPS.startedAt = null;
  gpsStopTimer();
}
window.addEventListener('pagehide', () => { if (GPS.active) pauseWalk(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && GPS.active) saveDraft();
});

/* ---------------- 读回一条轨迹 ---------------- */
async function loadTrackPoints(trackId) {
  if (!account.sb) return [];
  const { data, error } = await account.sb
    .from('track_points')
    .select('seq,lat,lng,at')
    .eq('track_id', trackId)
    .order('seq', { ascending: true });
  if (error) { console.warn('loadTrackPoints', error.message); return []; }
  return data || [];
}
