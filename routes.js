/* =========================================================
   routes.js — 路线：云端读取 + 自建路线 + 离家距离
   ---------------------------------------------------------
   路线数据现在有两层：

     ROUTES     内存里的「当前可用路线」，渲染都用它
                启动时 = data.js 的内置种子
                之后 = 云端 routes 表里的【内置路线 + 自己的路线】覆盖上去

   读失败（离线 / 表还没建）就继续用内置种子，不让首页空掉。

   自建路线来源：走完一条 GPS 轨迹，在回顾页点「存成路线」。
   存到 routes 表（source='track'），本机也存一份，
   这样没登录的人走完也能有自己的路线。

   隐私（第二轮评审 #9）：
     · 自建路线一律 shared = false，只有本人看得到（RLS: routes read own）
     · 未登录只能读到 source = 'seed' 的内置路线（RLS: routes read seed）
     · 客户端再兜一层：refresh() 只认 seed 和自己 user_id 的行，
       就算哪天 RLS 配错了，别人的路线也不会混进推荐里
     · 以后做公开分享，必须用户主动打开；写 shared = true 之前
       先 trimPathEnds(path, 200) 把首尾各裁掉 200m，不暴露家门口
   ========================================================= */

const Routes = (() => {
  const LS_KEY = 'walk:my_routes';

  /* ---------------- 云端行 → 前端路线对象 ---------------- */
  function fromRow(row) {
    return {
      id: row.id,
      title: row.title,
      mood: Array.isArray(row.mood) ? row.mood : [],
      summary: row.summary || '',
      distanceKm: Number(row.distance_km) || 0,
      walkMin: Number(row.walk_min) || 0,
      shadePct: Number(row.shade_pct) || 0,
      offleash: !!row.offleash,
      covered: !!row.covered,
      verified: row.verified === true,
      verifiedAt: row.verified_at || null,
      transit: row.transit || 'none',
      loop: !!row.loop,
      dogsAllowed: row.dogs_allowed || 'full',
      waypoints: Array.isArray(row.waypoints) ? row.waypoints : [],
      water: Array.isArray(row.water) ? row.water.filter(id =>
        WATER.some(point => point.placeId === id && point.bowl === 'confirmed')) : [],
      highlight: row.highlight || null,
      caution: row.caution || null,
      source: row.source || 'seed',
      userId: row.user_id || null,
      trackId: row.track_id || null,
      path: row.path || null,
      shared: row.shared === true,
      mine: row.source === 'track' || row.source === 'manual'
    };
  }

  /* 当前登录用户 id（未登录 = null） */
  function currentUserId() {
    return (typeof account !== 'undefined' && account.user) ? account.user.id : null;
  }

  /* ---------------- 本机自建路线（没登录也能用） ---------------- */
  function readLocal() {
    try {
      const raw = walkStorage.getItem(LS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function writeLocal(list) {
    try { walkStorage.setItem(LS_KEY, JSON.stringify(list)); } catch {}
  }

  function localMine() {
    return readLocal().map(fromRow);
  }

  /* ---------------- 从云端拉 ---------------- */
  async function loadFromCloud() {
    if (typeof account === 'undefined' || !account.sb) return null;
    try {
      const { data, error } = await account.sb
        .from('routes')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(500);
      if (error) { console.warn('routes load', error.message); return null; }
      return (data || []).map(fromRow);
    } catch (e) {
      console.warn('routes load', e && e.message);
      return null;
    }
  }

  /* ---------------- 合并并写回 ROUTES ---------------- */
  // 规则：云端的内置路线（source = 'seed'）用云端版本；
  //       云端里「自己」建的路线（user_id = 当前用户）也并进来；
  //       别人的路线一律不进推荐（不管 shared 是什么）；
  //       内置种子万一云端没有，保留种子兜底。
  async function refresh() {
    const seed = (typeof ROUTES_SEED !== 'undefined') ? ROUTES_SEED : (typeof ROUTES !== 'undefined' ? ROUTES : []);
    const cloud = await loadFromCloud();
    const mineLocal = localMine();
    const me = currentUserId();
    const mineCloud = (cloud || []).filter(r => r.mine && me && r.userId === me);
    const seedsCloud = (cloud || []).filter(r => r.source === 'seed');

    let merged;
    if (cloud && cloud.length) {
      const byId = new Map(seedsCloud.map(r => [r.id, r]));
      // 种子兜底：云端没给的 id 用本地种子
      seed.forEach(r => { if (!byId.has(r.id)) byId.set(r.id, r); });
      // 自己建的路线
      mineCloud.forEach(r => { if (!byId.has(r.id)) byId.set(r.id, r); });
      merged = [...byId.values()];
    } else {
      merged = [...seed];
    }

    // 本机自建的（还没上云，或者根本没登录）
    const have = new Set(merged.map(r => r.id));
    mineLocal.forEach(r => { if (!have.has(r.id)) { merged.push(r); have.add(r.id); } });

    // 写回全局 ROUTES（数组原地替换内容，别的文件按引用读）
    ROUTES.length = 0;
    merged.forEach(r => ROUTES.push(r));
    return ROUTES;
  }

  /* ---------------- 自建路线 ---------------- */
  // 一条轨迹 → 一条路线。距离/时长来自轨迹本身，其余字段默认值。
  function routeFromTrack(rec, title) {
    const uid = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : `t${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
    const distanceM = rec.distance_m != null ? rec.distance_m : (rec.distanceM || 0);
    const minutes = rec.minutes || 0;
    const pts = (rec.points || []).map(p => ({ lat: Number(p.lat), lng: Number(p.lng) })).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    return {
      id: `u-${uid}`,
      source: 'track',
      title: (title || rec.note || '我走的一条').slice(0, 60),
      summary: `你自己走出来的路线，${minutes} 分钟，${(distanceM / 1000).toFixed(2)} km。`,
      mood: rec.mood ? [rec.mood] : [],
      distanceKm: Number((distanceM / 1000).toFixed(2)),
      walkMin: minutes,
      shadePct: 60,
      offleash: false,
      covered: false,
      verified: true,
      verifiedAt: new Date().toISOString().slice(0, 10),
      transit: 'none',
      loop: true,
      dogsAllowed: 'full',
      waypoints: [],
      water: [],
      highlight: null,
      caution: null,
      trackId: rec.id || null,
      path: pts,
      shared: false,
      mine: true
    };
  }

  /* ---------------- 公开分享前裁掉开头和结尾 ---------------- */
  // 一条轨迹的起点/终点通常就是家门口。以后要做公开分享时，
  // 存 shared = true 之前必须先用这个函数把 path 首尾各裁掉 trimM 米（默认 200m）。
  // 做法：沿折线累计距离，丢掉累计距离 < trimM 的点，以及离终点 < trimM 的点。
  function trimPathEnds(path, trimM = 200) {
    const pts = (path || []).filter(p => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));
    if (pts.length < 2) return pts;
    const R = 6371000;
    const rad = d => d * Math.PI / 180;
    const segM = (a, b) => {
      const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    };
    // 累计距离
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + segM(pts[i - 1], pts[i]));
    const total = cum[cum.length - 1];
    if (total <= trimM * 2 + 1) return [];           // 整条都在 200m 内，没东西可公开
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      if (cum[i] >= trimM && (total - cum[i]) >= trimM) out.push({ lat: Number(pts[i].lat), lng: Number(pts[i].lng) });
    }
    return out;
  }

  /* 存成路线：云端（登录时）+ 本机（永远） */
  async function saveFromTrack(rec, title) {
    const r = routeFromTrack(rec, title);

    // 本机先存，保证不丢
    const local = readLocal();
    local.push({
      id: r.id, source: 'track', title: r.title, summary: r.summary,
      mood: r.mood, distance_km: r.distanceKm, walk_min: r.walkMin,
      shade_pct: r.shadePct, offleash: r.offleash, covered: r.covered,
      verified: true, verified_at: r.verifiedAt, transit: r.transit,
      loop: true, dogs_allowed: 'full', waypoints: [], water: [],
      highlight: null, caution: null, track_id: r.trackId,
      path: r.path, shared: false, created_at: new Date().toISOString()
    });
    writeLocal(local);

    // 登录了就顺手上云（失败不影响本机那份）
    let cloudOk = false;
    if (typeof account !== 'undefined' && account.sb && account.user) {
      try {
        const { error } = await account.sb.from('routes').upsert({
          id: r.id,
          user_id: account.user.id,
          source: 'track',
          title: r.title,
          summary: r.summary,
          mood: r.mood,
          distance_km: r.distanceKm,
          walk_min: r.walkMin,
          shade_pct: r.shadePct,
          offleash: r.offleash,
          covered: r.covered,
          verified: true,
          verified_at: r.verifiedAt,
          transit: r.transit,
          loop: true,
          dogs_allowed: 'full',
          waypoints: [],
          water: [],
          highlight: null,
          caution: null,
          track_id: /^\d+$/.test(String(r.trackId)) ? r.trackId : null,
          path: r.path,
          shared: false
        }, { onConflict: 'id' });
        if (!error) cloudOk = true;
        else console.warn('save route', error.message);
      } catch (e) {
        console.warn('save route', e && e.message);
      }
    }

    await refresh();
    return { route: r, cloud: cloudOk };
  }

  /* 删一条自建路线 */
  async function removeRoute(id) {
    writeLocal(readLocal().filter(x => x.id !== id));
    if (typeof account !== 'undefined' && account.sb && account.user) {
      try {
        await account.sb.from('routes').delete().eq('id', id).eq('user_id', account.user.id);
      } catch (e) { console.warn('delete route', e && e.message); }
    }
    await refresh();
  }

  return { refresh, saveFromTrack, removeRoute, fromRow, localMine, trimPathEnds };
})();

/* ---------------- 离家距离 ---------------- */
// 每条路线和「家」的直线距离，用 waypoints 里第一个地点的坐标估算。
// 打车/开车去的那种（transit = grab-*）显示「离家 X km」，走路能到的显示「家门口」。
function routeHomeKm(r) {
  const w = (r.waypoints || [])[0];
  const p = w && typeof PLACES !== 'undefined' ? PLACES[w] : null;
  if (!p || p.lat == null) return null;
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(p.lat - HOME.lat);
  const dLng = toRad(p.lng - HOME.lng);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(HOME.lat)) * Math.cos(toRad(p.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* 「离家 1.2 km」/「家门口」/ null（算不出） */
function homeDistText(r) {
  if (!HOME.configured) return null;
  const km = routeHomeKm(r);
  if (km == null) return null;
  if (km < 0.45) return '家门口';
  if (km < 1) return `离家 ${Math.round(km * 10) * 100} m`;
  return `离家 ${km.toFixed(1)} km`;
}
