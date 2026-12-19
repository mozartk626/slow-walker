// Persist in-progress walks locally. Only completed walks are eligible for sync.
const GPS = {
  active: false, paused: false, generation: 0, photos: [], photoPoints: [], elapsed: 0,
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

// A pair of zero-speed fixes at exactly the same anchor survives cloud sync.
// A real outage or a manual resume always carries a segment boundary.
function heldPosition(a,b) {
  return !b.segmentStart && a.speed === 0 && b.speed === 0 &&
    Number.isFinite(a.lat) && a.lat === b.lat && a.lng === b.lng &&
    Date.parse(b.at) - Date.parse(a.at) >= 8000;
}

function trackBreak(a,b) {
  return !!b.segmentStart || (!heldPosition(a,b) && Date.parse(b.at) - Date.parse(a.at) > GPS_GAP_MS);
}

// Stabilize speed only within a continuous leg. A short median window resists
// isolated velocity spikes. Use a wider window when location uncertainty is high.
function smoothWalkSpeeds(pts, raw) {
  const times = pts.map(p => Date.parse(p.at));
  return raw.map((speed,i) => {
    if (speed == null || !Number.isFinite(times[i])) return speed;
    const weak = pts[i].accuracy > 8;
    const radius = weak ? 14000 : 6000;
    let a=i,b=i;
    while (a>0 && raw[a-1]!=null && times[i]-times[a-1]<=radius && i-a<24) a--;
    while (b+1<raw.length && raw[b+1]!=null && times[b+1]-times[i]<=radius && b-i<24) b++;
    if (b-a < (weak ? 2 : 4)) return speed;
    const sorted=raw.slice(a,b+1).sort((x,y)=>x-y);
    const mid=sorted.length>>1;
    const median=(sorted[mid]+sorted[(sorted.length-1)>>1])/2;
    let sum=0, weight=0;
    for (let j=a;j<=b;j++) {
      const w=1-.65*Math.abs(times[j]-times[i])/radius;
      const limit=weak ? 1 : 1.8;
      sum += w*Math.min(median+limit,Math.max(median-limit,raw[j]));
      weight += w;
    }
    return sum/weight;
  });
}

// Old diaries store only a segment boundary. Identify a likely pause only
// when a single long break closely accounts for the time removed by the timer.
function walkIntervals(pts,rec) {
  const gaps=pts.map((p,i)=>i ? (Date.parse(p.at)-Date.parse(pts[i-1].at))/1000 : 0);
  const pauses=new Set(), inferred=new Set();
  pts.forEach((p,i)=>{ if (i && p.segmentStart && p.resumed) pauses.add(i); });
  const elapsed=rec.elapsed>0 ? rec.elapsed/1000 : rec.minutes*60;
  const wall=(Date.parse(rec.ended_at)-Date.parse(rec.started_at))/1000;
  const idle=wall-elapsed;
  if (!pauses.size && elapsed>0 && idle>=60 && rec.pauseFormat!==1) {
    const candidates=gaps.flatMap((gap,i)=>pts[i].segmentStart && gap>=60 &&
      Math.abs(gap-idle)<=Math.min(gap*.15,rec.elapsed>0?35:60) ? [i] : []);
    if(candidates.length===1) { pauses.add(candidates[0]); inferred.add(candidates[0]); }
  }
  const intervals=gaps.filter((gap,i)=>i && !pauses.has(i) && !heldPosition(pts[i-1],pts[i]) && Number.isFinite(gap) && gap>=0);
  return {pauses,inferred,intervals};
}

// One entry per measured point. Never infer speed across pauses or GPS outages.
function trackAnalysis(pts) {
  const stops = new Map();
  const runs = [], turns = [], speeds = [null], breaks = [], suspect = [];
  let start = 0, windowStart = 0, lastTurn = -Infinity;
  const distances = [0];
  for (let i=1; i<pts.length; i++) {
    const p = pts[i], prev = pts[i-1];
    const delta = (Date.parse(p.at)-Date.parse(prev.at))/1000;
    const step = haversineM(prev,p);
    if (heldPosition(prev,p)) {
      stops.set(i,Math.round(delta));
      speeds.push(null);
      speeds[i-1] = null;
      windowStart = i;
      distances[i] = distances[i-1];
      continue;
    }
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
  const filtered=smoothWalkSpeeds(pts,speeds);
  for (const i of stops.keys()) filtered[i-1] = filtered[i] = 0;
  const boundaries=new Set(breaks);
  for(let i=1;i<filtered.length;i++) {
    if(boundaries.has(i)) continue;
    const kmh=filtered[i];
    const band = kmh == null ? 3 : kmh < 2 ? 0 : kmh < 5 ? 1 : 2;
    const run = runs.at(-1);
    if (run && run.band === band && run.end === i-1) run.end = i;
    else runs.push({from:i-1,end:i,band});

  }
  return {runs,turns,speeds:filtered,breaks,suspect,stops};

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
    guide:GPS.guide, pauseFormat:1, id: draftKey(), owner: GPS.owner, draft: true, checkpoint: Date.now(), nativeRunning: !GPS.paused, elapsed: gpsElapsedMs(),
    route_id: GPS.routeId, started_at: new Date(GPS.startedAt).toISOString(),
    distance_m: GPS.distanceM, points: GPS.points, photos: GPS.photos.slice(), photoPoints: GPS.photoPoints.slice(),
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
    owner: walkOwner(), active: true, paused: true, motionState:null, stillAt:0, breakSegment: false, lastStationary: null, points: draft?.points || [],
    startedAt: draft ? Date.parse(draft.started_at) : Date.now(), elapsed: draft?.elapsed || 0,
    distanceM: draft?.distance_m || 0, photos: draft?.photos || [], photoPoints: draft?.photoPoints || [], error: null,
    title: draft?.note || '', routeId: draft?.route_id || routeId
  });
  if (window.nativeWalk) await window.nativeWalk.start(draft);
  else if (!draft) watchWalk();
}

