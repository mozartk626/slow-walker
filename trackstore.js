/* =========================================================
   trackstore.js — 轨迹的本地存储 + 云端桥接
   ---------------------------------------------------------
   解决的问题：
     以前只有登录用户才能存轨迹，没登录走一小时关掉页面就全没了。

   做法：
     所有轨迹先写 IndexedDB（永远成功，不依赖网络/登录）。
     登录后可以一键把本地轨迹同步到 Supabase。
     读取时把「云端 tracks」和「本地 tracks」合并成一个列表，
     用 id 前缀区分：cloud-12 / local-1750000000000。

   数据形状（本地一条）：
     {
       id: 'local-...',          // 本地主键
       route_id, started_at, ended_at,
       minutes, distance_m, point_count, note, mood, weather,
       points: [{lat,lng,at}],   // 逐点
       syncedTrackId: null       // 同步到云端后的 tracks.id
     }
   ========================================================= */

const TrackStore = (() => {
  const DB_NAME = 'slowwalker';
  const DB_VERSION = 1;
  const STORE = 'tracks';
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('no indexedDB')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const s = db.createObjectStore(STORE, { keyPath: 'id' });
          s.createIndex('started_at', 'started_at');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(e => { dbPromise = null; throw e; });
    return dbPromise;
  }

  function tx(mode, fn) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let out;
      try { out = fn(store); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  /* ---------- 写 ---------- */
  async function saveLocal(rec) {
    const id = rec.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const row = {
      draft: !!rec.draft, elapsed: rec.elapsed || 0,
      id, owner: rec.owner || walkOwner(),
      photos: rec.photos || [],
      route_id: rec.route_id || null,
      started_at: rec.started_at,
      ended_at: rec.ended_at || null,
      minutes: rec.minutes || 0,
      distance_m: rec.distance_m || 0,
      point_count: rec.point_count || (rec.points ? rec.points.length : 0),
      note: rec.note || null,
      mood: rec.mood || null,
      weather: rec.weather || null,
      points: (rec.points || []).map(p => ({ lat: p.lat, lng: p.lng, at: p.at, speed: p.speed ?? null, accuracy: p.accuracy ?? null, segmentStart: !!p.segmentStart })),
      syncedTrackId: rec.syncedTrackId || null,
      savedAt: Date.now()
    };
    await tx('readwrite', s => s.put(row));
    return row;
  }

  async function markSynced(localId, cloudId) {
    const row = await getLocal(localId);
    if (!row) return;
    row.syncedTrackId = cloudId;
    await tx('readwrite', s => s.put(row));
  }

  /* ---------- 读 ---------- */
  async function getLocal(id) {
    const row = await tx('readonly', s => s.get(id));
    return row?.owner === walkOwner() ? row : null;
  }

  async function listLocal() {
    const all = await tx('readonly', s => s.getAll());
    return (all || []).filter(r => r.owner === walkOwner() && !r.draft).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));
  }

  async function deleteLocal(id) {
    if (await getLocal(id)) await tx('readwrite', s => s.delete(id));
  }

  /* ---------- 合并云端 + 本地 ---------- */
  // 返回统一形状，列表和详情都用它
  async function listAll() {
    let cloud = [];
    if (typeof account !== 'undefined' && account.sb && account.user) {
      try {
        const { data, error } = await account.sb
          .from('tracks')
          .select('id,route_id,started_at,ended_at,minutes,distance_m,point_count,mood,weather,note')
          .eq('user_id', account.user.id).not('ended_at', 'is', null)
          .order('started_at', { ascending: false })
          .limit(200);
        if (!error) cloud = (data || []).map(t => ({
          ...t,
          uid: `cloud-${t.id}`,
          source: 'cloud',
          note: t.note
        }));
      } catch (e) {
        console.warn('listAll cloud', e && e.message);
      }
    }

    let local = [];
    try {
      local = (await listLocal()).map(t => ({
        id: t.syncedTrackId || t.id,
        localId: t.id,
        route_id: t.route_id,
        started_at: t.started_at,
        ended_at: t.ended_at,
        minutes: t.minutes,
        distance_m: t.distance_m,
        point_count: t.point_count,
        mood: t.mood,
        weather: t.weather,
        note: t.note,
        uid: t.id,
        source: 'local',
        syncedTrackId: t.syncedTrackId, photos: t.photos,
        synced: !!t.syncedTrackId,
        points: t.points
      }));
    } catch (e) {
      console.warn('listAll local', e && e.message);
    }

    // 本地里已经同步过的，云端也有，只保留云端那份，避免重复
    const cloudIds = new Set(cloud.map(c => String(c.id)));
    for (const t of cloud) {
      const copy = local.find(l => String(l.syncedTrackId) === String(t.id));
      if (copy) { t.photos = copy.photos; t.localId = copy.localId; t.points = copy.points; }
    }
    const localOnly = local.filter(l => !l.syncedTrackId || !cloudIds.has(String(l.syncedTrackId)));

    return [...cloud, ...localOnly].sort((a, b) =>
      String(b.started_at).localeCompare(String(a.started_at))
    );
  }

  /* ---------- 取某一条的逐点 ---------- */
  async function pointsOf(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.points) && rec.points.length) {
      return rec.points.map((p, i) => ({ seq: i, lat: p.lat, lng: p.lng, at: p.at, speed: p.speed ?? null, accuracy: p.accuracy ?? null, segmentStart: !!p.segmentStart }));
    }
    if (typeof loadTrackPoints === 'function' && rec.id != null) {
      return loadTrackPoints(rec.id).catch(() => []);
    }
    return [];
  }

  /* ---------- 同步本地到云端 ---------- */
  async function syncToCloud(onlyId = null) {
    const owner = walkOwner();
    if (typeof account === 'undefined' || !account.sb || !account.user) {
      throw new Error('先登录才能同步到云端。');
    }
    const rows = await listLocal();
    const pending = rows.filter(r => !r.syncedTrackId && (!onlyId || r.id === onlyId));
    let done = 0, failed = 0;

    for (const r of pending) {
      if (owner !== walkOwner()) break;
      let inserted;
      try {
        const { data, error } = await account.sb.from('tracks').insert({
          user_id: owner,
          route_id: r.route_id,
          started_at: r.started_at,
          ended_at: r.ended_at,
          minutes: r.minutes,
          distance_m: r.distance_m,
          point_count: r.point_count,
          mood: r.mood,
          weather: r.weather,
          note: r.note
        }).select().single();
        if (error) throw error;

        const tid = inserted = data.id;
        const pts = r.points || [];
        // Leave one unused sequence number at each pause, without a schema migration.
        let seq = -1;
        // 分批写点，避免单次请求过大
        for (let i = 0; i < pts.length; i += 200) {
          const chunk = pts.slice(i, i + 200).map(p => ({
            track_id: tid,
            user_id: owner,
            seq: (seq += p.segmentStart && seq >= 0 ? 2 : 1),
            accuracy_m: p.accuracy ?? null,
            speed_mps: p.speed ?? null,
            lat: p.lat,
            lng: p.lng,
            at: p.at
          }));
          const { error: pe } = await account.sb.from('track_points').insert(chunk);
          if (pe) throw pe;
        }

        await markSynced(r.id, tid);
        done++;
      } catch (e) {
        if (inserted) await account.sb.from('tracks').delete().eq('id', inserted).eq('user_id', owner).then(()=>{},()=>{});
        console.warn('sync one', e && e.message);
        failed++;
      }
    }
    return { done, failed, total: pending.length };
  }

  async function pendingCount() {
    try {
      const rows = await listLocal();
      return rows.filter(r => !r.syncedTrackId).length;
    } catch { return 0; }
  }

  return {
    saveLocal, markSynced, getLocal, listLocal, deleteLocal,
    listAll, pointsOf, syncToCloud, pendingCount
  };
})();

