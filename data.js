// Seed data for the walk prototype. All distances are real straight-line
// estimates from Jalan Mutiara (249185); walking times assume ~4.3 km/h on a
// leashed medium-large dog plus sniffing overhead.

// 默认家位置（onboarding 里用户确认后会覆盖 HOME 的 lat/lng/label）
const HOME = { lat: 1.2955887, lng: 103.8290996, label: 'Jalan Mutiara' };

/* 把用户确认过的家位置读回来，覆盖 HOME，并刷新顶部区域名 */
function applyHome() {
  try {
    const lat = Number(localStorage.getItem('walk:home_lat'));
    const lng = Number(localStorage.getItem('walk:home_lng'));
    const label = localStorage.getItem('walk:home');
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat && lng) {
      HOME.lat = lat; HOME.lng = lng;
    }
    if (label) HOME.label = label;
  } catch {}
  const el = document.getElementById('brand-area');
  if (el) el.textContent = shortLabel(HOME.label);
  return HOME;
}

/* 顶部空间小，只留地名第一段 */
function shortLabel(label) {
  if (!label) return 'Jalan Mutiara';
  return String(label).split(' · ')[0].split('（')[0].trim();
}

/* ---------------- 当前实际位置（和「家」分开） ---------------- */
// 家 = 用户确认过的固定位置，用来算路线和天气。
// 当前位置 = 这一次打开 App 时手机在哪，用来提醒「你离家多远了」。
const HERE = { lat: null, lng: null, label: null, accuracy: null, at: null, state: 'idle', error: null };