// Both inputs use metres per second. Motion is optional; never assume a
// particular stride length, and never add pedometer distance on top of GPS.
function walkVelocity(c) {
  const gps = Number.isFinite(c.speed) && c.speed >= 0 &&
    (c.speedAccuracy == null || (c.speedAccuracy >= 0 && c.speedAccuracy <= 1.5)) ? c.speed : null;
  const motion = c.motionSpeed;
  if (!Number.isFinite(motion) || motion < 0 || motion > 5.5) return gps;
  if (motion === 0) return 0;
  if (gps == null) return motion;
  const strong = c.accuracy <= 8 && c.speedAccuracy >= 0 && c.speedAccuracy <= .5;
  if (strong) return gps * .8 + motion * .2;
  const weight = c.accuracy > 20 ? .1 : .25;
  return motion + weight * Math.max(-.9, Math.min(.9, gps-motion));
}

// Require repeated still readings. Keep only the first and most recent
// confirmed time so a long stop adds neither distance nor hundreds of points.
function recordStill(prev,p,time) {
  if (!GPS.hold || time - GPS.stillAt > 6000) GPS.hold = {start:time};
  const hold = GPS.hold;
  GPS.stillAt = GPS.lastFixAt = time;
  GPS.motionState = 'still';
  GPS.lastStationary = {...prev,speed:0,at:p.at,segmentStart:false,resumed:false};
  GPS.error = null;
  if (time - hold.start < 8000) return;
  if (!hold.saved) {
    GPS.points.push({...GPS.lastStationary,at:new Date(hold.start).toISOString()},GPS.lastStationary);
    hold.saved = true;
  } else {
    GPS.points[GPS.points.length-1] = GPS.lastStationary;
  }
  if (!GPS.batching && (!hold.savedAt || time - hold.savedAt >= 15000)) {
    hold.savedAt = time;
    saveDraft();
    gpsOnUpdate();
  }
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
    speed:walkVelocity(c),
    at:new Date(time).toISOString()
  };
  const prev = GPS.points.at(-1);
  const gap = prev && time - GPS.lastFixAt > GPS_GAP_MS;
  const walking = Number.isFinite(c.motionSpeed) && c.motionSpeed > 0 && c.motionSpeed <= 5.5;
  GPS.motionState = c.motionSpeed === 0 ? 'still' : walking ? 'walking' : null;
  if (GPS.breakSegment || gap || !prev) GPS.stillAt = 0;
  if (!prev || GPS.breakSegment || gap) {
    GPS.hold = null;
    p.segmentStart = !!prev;
    p.resumed = !!prev && !!GPS.breakSegment;
    GPS.breakSegment = false;
  } else {
    const step = haversineM(prev,p);
    const seconds = (time - Date.parse(prev.at))/1000;
    const reliable = Number.isFinite(c.speedAccuracy) && c.speedAccuracy >= 0 &&
      c.speedAccuracy <= .5 && Number.isFinite(c.speed) && c.speed >= 0;
    // Web Geolocation lacks native motion and speed uncertainty. Require
    // repeated fixes near the same anchor, tighter still if speed is absent.
    const webStill = !window.nativeWalk && c.speedAccuracy == null && !walking &&
      p.accuracy > 0 && p.accuracy <= 20 &&
      (p.speed == null ? step <= 1.5 : p.speed < .18 && step <= Math.min(5,p.accuracy));
    if (webStill || GPS.motionState === 'still' || (reliable && !walking && p.speed != null && p.speed < .18)) {
      recordStill(prev,p,time);
      return;
    }
    GPS.hold = null;
    // Only the time since we last confirmed a stop can support movement.
    const movingSeconds = GPS.stillAt ? (time - GPS.stillAt)/1000 : seconds;
    if (!walking && GPS.stillAt && step > Math.max(5, movingSeconds * MAX_INFERRED_MPS)) return;
    if (walking && step > Math.max(4,(c.motionSpeed + 1.0)*movingSeconds + 1)) return;
    if (seconds <= 0) return;
    // Isolated teleports should not add distance or turn a walk into a sprint.
    if (step > Math.max(5, seconds * (p.speed == null ? MAX_INFERRED_MPS : 8))) return;
    const precision = Math.max(p.accuracy || 12, prev.accuracy || 12);
    // Weak positions can zigzag faster than the reported walking speed.
    // Reject the fix, not the next genuine turn, and never bridge a long gap.
    if (precision > 8 && !walking && p.speed != null &&
        step > Math.max(4, (p.speed + 1.1) * movingSeconds + 1)) return;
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
      GPS.points.push({...GPS.lastStationary,segmentStart:true,resumed:false});
      GPS.distanceM += haversineM(GPS.lastStationary,p);
    } else GPS.distanceM += step;
  }
  GPS.lastStationary = null;
  GPS.stillAt = 0;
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
  GPS.points = []; GPS.photos = []; GPS.photoPoints = []; GPS.startedAt = null;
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
        speed:p.speed_mps,segmentStart:!!prev && p.seq !== prev.seq+1,
        resumed:!!prev && p.seq === prev.seq+3});
    }
    if (data.length < 500) break;
  }
  return points;
}
