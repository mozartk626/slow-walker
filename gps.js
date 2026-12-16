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
// Speed bands are for walking, in km/h. A missing reading is not zero.
const WALK_BANDS = [
  {name:'慢走', range:'<2', color:'#2564b5'},
  {name:'散步', range:'2–5', color:'#08765d'},
  {name:'快走', range:'≥5', color:'#ce5326'},
  {name:'未知', range:'', color:'#847f7a'}
];
// Evenly spaced stops at 0, 2, 4, 6 and 8 km/h. Interpolate in the same space for all renderers.
const PACE_STOPS = [[45,97,204],[0,143,148],[20,151,78],[226,147,8],[196,40,67]];
function paceRGB(kmh) {
  if (!Number.isFinite(kmh)) return [132,127,122];
  const x = Math.min(4,Math.max(0,kmh/2)), i = Math.min(3,Math.floor(x));
  return PACE_STOPS[i].map((n,k)=>Math.round(n+(PACE_STOPS[i+1][k]-n)*(x-i)));
}
const GPS_GAP_MS = 20000;
const GPS_RETRY_MS = 12000;
// A conservative limit for inferred walking speed, not a limit on measured running speed.
const MAX_INFERRED_MPS = 12 / 3.6;

function gpsFixAge() {
  return Math.max(0, Date.now() - (GPS.lastFixAt || GPS.resumedAt || Date.now()));
}

// Browsers can suspend watchPosition when hidden. Request one fresh fix on return,
// then retry at most once per interval while visible. Never restart a paused walk.
function refreshGpsFix(onReturn = false) {
  if (window.nativeWalk) return;
  if (!GPS.active || GPS.paused || document.hidden || !navigator.geolocation) return;
  const now = Date.now();
  if ((!onReturn && gpsFixAge() < GPS_RETRY_MS) ||
      (GPS.retriedAt && now - GPS.retriedAt < GPS_RETRY_MS)) return;
  GPS.retriedAt = now;
  const generation = GPS.generation;
  navigator.geolocation.getCurrentPosition(
    pos => {
      if (generation === GPS.generation && !document.hidden) gpsOnPoint(pos);
    },
    () => {}, // watchPosition handles permission errors and remains active.
    {enableHighAccuracy:true, maximumAge:0, timeout:10000}
  );
}

function trackBreak(a,b) {
  return !!b.segmentStart || Date.parse(b.at) - Date.parse(a.at) > GPS_GAP_MS;
}

// One entry per measured point. Never infer speed across pauses or GPS outages.
function trackAnalysis(pts) {
  const runs = [], turns = [], speeds = [null], breaks = [], suspect = [];
  let start = 0, windowStart = 0, lastTurn = -Infinity;
  const distances = [0];
  for (let i=1; i<pts.length; i++) {
    const p = pts[i], prev = pts[i-1];
    const delta = (Date.parse(p.at)-Date.parse(prev.at))/1000;
    const step = haversineM(prev,p);
    const measured = Number.isFinite(p.speed) && p.speed >= 0;
    const disconnected = trackBreak(prev,p);
    const jump = !disconnected && (delta <= 0 || (delta > 0 && step > Math.max(4,delta*(measured ? 10 : MAX_INFERRED_MPS))));
    if (jump) suspect.push(i);
    if (disconnected || jump) {
      start = windowStart = i;
      distances[i] = 0;
      speeds.push(null);
      breaks.push(i);
      lastTurn = -Infinity;
      continue;
    }
    distances[i] = distances[i-1] + step;
    // Fall back to a short rolling window for devices without velocity and older diaries.
    while (windowStart < i-1 && Date.parse(p.at)-Date.parse(pts[windowStart+1].at) >= 5000) windowStart++;
    const seconds = (Date.parse(p.at)-Date.parse(pts[windowStart].at))/1000;
    const speed = measured ? p.speed :
      seconds > 0 ? (distances[i]-distances[windowStart])/seconds : null;
    const kmh = speed == null || speed > (measured ? 10 : MAX_INFERRED_MPS) ? null : speed * 3.6;
    speeds.push(kmh);
    const band = kmh == null ? 3 : kmh < 2 ? 0 : kmh < 5 ? 1 : 2;
    const run = runs.at(-1);
    if (run && run.band === band && run.end === i-1) run.end = i;
    else runs.push({from:i-1,end:i,band});

    if (kmh == null) { start = i; continue; }
    // Compare both legs over several metres to reject small heading changes.
    let j = i-1;
    while (j > start && distances[i]-distances[j] < 5) j--;
    if (j <= start || distances[i]-distances[j] < 5 || distances[j]-lastTurn < 10) continue;
    let k = j-1;
    while (k > start && distances[j]-distances[k] < 5) k--;
    const a = haversineM(pts[k],pts[j]), b = haversineM(pts[j],p);
    if (a < 4 || b < 4) continue;
    const c = haversineM(pts[k],p);
    if ((c*c-a*a-b*b)/(2*a*b) < -0.78) {
      turns.push(j);
      lastTurn = distances[j];
    }
  }
  return {runs,turns,speeds,breaks,suspect};
}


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
    if ('wakeLock' in navigator && !GPS.wakeLock) {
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
  if (!window.nativeWalk && document.visibilityState === 'visible' && GPS.active && !GPS.paused) {
    gpsRequestWakeLock();
    refreshGpsFix(true);
  }
});

