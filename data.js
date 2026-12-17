// Keep guest data separate. Never infer ownership from an earlier browser session.
function walkOwner() { return account.user?.id || 'guest'; }
function walkKey(key) { return 'sw2:' + walkOwner() + ':' + key; }
const walkStorage = {
  getItem(key) { try { return localStorage.getItem(walkKey(key)); } catch { return null; } },
  setItem(key, value) { localStorage.setItem(walkKey(key), value); },
  removeItem(key) { localStorage.removeItem(walkKey(key)); }
};

// The map starts at city scale. Weather and distances require an explicit choice.
const EXAMPLE_HOME = { lat: 1.3521, lng: 103.8198, label: '新加坡', configured: false };

/* 把用户确认过的家位置读回来，覆盖 HOME，并刷新顶部区域名 */
const HOME = { ...EXAMPLE_HOME };
function applyHome() {
  Object.assign(HOME, EXAMPLE_HOME);
  try {
    const lat = Number(walkStorage.getItem('walk:home_lat'));
    const lng = Number(walkStorage.getItem('walk:home_lng'));
    const label = walkStorage.getItem('walk:home');
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat && lng) {
      HOME.lat = lat; HOME.lng = lng; HOME.configured = true;
    }
    if (label) HOME.label = label;
  } catch {}
  const el = document.getElementById('brand-area');
  if (el) el.textContent = shortLabel(HOME.label);
  return HOME;
}

/* 顶部空间小，只留地名第一段 */
function shortLabel(label) {
  if (!label) return '新加坡';
  return String(label).split(' · ')[0].split('（')[0].trim();
}

/* ---------------- 当前实际位置（和「家」分开） ---------------- */
// A one-shot fix stays in memory and never replaces the saved address.
const HERE = {state:'idle'};
function weatherOrigin() {
  return HERE.state === 'ok' ? HERE : HOME.configured ? HOME : null;
}
function routeOrigin() {
  return state.homeMode && HOME.configured ? HOME : weatherOrigin();
}
function originLabel() {
  return routeOrigin() === HERE ? '当前位置' : HOME.configured ? shortLabel(HOME.label) : '全岛';
}
async function positionOnce(prompt) {
  const native = window.Capacitor?.Plugins?.WalkLocation;
  if (native?.nearbyFix) return native.nearbyFix({prompt});
  if (!navigator.geolocation) return {state:'unsupported'};
  if (!prompt) {
    // A page load must never trigger a new browser permission dialog.
    let permission;
    try { permission = await navigator.permissions?.query({name:'geolocation'}); } catch {}
    if (permission?.state !== 'granted') return {state:permission?.state === 'denied' ? 'denied' : 'idle'};
  }
  return new Promise(resolve=>navigator.geolocation.getCurrentPosition(
    ({coords,timestamp})=>resolve({lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy,at:timestamp}),
    e=>resolve({state:e.code===1 ? 'denied' : 'unavailable'}),
    {enableHighAccuracy:false,timeout:8000,maximumAge:prompt ? 0 : 60000}
  ));
}
function usableFix(fix) {
  if (fix.state) return {state:fix.state};
  const {lat,lng,accuracy,at} = fix;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || accuracy > 1500 ||
      (at && Date.now()-at > 120000)) return {state:'unavailable'};
  // Only use Singapore feeds within the supported area.
  if (lat<1.15 || lat>1.49 || lng<103.59 || lng>104.11) return {state:'outside'};
  return {state:'ok',lat,lng,accuracy,at,label:'当前位置'};
}
function setHere(fix) {
  Object.assign(HERE,{lat:null,lng:null,accuracy:null,at:null,label:null},fix);
}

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
    summary: '从 Chatsworth 往 Nassim Road 散步。',
    distanceKm: 2.0,
    walkMin: 30,
    shadePct: 88,
    offleash: false,
    covered: false,
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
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
    summary: '从 Napier Gate 进园，穿园到 Bukit Timah Gate。',
    distanceKm: 4.1,
    walkMin: 52,
    shadePct: 85,
    offleash: false,
    covered: false,
    verified: false,
    verifiedAt: null,
    transit: 'grab-home',
    loop: false,
    dogsAllowed: 'full',
    waypoints: ['napiergate', 'sbg', 'btgate'],
    water: [],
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
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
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
    summary: '打车 12 分钟的正经狗公园，围起来的草地，可以放绳跑。',
    distanceKm: 0.8,
    walkMin: 25,
    shadePct: 45,
    offleash: true,
    covered: false,
    verified: false,
    verifiedAt: null,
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
    mood: ['clear'],
    summary: '打车 12 分钟，海边 + 沙滩，狗可以牵绳下水。工作日下午人少。',
    distanceKm: 2.0,
    walkMin: 40,
    shadePct: 25,
    offleash: false,
    covered: false,
    verified: false,
    verifiedAt: null,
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
    verified: false,
    verifiedAt: null,
    transit: 'grab-both',
    loop: true,
    dogsAllowed: 'partial',
    waypoints: ['palawan'],
    water: [],
    highlight: 'Sentosa 官方明确可以放绳的狗场，10am–9pm（Sentosa 官网），围栏围起来的草地',
    caution: '狗场无人看管，全程必须自己盯着；发情期或具攻击性的不能进；场内禁带零食和食物。AVS 的烈性犬名单（Mastiff、Rottweiler、German Shepherd 等）在公共场所必须牵绳戴口罩；在狗场内按 Sentosa 规则，烈性犬须全程戴口罩，普通犬可以放绳'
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