/* 删除一条轨迹 —— 云端和本地都清干净
   rec 可以来自列表（uid + source），也可以来自刚走完的回顾页（localId / id）。
   云端删成功后返回 { removedFromCloud: true }，调用方可以据此判断。 */
async function deleteTrack(rec) {
  if (!rec) return { removedFromCloud: false };

  // 1) 本地：按 localId 删；列表里的本机记录 uid 就是本地主键
  const localKeys = new Set();
  if (rec.localId) localKeys.add(String(rec.localId));
  if (rec.source === 'local' && rec.uid && String(rec.uid).startsWith('local-')) localKeys.add(String(rec.uid));
  if (rec.source === 'local' && rec.id && String(rec.id).startsWith('local-')) localKeys.add(String(rec.id));
  // 已同步的本地副本（syncedTrackId 指向云端 id）也要跟着删，否则会以「本机」身份再冒出来
  if (rec.source === 'cloud' && rec.id != null) {
    try {
      const rows = await TrackStore.listLocal();
      (rows || []).forEach(r => {
        if (r.syncedTrackId != null && String(r.syncedTrackId) === String(rec.id)) localKeys.add(String(r.id));
      });
    } catch {}
  }
  for (const k of localKeys) {
    await TrackStore.deleteLocal(k).catch(() => {});
  }

  // 2) 云端：先删逐点（防止 RLS 没给 cascade 权限时残留），再删 tracks
  const cloudId = (rec.source === 'cloud') ? rec.id
    : (rec.id != null && !String(rec.id).startsWith('local-') ? rec.id : null);

  if (cloudId != null && account.sb && account.user) {
    const { error: pe } = await account.sb.from('track_points').delete()
      .eq('track_id', cloudId).eq('user_id', account.user.id);
    if (pe) console.warn('deleteTrack points', pe.message);

    const { error } = await account.sb.from('tracks').delete()
      .eq('id', cloudId).eq('user_id', account.user.id);
    if (error) throw error;
    return { removedFromCloud: true };
  }

  return { removedFromCloud: false };
}

/* 删除一条 walks 记录（出门记录卡片） */
async function deleteWalkAndTrack(walkId) {
  await deleteWalk(walkId);
}