/* ---------------- 开始 / 结束 ---------------- */
function draftKey() { return 'draft-' + walkOwner(); }

function gpsSnapshot() {
  return {
    id: draftKey(), owner: GPS.owner, draft: true, checkpoint: Date.now(), nativeRunning: !GPS.paused, elapsed: gpsElapsedMs(),
    route_id: GPS.routeId, started_at: new Date(GPS.startedAt).toISOString(),
    distance_m: GPS.distanceM, points: GPS.points, photos: GPS.photos.slice(),
    note: GPS.title, mood: state.mood,
    weather: state.weather ? [state.weather.forecast, state.weather.airC != null ? Math.round(state.weather.airC) + '°C' : ''].join(' ').trim() : null
  };
}

function saveDraft() {
  if (!GPS.active || GPS.batching || (!GPS.points.length && !window.nativeWalk)) return Promise.resolve();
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
  GPS.lastFixAt = 0;
  GPS.retriedAt = 0;
  GPS.lastStationary = null;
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
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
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
  if (!draft && !window.nativeWalk) {
    const perm = await gpsCheckPermission();
    if (generation !== GPS.generation) return;
    if (!perm.ok) throw new Error(perm.reason);
  }
  Object.assign(GPS, {
    owner: walkOwner(), active: true, paused: true, breakSegment: false, lastStationary: null, points: draft?.points || [],
    startedAt: draft ? Date.parse(draft.started_at) : Date.now(), elapsed: draft?.elapsed || 0,
    distanceM: draft?.distance_m || 0, photos: draft?.photos || [], error: null,
    title: draft?.note || '', routeId: draft?.route_id || routeId
  });
  if (window.nativeWalk) await window.nativeWalk.start(draft);
  else if (!draft) watchWalk();
}