function hereDistanceM() {
  if (HERE.lat == null || HOME.lat == null) return null;
  const R = 6371000;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(HERE.lat - HOME.lat);
  const dLng = toRad(HERE.lng - HOME.lng);
  const h = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(HOME.lat)) * Math.cos(toRad(HERE.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* 反查当前地点的地名（失败就留空，不影响使用） */
async function reverseLabel(lat, lng) {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    const j = await r.json();
    const a = (j && j.address) || {};
    const road = a.road || a.pedestrian || a.neighbourhood || a.suburb;
    const area = a.suburb || a.neighbourhood || a.city_district || a.town;
    const parts = [road, area].filter(Boolean);
    if (parts.length) return parts.join(' · ');
    if (j && j.display_name) return j.display_name.split(',').slice(0, 2).join(' · ');
  } catch {}
  return null;
}

/* 取一次当前位置，然后回调刷新界面 */
function locateHere(onUpdate) {
  if (!navigator.geolocation) { HERE.state = 'unsupported'; onUpdate && onUpdate(); return; }
  HERE.state = 'locating';
  onUpdate && onUpdate();

  navigator.geolocation.getCurrentPosition(
    async pos => {
      const c = pos.coords;
      HERE.lat = c.latitude;
      HERE.lng = c.longitude;
      HERE.accuracy = c.accuracy || null;
      HERE.at = Date.now();
      HERE.state = 'ok';
      HERE.error = null;
      onUpdate && onUpdate();          // 先出距离，地名慢一步再补
      const label = await reverseLabel(c.latitude, c.longitude);
      if (label) { HERE.label = label; onUpdate && onUpdate(); }
    },
    err => {
      HERE.state = 'denied';
      HERE.error = err && err.code === 1 ? '定位权限没开' : '暂时拿不到位置';
      onUpdate && onUpdate();
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
  );
}

/* 「你现在离家 3.2 公里」这类文案 */
function hereText() {
  const d = hereDistanceM();
  if (d == null) return '';
  if (d < 120) return '就在家附近';
  if (d < 1000) return `离家 ${Math.round(d / 10) * 10} 米`;
  return `离家 ${(d / 1000).toFixed(1)} 公里`;
}

const DOG = { name: 'Adagio', weightKg: 23, sex: 'female' };

// mood = the thought you have before you leave. This is the primary filter.
const MOODS = [
  { id: 'clear',    label: '放空',      sub: '不想做决定', icon: 'wind' },
  { id: 'green',    label: '看点植物',  sub: '有东西可看', icon: 'leaf' },
  { id: 'sit',      label: '坐下喝杯',  sub: '有水碗',     icon: 'cup' },
  { id: 'run',      label: '让它跑',    sub: 'off-leash',  icon: 'run' },
  { id: 'rain',     label: '要下雨了',  sub: '有盖优先',   icon: 'rain' }
];

// places: the things a route passes. water = confirmed bowl, waterGuess = seen once.
const PLACES = {
  chatsworth:   { name: 'Chatsworth 排屋区', type: 'street', lat: 1.2968, lng: 103.8272 },
  nassim:       { name: 'Nassim Road',       type: 'street', lat: 1.3050, lng: 103.8235 },
  emerald:      { name: 'Emerald Hill',      type: 'street', lat: 1.3010, lng: 103.8375 },
  tiongbahru:   { name: 'Tiong Bahru Park',  type: 'park',   lat: 1.2872, lng: 103.8275, offleash: true },
  napiergate:   { name: 'Napier Gate',       type: 'gate',   lat: 1.3078, lng: 103.8225 },
  btgate:       { name: 'Bukit Timah Gate',  type: 'gate',   lat: 1.3225, lng: 103.8155 },
  tanglingate:  { name: 'Tanglin Gate',      type: 'gate',   lat: 1.3049, lng: 103.8199 },
  sbg:          { name: '植物园 (Tyersall 一带)', type: 'park', lat: 1.3146, lng: 103.8156 },
  dempsey:      { name: 'Dempsey Hill',      type: 'hill',   lat: 1.3055, lng: 103.8093 },
  loewen:       { name: 'Loewen Road 林荫段', type: 'street', lat: 1.3048, lng: 103.8120 },
  hollandv:     { name: 'Holland Village',   type: 'town',   lat: 1.3113, lng: 103.7962 },
  hortpark:     { name: 'HortPark',          type: 'park',   lat: 1.2789, lng: 103.8005 },
  onenorth:     { name: 'one-north Park',    type: 'park',   lat: 1.3033, lng: 103.7908 },
  railcorridor: { name: 'Rail Corridor 南段', type: 'trail',  lat: 1.3075, lng: 103.7903 },
  mayfair:      { name: 'Mayfair Park 狗跑道', type: 'park',  lat: 1.3416, lng: 103.7809, offleash: true },
  tanjong:      { name: 'Tanjong Beach',     type: 'beach',  lat: 1.2455, lng: 103.8285 },
  palawan:      { name: 'Palawan Dog Run',   type: 'park',   lat: 1.2492, lng: 103.8229, offleash: true },
  henderson:    { name: 'Henderson Waves 方向', type: 'park', lat: 1.2790, lng: 103.8155 },
  // 组屋区有盖走廊：Tiong Bahru 一带的 HDB 连廊，雨天保底用
  tiongcorr:    { name: 'Tiong Bahru 有盖走廊', type: 'street', lat: 1.2864, lng: 103.8301 }
};

// A water point is a cafe/venue with a bowl. `bowl` is how sure we are.
const WATER = [
  { placeId: 'dempsey',  name: 'Dempsey 户外餐饮带', note: '多数店把水碗放在店外入口左侧', bowl: 'confirmed', shade: 3 },
  { placeId: 'loewen',   name: 'Loewen Road 一带',   note: '两家咖啡馆有碗，店员会主动加水', bowl: 'confirmed', shade: 3 },
  { placeId: 'hollandv', name: 'Holland Village 露天位', note: '碗在店外花槽边，午后有遮荫', bowl: 'confirmed', shade: 2 },
  { placeId: 'hortpark', name: 'Canopy (HortPark)',   note: '园内宠物友好餐厅，室内外都有碗', bowl: 'confirmed', shade: 3 },
  { placeId: 'sbg',      name: '植物园内饮水点',      note: '园内多处人用饮水机，狗需要自带水', bowl: 'none', shade: 3 }
];

// Times are one-way estimates including sniff stops.
const ROUTES = [
  {
    id: 'r1',
    title: 'Chatsworth 环线',
    mood: ['clear', 'rain'],
    summary: '出门右转绕一圈回来。几乎没人，全程树荫，不想跟任何人说话就走这条。',
    distanceKm: 2.0,
    walkMin: 30,
    shadePct: 88,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'none',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['chatsworth', 'nassim'],
    water: [],
    highlight: '雨树在 Nassim 那一段连成一片',
    caution: null
  },
  {
    id: 'r2',
    title: 'Tiong Bahru Park 狗跑道',
    mood: ['run'],
    summary: '唯一能在 30 分钟内走到的 off-leash 点。穿过 Havelock 那一段比较吵。',
    distanceKm: 2.3,
    walkMin: 32,
    shadePct: 55,
    offleash: true,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'none',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['tiongbahru'],
    water: [],
    highlight: '狗跑道是围起来的，可以真的放绳',
    caution: 'Havelock Road 两个大路口，中大型犬要收短绳'
  },
  {
    id: 'r3',
    title: 'Emerald Hill 后巷',
    mood: ['clear'],
    summary: '往东走 1 公里，钻进排屋巷子。安静、有遮荫、狗少。',
    distanceKm: 2.4,
    walkMin: 35,
    shadePct: 70,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'none',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['emerald'],
    water: [],
    highlight: '土生华人排屋，慢慢走很好看',
    caution: '巷子窄，遇到婴儿车要让'
  },
  {
    id: 'r4',
    title: '植物园 Napier 进 · Bukit Timah 出',
    mood: ['green', 'sit'],
    summary: '你的主力路线。走进去，穿园，出来打车。树荫最厚的一条。',
    distanceKm: 4.1,
    walkMin: 52,
    shadePct: 85,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-home',
    loop: false,
    dogsAllowed: 'full',
    waypoints: ['napiergate', 'sbg', 'btgate'],
    water: ['sbg'],
    highlight: 'Tyersall 一带的雨树和棕榈，人少',
    caution: 'Learning Forest 高架步道和 boardwalk 禁狗，走地面路；Orchid Garden 也禁'
  },
  {
    id: 'r5',
    title: 'Dempsey 往返',
    mood: ['sit', 'green'],
    summary: '走到 Dempsey，找家户外的店坐下喝水，再走回来。咖啡 + 狗 + 树荫三合一。',
    distanceKm: 5.0,
    walkMin: 58,
    shadePct: 78,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'optional',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['loewen', 'dempsey'],
    water: ['dempsey', 'loewen'],
    highlight: 'Loewen Road 那一段，两侧全是老树',
    caution: 'Dempsey 周末人多，狗容易兴奋'
  },
  {
    id: 'r6',
    title: '植物园 → Dempsey 串起来',
    mood: ['green', 'sit'],
    summary: '从 Tanglin Gate 进，穿到西侧出，走去 Dempsey 吃东西，打车回。',
    distanceKm: 4.6,
    walkMin: 62,
    shadePct: 80,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-home',
    loop: false,
    dogsAllowed: 'full',
    waypoints: ['tanglingate', 'sbg', 'dempsey'],
    water: ['dempsey'],
    highlight: '一次走完两种景：园子和山坡',
    caution: '植物园西侧出口到 Dempsey 要过 Holland Road，走有灯的地方'
  },
  {
    id: 'r7',
    title: 'Rail Corridor 南段',
    mood: ['green', 'clear'],
    summary: '打车到 Buona Vista 端，沿旧铁道往北走，走够了打车回。',
    distanceKm: 3.5,
    walkMin: 45,
    shadePct: 65,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-both',
    loop: false,
    dogsAllowed: 'full',
    waypoints: ['railcorridor', 'onenorth'],
    water: [],
    highlight: '旧火车站和枕木，新加坡最像“别的地方”的一段',
    caution: '北段通往 Bukit Timah Nature Reserve 的支线禁狗，别走进去'
  },
  {
    id: 'r8',
    title: 'HortPark + Canopy',
    mood: ['sit', 'green'],
    summary: '打车 10 分钟，园内走一圈，在 Canopy 坐下来吃饭。人比狗更享受的一条。',
    distanceKm: 2.5,
    walkMin: 35,
    shadePct: 60,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-both',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['hortpark'],
    water: ['hortpark'],
    highlight: '园内的主题花园，一区一区看过去',
    caution: '园内部分步道有台阶，中大型犬走主路'
  },
  {
    id: 'r9',
    title: 'Mayfair Park 狗跑道',
    mood: ['run'],
    summary: '打车 12 分钟。你家附近最实用的“正经狗公园”。',
    distanceKm: 0.8,
    walkMin: 25,
    shadePct: 45,
    offleash: true,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-both',
    loop: true,
    dogsAllowed: 'full',
    waypoints: ['mayfair'],
    water: [],
    highlight: 'Bukit Timah 第一个狗跑道，围起来的',
    caution: '23kg 的狗打车：GrabPet 一般只能载一只中大型犬，叫车前确认车型'
  },
  {
    id: 'r10',
    title: 'Tanjong Beach',
    mood: ['run', 'clear'],
    summary: '打车 12 分钟，海边 + 沙滩，狗可以牵绳下水。工作日下午人少。',
    distanceKm: 2.0,
    walkMin: 40,
    shadePct: 25,
    offleash: false,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-both',
    loop: true,
    dogsAllowed: 'partial',
    waypoints: ['tanjong'],
    water: [],
    highlight: '新加坡唯一能让你觉得“出来了”的海边',
    caution: '沙滩需牵绳，全程不能放绳。沙滩暴晒，下午 4 点后去；进 Sentosa 要过闸，狗走人行通道'
  },
  {
    id: 'r12',
    title: 'Palawan Dog Run',
    mood: ['run'],
    summary: '打车 12 分钟到 Sentosa。围起来的草地，真的能放绳跑，园内有饮水点。免费。',
    distanceKm: 1.2,
    walkMin: 35,
    shadePct: 30,
    offleash: true,
    covered: false,
    verified: true,
    verifiedAt: '2026-12-14',
    transit: 'grab-both',
    loop: true,
    dogsAllowed: 'partial',
    waypoints: ['palawan'],
    water: [],
    highlight: 'Sentosa 官方唯一明确可放绳的狗场，9am–9pm，围栏围起来的草地',
    caution: '狗场无人看管，全程必须自己盯着；狗发情期或具攻击性的不能进；场内禁带零食和食物。烈性犬种（Mastiff、Rottweiler、German Shepherd 等）在公共场所必须牵绳戴口罩'
  },
  {
    id: 'r11',
    title: '有盖步道 + 一小段（待实地确认）',
    mood: ['rain'],
    summary: '下雨天的保底方案。沿组屋区有盖走廊走一段，随时能折返。',
    distanceKm: 1.8,
    walkMin: 28,
    shadePct: 95,
    offleash: false,
    covered: true,
    verified: false,
    verifiedAt: null,
    transit: 'none',
    loop: true,
    dogsAllowed: 'partial',
    waypoints: ['tiongcorr'],
    water: [],
    highlight: '几乎全程有盖',
    caution: '有盖走廊的路线还没实地走过，哪几段允许带狗需要确认。商场内部不能带狗，只能走连廊和户外'
  }
];

// NEA 2-hour forecast areas that overlap the routes above.
const NEA_AREAS = ['Tanglin', 'City', 'Bukit Timah', 'Queenstown', 'Bukit Merah', 'Marine Parade'];

// 内置路线的原始快照。启动后 Routes.refresh() 会把 ROUTES 换成
// 「云端 routes 表 + 用户自建路线」的合并结果；云端挂了就用这份兜底。
const ROUTES_SEED = ROUTES.slice();