// 内置路线的原始快照。启动后 Routes.refresh() 会把 ROUTES 换成
// 「云端 routes 表 + 用户自建路线」的合并结果；云端挂了就用这份兜底。
const ROUTES_SEED = ROUTES.slice();


// Approximate area labels from NEA via data.gov.sg, not residential addresses.
// https://api.data.gov.sg/v1/environment/2-hour-weather-forecast
const HOME_AREAS = [
  ["Ang Mo Kio", 1.375, 103.839],
  ["Bedok", 1.321, 103.924],
  ["Bishan", 1.350772, 103.839],
  ["Boon Lay", 1.304, 103.701],
  ["Bukit Batok", 1.353, 103.754],
  ["Bukit Merah", 1.277, 103.819],
  ["Bukit Panjang", 1.362, 103.77195],
  ["Bukit Timah", 1.325, 103.791],
  ["Central Water Catchment", 1.38, 103.805],
  ["Changi", 1.357, 103.987],
  ["Choa Chu Kang", 1.377, 103.745],
  ["City", 1.292, 103.844],
  ["Clementi", 1.315, 103.76],
  ["Geylang", 1.318, 103.884],
  ["Hougang", 1.361218, 103.886],
  ["Jalan Bahar", 1.347, 103.67],
  ["Jurong East", 1.326, 103.737],
  ["Jurong Island", 1.266, 103.699],
  ["Jurong West", 1.34039, 103.705],
  ["Kallang", 1.312, 103.862],
  ["Lim Chu Kang", 1.423, 103.717332],
  ["Mandai", 1.419, 103.812],
  ["Marine Parade", 1.297, 103.891],
  ["Novena", 1.327, 103.826],
  ["Pasir Ris", 1.37, 103.948],
  ["Paya Lebar", 1.358, 103.914],
  ["Pioneer", 1.315, 103.675],
  ["Pulau Tekong", 1.403, 104.053],
  ["Pulau Ubin", 1.404, 103.96],
  ["Punggol", 1.401, 103.904],
  ["Queenstown", 1.291, 103.78576],
  ["Seletar", 1.404, 103.869],
  ["Sembawang", 1.445, 103.818495],
  ["Sengkang", 1.384, 103.891443],
  ["Sentosa", 1.243, 103.832],
  ["Serangoon", 1.357, 103.865],
  ["Southern Islands", 1.208, 103.842],
  ["Sungei Kadut", 1.413, 103.756],
  ["Tampines", 1.345, 103.944],
  ["Tanglin", 1.308, 103.813],
  ["Tengah", 1.374, 103.715],
  ["Toa Payoh", 1.334304, 103.856327],
  ["Tuas", 1.294947, 103.635],
  ["Western Islands", 1.205926, 103.746],
  ["Western Water Catchment", 1.405, 103.689],
  ["Woodlands", 1.432, 103.786528],
  ["Yishun", 1.418, 103.839],
];