function gpsOnPoint(pos) {
  if (!GPS.active || GPS.paused) return;
  const c = pos.coords;
  if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
  if (c.accuracy > GPS_MIN_ACCURACY) {
    GPS.error = '信号弱，等待更准确的定位';
    gpsOnUpdate();
    return;
  }
  const time = pos.timestamp || Date.now();
  if (time <= GPS.lastFixAt) return;
  const p = {
    lat:c.latitude, lng:c.longitude, accuracy:c.accuracy || null,
    speed:Number.isFinite(c.speed) && c.speed >= 0 &&
      (c.speedAccuracy == null || (c.speedAccuracy >= 0 && c.speedAccuracy <= 1.5)) ? c.speed : null,
    at:new Date(time).toISOString()
  };
  const prev = GPS.points.at(-1);
  const gap = prev && time - GPS.lastFixAt > GPS_GAP_MS;
  if (!prev || GPS.breakSegment || gap) {
    p.segmentStart = !!prev;
    GPS.breakSegment = false;
  } else {
    const step = haversineM(prev,p);
    const seconds = (time - Date.parse(prev.at))/1000;
    if (seconds <= 0) return;
    // Isolated teleports should not add distance or turn a walk into a sprint.
    if (step > Math.max(5, seconds * (p.speed == null ? MAX_INFERRED_MPS : 8))) return;
    const precision = Math.max(p.accuracy || 12, prev.accuracy || 12);
    // A stationary phone can wander several metres even with a good accuracy estimate.
    // Use only reliable native velocity to suppress it. Never shift the anchor to a drifting fix.
    const reliable = Number.isFinite(c.speedAccuracy) && c.speedAccuracy >= 0 && c.speedAccuracy <= 0.5 && p.speed != null;
    if (reliable && p.speed < 0.18) {
      GPS.lastStationary = {...prev, speed:0, at:p.at};
      GPS.lastFixAt = time;
      return;
    }
    if (reliable && step > Math.max(4, seconds * (p.speed + 1.8) + 1)) return;
    const minStep = precision <= 6 ? (p.speed == null ? 2 : reliable ? 0.85 : 1.25) : Math.min(7,precision * 0.28);
    const still = p.speed != null && p.speed < 0.15;
    if (step < (still ? Math.max(minStep,precision) : minStep)) {
      GPS.lastStationary = p;
      GPS.lastFixAt = time;
      if (GPS.error) { GPS.error = null; gpsOnUpdate(); }
      return;
    }
    // Resume from the last actual stationary fix after a long sniff stop.
    if (seconds * 1000 > GPS_GAP_MS && GPS.lastStationary) {
      GPS.points.push({...GPS.lastStationary,segmentStart:true});
      GPS.distanceM += haversineM(GPS.lastStationary,p);
    } else GPS.distanceM += step;
  }
  GPS.lastStationary = null;
  GPS.lastFixAt = time;
  GPS.points.push(p);
  GPS.error = null;
  if (GPS.batching) return;
  if (!prev || p.segmentStart || GPS.points.length % 5 === 0) saveDraft();
  gpsOnUpdate();
}

async function gpsStop(title, autoQueued = false) {
  if (!GPS.active || !GPS.points.length) throw new Error('还没有位置，无法保存轨迹。');
  pauseWalk();
  const rec = gpsSnapshot();
  const localId = 'local-' + (crypto.randomUUID?.() || (GPS.startedAt + '-' + Math.random().toString(36).slice(2)));
  const row = await TrackStore.saveLocal({
    ...rec, id: localId, draft: false, autoQueued, note: title || null,
    ended_at: new Date().toISOString(), minutes: Math.max(1, Math.round(rec.elapsed / 60000)),
    distance_m: Math.round(rec.distance_m)
  });
  GPS.active = false;
  if (window.nativeWalk) await window.nativeWalk.clear().catch(()=>{});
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
window.addEventListener('pagehide', () => { if (GPS.active && !window.nativeWalk) pauseWalk(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && GPS.active) saveDraft();
});

/* ---------------- 读回一条轨迹 ---------------- */
async function loadTrackPoints(trackId) {
  if (!account.sb) return [];
  const points = [];
  // Fetch by seq, including tracks longer than Supabase's response row limit.
  for (;;) {
    const { data, error } = await account.sb.from('track_points')
      .select('seq,lat,lng,at,accuracy_m,speed_mps')
      .eq('track_id',trackId).gt('seq',points.at(-1)?.seq ?? -1)
      .order('seq',{ascending:true}).limit(500);
    if (error) throw error;
    if (!data?.length) break;
    for (const p of data) {
      const prev = points.at(-1);
      points.push({seq:p.seq,lat:p.lat,lng:p.lng,at:p.at,accuracy:p.accuracy_m,
        speed:p.speed_mps,segmentStart:!!prev && p.seq !== prev.seq+1});
    }
    if (data.length < 500) break;
  }
  return points;
}
