/* =========================================================
   journal.js — 打卡 / 个人页 / 地点标记
   ---------------------------------------------------------
   三张表：
     walks     每天遛狗记录（路线、时长、心情、天气、备注）
     profiles  个人与狗的资料 + 照片路径
     spots     路线上的地点照片与标记（可公开推荐）

   照片存在 Storage 的 walk-photos 桶，路径 <uid>/<文件名>。
   全部操作在未登录时静默降级，不影响本地浏览。
   ========================================================= */

const journal = {
  walks: [],
  profile: null,
  spots: [],          // 当前路线的标记
  loaded: false,
  busy: false
};

const PHOTO_BUCKET = 'walk-photos';

/* ---------------- 工具 ---------------- */
function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  const now = new Date();
  const diff = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (diff === 0) return uiText('今天');
  if (diff === 1) return uiText('昨天');
  if (english()) return diff>1 && diff<7 ? `${diff} days ago` : d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  if (diff > 1 && diff < 7) return `${diff} 天前`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function routeById(id) {
  return (typeof ROUTES !== 'undefined' ? ROUTES : []).find(r => r.id === id) || null;
}

/* 把 storage 路径变成可访问 URL */
function photoURL(path) {
  if (!path) return '';
  if (/^https?:/.test(path)) return path;
  const cfg = typeof cloudConfig === 'function' ? cloudConfig() : null;
  if (!cfg) return '';
  return `${cfg.url}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

/* 压缩图片再上传：手机原图 5MB 太大，压到 1600px / ~300KB */
async function compressImage(file, maxSide = 1600, quality = 0.82) {
  const bitmap = await createImageBitmap(file);
  let { width, height } = bitmap;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFAF4';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close && bitmap.close();

  return await new Promise(resolve => {
    canvas.toBlob(b => resolve(b), 'image/jpeg', quality);
  });
}

/* ---------------- 读取 ---------------- */
async function loadWalks() {
  if (!account.sb || !account.user) { journal.walks = []; return; }
  const owner = walkOwner();
  const { data, error } = await account.sb
    .from('walks')
    .select('*').eq('user_id', owner)
    .order('walked_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) { console.warn('loadWalks', error.message); return; }
  if (owner !== walkOwner()) return;
  journal.walks = data || [];
  journal.loaded = true;
}

async function loadProfile() {
  const owner = walkOwner();
  // 未登录时，从 localStorage 组装一份本地 profile，让整站共用 journal.profile
  if (!account.sb || !account.user) {
    try {
      journal.profile = {
        display_name: walkStorage.getItem('walk:display_name') || '',
        dog_name: walkStorage.getItem('walk:dog_name') || '',
        dog_sex: walkStorage.getItem('walk:dog_sex') || 'other',
        dog_breed: walkStorage.getItem('walk:dog_breed') || '',
        dog_weight: Number(walkStorage.getItem('walk:dog_weight')) || null,
        dog_birth: walkStorage.getItem('walk:dog_birth') || null,
        bio: walkStorage.getItem('walk:dog_bio') || ''
      };
    } catch {
      journal.profile = null;
    }
    return;
  }
  const { data, error } = await account.sb
    .from('profiles')
    .select('*')
    .eq('id', account.user.id)
    .maybeSingle();
  if (error) { console.warn('loadProfile', error.message); return; }
  if (owner !== walkOwner()) return;
  journal.profile = data || null;
  // 本机存过生日但云端还没有这一列时，用本地值补上
  try {
    const lb = walkStorage.getItem('walk:dog_birth');
    if (lb && journal.profile && !journal.profile.dog_birth) journal.profile.dog_birth = lb;
  } catch {}
  // 本地也保留一份，供未登录 / pronoun 使用
  if (journal.profile && journal.profile.dog_sex) {
    try { walkStorage.setItem('walk:dog_sex', journal.profile.dog_sex); } catch {}
  }
  if (journal.profile && journal.profile.dog_name) {
    try { walkStorage.setItem('walk:dog_name', journal.profile.dog_name); } catch {}
  }
  if (journal.profile && journal.profile.dog_birth) {
    const b = journal.profile.dog_birth;
    const iso = (b instanceof Date)
      ? `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}-${String(b.getDate()).padStart(2, '0')}`
      : String(b).slice(0, 10);
    try { walkStorage.setItem('walk:dog_birth', iso); } catch {}
  }
}

function walkerName() {
  return journal.profile?.display_name || (!account.user && walkStorage.getItem('walk:display_name')) || account.user?.nickname || '';
}

function localDogName() {
  try { return walkStorage.getItem('walk:dog_name') || ''; } catch { return ''; }
}

function localDogPronoun() {
  try {
    const s = walkStorage.getItem('walk:dog_sex');
    return s === 'female' ? '她' : s === 'male' ? '他' : '它';
  } catch { return '它'; }
}

let spotRequest = 0;
async function loadSpots(routeId) {
  const request = ++spotRequest, owner = walkOwner();
  if (!account.sb) { journal.spots = []; return; }
  journal.spots = [];
  let q = account.sb.from('spots').select('*');
  if (routeId) q = q.eq('route_id', routeId);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(200);
  if (error) { console.warn('loadSpots', error.message); return; }
  if (request !== spotRequest || owner !== walkOwner()) return;
  const blocked = store.get("blocked", []);
  journal.spots = (data || []).filter(s => !blocked.includes(s.user_id));
}

/* ---------------- 写入：打卡 ---------------- */
async function addWalk({ routeId, minutes, mood, note, weather, trackId, distanceM }) {
  if (!account.sb || !account.user) throw new Error('先登录才能记到云端。');
  const row = {
    user_id: account.user.id,
    route_id: routeId,
    walked_on: todayISO(),
    minutes: minutes ? Number(minutes) : null,
    mood: mood || null,
    note: note || null,
    weather: weather || null,
    started_at: new Date().toISOString()
  };
  // 关联轨迹，删除记录时能一起清掉
  if (trackId != null) row.track_id = trackId;
  if (distanceM != null) row.distance_m = Math.round(distanceM);

  const { data, error } = await account.sb.from('walks').insert(row).select().single();
  if (error) throw error;
  journal.walks.unshift(data);
  return data;
}

async function deleteWalk(id) {
  if (!account.sb || !account.user) throw new Error('未登录。');

  // 先看这条记录有没有关联轨迹，有就一起删干净
  const w = (journal.walks || []).find(x => x.id === id);
  const trackId = w && w.track_id;

  if (trackId) {
    // track_points 由外键 cascade 连带删除
    const { error: te } = await account.sb.from('tracks').delete()
      .eq('id', trackId).eq('user_id', account.user.id);
    if (te) console.warn('deleteWalk track', te.message);
  }

  const { error } = await account.sb.from('walks').delete()
    .eq('id', id).eq('user_id', account.user.id);
  if (error) throw error;
  journal.walks = journal.walks.filter(w2 => w2.id !== id);
}

/* ---------------- 写入：个人资料 ---------------- */
async function saveProfile(patch) {
  if (!account.sb || !account.user) throw new Error('先登录才能保存。');
  const row = { id: account.user.id, ...patch, updated_at: new Date().toISOString() };
  const { data, error } = await account.sb
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select()
    .single();
  if (error) throw error;
  journal.profile = data;
  return data;
}

/* ---------------- 写入：照片 ---------------- */
async function uploadPhoto(file, name = 'photo') {
  if (!account.sb || !account.user) throw new Error('先登录才能上传照片。');
  const blob = await compressImage(file);
  if (!blob) throw new Error('这张图读不出来，换一张试试。');

  const ext = 'jpg';
  const path = `${account.user.id}/${name}-${crypto.randomUUID()}.${ext}`;

  const { error } = await account.sb.storage
    .from(PHOTO_BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

async function removePhoto(path) {
  if (!account.sb || !path) return;
  try { await account.sb.storage.from(PHOTO_BUCKET).remove([path]); } catch {}
}

/* ---------------- 写入：地点标记 ---------------- */
async function addSpot({ routeId, name, kind, note, file, shared, lat=null, lng=null }) {
  const owner=walkOwner();
  if (!account.sb || !account.user) throw new Error('先登录才能标记。');
  let path = null;
  if (file && !shared) throw new Error('私人照片请在散步时拍摄，保存在本机。');
  if (file) path = await uploadPhoto(file, 'spot');
  if(owner!==walkOwner()) { if(path)await removePhoto(path);throw Error('Account changed'); }

  const row = {
    user_id: account.user.id,
    route_id: routeId, lat, lng,
    name: name || null,
    kind: kind || 'photo',
    note: note || null,
    photo_path: path,
    shared: shared === true
  };
  const { data, error } = await account.sb.from('spots').insert(row).select().single();
  if (error) {
    if (path) await removePhoto(path);
    throw error;
  }
  if(owner===walkOwner() && routeId!=='discover-v1' && state.route?.id===routeId)journal.spots.unshift(data);
  return data;
}

async function deleteSpot(id, selected) {
  if (!account.sb || !account.user) throw new Error('未登录。');
  const spot = selected || journal.spots.find(s => s.id === id);
  const { error } = await account.sb.from('spots').delete()
    .eq('id', id).eq('user_id', account.user.id);
  if (error) throw error;
  if (spot) await Promise.all(Community.paths(spot).map(removePhoto));
  journal.spots = journal.spots.filter(s => s.id !== id);
}

/* ---------------- 汇总 ---------------- */
function walkStats() {
  const tracks = trackList.map(t => ({
    route_id: t.route_id, minutes: t.minutes, walked_on: isoDate(new Date(t.started_at))
  }));
  const w = [...tracks, ...journal.walks.filter(w => !w.track_id)];
  const totalMin = w.reduce((a, x) => a + (x.minutes || 0), 0);
  const days = new Set(w.map(x => x.walked_on));
  const routes = new Set(w.map(x => x.route_id).filter(Boolean));

  // 连续天数
  let streak = 0;
  const d = new Date();
  for (;;) {
    const iso = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (days.has(iso)) { streak++; d.setDate(d.getDate() - 1); }
    else if (streak === 0 && iso === todayISO()) { d.setDate(d.getDate() - 1); }
    else break;
  }

  return {
    count: w.length,
    totalMin,
    dayCount: days.size,
    routeCount: routes.size,
    streak,
    last: w[0] || null
  };
}

function moodLabel(id) {
  const m = (typeof MOODS !== 'undefined' ? MOODS : []).find(x => x.id === id);
  return m ? m.label : '';
}

const SPOT_KINDS = [
  { id: 'photo', label: '好拍照',   icon: 'map' },
  { id: 'water', label: '有水碗',   icon: 'drop' },
  { id: 'shade', label: '阴凉处',   icon: 'leaf' },
  { id: 'cafe',  label: '能坐下',   icon: 'cup' },
  { id: 'view',  label: '值得看',   icon: 'nav' },
  { id: 'warning', label: '注意',   icon: 'alert' }
];

function spotKind(id) {
  return SPOT_KINDS.find(k => k.id === id) || SPOT_KINDS[0];
}