// NParks pet-friendly directory. Coordinates are park reference points, not gates.
// https://www.nparks.gov.sg/visit/parks/pets
const PET_PARKS = [
  ["East Coast Park", 1.3031689999, 103.9206049999, "/visit/parks/park-detail/east-coast-park"],
  ["Ang Mo Kio Town Garden West", 1.374025, 103.842887, "/visit/parks/park-detail/ang-mo-kio-town-garden-west"],
  ["Bedok Reservoir Park", 1.339094, 103.92681, "/visit/parks/park-detail/bedok-reservoir-park"],
  ["Bedok Town Park", 1.3343354, 103.9208701, "/visit/parks/park-detail/bedok-town-park"],
  ["Bishan-Ang Mo Kio Park", 1.361456, 103.847295, "/visit/parks/park-detail/bishan-ang-mo-kio-park"],
  ["Bukit Canberra - Themed gardens", 1.4478758, 103.8250121, "/visit/parks/park-detail/bukit-canberra-themed-gardens"],
  ["Bukit Gombak Park", 1.3673101205, 103.7524397806, "/visit/parks/park-detail/bukit-gombak-park"],
  ["Choa Chu Kang Park", 1.389139, 103.748433, "/visit/parks/park-detail/choa-chu-kang-park"],
  ["Clementi Woods Park", 1.298934, 103.767617, "/visit/parks/park-detail/clementi-woods-park"],
  ["Guillemard Road Open Space", 1.3145409067, 103.8924079027, "/visit/parks/park-detail/guillemard-road-open-space"],
  ["Katong Park", 1.2971749999, 103.886367, "/visit/parks/park-detail/katong-park"],
  ["King's Road Park", 1.3168182, 103.8048611, "/visit/parks/park-detail/king&#39;s-road-park"],
  ["Lower Seletar Reservoir Park", 1.409974, 103.832171, "/visit/parks/park-detail/lower-seletar-reservoir-park"],
  ["Mayfair Park", 1.341396, 103.7808949999, "/visit/parks/park-detail/mayfair-park"],
  ["Mount Emily Park", 1.3044508339, 103.8476399129, "/visit/parks/park-detail/mount-emily-park"],
  ["Pasir Ris Park", 1.378684, 103.9521729999, "/visit/parks/park-detail/pasir-ris-park"],
  ["Punggol Park", 1.376939, 103.898646, "/visit/parks/park-detail/punggol-park"],
  ["Punggol Waterway Park", 1.4109969999, 103.904815, "/visit/parks/park-detail/punggol-waterway-park"],
  ["Sembawang Park", 1.461503, 103.8368449999, "/visit/parks/park-detail/sembawang-park"],
  ["Sengkang Riverside Park", 1.3995031894, 103.8842368003, "/visit/parks/park-detail/sengkang-riverside-park"],
  ["Sun Plaza Park", 1.359264, 103.944482, "/visit/parks/park-detail/sun-plaza-park"],
  ["Telok Kurau Park", 1.315365, 103.9142859999, "/visit/parks/park-detail/telok-kurau-park"],
  ["Tiong Bahru Park", 1.287617, 103.824027, "/visit/parks/park-detail/tiong-bahru-park"],
  ["West Coast Park", 1.2961532936, 103.762999953, "/visit/parks/park-detail/west-coast-park"],
  ["Woodlands Waterfront Park", 1.452699999, 103.780115, "/visit/parks/park-detail/woodlands-waterfront-park"],
  ["Yishun Park", 1.424376, 103.8426099999, "/visit/parks/park-detail/yishun-park"],
].map(([name, lat, lng, path]) => ({name, lat, lng, url: "https://www.nparks.gov.sg" + path}));

// Keep the query off the network. Load the same file for every code, only on demand.
let postalIndex;
async function lookupPostal(code) {
  if (!/^\d{6}$/.test(code)) return null;
  if (!postalIndex) {
    postalIndex = fetch('sg-postal.json').then(async response => {
      if (!response.ok) throw new Error('Postal index unavailable');
      const index = await response.json();
      if (!index.codes || !Array.isArray(index.streets)) throw new Error('Invalid postal index');
      return index;
    }).catch(error => { postalIndex = null; throw error; });
  }
  const {codes,streets} = await postalIndex;
  const row = codes[code];
  return row ? {lat:1 + row[0]/1e5, lng:103 + row[1]/1e5, road:streets[row[2]]} : null;
}

function nearestArea(lat,lng) {
  const distance = a => Math.hypot(a[1]-lat,a[2]-lng);
  return HOME_AREAS.reduce((best,a) => distance(a) < distance(best) ? a : best)[0];
}
