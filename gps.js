/* =========================================================
   gps.js — 实时 GPS 记录
   ---------------------------------------------------------
   开始 → 边走边记 → 结束 → 存成一条 track（含逐点轨迹）

   要点：
   - watchPosition + enableHighAccuracy，过滤精度差的点
   - 距离用 haversine 逐点累加，忽略 < 3m 的抖动
   - Wake Lock 保持屏幕不休眠（锁屏后浏览器会暂停定位，
     所以尽量让屏幕亮着；解锁回来会接着记）
   - 轨迹点先存内存，每 20 个点批量写一次库，结束时补全
   - 断网时点留在内存，恢复后补传
   ========================================================= */

const GPS = {
  active: false,
  trackId: null,       // 已写库的 track id
  points: [],          // {lat, lng, accuracy, speed, at}
  startedAt: null,
  distanceM: 0,
  watchId: null,
  wakeLock: null,
  lastSentSeq: 0,
  syncing: false,
  error: null,
  routeId: null,
  startedFromRoute: null,
  title: null          // 结束时用户填的路线名
};

const GPS_MIN_ACCURACY = 50;     // 精度差于 50m 的点丢掉
const GPS_MIN_STEP_M = 3;        // 小于 3m 的移动当作抖动
const GPS_FLUSH_EVERY = 20;      // 每 20 个点写一次库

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
  return Date.now() - GPS.startedAt;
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
      GPS.wakeLock = await navigator.wakeLock.request('screen');
      GPS.wakeLock.addEventListener('release', () => { GPS.wakeLock = null; });
    }
  } catch (e) {
    // 有些浏览器不支持或被拒绝，不影响记录
    console.warn('wakeLock', e && e.message);
  }
}

async function gpsReleaseWakeLock() {
  try { if (GPS.wakeLock) await GPS.wakeLock.release(); } catch {}
  GPS.wakeLock = null;
}

/* 回到前台时重新申请 wake lock */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && GPS.active) {
    gpsRequestWakeLock();
  }
});

/* ---------------- 开始 / 结束 ---------------- */
async function gpsStart(routeId = null) {
  if (GPS.active) return;
  const perm = await gpsCheckPermission();
  if (!perm.ok) throw new Error(perm.reason);

  GPS.active = true;
  GPS.points = [];
  GPS.distanceM = 0;
  GPS.startedAt = Date.now();
  GPS.trackId = null;
  GPS.lastSentSeq = 0;
  GPS.error = null;
  GPS.routeId = routeId || null;
  GPS.startedFromRoute = routeId || null;
  GPS.title = null;

  await gpsRequestWakeLock();

  GPS.watchId = navigator.geolocation.watchPosition(
    pos => gpsOnPoint(pos),
    err => {
      GPS.error = err.code === 1
        ? '定位权限被拒绝'
        : err.code === 2 ? '暂时拿不到位置信号'
        : '定位超时，换个开阔的地方试试';
      if (typeof gpsOnUpdate === 'function') gpsOnUpdate();
    },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
  );

  // 先建一条 track 记录，拿到 id 才能挂轨迹点
  if (account.sb && account.user) {
    try {
      const { data, error } = await account.sb.from('tracks').insert({
        user_id: account.user.id,
        route_id: routeId || null,
        started_at: new Date(GPS.startedAt).toISOString(),
        point_count: 0
      }).select().single();
      if (!error && data) GPS.trackId = data.id;
    } catch (e) {
      console.warn('track create', e && e.message);
    }
  }
}

function gpsOnPoint(pos) {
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
  if (!prev) {
    GPS.points.push(p);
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

  if (GPS.points.length % GPS_FLUSH_EVERY === 0) gpsFlush();

  if (typeof gpsOnUpdate === 'function') gpsOnUpdate();
}

/* 批量把新点写库 */
async function gpsFlush() {
  if (!account.sb || !GPS.trackId || GPS.syncing) return;
  const pending = GPS.points.slice(GPS.lastSentSeq);
  if (!pending.length) return;

  GPS.syncing = true;
  const startSeq = GPS.lastSentSeq;
  try {
    const rows = pending.map((p, i) => ({
      track_id: GPS.trackId,
      user_id: account.user.id,
      seq: startSeq + i,
      lat: p.lat,
      lng: p.lng,
      accuracy_m: p.accuracy,
      speed_mps: p.speed,
      at: p.at
    }));
    const { error } = await account.sb.from('track_points').insert(rows);
    if (!error) GPS.lastSentSeq = startSeq + pending.length;
  } catch (e) {
    console.warn('flush', e && e.message);
  } finally {
    GPS.syncing = false;
  }
}

async function gpsStop(title = null) {
  if (!GPS.active) return null;
  GPS.active = false;
  if (title) GPS.title = title;

  if (GPS.watchId != null) {
    navigator.geolocation.clearWatch(GPS.watchId);
    GPS.watchId = null;
  }
  await gpsReleaseWakeLock();

  const endedAt = Date.now();
  const seconds = Math.round((endedAt - GPS.startedAt) / 1000);
  // 不足 1 分钟也记成 1 分钟，免得显示「0 分钟」像是没记上
  const minutes = seconds < 60 ? (seconds > 0 ? 1 : 0) : Math.round(seconds / 60);

  // 补传剩余的点
  await gpsFlush();

  let track = null;
  if (account.sb && GPS.trackId) {
    try {
      const { data } = await account.sb.from('tracks').update({
        ended_at: new Date(endedAt).toISOString(),
        minutes,
        distance_m: Math.round(GPS.distanceM),
        point_count: GPS.points.length
      }).eq('id', GPS.trackId).eq('user_id', account.user.id).select().single();
      track = data;
    } catch (e) {
      console.warn('track finish', e && e.message);
    }
  }

  // 无论有没有登录，都先在本机留一份 —— 关掉页面也不会丢。
  // 即使一个点都没拿到（室内 / 拒绝定位），也存一条 0 米记录，
  // 让用户看得见自己按过「保存」，而不是静默消失。
  let localRec = null;
  if (typeof TrackStore !== 'undefined' && GPS.startedAt) {
    try {
      localRec = await TrackStore.saveLocal({
        route_id: GPS.routeId,
        started_at: new Date(GPS.startedAt).toISOString(),
        ended_at: new Date(endedAt).toISOString(),
        minutes,
        distance_m: Math.round(GPS.distanceM),
        point_count: GPS.points.length,
        note: GPS.title || null,
        mood: typeof state !== 'undefined' ? state.mood : null,
        weather: (typeof state !== 'undefined' && state.weather)
          ? `${state.weather.forecast} · ${Math.round(state.weather.tempC)}°C`
          : null,
        points: GPS.points,
        syncedTrackId: GPS.trackId || null
      });
    } catch (e) {
      console.warn('saveLocal', e && e.message);
    }
  }

  return {
    id: GPS.trackId,
    localId: localRec ? localRec.id : null,
    uid: localRec ? localRec.id : null,
    source: 'local',
    startedAt: new Date(GPS.startedAt).toISOString(),
    started_at: new Date(GPS.startedAt).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    minutes,
    distanceM: Math.round(GPS.distanceM),
    distance_m: Math.round(GPS.distanceM),
    pointCount: GPS.points.length,
    point_count: GPS.points.length,
    note: GPS.title || null,
    points: GPS.points.slice(),
    routeId: GPS.routeId,
    route_id: GPS.routeId,
    track
  };
}

function gpsDiscard() {
  if (GPS.watchId != null) {
    navigator.geolocation.clearWatch(GPS.watchId);
    GPS.watchId = null;
  }
  gpsReleaseWakeLock();
  if (account.sb && GPS.trackId && account.user) {
    account.sb.from('tracks').delete()
      .eq('id', GPS.trackId).eq('user_id', account.user.id)
      .then(() => {}, () => {});
  }
  GPS.active = false;
  GPS.points = [];
  GPS.distanceM = 0;
  GPS.startedAt = null;
  GPS.trackId = null;
  GPS.lastSentSeq = 0;
}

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
