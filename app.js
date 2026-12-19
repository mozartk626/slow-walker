const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ICONS = {
  wind: '<path d="M3 8h9a3 3 0 1 0-3-3M3 12h13a3 3 0 1 1-3 3M3 16h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  leaf: '<path d="M4 20c0-8 5-13 13-13 0 8-5 13-13 13Zm0 0 8-8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  cup: '<path d="M5 8h10v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8Zm10 1h2a2.5 2.5 0 0 1 0 5h-2M4 21h13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  run: '<circle cx="14" cy="5" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 9 8 12l1 4-3 4M12 9l4 2 1 4-3 2M9 16l4 1 1 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .6-8 5 5 0 0 1 9.6 1.4A3.3 3.3 0 0 1 17 15H7Zm2 3-1 3m5-3-1 3m5-3-1 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  x: '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  check: '<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  nav: '<path d="M20 4 4 11l7 2 2 7 7-16Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  car: '<path d="M4 16v-3l2-5h12l2 5v3M4 16h16M7 16v2m10-2v2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="13" r="1" fill="currentColor"/><circle cx="16" cy="13" r="1" fill="currentColor"/>',
  alert: '<path d="M12 4 2.5 20h19L12 4Zm0 5v5m0 3v.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  info: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v5m0-8v.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  drop: '<path d="M12 3.5c3 4 5.5 6.6 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2.9 2.5-5.5 5.5-9.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  route: '<circle cx="6" cy="6" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="18" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.5 6H14a4 4 0 0 1 0 8h-4a4 4 0 0 0 0 8" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  map: '<path d="M9 4 3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5 9 4Zm0 0v14m6-11.5v14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  paw: '<ellipse cx="7" cy="9" rx="2" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="12" cy="7.5" rx="2" ry="2.7" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="17" cy="9" rx="2" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 12c-3 0-5 2-5 4.2 0 1.6 1.3 2.8 3 2.8h4c1.7 0 3-1.2 3-2.8C17 14 15 12 12 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/>'
};

const icon = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* 狗的代词：登录了看 profile，没登录看本机存的性别 */
function dogPronoun() {
  if (typeof journal !== 'undefined' && journal.profile) {
    if (journal.profile.dog_sex === 'female') return '她';
    if (journal.profile.dog_sex === 'male') return '他';
  }
  if (typeof localDogPronoun === 'function') return localDogPronoun();
  return uiText('它');
}

/* ---------------- state ---------------- */
const store = {
  get(k, d) { try { const v = walkStorage.getItem('walk:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { walkStorage.setItem('walk:' + k, JSON.stringify(v)); } catch {} }
};

const state = {
  tab: 'today',
  favorites: new Set(store.get('favorites', [])),
  preferences: store.get('preferences', []),
  range: 'all', homeMode:false, homeWeather:null, locating:false, onlySaved: false, mapOpen: false,
  mood: null,
  minutes: 0,
  picked: null,
  filtersOpen: false,
  filters: new Set(),
  visited: new Set(store.get('visited', [])),
  route: null,
  weather: null,
  wxState: 'loading'
};

/* 轨迹列表（云端 + 本机合并），由 loadTrackList() 填充 */
let trackList = [];
let localPendingCount = 0;
function autoSyncEnabled() {
  return !!account.user && store.get('autoTracks',false) === true;
}

function autoSyncControl(saving = false) {
  if (!account.user) return '';
  return `<label class="auto-tracks"><input type="checkbox" data-auto-tracks ${autoSyncEnabled()?'checked':''}>
    <span><b>${saving?uiText('从这次起自动同步'):uiText('自动同步新散步')}</b>
    <small>${uiText('本设备保存后，GPS 轨迹、时间和日记会同步到当前账号的私人云端。照片留在本机。')}</small></span></label>`;
}

let retryTimer;
function setAutoSync(enabled) {
  store.set('autoTracks',enabled);
  if (!enabled) clearTimeout(retryTimer);
  return autoSyncEnabled() === enabled;
}

function trackStatus(row) {
  if (row.source === 'cloud' || row.synced || row.syncedTrackId) return uiText('已同步');
  if (row.autoQueued && autoSyncEnabled()) return uiText('已存本机 · 等待自动同步');
  return uiText('仅本机');
}

async function retryTracks() {
  if (!autoSyncEnabled() || !account.sb || navigator.onLine === false) return;
  const owner = walkOwner();
  clearTimeout(retryTimer);
  let result;
  try {
    result = await TrackStore.syncToCloud(null,true);
    if (owner !== walkOwner() || !result.total) return;
    await loadTrackList();
    if (owner !== walkOwner()) return;
    const status = document.querySelector('[data-walk-status]');
    if (status) {
      const row = await TrackStore.getLocal(status.dataset.walkStatus);
      if (row && status.isConnected) status.textContent = trackStatus(row);
    }
    if (state.tab === 'profile' && !$('#settings')?.open) render();
  } catch { result = {failed:1}; }
  if (owner === walkOwner() && autoSyncEnabled() && result.failed) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(retryTracks,60000);
  }
}
window.addEventListener('online',retryTracks);
document.addEventListener('visibilitychange',() => {
  if (document.visibilityState === 'visible') retryTracks();
});



let trackRequest = 0;
async function loadTrackList() {
  const request = ++trackRequest;
  if (typeof TrackStore === 'undefined') { trackList = []; return; }
  try {
    const owner = walkOwner();
    const rows = await TrackStore.listAll();
    if (owner !== walkOwner() || request !== trackRequest) return;
    trackList = rows;
  } catch (e) {
    if (request !== trackRequest) return;
    console.warn('loadTrackList', e && e.message);
    trackList = [];
  }
  localPendingCount = trackList.filter(t => t.source === 'local' && !t.synced).length;
}

/* ---------------- weather ---------------- */
// Pavement temperature is a rough model: asphalt runs far hotter than air.
// A two-hour rain forecast doesn't tell us whether the pavement is wet.
function pavementC(airC, uv) {
  const sun = Math.min(uv / 11, 1);
  return airC + 6 + sun * 11;
}

function rainRisk(forecast) {
  if (!forecast) return 0;
  const f = forecast.toLowerCase();
  if (f.includes('thundery')) return 0.9;
  if (f.includes('heavy')) return 0.85;
  if (f.includes('showers')) return 0.6;
  if (f.includes('rain')) return 0.65;
  if (f.includes('cloudy')) return 0.15;
  if (f.includes('fair') || f.includes('sunny')) return 0.03;
  return 0.2;
}

const WX_INTERVAL = 5 * 60 * 1000;
const sgTime = ms => new Date(ms + 8*3600000).toISOString().slice(11,16);

function localWeather(home, [areas, temps, uv, rain], now = Date.now()) {
  const fresh = (time, minutes) => time <= now && now-time <= minutes*60000;
  function distance(loc) {
    return Math.hypot(loc.latitude-home.lat, loc.longitude-home.lng)*111;
  }
  function reading(feed, maxKm) {
    const batch = feed?.readings?.[0];
    const at = Date.parse(batch?.timestamp);
    if (!fresh(at,20)) return null;
    let closest = null;
    for (const row of batch.data || []) {
      if (!Number.isFinite(row.value)) continue;
      const loc = feed.stations?.find(s=>s.id===row.stationId)?.location;
      if (!loc) continue;
      const km = distance(loc);
      if (km <= maxKm && (!closest || km < closest.km)) closest = {at, km, value:row.value};
    }
    return closest;
  }
  const item = areas?.items?.[0];
  const nearest = [...(areas?.area_metadata || [])].filter(m=>m.label_location)
    .sort((a,b)=>distance(a.label_location)-distance(b.label_location))[0];
  const end = Date.parse(item?.valid_period?.end);
  const forecast = Date.parse(item?.valid_period?.start) <= now && now < end
    ? item.forecasts?.find(f=>f.area===nearest?.name)?.forecast : null;
  const air = reading(temps,15);
  const gauge = reading(rain,5);
  const index = uv?.records?.[0]?.index?.[0];
  const uvIdx = fresh(Date.parse(index?.hour),90) && Number.isFinite(index.value) ? index.value : null;
  if (!forecast && !air && !gauge) return null;
  return {
    area:nearest?.name || shortLabel(home.label), source:'NEA',
    forecast:forecast || '', forecastEnd:forecast ? end : null,
    airC:air?.value ?? null, airAt:air?.at, uv:uvIdx,
    pavementC:air && uvIdx != null ? pavementC(air.value,uvIdx) : null,
    rainAt:gauge?.at, rainMm:gauge?.value ?? null,
    rainRisk:gauge?.value > 0 ? 1 : rainRisk(forecast)
  };
}

async function neaFeed(name) {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 9000);
  try {
    const response = await fetch('https://api-open.data.gov.sg/v2/real-time/api/'+name,
      {signal:controller.signal, cache:'no-store'});
    return response.ok ? (await response.json()).data : null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}

let weatherRequest = 0;
async function loadWeather(prompt = false) {
  const request = ++weatherRequest;
  state.locating = prompt;
  const owner = walkOwner();
  const current = () => request === weatherRequest && owner === walkOwner();
  const repaint = () => {
    if (state.tab === 'today' || state.tab === 'explore') render();
  };
  if (prompt) repaint();
  const fix = usableFix(await positionOnce(prompt).catch(()=>({state:'unavailable'})));
  if (!current()) return;
  state.locating = false;
  const moved = HERE.state !== fix.state || (fix.state === 'ok' && haversineM(HERE,fix)>250);
  if (!prompt && HERE.state !== 'ok' && fix.state === 'ok' && !state.homeMode && state.range === 'all') {
    state.range = 'local';
  }
  setHere(fix);
  if (moved || prompt) state.picked = null;
  const point = weatherOrigin();
  if (!point) {
    state.range = 'all';
    state.weather = state.homeWeather = null;
    state.wxState = 'unset';
    repaint();
    return;
  }
  if (moved || !state.weather || prompt) {
    state.weather = null;
    state.wxState = 'loading';
    repaint();
  }
  const home=HOME.configured && point!==HOME ? HOME : null;
  const enabled=walkStorage.getItem('globalWeather')==='yes';
  const nea=(singapore(point)||singapore(home)) && Promise.all(['two-hr-forecast','air-temperature','uv','rainfall'].map(neaFeed));
  const read=async p=>!p?null:singapore(p)?localWeather(p,await nea):enabled?regionalForecast(p):null;
  const [nearby,homeData]=await Promise.all([read(point),read(home)]);
  if (!current()) return;
  state.weather=nearby;
  state.homeWeather=homeData;
  state.wxState = nearby?'ok':!singapore(point)&&!enabled?'opt-in':'error';
  repaint();
}

function locationStatus() {
  if (state.locating) return uiText('定位中…');
  if (HERE.state === 'ok') return uiText('当前位置');
  if (HERE.state === 'outside') return uiText('超出服务区');
  if (HERE.state === 'idle') return uiText('使用当前位置');
  return uiText('无法定位');
}
function originSwitch() {
  return `<div class="origin-switch" role="group" aria-label="${uiText('路线推荐中心')}">
    <button data-near aria-pressed="${routeOrigin()===HERE}" ${state.locating?'disabled':''}>${uiText('当前位置')}</button>
    <button data-use-home aria-pressed="${routeOrigin()===HOME}">${HOME.configured?uiText('家附近'):uiText('设置家附近')}</button>
  </div>`;
}

function forecastText(text) {
  if (english()) return escapeHTML(text);
  const names = { 'Changeable':'天气多变', 'Partly Cloudy': '局部多云', 'Partly Cloudy (Day)': '局部多云',
    'Partly Cloudy (Night)': '局部多云', 'Cloudy': '多云', 'Showers': '阵雨',
    'Light Showers': '小阵雨', 'Thundery Showers': '雷阵雨', 'Heavy Thundery Showers': '强雷阵雨',
    'Fair': '晴', 'Fair (Day)': '晴', 'Fair (Night)': '晴', 'Fair & Warm': '晴热' };
  return escapeHTML(names[text] || text || '—');
}

function renderWeather(el = $('#wx'), detail = false) {
  if (!el) return;
  const w = state.weather;
  function locationControl() {
    const button = document.createElement('button');
    button.className = 'wx-locate';
    button.disabled = state.locating;
    button.textContent = HERE.state === 'idle' || state.locating ? locationStatus() : locationStatus()+uiText(' · 重试');
    button.onclick = () => loadWeather(true);
    el.append(button);
  }
  function refreshControl(label) {
    const button = document.createElement('button');
    button.className = 'wx-refresh';
    button.textContent = label + ' ↻';
    button.setAttribute('aria-label',label+uiText('，刷新天气'));
    button.onclick = () => {
      button.disabled = true;
      button.textContent = uiText('更新中…');
      loadWeather(HERE.state === 'ok');
    };
    el.append(button);
    if (HERE.state !== 'ok') locationControl();
  }

  if (state.wxState === 'unset') {
    el.innerHTML = `<button class="home-prompt" data-edit-home>${uiText('选择家附近的街区，查看当地天气 ›')}</button>`;
    el.firstElementChild.onclick = () => {
      el.closest('dialog')?.close();
      openHomePicker();
    };
    locationControl();
    return;
  }
  if (state.wxState === 'loading') {
    el.innerHTML = `<span class="wx-dot"></span><span class="wx-line">${english()?'Loading weather…':'正在获取天气…'}</span>`;
    return;
  }
  if (state.wxState==='opt-in') {
    el.innerHTML=`<button class="home-prompt">${english()?'Enable local weather · share approximate area with Open-Meteo':'开启当地天气 · 向 Open-Meteo 提供大致区域'}</button>`;
    el.firstElementChild.onclick=()=>{ walkStorage.setItem('globalWeather','yes'); loadWeather(); };
    return;
  }
  if (state.wxState === 'error' || !w) {
    el.innerHTML = `<span class="wx-dot warn"></span><span class="wx-body"><span class="wx-line">${uiText('天气暂时不可用，出发前留意路况')}</span></span>`;
    if(singapore(weatherOrigin())&&!detail){
      const button=document.createElement('button');button.className='weather-line';button.textContent=english()?'Rain radar ›':'降雨雷达 ›';
      button.onclick=showWeatherDetails;el.append(button);
    }
    refreshControl(uiText('重新获取'));
    return;
  }

  const heat = pawRisk(w);
  const dot = heat === 2 ? 'bad' : heat || w.rainRisk > 0.5 ? 'warn' : 'ok';
  const pawTxt = w.pavementC == null ? uiText('路面温度暂无估算') : `${uiText('估算路面')} ${Math.round(w.pavementC)}°`;
  const hotNote = heat === 2 ? uiText(' · 可能烫脚，建议晚点走') : heat ? uiText(' · 当心烫脚') : '';

  const global=w.source==='Open-Meteo';
  const rainLabel = global ? (english()?'Model forecast':'模型预报') : w.rainMm == null ? uiText('暂无雨量数据') : w.rainMm > 0 ? uiText('附近测到雨') : (english()?'No rain at nearby gauge':'附近雨量站未测到雨');
  const outlook = w.forecast ? `${w.forecastEnd ? english() ? 'Until '+sgTime(w.forecastEnd) : sgTime(w.forecastEnd)+' 前' : ''}${w.forecastEnd?' · ':''}${forecastText(w.forecast)}` : uiText('预报暂缺');
  const wet = w.rainMm>0 || w.rainRisk>.5;
  if (!detail) {
    const summary = global && w.rainMm>0 ? (english()?'Precipitation':'有降水') : w.rainMm>0 ? rainLabel : w.forecast ? forecastText(w.forecast) : rainLabel;
    el.innerHTML = `<button class="weather-line" aria-haspopup="dialog" data-weather>
      <strong>${w.airC==null?'':Math.round(w.airC)+'°'}</strong>
      <span>${summary}</span><small>${escapeHTML(w.area || '')}</small>
      ${!global&&singapore(weatherOrigin())?'<small data-rain-link>'+(english()?'Radar ›':'雨图 ›')+'</small>':''}
      </button>
      ${heat ? `<div class="bay-ground"><i class="wx-dot ${dot}"></i>${pawTxt}${hotNote}</div>` : ''}`;
    el.querySelector('button').onclick = showWeatherDetails;
    Radar.home(el.querySelector('[data-rain-link]'),weatherOrigin());
    return;
  }
  const advice = heat ? (english()?'Wait for the pavement to cool.':'等路面凉下来再出发。') :
    wet ? (english()?'Check the rain before setting out.':'出发前再看看雨势，避开雷雨。') :
    (english()?'Bring water and take the shady path.':'带上水，沿着树荫慢慢走。');
  el.innerHTML = `
    <div class="bay-reading"><strong>${w.airC == null ? '—' : Math.round(w.airC)+'°'}</strong>
      <div>${escapeHTML(w.area || uiText('附近'))}<small>${rainLabel}${w.uv == null ? '' : ' · UV '+w.uv}</small></div>
    </div>
    <div class="wx-outlook">${uiText('两小时预报')} · ${outlook}</div>
    <p data-walk-advice>${advice}</p>
    <span class="bay-ground"><i class="wx-dot ${dot}"></i>${pawTxt}${hotNote}</span>`;
  el.closest(".forecast-panel")?.refreshAdvice?.();
  addHourlyForecast(el,weatherOrigin(),w);
  if (global) return refreshControl('Open-Meteo · '+forecastClock(w,w.airAt));
  refreshControl(['NEA', w.airAt && uiText('气温 ')+sgTime(w.airAt), w.rainAt && uiText('雨量 ')+sgTime(w.rainAt)].filter(Boolean).join(' · '));
}

function bayScene(w, date = new Date()) {
  const hour = (date.getUTCHours() + 8) % 24;
  const night = w?.night ?? (hour < 7 || hour >= 19);
  const rain = w?.rainMm > 0;
  const tone = rain ? 'rain' : !w?.forecast ? 'unknown' : w.rainRisk > 0.5 || /cloud|haze|mist/i.test(w.forecast) ? 'cloud' : 'clear';
  return {night, tone, image: rain ? 'rain' : night ? 'night' : 'day'};
}

/* ---------------- scoring ---------------- */
// The whole product logic lives here: mood first, then weather, then fit.
// Conservative UI prompts, not clinical burn thresholds or a safety guarantee.
function routeWeather() {
  return routeOrigin() === HOME && weatherOrigin() === HERE ? state.homeWeather : state.weather;
}

function pawRisk(w) {
  const estimate = Math.round(w?.pavementC);
  return estimate >= 45 ? 2 : estimate >= 40 ? 1 : 0;
}

function confirmedCover(r) {
  return r.covered && r.verified === true;
}

function scoreRoute(r) {
  let s = 50 + (r.shadePct || 0) / 10;
  if (r.walkMin > 0 && r.walkMin <= 40) s += 4;
  if (r.transit === 'none') s += 2;
  if (r.dogsAllowed === 'partial') s -= 8;
  for (const key of state.preferences || []) {
    if (PREFERENCES.find(p => p[0] === key)?.[2](r)) s += 18;
  }

  if (state.tab !== 'today' && state.mood) {
    if (r.mood.includes(state.mood)) s += 40;
    else s -= 25;
  }

  const w = routeWeather();
  if (w) {
    if (w.rainRisk > 0.5 && confirmedCover(r)) s += 22;
    if (pawRisk(w)) {
      s += r.shadePct >= 80 ? 12 : r.shadePct >= 60 ? 0 : -14;
      if (r.offleash && r.shadePct < 40) s -= 12;
    }
    if (w.uv >= 8 && r.shadePct < 40) s -= 8;
  }

  // 待确认的路线排在后面，卡片保留提示
  if (r.verified === false) s -= 28;

  // 离家距离：太远的降权。不是硬过滤——用户可能就是想跑远一点。
  // 家门口/1km 内不降，3km 以上明显降，5km 以上基本排到后面。
  const _km = (typeof routeHomeKm === 'function' && routeOrigin()) ? routeHomeKm(r) : null;
  if (_km != null) {
    if (_km > 8) s -= 22;
    else if (_km > 5) s -= 14;
    else if (_km > 3) s -= 7;
  }

  // 用户自己建的路线稍微提一点：自己走出来的，值得被看见
  if (r.mine) s += 10;

  if (typeof trackList!=='undefined' && trackList.length>=3 && !state.minutes && r.walkMin>0) {
    const pattern=walkPattern(trackList);
    if (pattern.learned) s+=Math.max(0,10-Math.abs(pattern.minutes-r.walkMin)/2);
  }
  if (state.visited.has(r.id)) s -= 6;
  return s;
}

// 筛选决定哪些路线可选，天气和偏好只决定顺序。
const routeFilters = [
  ['shade', '阴凉 ≥ 70%', r => r.shadePct >= 70],
  ['offleash', '能放绳', r => r.offleash],
  ['water', '有水碗', r => r.water.length > 0],
  ['nowalk', '全程走', r => r.transit === 'none'],
  ['new', '没去过', r => !state.visited.has(r.id)]
];

function inRange(km, range) {
  if (!range || range === 'all') return true;
  if (!Number.isFinite(km)) return false;
  if (range === 'local') return km <= 2;
  if (range === 'near') return km > 2 && km <= 5;
  return km > 5;
}

function parksInRange(range) {
  if (!routeOrigin() || !singapore(routeOrigin())) return [];
  return PET_PARKS.map(park => ({...park, km:haversineM(routeOrigin(),park)/1000}))
    .filter(p => inRange(p.km, range)).sort((a,b) => a.km-b.km);
}

function parkIdeas(parks, today = false) {
  if (!parks.length) return '';
  const card = p => `<div class="park-row">
    <div><b>${escapeHTML(uiText(p.name))}</b><small>${english()?'About':'直线约'} ${p.km.toFixed(1)} km · <a href="${p.url}" target="_blank" rel="noopener">NParks ↗</a></small></div>
    <button class="park-heart" data-park="${escapeHTML(p.name)}" aria-label="${uiText('收藏')}" aria-pressed="${Community.saved().has('park:'+p.name)}">${Community.saved().has('park:'+p.name)?'♥':'♡'}</button>
    <a class="park-map" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ', Singapore')}" target="_blank" rel="noopener" aria-label="查看 ${escapeHTML(uiText(p.name))} 地图">${uiText('地图 ↗')}</a>
  </div>`;
  const limit = today ? 2 : 3;
  return `<section class="park-ideas">
    <h3>${today ? uiText('附近的散步去处') : uiText('也可以去这些公园')}</h3>
    <p>${uiText('NParks 宠物友好名录 · 距离按公园参考点估算，开放路段请看园方公告。')}</p>
    ${parks.slice(0,limit).map(card).join('')}
    ${parks.length > limit ? `<details><summary>${english()?'Show':'再看'} ${parks.length-limit} ${english()?'more':'个去处'}</summary>${parks.slice(limit).map(card).join('')}</details>` : ''}
  </section>`;
}

function filteredRoutes() {
  return ROUTES.filter(r =>
    (!Number.isFinite(routeOrigin()?.lat) || singapore(routeOrigin()) || (r.mine && routeHomeKm(r)!=null && routeHomeKm(r)<50)) &&
    (!state.range || state.range === 'all' || inRange(routeHomeKm(r),state.range)) &&
    (!state.onlySaved || state.favorites.has(r.id)) &&
    (!state.minutes || (r.walkMin > 0 && r.walkMin <= state.minutes)) &&
    (state.mood !== 'run' || r.offleash) &&
    routeFilters.every(([key, , matches]) => !state.filters.has(key) || matches(r))
  ).sort((a, b) => {
    if (routeOrigin() === HERE) {
      const diff = (distanceToStart(a) ?? Infinity) - (distanceToStart(b) ?? Infinity);
      if (diff) return diff;
    }
    return scoreRoute(b) - scoreRoute(a);
  });
}

function recommendationPool(list) {
  if (state.mood === 'rain') return list.filter(confirmedCover);
  const verified = list.filter(r => r.verified === true);
  return verified.length ? verified : list;
}

/* ---------------- views ---------------- */
function transitText(r) {
  return {
    'none': uiText('全程走'),
    'optional': uiText('可打车回'),
    'grab-home': uiText('回程打车'),
    'grab-both': uiText('来回打车')
  }[r.transit];
}

/* 阴凉 → 左侧色块的色调。green = 很阴凉，mixed = 一半，sun = 晒 */
function shadeTone(shadePct) {
  return shadePct >= 80 ? 'green' : shadePct >= 60 ? 'mixed' : 'sun';
}

/* 「待实地确认」小标记：没走过、数据没核过的路线要自己说出来 */
function pendingTag(r) {
  return r.verified === false
    ? `<span class="tag-pending">${uiText('待实地确认')}</span>`
    : '';
}

function routeCard(r, i) {
  const visited = state.visited.has(r.id);
  const tone = shadeTone(r.shadePct);
  const thumbIcon = r.offleash ? 'run' : (r.water.length ? 'drop' : 'leaf');

  const pills = [
    `<span class="pill"><b>${r.walkMin}</b> ${uiText('分钟')}</span>`,
    `<span class="pill"><b>${r.distanceKm}</b> km</span>`,
    `<span class="pill">${transitText(r)}</span>`
  ];
  const hd = state.tab === 'explore' && routeOrigin() === HERE && distanceToStart(r) != null
    ? uiText('距起点 ') + distanceToStart(r).toFixed(1) + ' km' : homeDistText(r);
  if (hd) pills.push(`<span class="pill dist">${hd}</span>`);
  if (r.mine) pills.push(`<span class="pill mine">${uiText('我建的')}</span>`);
  if (r.offleash) pills.push(`<span class="pill hot">${uiText('可放绳')}</span>`);
  if (r.water.length) pills.push(`<span class="pill cool">${icon('drop')}${uiText('水碗')} ${r.water.length}</span>`);

  return `
  <article class="rcard ${visited ? 'visited' : ''}" data-route="${r.id}" tabindex="0" role="button">
    <div class="rcard-thumb tone-${tone}">
      <span class="rcard-icon">${icon(thumbIcon)}</span>
    </div>
    <div class="rcard-body">
      <h4>${escapeHTML(r.mine ? r.title : uiText(r.title))}${visited ? `<span class="rcard-check">${icon('check')}</span>` : ''}</h4>
      <p class="rcard-sum">${routeDescription(r)}</p>
      <div class="rcard-pills">${pills.join('')}</div>
      <div class="shadebar">
        <div class="shadebar-track"><i class="s" style="width:${r.shadePct}%"></i><i class="o" style="width:${100 - r.shadePct}%"></i></div>
        <span>${uiText('阴凉')} ${r.shadePct}%</span>
      </div>
      ${r.verified === false ? `<div class="rcard-flags">${pendingTag(r)}</div>` : ''}
    </div>
  </article>`;
}

/* 推荐理由：由天气和心情拼一句话，不是复述摘要 */
function reasonFor(r) {
  const w = routeWeather();
  const bits = [];
  const pattern=walkPattern(trackList);
  if (pattern.learned && r.walkMin>0 && Math.abs(pattern.minutes-r.walkMin)<=5)
    bits.push(english()?'Close to your usual walk duration':'和你们平常的散步时长接近');
  const matches = PREFERENCES.filter(([key,,test]) => state.preferences.includes(key) && test(r));
  if (matches.length) bits.push(english() ? 'Matches '+matches.slice(0,2).map(p=>uiText(p[1])).join(', ') : '符合你选的「' + matches.map(p => p[1]).slice(0,2).join('、') + '」');

  if (pawRisk(w)) bits.unshift(uiText('等路面降温后再走'));
  if (w?.rainRisk > 0.5) {
    bits.unshift(confirmedCover(r) ? uiText('这条有盖，仍需留意雷雨') : uiText('遮雨条件未确认，建议雨停后再走'));
  }
  if (!bits.length) {
    if (r.shadePct > 0) bits.push(english() ? `About ${r.shadePct}% shade` : `预计约 ${r.shadePct}% 路段有树荫`);
    if (r.walkMin > 0) bits.push(english() ? `${r.walkMin} min` : `约 ${r.walkMin} 分钟`);
    if (r.transit === 'none') bits.push(uiText('全程步行'));
  }

  if (!bits.length) bits.push(uiText('先看看沿途停靠点'));

  return bits.filter(Boolean).join(english() ? ', ' : '，');
}

/* 「今天走这条」大卡：结论 + 一个主按钮 */
function heroRouteCard(r, next) {
  const wet = routeWeather()?.rainRisk > 0.5;
  const later = wet || pawRisk(routeWeather());
  const label = wet ? (confirmedCover(r) ? uiText('有盖路线') : uiText('雨后备选')) :
    later ? uiText('晚些再走') : r.verified ? uiText('今天走这条') : uiText('路线参考');
  const visited = state.visited.has(r.id);
  const tone = shadeTone(r.shadePct);

  const pills = [
    `<span class="pill"><b>${r.walkMin}</b> ${uiText('分钟')}</span>`,
    `<span class="pill"><b>${r.distanceKm}</b> km</span>`,
    `<span class="pill">${transitText(r)}</span>`
  ];
  const hd = state.tab === 'explore' && routeOrigin() === HERE && distanceToStart(r) != null
    ? uiText('距起点 ') + distanceToStart(r).toFixed(1) + ' km' : homeDistText(r);
  if (hd) pills.push(`<span class="pill dist">${hd}</span>`);
  if (r.mine) pills.push(`<span class="pill mine">${uiText('我建的')}</span>`);
  if (r.offleash) pills.push(`<span class="pill hot">${uiText('可放绳')}</span>`);
  if (r.water.length) pills.push(`<span class="pill cool">${icon('drop')}${uiText('水碗')} ${r.water.length}</span>`);

  return `
  <article class="hero-card tone-${tone}">
    <div class="hero-card-top">
      <span class="hero-eyebrow">${icon('paw')}${label}</span>
      ${favoriteButton(r)}
      ${next ? `<button class="pick-next" data-next>${english()?"Another ↻":"换一条 ↻"}</button>` : ''}
    </div>
    <div class="hero-status" aria-live="polite">
      ${pendingTag(r)}
      <h3 class="hero-title" data-route="${r.id}" role="button" tabindex="0">${escapeHTML(r.mine ? r.title : uiText(r.title))}</h3>
    </div>
    <p class="hero-why">${reasonFor(r)}</p>
    ${waypointPreview(r) || `<p class="hero-sum">${routeDescription(r)}</p>`}
    <div class="rcard-pills">${pills.join('')}</div>
    ${later || GPS.active ? `<button class="hero-cta" data-route="${r.id}">${uiText('查看路线')}</button>` : `
    <button class="hero-cta" data-start-this="${r.id}">
      <span>${uiText('开始走这条')}</span>
      <small>${uiText('同时开 GPS 记录 · 走完存成一条轨迹')}</small>
    </button>
    <button class="hero-nav" data-nav-this="${r.id}">${icon('nav')}${uiText('只开 Google Maps 导航')}</button>`}
    ${visited ? `<p class="hero-note">${icon('check')}${uiText('你们走过这条')}</p>` : ''}
  </article>`;
}

function routeDescription(r) {
  const stops = r.waypoints.map(k => PLACES[k]?.name).filter(Boolean);
  if (!r.mine && r.verified === false && stops.length) return escapeHTML(stops.map(uiText).join(' → '));
  if (english() && r.mine && /^你自己走出来的路线，/.test(r.summary)) return `Recorded walk · ${Number(r.walkMin)} min · ${Number(r.distanceKm)} km`;
  return escapeHTML(r.summary || '');
}

function favoriteButton(r) {
  const active = state.favorites.has(r.id);
  return `<button class="save-place" data-fav="${r.id}" aria-pressed="${active}" aria-label="${active ? uiText('取消收藏') : uiText('收藏')}${escapeHTML(r.mine ? r.title : uiText(r.title))}">${active ? uiText('♥ 已收藏') : uiText('♡ 收藏')}</button>`;
}

function toggleFavorite(id) {
  if (state.favorites.has(id)) state.favorites.delete(id);
  else state.favorites.add(id);
  store.set('favorites', [...state.favorites]);
  render();
}

function todayPool() {
  const local = routeOrigin() ? ROUTES.filter(r => inRange(routeHomeKm(r),'local')) : [...ROUTES];
  const sorted = local.sort((a,b) => scoreRoute(b) - scoreRoute(a));
  const wet = routeWeather()?.rainRisk > 0.5;
  const covered = wet ? sorted.filter(confirmedCover) : [];
  if (covered.length) return covered;
  const verified = sorted.filter(r => r.verified === true);
  const pool = verified.length ? verified : sorted;
  // Rotate comparable choices daily in Singapore, keeping nearby and preferred routes first.
  if (!wet && !pawRisk(routeWeather()) && !state.preferences?.length && pool.length > 1) {
    const count = pool.filter(r => scoreRoute(pool[0]) - scoreRoute(r) <= 4).length;
    const day = Math.floor((Date.now() + 8 * 3600000) / 86400000);
    pool.unshift(...pool.splice(day % count, 1));
  }
  return pool;
}

// Local calendar days keep the same line across refreshes and daylight saving changes.
// Each language has its own original excerpts, authors and titles.
// Pipes indicate a line break for the phone layout.
const verses = {
  zh: [
    ["行到水穷处，|坐看云起时。","王维","终南别业"],
    ["采菊东篱下，|悠然见南山。","陶渊明","饮酒·其五"],
    ["明月松间照，|清泉石上流。","王维","山居秋暝"],
    ["相看两不厌，|只有敬亭山。","李白","独坐敬亭山"],
    ["迟日江山丽，|春风花草香。","杜甫","绝句二首·其一"],
    ["竹外桃花三两枝，|春江水暖鸭先知。","苏轼","惠崇春江晚景·其一"],
    ["绿杨烟外晓寒轻，|红杏枝头春意闹。","宋祁","玉楼春"],
    ["小荷才露尖尖角，|早有蜻蜓立上头。","杨万里","小池"],
    ["沾衣欲湿杏花雨，|吹面不寒杨柳风。","志南","绝句"],
    ["云淡风轻近午天，|傍花随柳过前川。","程颢","春日偶成"],
    ["人闲桂花落，|夜静春山空。","王维","鸟鸣涧"],
    ["山光悦鸟性，|潭影空人心。","常建","题破山寺后禅院"],
    ["野旷天低树，|江清月近人。","孟浩然","宿建德江"],
    ["两个黄鹂鸣翠柳，|一行白鹭上青天。","杜甫","绝句"],
    ["稻花香里说丰年，|听取蛙声一片。","辛弃疾","西江月·夜行黄沙道中"],
    ["山重水复疑无路，|柳暗花明又一村。","陆游","游山西村"],
    ["莫听穿林打叶声，|何妨吟啸且徐行。","苏轼","定风波"],
    ["春眠不觉晓，|处处闻啼鸟。","孟浩然","春晓"],
    ["独坐幽篁里，|弹琴复长啸。","王维","竹里馆"],
    ["留连戏蝶时时舞，|自在娇莺恰恰啼。","杜甫","江畔独步寻花·其六"],
    ["好雨知时节，|当春乃发生。","杜甫","春夜喜雨"],
    ["闲来无事不从容，|睡觉东窗日已红。","程颢","秋日偶成"],
    ["梅子黄时日日晴，|小溪泛尽却山行。","曾几","三衢道中"],
    ["青箬笠，绿蓑衣，|斜风细雨不须归。","张志和","渔歌子"],
    ["梨花院落溶溶月，|柳絮池塘淡淡风。","晏殊","寓意"],
    ["不知近水花先发，|疑是经冬雪未销。","张谓","早梅"],
    ["微雨众卉新，|一雷惊蛰始。","韦应物","观田家"],
    ["最爱湖东行不足，|绿杨阴里白沙堤。","白居易","钱塘湖春行"],
    ["水晶帘动微风起，|满架蔷薇一院香。","高骈","山亭夏日"],
    ["松风吹解带，|山月照弹琴。","王维","酬张少府"]
  ],
  en: [
    ["And I shall have some peace there,|for peace comes dropping slow,","W. B. Yeats","The Lake Isle of Innisfree"],
    ["Afoot and light-hearted|I take to the open road,","Walt Whitman","Song of the Open Road"],
    ["My heart leaps up when I behold|A rainbow in the sky:","William Wordsworth","My Heart Leaps Up"],
    ["The only other sound’s the sweep|Of easy wind and downy flake.","Robert Frost","Stopping by Woods on a Snowy Evening"],
    ["To see a World in a Grain of Sand|And a Heaven in a Wild Flower","William Blake","Auguries of Innocence"],
    ["A thing of beauty is a joy for ever:","John Keats","Endymion"],
    ["Who has seen the wind?|Neither I nor you:","Christina Rossetti","Who Has Seen the Wind?"],
    ["And then my heart with pleasure fills,|And dances with the daffodils.","William Wordsworth","I Wandered Lonely as a Cloud"],
    ["I hear leaves drinking rain;","W. H. Davies","The Rain"],
    ["I loafe and invite my soul,","Walt Whitman","Song of Myself"],
    ["To make a prairie it takes a clover|and one bee,","Emily Dickinson","To make a prairie"],
    ["There will come soft rains|and the smell of the ground,","Sara Teasdale","There Will Come Soft Rains"],
    ["Come forth into the light of things,|Let Nature be your teacher.","William Wordsworth","The Tables Turned"],
    ["The fog comes|on little cat feet.","Carl Sandburg","Fog"],
    ["It is a beauteous evening,|calm and free,","William Wordsworth","It Is a Beauteous Evening"],
    ["The rain is raining all around,|It falls on field and tree,","R. L. Stevenson","Rain"],
    ["A Bird, came down the Walk -","Emily Dickinson","A Bird, came down the Walk"],
    ["Season of mists|and mellow fruitfulness,","John Keats","To Autumn"],
    ["The moon has a face|like the clock in the hall;","R. L. Stevenson","The Moon"],
    ["I love to rise in a summer morn,|When the birds sing on every tree;","William Blake","The School Boy"],
    ["Between the dark and the daylight,","H. W. Longfellow","The Children’s Hour"],
    ["There is a pleasure|in the pathless woods,","Lord Byron","Childe Harold’s Pilgrimage"],
    ["The world is so full|of a number of things,","R. L. Stevenson","Happy Thought"],
    ["I went out to the hazel wood,|Because a fire was in my head,","W. B. Yeats","The Song of Wandering Aengus"],
    ["No time to stand beneath the boughs|And stare as long as sheep or cows.","W. H. Davies","Leisure"],
    ["The lark’s on the wing;","Robert Browning","Pippa Passes"],
    ["The sea is calm to-night.","Matthew Arnold","Dover Beach"],
    ["The lowing herd winds slowly|o’er the lea,","Thomas Gray","Elegy Written in a Country Churchyard"],
    ["The Sun does arise,|And make happy the skies.","William Blake","The Ecchoing Green"],
    ["Look at the stars! look,|look up at the skies!","G. M. Hopkins","The Starlight Night"]
  ]
};
const walkNotes = [
  '慢一点。|这段时间只属于你们。',
  '松一松肩膀，|听听身旁的脚步声。',
  '今天的路，|让小鼻子来选。',
  '有些地方值得停下来，|比如一片刚落下的叶子。',
  '先把没做完的事，|留在门的另一边。',
  '走得近一点，|也能看见新的风景。',
  '你看树梢，|它读树下的消息。',
  '给彼此一点时间，|慢慢熟悉今天的风。',
  '今天，|试着跟上它的慢。',
  '一条熟悉的小路，|每天都有新的气味。',
  '停下来的这一分钟，|也算一起散过步。',
  '深呼吸。|让脚步跟着呼吸走。',
  '有没有发现，|它偶尔会回头等你？',
  '这一小段路，|留给并肩走的你们。',
  '今天不用赶路，|绕一点远也好。',
  '等它闻完这片草，|也等自己松一口气。',
  '抬头看看，|今天的天空是什么颜色？',
  '熟悉的转角，|换个方向走走看。',
  '把耳朵借给风，|听听树叶说了什么。',
  '它在闻花，|你也可以。',
  '今天的步子，|小一点也很好。',
  '看看地上的影子，|谁的耳朵更长？',
  '你们走过的路，|只有你们知道它的故事。',
  '慢慢走，|让牵绳垂成一个微笑。',
  '留意它停下来的地方。|那里藏着什么呢？',
  '在两次呼吸之间，|听听这个街区。',
  '今天的目的地，|可以是最喜欢的那棵树。',
  '它用鼻子认路，|你用脚步记住今天。',
  '把手机放进口袋，|看看身旁的小伙伴。',
  '走走停停，|刚好够看一朵花。',
  '和你一起，|回家的路也值得慢慢走。'
];
const englishNotes = [
  "Slow down.|This time is yours.",
  "Follow that nose.|See where it leads.",
  "Take a breath.|Feel the air change.",
  "Let the leash go slack.|Find a shared pace.",
  "A familiar path.|A different sky.",
  "Leave room|for a little detour.",
  "Stop together.|Listen for birds.",
  "No hurry today.|Just you two.",
  "A little sunshine|on two happy faces.",
  "Look up.|The leaves are dancing.",
  "Let each sniff|last a little longer.",
  "Take the shady side.|Stay a while.",
  "A quiet street.|A wagging tail.",
  "One soft step|after another.",
  "Let the day settle|as you walk.",
  "The long way home|can wait for you.",
  "Look for a flower|you missed yesterday.",
  "Be here together.|That’s enough.",
  "Listen to the rhythm|of paws and shoes.",
  "A small adventure|around the corner.",
  "Let your shoulders drop.|Breathe out slowly.",
  "The wind brings news.|Let them read it.",
  "Follow the light|between the trees.",
  "Every pause|is part of the walk.",
  "Take a moment|to notice the sky.",
  "Turn down the noise.|Tune in to each other.",
  "Make a little room|for wonder.",
  "Walk side by side.|Let the rest wait.",
  "Find a bench.|Watch the world go by.",
  "Stop for a flower.|Stay for the scent.",
  "Even the way home|is worth taking slowly."
];

// Each day has its own starting point. Only completed changes advance the reading.
function readingDeck(lang) {
  const notes = lang==='en' ? englishNotes : walkNotes;
  return notes.flatMap((text,i)=>[[text],...(verses[lang][i] ? [verses[lang][i]] : [])]);
}
const readings = {zh:readingDeck('zh'), en:readingDeck('en')};
function homeReading(date=new Date(), lang=english()?'en':'zh') {
  const day = Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000;
  const deck = readings[lang];
  const saved = store.get('reading',null);
  // Seven is coprime with 61 and avoids repeating yesterday’s first pull.
  let index = ((day * 7) % deck.length + deck.length) % deck.length;
  if (Number.isInteger(saved?.index) && deck[saved.index]) {
    if (saved.day===day) index=saved.index;
    else if (saved.index===index) index=(index+1)%deck.length;
  }
  return {index,entry:deck[index], next:{day,index:(index+1)%deck.length}};
}
// Zero-based poem and note selections, curated separately in each language.
// Keep the originals intact, including the author's line breaks and attribution.
const readingThemes = {
  zh: {
    coast:   [[0,9,27,22], [7,11,16,0,23,13,8,14]],
    sky:     [[0,9,13,21], [16,7,11,0,21,14]],
    lake:    [[11,27,0,5,7,22], [10,11,7,13,24,5]],
    mist:    [[11,6,0,3], [0,1,4,8,11,25]],
    woods:   [[18,16,13,15,3,17,22], [3,6,18,26,2,9,17,27,28]],
    flowers: [[1,4,5,6,7,19,25,28], [19,29,15,24,20,2,9]],
    dusk:    [[12,24,29,10], [30,4,0,21,22,25,28,1]],
    night:   [[2,10,12,14,24,29], [30,25,1,22,0,12,28]],
    rain:    [[8,16,20,23,26], [1,4,8,18,25]]
  },
  en: {
    coast:   [[4,6,0,9,2], [2,7,21,24,20,26,0,27]],
    sky:     [[2,6,12,25,28], [4,7,8,21,24,26]],
    lake:    [[0,5,6,12,16], [6,20,24,28,17,23]],
    mist:    [[13,17,0,9], [0,2,13,20,25,26]],
    woods:   [[21,24,23,16,19,1,12], [1,5,6,9,10,11,18,19,22]],
    flowers: [[4,7,10,5,22,25], [16,29,10,8,23,26,17]],
    dusk:    [[14,20,27,26], [14,15,30,17,13,0,24]],
    night:   [[18,26,29,14], [12,14,15,30,17,18,25]],
    rain:    [[8,11,15,3], [2,4,20,21,25]]
  }
};
function sceneReading(view,image,lang=english()?'en':'zh',date=new Date()) {
  const cursor=homeReading(date,lang);
  const theme=view?.kind==='bay' ? (image==='day'?'sky':image) : view?.theme;
  if (!theme) return cursor; // Minimal mode keeps the full chronological rotation.
  const [poems,notes]=readingThemes[lang][theme];
  const saved=store.get('reading',null);
  const recent=saved?.lang===lang && Array.isArray(saved.recent) ? saved.recent : [];
  const preferPoem=recent.length ? recent[0]%2===0 : cursor.index%2===1;
  // The deck alternates note, poem, note. Avoid the last eight even across views.
  const candidates=[poems.map(i=>i*2+1),notes.map(i=>i*2)];
  if (!preferPoem) candidates.reverse();
  const options=candidates.flat().filter(id=>!recent.includes(id));
  const pool=options.length ? options : [recent.slice().reverse().find(id=>candidates.flat().includes(id))];
  const preferred=pool.filter(id=>candidates[0].includes(id));
  const choices=preferred.length ? preferred : pool;
  const id=choices[cursor.index%choices.length];
  return {entry:readings[lang][id],next:{...cursor.next,lang,recent:[id,...recent.slice(0,7)]}};
}
function verseHTML([text,author,title]) {
  const credit = author ? `<p class="verse-credit">${escapeHTML(author)} · <cite>${escapeHTML(title)}</cite></p>` : '';
  return `<h1 class="daily-note">${text.split('|').map(escapeHTML).join('<br>')}</h1>${credit}`;
}
const scenePhotos = [
  {theme:'coast', src:'art/views/sentosa.jpg', focus:50, zh:'圣淘沙', en:'Sentosa', author:'Tirth Kesharia', url:'https://unsplash.com/photos/two-palm-trees-on-a-beach-with-a-body-of-water-in-the-background-VfNdZnjCRjI'},
  {theme:'woods', src:'art/views/orchid-path.jpg', focus:62, zh:'新加坡植物园', en:'Singapore Botanic Gardens', author:'Annie Spratt', url:'https://unsplash.com/photos/pathway-surrounded-by-plants-during-day-deHOEUf7X4M'},
  {theme:'lake', src:'art/views/reflections.jpg', focus:39, zh:'新加坡植物园', en:'Singapore Botanic Gardens', author:'Christian Anasco', url:'https://unsplash.com/photos/green-trees-beside-river-under-blue-sky-during-daytime-5FsBZaMNyOc'},
  {theme:'flowers', src:'art/views/canna.jpg', focus:53, zh:'新加坡植物园', en:'Singapore Botanic Gardens', author:'Madhav Kurup', url:'https://unsplash.com/photos/yellow-canna-lily-by-pond-U_WgC0zQJYk'},
  {theme:'dusk', src:'art/views/east-dusk.jpg', focus:52, zh:'东海岸公园', en:'East Coast Park', author:'Nguyen Thu Hoai', url:'https://unsplash.com/photos/park-near-body-of-water-IzuokvBbLfw'},
  {theme:'coast', src:'art/views/changi-surf.webp', focus:49, zh:'樟宜海滩公园', en:'Changi Beach Park', author:'Hongbin', url:'https://unsplash.com/photos/a-bird-standing-on-top-of-a-sandy-beach-next-to-the-ocean-1jlk8PS6s2M'},
  {theme:'woods', src:'art/views/clementi.webp', focus:41, zh:'金文泰森林', en:'Clementi Forest', author:'Joylynn Goh', url:'https://unsplash.com/photos/a-lush-green-forest-filled-with-lots-of-trees-I4gQekaiKgk'},
  {theme:'coast', src:'art/views/twin-palms.webp', focus:49, zh:'圣淘沙', en:'Sentosa', author:'Sohan Rayguru', url:'https://unsplash.com/photos/a-couple-of-palm-trees-sitting-on-top-of-a-sandy-beach-enr8Q5Cf5Sk'},
  {theme:'woods', src:'art/views/garden-arch.webp', focus:50, zh:'新加坡植物园', en:'Botanic Gardens', author:'Simon Wiedensohler', url:'https://unsplash.com/photos/a-path-through-a-forest-Vwn22__EsFs'},
  {theme:'mist', src:'art/views/ubin-mist.webp', focus:55, zh:'乌敏岛', en:'Pulau Ubin', author:'Jeremy Kwok', url:'https://unsplash.com/photos/green-trees-beside-lake-under-white-clouds-during-daytime-k8UW9oJCC78'},
  {theme:'coast', src:'art/views/leaning-palm.webp', focus:46, zh:'圣淘沙', en:'Sentosa', author:'Tobi', url:'https://unsplash.com/photos/green-palm-tree-on-beach-during-daytime-Gi77XPCfRA4'},
  {theme:'woods', src:'art/views/fern.webp', focus:51, zh:'金文泰森林', en:'Clementi Forest', author:'Joylynn Goh', url:'https://unsplash.com/photos/a-rope-wrapped-around-a-tree-in-the-middle-of-a-forest-ohr9op3X_9o'},
  {theme:'coast', src:'art/views/southern-islands.webp', focus:37, zh:'南部岛屿', en:'Southern Islands', author:'Amir Deljouyi', url:'https://unsplash.com/photos/a-group-of-islands-surrounded-by-water-0usebanTpGM'},
  {theme:'woods', src:'art/views/bamboo.webp', focus:69, zh:'新加坡植物园', en:'Botanic Gardens', author:'Antoinette Biehlmeier', url:'https://unsplash.com/photos/a-path-in-the-middle-of-a-lush-green-field-2Qa5DyTGXD4'},
  {theme:'dusk', src:'art/views/east-sunset.webp', focus:39, zh:'东海岸公园', en:'East Coast Park', author:'Christoph Theisinger', url:'https://unsplash.com/photos/silhouette-of-trees-near-body-of-water-during-sunset-7ILPdqG7Qn0'},
  {theme:'lake', src:'art/views/ubin-blue.webp', focus:49, zh:'乌敏岛', en:'Pulau Ubin', author:'Afifi Zulkifle', url:'https://unsplash.com/photos/green-trees-beside-body-of-water-during-daytime-8G23UwFQ4hA'},
  {theme:'coast', src:'art/views/palawan.webp', focus:52, zh:'巴拉湾海滩', en:'Palawan Beach', author:'John Marvin De Jose', url:'https://unsplash.com/photos/palm-tree-near-body-of-water-during-daytime-8QBitO9u9oA'},
  {theme:'lake', src:'art/views/garden-lake.webp', focus:38, zh:'新加坡植物园', en:'Botanic Gardens', author:'Antoinette Biehlmeier', url:'https://unsplash.com/photos/a-body-of-water-surrounded-by-lush-green-trees-K_hcYJK8WgI'},
  {theme:'sky', src:'art/views/ubin-palm.webp', focus:50, zh:'乌敏岛', en:'Pulau Ubin', author:'Jeremy Kwok', url:'https://unsplash.com/photos/palm-tree-under-blue-sky-during-daytime-iBjNNO3exNE'},
  {theme:'coast', src:'art/views/east-shore.webp', focus:86, zh:'东海岸', en:'East Coast', author:'SnapSaga', url:'https://unsplash.com/photos/a-sandy-beach-with-palm-trees-and-the-ocean-in-the-background-QfljHCsb3yY'}
];
function bayArt(weather) { return `art/views/adagio-${weather}.jpg`; }
const drawings = [
  {kind:'bay'},
  {kind:'shore', theme:'coast', src:'art/views/adagio-shore.jpg'},
  {kind:'trees', theme:'woods', src:'art/views/adagio-trees.jpg'},
  {kind:'meadow', theme:'flowers', src:'art/views/adagio-meadow.jpg'}
];

function photoSources() {
  return scenePhotos.map(p => `<li><a href="${p.url}" target="_blank" rel="noopener">${english()?p.en:p.zh} · © ${p.author}</a>
    <a href="https://unsplash.com/license" target="_blank" rel="noopener">Unsplash</a></li>`).join('');
}

// Save only the selected view, separately for each profile and style.
function currentView(scene, weather) {
  const views = scene==='photo' ? scenePhotos : scene==='illustration' ? drawings : [];
  const saved = store.get('view-'+scene,0);
  const selected = (scene==='photo' ? views.find(p=>p.src===saved) :
    Number.isInteger(saved) && views[saved]) || views[0];
  const src = selected?.src || (views.length ? bayArt(weather) : 'art/adagio.webp');
  return {views, selected, src};
}

function scenePicture(selected,src,image) {
  return `<picture>
      ${selected?.kind==='bay' && image==='day' ? `<source media="(max-height:780px), (min-aspect-ratio:1/2)" srcset="${bayArt('compact')}">` : ''}
      <img class="bay-art" style="--focus:${selected?.focus || 50}%" src="${src}" fetchpriority="high" alt="">
    </picture>`;
}

function showWeatherDetails() {
  if (document.querySelector('dialog[open]')) return;
  const panel = document.createElement('dialog');
  panel.className = 'scene-panel forecast-panel';
  panel.setAttribute('aria-labelledby','weather-heading');
  panel.innerHTML = `<header><h2 id="weather-heading">${english()?'Walking weather':'散步天气'}</h2>
    <button aria-label="${english()?'Close':'关闭'}">×</button></header><section class="rain" hidden></section><div data-forecast></div>`;
  document.body.append(panel);
  panel.querySelector('button').onclick = () => panel.close();
  panel.onclick = e => { if (e.target===panel && e.clientY<panel.getBoundingClientRect().top) panel.close(); };
  let down;
  panel.addEventListener('touchstart',e=>{
    down = !e.target.closest(".rain") && panel.scrollTop===0 && e.touches.length===1 ? e.touches[0].clientY : null;
  },{passive:true});
  panel.addEventListener('touchend',e=>{
    if (down!=null && e.changedTouches[0].clientY-down>70) panel.close();
    down=null;
  },{passive:true});
  panel.onclose = () => {panel.stopRadar?.();panel.remove();};
  Radar.sync(panel);
  renderWeather(panel.querySelector('[data-forecast]'),true);
  panel.showModal();
}

function sceneKeepsakes() {
  const saved = store.get('saved-scenes',[]);
  return Array.isArray(saved) ? saved : [];
}
function canHideHomeControls() {
  return !GPS.active && !$('.resume-btn') && !(state.weather?.rainMm>0) &&
    !(state.weather?.rainRisk>.5) && !pawRisk(state.weather);
}
function setSceneryOnly(active) {
  document.body.classList.toggle('scenery-only',active);
  $('.tabbar').inert = active || $('#sheet').classList.contains('open');
  const bay = $('.bay');
  if (!bay) return;
  bay.querySelector('.bay-copy').inert=active;
  bay.querySelector('[data-immerse]').setAttribute('aria-pressed',String(active));
}
function bindViewChange(bay) {
  const button = bay.querySelector('[data-change-view]');
  const scene = homeScene()[0];
  const {views,selected} = currentView(scene);
  const message = button.querySelector('span');
  const owner = walkOwner();
  const index = views.length ? (views.indexOf(selected)+1)%views.length : -1;
  const upcoming = views[index];
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let start, layer, loaded, progress=0;
  // Keep the next decoded picture behind the fixed weather and typography.
  function prepare() {
    if (loaded) return loaded;
    const image = bayScene(state.weather).image;
    layer = document.createElement('div');
    layer.className = 'scene-reveal';
    layer.dataset.view = upcoming.kind || scene;
    layer.setAttribute('aria-hidden','true');
    layer.innerHTML = scenePicture(upcoming,upcoming.src || bayArt(image),image);
    const img = layer.querySelector('img');
    img.className = 'scene-next';
    img.fetchPriority = 'low';
    bay.append(layer);
    loaded = img.decode().then(()=>true,()=>false);
    return loaded;
  }
  const current=bay.querySelector('.bay-art');
  const copy=bay.querySelector('.reading-copy');
  const credit=bay.querySelector('.scene-credit');
  // Composite the incoming image over a fully opaque base. No moving edge or blank frame.
  function reveal(value) {
    progress=value;
    if (!motion.matches) return;
    if (layer) {
      layer.style.opacity=String(value);
      layer.style.transform=`translate3d(0,${-8*(1-value)}px,0) scale(${1+.045*(1-value)})`;
      current.style.scale=String(1+.055*value);
      current.style.translate=`0 ${10*value}px`;
    }
    if (copy) copy.style.opacity=String(Math.max(0,1-value*1.55));
    if (credit) credit.style.opacity=String(Math.max(0,1-value*1.7));
  }
  function reset() {
    if (start?.horizontal) settleTab(start,false);
    start = null;
    bay.classList.remove('pulling','ready');
    if (!button.disabled && progress) reveal(0);
    message.textContent = '';
  }
  async function next() {
    if (button.disabled || !bay.isConnected) return;
    start=null;
    button.disabled = true;
    bay.classList.remove('pulling','ready');
    message.textContent = '';
    if (upcoming && !await prepare()) {
      reveal(0);
      layer.remove();
      layer = loaded = null;
      button.disabled = false;
      message.textContent = english()?'Tap to retry':'点按重试';
      return;
    }
    if (!bay.isConnected || walkOwner()!==owner) return;
    if (motion.matches && (upcoming || copy)) {
      const duration=upcoming ? Math.round(210+(1-progress)*230) : 150;
      const target=upcoming ? layer : copy;
      const opacity=getComputedStyle(target).opacity;
      bay.style.setProperty('--settle',duration+'ms');
      bay.classList.add('settling');
      reveal(1);
      const animation=target.animate([{opacity},{opacity:upcoming?1:0}],
        {duration,easing:'cubic-bezier(.22,.68,.22,1)'});
      await animation.finished.catch(()=>{});
      if (!bay.isConnected || walkOwner()!==owner) return;
      bay.classList.remove('settling');
    }
    const focused = document.activeElement===button;
    if (upcoming) {
      const value = scene==='photo' ? views[index].src : index;
      store.set('view-'+scene,value);
      if (store.get('view-'+scene,-1)!==value) {
        button.disabled=false;
        reset();
        message.textContent=english()?'Storage unavailable':'无法保存设置';
        return;
      }
    }
    const hasNote = !!copy;
    if (hasNote) store.set('reading',sceneReading(selected,bayScene(state.weather).image).next);
    render();
    const updated = document.querySelector('.bay');
    if (hasNote && motion.matches) {
      updated.querySelector('.reading-copy')?.animate(
        [{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
        {duration:330,delay:upcoming?75:0,fill:'backwards',easing:'ease-out'});
    }
    if (focused) updated.querySelector('[data-change-view]')?.focus({preventScroll:true});
  }
  if (upcoming && motion.matches) prepare();
  const canChange = upcoming || bay.querySelector('.daily-note');
  button.hidden = !canChange;
  button.onclick = next;
  const immersive = () => document.body.classList.contains('scenery-only');
  const toggle = () => {
    if (!immersive() && !canHideHomeControls()) return showWeatherDetails();
    setSceneryOnly(!immersive());
  };
  bay.querySelector('[data-immerse]').onclick = toggle;
  bay.oncontextmenu = e => { if (!e.target.closest('button')) e.preventDefault(); };
  bay.onpointerdown = e => {
    if (!e.isPrimary) return reset();
    bay.querySelector(".gesture-intro")?.remove();
    if (button.disabled || e.button!==0 || e.target.closest('button,a,input') || innerHeight<531 && e.pointerType==='touch') return;
    if (e.pointerType==='touch' && (e.clientX<18 || e.clientX>innerWidth-18)) return;
    start = {x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp,tab:'today'};
    bay.setPointerCapture(e.pointerId);
  };
  bay.onpointermove = e => {
    if (!start || e.pointerId!==start.id) return;
    const dx=e.clientX-start.x, dy=e.clientY-start.y;
    if (!start.moved && Math.hypot(dx,dy)>9) {
      start.moved=true;
      start.horizontal=Math.abs(dx)>Math.abs(dy)*1.2;
    }
    if (start.horizontal) return dragTab(start,dx,e.timeStamp);
    if (!start.moved) return;
    const down=canChange && dy>0 && dy>Math.abs(dx)*1.2;
    const ready=down && dy>=72;
    bay.classList.toggle('pulling',!!down);
    bay.classList.toggle('ready',!!ready);
    if (motion.matches && (down || progress)) {
      if (upcoming && !layer) prepare();
      const pull=Math.max(0,dy-9);
      reveal(down ? .92*(1-Math.exp(-pull/115)) : 0);
    }
  };
  bay.onpointercancel = bay.onlostpointercapture = () => { if (start) reset(); };
  bay.onpointerup = e => {
    if (!start || e.pointerId!==start.id) return;
    const dx=e.clientX-start.x, dy=e.clientY-start.y;
    const tap=!start.moved && Math.hypot(dx,dy)<11 && e.timeStamp-start.time<420;
    if (start.horizontal || (!start.moved && isTabSwipe(dx,dy))) {
      const from=start;
      start=null;
      return finishTab(from,dx,dy,e.timeStamp);
    }
    start=null;
    if (canChange && dy>=72 && dy>Math.abs(dx)*1.2) return next();
    reset();
    if (tap) return toggle();
    if (dy<=-60 && -dy>Math.abs(dx)*1.2) return showWeatherDetails();
  };
  if (store.get('onboard',false) && !store.get('gesture-intro',false) && !GPS.active) {
    setTimeout(()=>{
      if (!bay.isConnected || document.hidden || start || document.querySelector('dialog[open],.sheet.open') || immersive()) return;
      const hint = document.createElement('div');
      hint.className='gesture-intro';
      hint.textContent=english()?'Swipe up for weather · Swipe sideways for tabs':'上滑看天气 · 左右滑动切页';
      bay.append(hint);
      store.set('gesture-intro',true);
      setTimeout(()=>hint.remove(),3100);
    },850);
  }
}

const homeScenes = [
  ['illustration','散步插画','滨海湾随天气变化',bayArt('day')],
  ['photo','自然实景','新加坡自然风光',scenePhotos[0].src],
  ['quiet','留白','Adagio 和一只小黄蝶','art/adagio.webp']
];
function homeScene() {
  return homeScenes.find(([id])=>id===store.get('scene','illustration')) || homeScenes[0];
}
function chooseScene() {
  const panel = document.createElement('dialog');
  const owner = walkOwner();
  panel.className = 'scene-panel';
  panel.setAttribute('aria-labelledby','scene-heading');
  const chosen = homeScene()[0];

  panel.innerHTML = `<form method="dialog">
    <header><h2 id="scene-heading">${uiText('显示设置')}</h2><button value="cancel" aria-label="${uiText('关闭')}">×</button></header>
    <fieldset class="language"><legend>语言 / Language</legend>
      <label><input type="radio" name="language" value="zh" ${english()?'':'checked'}>简体中文</label>
      <label><input type="radio" name="language" value="en" ${english()?'checked':''}>English</label>
    </fieldset>
    <h3>${uiText('首页风格')}</h3>
    ${homeScenes.map(([id,title,desc,src])=>`<label class="scene-option">
      <img src="${src}" alt=""><span><strong>${uiText(title)}</strong><small>${uiText(desc)}</small></span>
      <input type="radio" name="scene" value="${id}" ${id===chosen?'checked':''}>
    </label>`).join('')}
    <label class="note-choice"><span><strong>${english()?'Poems & notes':'诗句与寄语'}</strong><small>${english()?'A fresh line each day. Pull for another.':'每天一句，下拉再读一句'}</small></span>
      <input type="checkbox" name="notes" ${store.get('notes',true)?'checked':''}></label>
    <button class="ob-cta" value="save">${uiText('完成')}</button>
    <details class="view-sources"><summary>${english()?'Photo credits':'摄影作品与授权'}</summary>
      <small>${uiText('实景为摄影作品，天气以实测数据为准。')} ${uiText('调整尺寸及裁切')}</small>
      <ul>${photoSources()}</ul>
    </details>
  </form>`;
  document.body.append(panel);
  panel.onclose=()=>{
    if (panel.returnValue==='save' && owner===walkOwner()) {
      const values=new FormData(panel.querySelector('form'));
      setLanguage(values.get('language'));
      store.set('scene',values.get('scene'));
      store.set('notes',values.has('notes'));
      render();
    }
    panel.remove();
  };
  panel.showModal();
}

function renderToday() {
  const dogName = journal.profile?.dog_name || localDogName();
  const caution = state.weather?.rainRisk > 0.5 || pawRisk(state.weather);
  const {night,tone,image} = bayScene(state.weather);
  const [scene] = homeScene();
  const {selected,src} = currentView(scene,image);
  const warning = state.weather?.rainMm > 0 ? uiText('等雨停了再走吧。') :
    state.weather?.rainRisk > 0.5 ? uiText('预报有雨，晚点走？') : caution ? uiText('晚点再走吧。') : '';
  const note = store.get('notes',true) && !warning;
  const dog = dogName ? `<span>${escapeHTML(dogName)}</span>` : '';
  return `
  <section class="walk-invite bay ${night ? 'night' : ''} ${tone} ${scene}" data-view="${selected?.kind || scene}">
    ${scenePicture(selected,src,image)}
    <div class="bay-copy">
      ${note ? `<p class="walk-together">${dog ? english() ? 'With '+dog : '和 '+dog+' 一起' : uiText('今天的散步')}</p><div class="reading-copy">${verseHTML(sceneReading(selected,image).entry)}</div>` :
        `<h1>${dog ? dog+(english()?', ':'，') : ''}${warning || (night ? uiText('去散散步？') : uiText('出去走走？'))}</h1>`}
      <div id="wx" aria-live="polite"></div>
    </div>
    ${scene==='photo'?`<small class="scene-credit">${english()?selected.en:selected.zh} · © ${selected.author}</small>`:''}
    <button class="home-key" data-immerse aria-pressed="false">${english()?'Toggle scenery only':'切换纯风景'}</button>
    <button class="home-key change-view" data-change-view>${note ? (english()?'Next reading':'换一句') : (english()?'Change scenery':'换一张风景')}<span role="status"></span></button>
  </section>
  `;
}

function renderExplore() {
  const list = filteredRoutes();
  const moodLabel = m => m.id === 'run' ? uiText('去跑场') : m.label;
  const activeFilters = state.filters.size;
  const rain = state.mood === 'rain';
  const matches = rain ? recommendationPool(list) : list;
  const showPick = !state.mood && !activeFilters && !state.minutes && !state.onlySaved &&
    !state.mapOpen && ['all','local'].includes(state.range);
  const pool = showPick ? todayPool().filter(r => matches.includes(r)) : [];
  const top = pool.find(r => r.id === state.picked) || pool[0];
  const results = matches.filter(r => r !== top);
  const parksFirst = state.range !== 'all' || (routeOrigin() && showPick && !top);
  const parks = !state.mood && !activeFilters && !state.minutes && !state.onlySaved
    ? parksInRange(state.range) : [];
  return `
  <div class="walk-intro find-heading"><h1>${english()?'Explore':'探索'}</h1>
    <button data-discover="add">＋ ${english()?'Add a find':'添加发现'}</button></div>
  <section data-feed></section>
  <div id="route-browser">
  ${originSwitch()}
  <button class="home-line" data-edit-home><b>${routeOrigin() ? escapeHTML(routeOrigin()===HERE?uiText('当前位置'):originLabel()) : uiText('全岛精选')}</b><span>${uiText(HOME.configured?'修改出发地':'设置出发地')} ›</span></button>
  ${routeOrigin() ? `<div class="range-tabs">${[['local','2 km 内'],['near','2–5 km'],['far','5 km 外'],['all',singapore(routeOrigin())?'全岛':english()?'All':'全部']].map(([key,label]) =>
    `<button data-range="${key}" aria-pressed="${state.range === key}">${uiText(label)}</button>`).join('')}</div>` : ''}
  ${routeOrigin() ? loopPlanner() : ''}
  ${HERE.state !== 'ok' && HERE.state !== 'idle' ? `<p class="near-note">${locationStatus()}${english() ? (HOME.configured ? ' · Using home' : ' · Showing all routes') : `，${HOME.configured?'已使用常用出发地':'暂时显示全岛路线'}。`}</p>` : ''}
  ${top ? heroRouteCard(top,pool.length > 1) : ''}
  ${parksFirst ? parkIdeas(parks) : ''}
  ${showPick && routeOrigin() ? `<button class="more-toggle" data-explore>${uiText('还可以去哪里？ →')}</button>` : ''}
  <details class="route-tools" ${state.mood||state.minutes||state.filters.size||state.filtersOpen?'open':''}><summary>${english()?'Filter walks':'筛选路线'}</summary>
  <div class="moods">
    <h2>${uiText('今天想怎么走？')}</h2>
    <div class="mood-grid">
      ${MOODS.map(m => `
        <button class="mood" data-mood="${m.id}" aria-pressed="${state.mood === m.id}">
          <span class="m-label">${icon(m.icon)}${uiText(moodLabel(m))}</span>
          <span class="m-sub">${uiText(m.sub)}</span>
        </button>`).join('')}
    </div>
  </div>

  <div class="filter-block">
    <div class="time-options" role="group" aria-label="${uiText('最长步行时间')}">
      ${[0, 30, 40, 60].map(n => `<button data-minutes="${n}" aria-pressed="${state.minutes === n}">${n ? n + uiText(' 分钟内') : uiText('不限时')}</button>`).join('')}
    </div>
    <details class="filter-details" ${state.filtersOpen ? 'open' : ''}>
      <summary class="filter-head">
        <h2>${uiText('路线条件')}${activeFilters ? ' · ' + routeFilters.filter(([k]) => state.filters.has(k)).map(([,l]) => uiText(l)).join(english()?', ':'、') : ''}</h2>
        <span class="filter-caret">${icon('back')}</span>
      </summary>
      <div class="filters">
        ${routeFilters.map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${state.filters.has(k)}">${uiText(l)}</button>`).join('')}
        ${activeFilters ? `<button class="filter-clear" data-filter-clear>${uiText('清空条件')}</button>` : ''}
      </div>
    </details>
  </div>

  </details><div class="routes">
    <div class="routes-head"><h3>${rain ? uiText('已确认有盖') : top ? uiText('更多路线') : uiText('可选路线')}</h3><em aria-live="polite">${results.length}${english()?'':' 条'}</em></div>
    ${results.map(r => `<div class="result-wrap">${routeCard(r)}${favoriteButton(r)}</div>`).join('')}
    ${!parksFirst ? parkIdeas(parks) : ''}
    ${!matches.length ? `<div class="empty">${rain ? uiText('目前没有符合条件且已确认有盖的路线，等雨停再出门吧。') : state.onlySaved && !state.favorites.size ? uiText('点路线旁的「收藏」，下次就能在这里找到。') : uiText('没有符合条件的路线。')}<br><button class="pick-next" data-reset>${uiText('查看全部路线')}</button></div>` : ''}
  </div></div>`;
}

function routeStart(r) { return PLACES[r.waypoints[0]] || r.path?.[0]; }
function distanceToStart(r) {
  const p = routeStart(r);
  return p && HERE.lat != null ? haversineM(HERE, p) / 1000 : null;
}

// Project known coordinates only. Segments represent a schematic, not walking directions.
function projectStops(points, width, height) {
  const xs = points.map(p => Number(p.lng)), ys = points.map(p => Number(p.lat));
  const x = (Math.max(...xs) + Math.min(...xs)) / 2, y = (Math.max(...ys) + Math.min(...ys)) / 2;
  const scale = Math.min((width - 40) / (Math.max(...xs)-Math.min(...xs) || .00001),
    (height - 40) / (Math.max(...ys)-Math.min(...ys) || .00001));
  return points.map((p,i) => [width/2 + (xs[i]-x)*scale, height/2 - (ys[i]-y)*scale]);
}

function waypointPreview(r) {
  const points = r.mine ? r.path || [] : r.waypoints.map(k => PLACES[k]).filter(Boolean);
  if (points.length < 2) return '';
  if (!r.mine) {
    return `<div class="stop-strip">${points.map(p => `<span>${escapeHTML(uiText(p.name))}</span>`).join('')}</div>`;
  }
  const xy = projectStops(points, 320, 88);
  return `<div class="route-sketch"><svg viewBox="0 0 320 88" aria-hidden="true">
    <path d="${xy.map(([x,y],i) => (!i || points[i].segmentStart ? 'M' : 'L') + x + ',' + y).join(' ')}" fill="none" stroke="var(--forest)" stroke-width="3"/>
    ${(r.mine ? [xy[0], xy.at(-1)] : xy).map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join('')}
    </svg><span>${r.mine ? uiText('已走轨迹') : uiText('途经点示意')}</span></div>`;
}

function footprintPreview(){
  const legs=[];
  for(const row of trackList.slice(0,8)){
    if(row.points?.length>1)legs.push(...footprintLegs(row.points));
    if(legs.length>=20)break;
  }
  const points=legs.slice(0,20).flat();
  if(!points.length)return icon('map');
  const xy=projectStops(points,150,84);
  let n=0;
  return `<svg viewBox="0 0 150 84" aria-hidden="true">${legs.slice(0,20).map(leg=>{
    const line=xy.slice(n,n+leg.length);n+=leg.length;
    return `<path d="M${line.map(p=>p.join(',')).join('L')}" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="2.8" opacity=".65"/>`;
  }).join('')}</svg>`;
}
function renderJournal() {
  const empty = !trackList.length && !journal.walks.length;
  return `${GPS.active ? `<section class="first-walk live-walk">
    <img src="art/leash.webp" alt="">
    <h2 data-live-title>${GPS.paused ? uiText('这趟散步已暂停') : uiText('正在散步')}</h2>
    <p data-live-stats>${liveWalkStats()}</p>
    </section>` : empty ? `<section class="first-walk">
    <img src="art/leash.webp" alt=""><h2>${uiText('从第一次散步开始')}</h2>
    <p>${uiText('沿途拍张照，回来写一句日记。')}</p>
    <button class="ob-cta" data-start-gps>${uiText('记录第一次散步')}</button>
    </section>` : ''}
    <div class="my-sections">
      <button data-diary-home>${english()?'Diary':'日记'}</button>
      <button data-discover="mine">${english()?'My finds':'发现'}</button>
      <button data-discover="saved">${english()?'Saved':'收藏'}</button>
    </div>
    ${trackList.length ? `<button class="atlas-entry" data-footprints>${footprintPreview()} ${english()?'Our footprints':'一起走过的路'} <span>›</span></button>` : ''}
    ${trackList.length ? trackListHTML() : ''}
    ${journal.walks.some(w => !w.track_id) ? walkLogHTML() : ''}
    ${state.visited.size ? `<details class="walk-history"><summary>${uiText('走过的路线')} · ${state.visited.size}</summary>
      ${ROUTES.filter(r => state.visited.has(r.id)).map(routeCard).join('')}</details>` : ''}`;
}

/* 轨迹列表：每次 GPS 记录，点进去能再看那张路线图 */
function trackListHTML() {
  const list = (typeof trackList !== 'undefined' && trackList) ? trackList : [];
  const pending = (typeof localPendingCount !== 'undefined') ? localPendingCount : 0;

  const head = `<div class="block-head">
    <h3>${uiText('散步日记')} <span class="h-count">${list.length}</span></h3>
    ${pending > 0 ? `<span class="block-tag">${pending} ${english()?'local':'条在本机'}</span>` : ''}
  </div>`;

  if (!list.length) {
    return `<div class="block soft">
      ${head}
      <div class="block-body"><div class="empty-soft">${uiText('还没有单独记过的路线。下次出门点首页的「开始记录」，走完就有一条了。')}</div></div>
    </div>`;
  }

  const syncBanner = (pending > 0 && account.user)
    ? `<div class="note-box info" style="margin:0 0 10px">${icon('info')}<span>${english()?`${pending} saved locally.`:`有 ${pending} 条还在本机。`}
        <button class="link-btn" data-sync-tracks>${uiText('同步到云端')}</button></span></div>`
    : '';

  const cards = list.map(t => {
    const dm = t.distance_m || 0;
    const dist = dm < 1000 ? `${Math.round(dm)} ${uiText('米')}` : `${(dm / 1000).toFixed(2)} ${uiText('公里')}`;
    const dt = new Date(t.started_at);
    const dateLabel = `${english()?dt.toLocaleDateString('en-GB',{month:'short',day:'numeric'}):`${dt.getMonth() + 1} 月 ${dt.getDate()} 日`}`;
    const timeLabel = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;

    return `
      <article class="track-card" data-track-uid="${escapeHTML(t.uid)}" tabindex="0" role="button">
        <div class="track-thumb">${t.photos?.length ? `<img data-thumb alt="${uiText('散步照片')}">` : icon('route')}</div>
        <div class="track-meta">
          <p class="track-date">${dateLabel} <span>${timeLabel}</span> · ${trackStatus(t)}</p>
          <p class="track-stats">${dist} · ${t.minutes || 0} ${uiText('分钟')}${t.note ? ' · ' + escapeHTML(t.note) : ''}</p>
        </div>

        <button class="track-del" data-del-track-uid="${escapeHTML(t.uid)}" aria-label="${uiText('删除这条轨迹')}">${icon('x')}</button>
      </article>`;
  }).join('');

  return `<div class="block">
    ${head}
    <div class="block-body">${syncBanner}<div class="memory-tabs"><button data-week>${english()?'Weekly journal':'散步周记'}</button><button data-month>${english()?'Monthly memories':'月度回忆'}</button></div><div class="track-list">${cards}</div></div>
  </div>`;
}

/* 遛狗日志：像 running log 一样的按天流水 */
function walkLogHTML() {
  if (typeof journal === 'undefined') return '';
  const ws = (journal.walks || []).filter(w => !w.track_id);

  if (!account.user) {
    return `<div class="block">
      <div class="block-head"><h3>${uiText('出门记录')}</h3></div>
      <div class="block-body">
        <div class="empty-soft">${uiText('登录后每次出门都能记一笔。路线、时长、心情、随手记都会存下来，换手机也在。')}</div>
      </div>
    </div>`;
  }

  if (!ws.length) {
    return `<div class="block">
      <div class="block-head"><h3>${uiText('出门记录')}</h3></div>
      <div class="block-body">
        <div class="empty-soft">${uiText('还没有记过。打开任意一条路线，点「记一笔」就好。')}</div>
      </div>
    </div>`;
  }

  return `<div class="block">
    <div class="block-head"><h3>${uiText('出门记录')} <span class="h-count">${ws.length}</span></h3></div>
    <div class="block-body">
      <div class="walk-list">${ws.map(walkCardHTML).join('')}</div>
    </div>
  </div>`;
}

/* ---------------- account strip ---------------- */
function openGoogleNav(r) {
  const dest = routeStart(r);
  if (!dest) { alert(uiText('还没有这条路线的起点。')); return; }
  // A district reference point is not a navigation origin. Let Maps locate the walker.
  window.open(`https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=walking`, '_blank', 'noopener');
}

/* ---------------- detail sheet ---------------- */
function openRoute(id, opts = {}) {
  const r = ROUTES.find(x => x.id === id);
  if (!r) return;
  state.route = r;
  // 拉取这条路线上的公开标记。只在首次打开时拉一次，
  // 否则 loadSpots 每次 resolve 都会重进 openRoute，形成重画死循环。
  if (account.sb && !opts.noFetch) {
    loadSpots(id).then(() => {
      if (state.route && state.route.id === id && $('#sheet').classList.contains('open')) {
        openRoute(id, { noFetch: true });
      }
    }).catch(() => {});
  }
  const sheet = $('#sheet');

  const visited = state.visited.has(r.id);
  const startName = uiText('当前位置');

  const tl = [];
  tl.push(`<div class="tl-item home">
    <p class="tl-name">${startName}</p>
    <p class="tl-meta">${uiText('到起点的步行时间请看导航')}</p>
  </div>`);

  if (r.mine && !r.waypoints.length) {
    // 自建路线没有地名途经点：用轨迹本身说一句话
    tl.push(`<div class="tl-item">
      <p class="tl-name">${uiText('你走出来的那条线')}</p>
      <p class="tl-meta">${r.walkMin} ${uiText('分钟')} · ${r.distanceKm} km · ${(r.path || []).length} ${english()?'points':'个点'}</p>
    </div>`);
  }
  r.waypoints.forEach((w, i) => {
    const p = PLACES[w];
    const wtr = WATER.filter(x => x.placeId === w);
    tl.push(`<div class="tl-item ${wtr.length ? 'water' : ''}">
      <p class="tl-name">${uiText(p.name)}</p>
      <p class="tl-meta">${i ? uiText('途经') : uiText('路线起点')} · ${p.type === 'park' ? uiText('公园') : p.type === 'gate' ? uiText('园门') : p.type === 'beach' ? uiText('海边') : p.type === 'trail' ? uiText('步道') : uiText('街区')}</p>
      ${wtr.map(x => `<p class="tl-note ${x.bowl === 'confirmed' ? 'bowl' : ''}">${x.bowl === 'confirmed' ? uiText('水碗') : uiText('饮水提醒')} · ${uiText(x.name)} — ${uiText(x.note)}</p>`).join('')}
    </div>`);
  });

  if (r.transit === 'grab-home' || r.transit === 'grab-both') {
    tl.push(`<div class="tl-item warnpt">
      <p class="tl-name">${uiText('打车回')}</p>
      <p class="tl-meta">${uiText('GrabPet · 行程以叫车软件为准')}</p>
      <p class="tl-note">${uiText('叫车前，请确认车型可以搭载你的狗狗。')}</p>
    </div>`);
  }

  const ruleNote = r.dogsAllowed === 'partial'
    ? `<div class="note-box rule">${icon('alert')}<span><b>${uiText('不是全程可带狗。')}</b>${uiText(r.caution || '')}</span></div>`
    : '';

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="${uiText('返回')}">${icon('back')}</button>
      <p class="sheet-title">${escapeHTML(r.mine ? r.title : uiText(r.title))}</p>
      <button class="icon-btn ${visited ? 'done' : ''}" data-toggle="${r.id}">
        ${visited ? icon('check') + uiText('走过了') : uiText('标记走完')}
      </button>
    </div>

    <div class="detail-hero">
      ${favoriteButton(r)}<h2>${escapeHTML(r.mine ? r.title : uiText(r.title))}</h2>
      ${waypointPreview(r) || `<p>${routeDescription(r)}</p>`}
      <div class="metrics" style="margin-top:14px">
        <span class="metric"><b>${r.walkMin}</b> ${uiText('分钟')}</span>
        <span class="metric"><b>${r.distanceKm}</b> km</span>
        <span class="metric">${uiText('阴凉')} <b>${r.shadePct}%</b></span>
        <span class="metric">${transitText(r)}</span>
        ${r.offleash ? `<span class="metric hl">${uiText('可放绳')}</span>` : ''}
      </div>
    </div>

    <div class="detail-cta">
      <button class="cta-main" data-nav>
        ${icon('nav')}
        <span>
          <b>${uiText('开始导航')}</b>
          <small>${uiText('Google Maps · 导航到起点')}</small>
        </span>
      </button>
      <div class="cta-row">
        <button class="cta-mini" data-gps-here>${icon('route')}<span>${GPS.active ? uiText('返回散步') : uiText('记录这条')}</span></button>
        <button class="cta-mini" data-log-walk>${icon('check')}<span>${uiText('记一笔')}</span></button>
        <button class="cta-mini" data-add-spot>${icon('map')}<span>${uiText('标记地点')}</span></button>
        ${(r.transit === 'grab-home' || r.transit === 'grab-both')
          ? `<button class="cta-mini" data-grab>${icon('car')}<span>${uiText('叫车')}</span></button>`
          : ''}
      </div>
    </div>

    <div class="section"><button class="btn ghost full" data-route-tip>${english()?'Recommend this route':'推荐这条路线'}</button></div>
    ${journal.spots.length ? `
    <div class="section">
      <h3>${uiText('这条路上的标记')} <span class="h-count">${journal.spots.length}</span></h3>
      <div class="spot-list">
        ${journal.spots.map(spotCardHTML).join('')}
      </div>
    </div>` : ''}

    <div class="section">
      <h3>${uiText('这条路上')}</h3>
      <div class="timeline">${tl.join('')}</div>
    </div>

    ${r.verified === false ? `<div class="section"><div class="note-box warn">${icon('alert')}<span><b>${uiText('这条还没实地确认。')}</b>${uiText('标题、距离和时长都是按公开资料估的，具体哪几段能带狗走，等实地走过一次再改。')}</span></div></div>` : ''}
    ${r.caution ? `<div class="section"><div class="note-box caution">${icon('alert')}<span><b>${uiText('注意。')}</b>${uiText(r.caution)}</span></div></div>` : ''}
    ${ruleNote ? `<div class="section">${ruleNote}</div>` : ''}

    ${r.highlight ? `<div class="section">
      <div class="note-box info">${icon('info')}<span><b>${uiText('看点。')}</b>${uiText(r.highlight)}</span></div>
    </div>` : ''}
    <div class="section">
      <h3>${uiText('今天这个时段')}</h3>
      ${weatherBlock(r)}
    </div>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);
  $('[data-fav]', sheet).onclick = () => { toggleFavorite(id); openRoute(id, { noFetch: true }); };
  const toggle = $('[data-toggle]', sheet);
  if (toggle) toggle.onclick = async () => {
    await toggleVisited(r.id);
    openRoute(r.id);
    render();
  };
  const nav = $('[data-nav]', sheet);
  if (nav) nav.onclick = () => openGoogleNav(r);
  const grab = $('[data-grab]', sheet);
  if (grab) grab.onclick = () => {
    window.open('https://grab.onelink.me/2695613898?pid=prototype', '_blank');
  };

  const logBtn = $('[data-log-walk]', sheet);
  if (logBtn) logBtn.onclick = () => openLogWalk(r.id);

  const gpsBtn = $('[data-gps-here]', sheet);
  if (gpsBtn) gpsBtn.onclick = () => openGpsRecord(r.id);

  $('[data-route-tip]',sheet).onclick=()=>Discover.editor({kind:'route',route:r,track:r.mine?r.path:null});
  const spotBtn = $('[data-add-spot]', sheet);
  if (spotBtn) spotBtn.onclick = () => Discover.editor({along:r});

  bindSpotDeletes();
}

function weatherBlock(r) {
  const w = routeWeather();
  if (!w) return `<div class="note-box info">${icon('info')}<span>${uiText('没拿到天气，出门前看一眼天。')}</span></div>`;
  const wet = w.rainRisk > 0.5;
  const hot = pawRisk(w);
  const lines = [];
  if (english()) {
    if (w.rainAt) lines.push(`${sgTime(w.rainAt)} · ${w.rainMm > 0 ? 'Rain detected' : 'No rain detected'} nearby.`);
    if (w.forecast) lines.push(`${escapeHTML(w.area || 'Local')} 2-hour forecast · ${forecastText(w.forecast)}.`);
    if (w.pavementC != null) lines.push(`Estimated ground temperature ${Math.round(w.pavementC)}°C.`);
    if (wet) lines.push('Rain possible. Trees do not provide reliable shelter.');
    if (hot) lines.push('Hot pavement can hurt paws. Wait for it to cool.');
  } else {
    if (w.rainAt) lines.push(`${sgTime(w.rainAt)} 附近气象站${w.rainMm > 0 ? '测到降雨' : '未测到降雨'}。`);
    if (w.forecast) lines.push(`${escapeHTML(w.area || "出发地")} 两小时预报为${forecastText(w.forecast)}。`);
    if (w.pavementC != null) lines.push(`路面温度约 ${Math.round(w.pavementC)}°C，仅供参考。`);
    if (wet) lines.push('可能有雨，留意天气变化。树荫不能替代有盖步道。');
    if (hot) lines.push('路面可能烫脚，建议等路面降温后再出门。');
  }
  return `<div class="note-box ${wet || hot ? 'caution' : 'info'}">${icon('info')}<span>${lines.join(' ')}</span></div>`;
}

function closeSheet() {
  if (GPS.starting) return;
  if (GPS.active && $('#sheet #gps-full')) { gpsConfirmStop(); return; }
  state.route = null;
  $('#sheet').classList.remove('open');
  $('#sheet').replaceChildren();
  document.body.style.overflow = '';
}

/* ---------------- render ---------------- */
async function showDraft() {
  const main = $('#main');
  const key = draftKey();
  const draft = await TrackStore.getLocal(key).catch(() => null);
  if (!draft || key !== draftKey() || GPS.active || $('[data-resume]', main)) return;
  const button = document.createElement('button');
  button.className = 'resume-btn';
  button.dataset.resume = '';
  button.textContent = uiText('上次散步尚未结束 · 继续或保存 →');
  button.onclick = () => openGpsRecord();
  if (document.body.classList.contains('scenery-only')) setSceneryOnly(false);
  main.prepend(button);
  // An iOS WebView can be recreated while Core Location is still recording.
  if (window.nativeWalk && await window.nativeWalk.isRunning().catch(() => false)
      && key === draftKey() && button.isConnected && !GPS.active && !GPS.starting) {
    openGpsRecord();
  }
}

function render() {
  clearTabSlide();
  const main = $('#main');
  document.body.classList.toggle('at-home', state.tab === 'today');
  if (state.tab === 'today') {
    main.innerHTML = renderToday();
    bindViewChange(main.querySelector('.bay'));
  } else if (state.tab === 'profile') {
    main.innerHTML = renderProfile();
  } else {
    main.innerHTML = renderExplore();
    Discover.browse(false,main.querySelector("[data-feed]"));
    $$('[data-park]',main).forEach(b=>b.onclick=()=>{
      const saved=Community.toggle('park:'+b.dataset.park);
      b.setAttribute('aria-pressed',String(saved));b.textContent=saved?'♥':'♡';
    });
  }

  $$('.tab').forEach(t => t.setAttribute('aria-current', t.dataset.tab === state.tab ? 'page' : 'false'));

  showDraft();
  $$('[data-fav]', main).forEach(b => b.onclick = () => toggleFavorite(b.dataset.fav));
  const loops=$('.loops',main);
  if (loops) bindLoops(loops);
  const explore = $('[data-explore]');
  if ($('.home-line',main)) $('.home-line',main).onclick = openHomePicker;
  if (explore) explore.onclick = () => {
    const near = routeOrigin() && (parksInRange('near').length || ROUTES.some(r => inRange(routeHomeKm(r),'near')));
    Object.assign(state, {range:routeOrigin() ? (near ? 'near' : 'far') : 'all',
      minutes:0, mood:null, onlySaved:false, mapOpen:false});
    state.filters.clear();
    $('[data-tab="explore"]').click();
  };
  $$('[data-range]').forEach(b => b.onclick = () => {
    state.range = b.dataset.range;
    render();
  });
  const near = $('[data-near]',main);
  if (near) near.onclick = () => {
    Object.assign(state,{homeMode:false,range:state.homeMode ? 'local' : 'all',picked:null});
    loadWeather(true);
  };
  const home = $('[data-use-home]',main);
  if (home) home.onclick = () => {
    if (!HOME.configured) { openHomePicker(); return; }
    Object.assign(state,{homeMode:true,range:'local',picked:null});
    render();
  };
  const prefs = $('[data-preferences]');
  if (prefs) prefs.onclick = () => startOnboarding(true);
  const details = $('.filter-details');
  if (details) details.ontoggle = () => { state.filtersOpen = details.open; };
  function updatePicker(selector) {
    state.picked = null;
    if (details) state.filtersOpen = details.open;
    render();
    $(selector)?.focus({ preventScroll: true });
  }
  $$('[data-mood]').forEach(b => b.onclick = () => {
    state.mood = state.mood === b.dataset.mood ? null : b.dataset.mood;
    updatePicker(`[data-mood="${b.dataset.mood}"]`);
  });
  $$('[data-minutes]').forEach(b => b.onclick = () => {
    state.minutes = Number(b.dataset.minutes);
    updatePicker(`[data-minutes="${state.minutes}"]`);
  });
  $$('[data-filter]').forEach(b => b.onclick = () => {
    const k = b.dataset.filter;
    state.filters.has(k) ? state.filters.delete(k) : state.filters.add(k);
    updatePicker(`[data-filter="${k}"]`);
  });
  const clear = $('[data-filter-clear]');
  if (clear) clear.onclick = () => { state.filters.clear(); updatePicker('.filter-head'); };
  const reset = $('[data-reset]');
  if (reset) reset.onclick = () => {
    state.filters.clear();
    state.range = 'all';
    state.onlySaved = false;
    state.minutes = 0;
    state.mood = null;
    updatePicker('[data-minutes="0"]');
  };
  const next = $('[data-next]');
  if (next) next.onclick = () => {
    const pool = todayPool();
    const current = pool.findIndex(r => r.id === $('.hero-title').dataset.route);
    state.picked = pool.length ? pool[(current + 1) % pool.length].id : null;
    render();
    $('[data-next]')?.focus({ preventScroll: true });
  };
  $$('[data-route]', main).forEach(c => {
    c.onclick = () => openRoute(c.dataset.route);
    c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRoute(c.dataset.route); } };
  });
  $$('[data-account]').forEach(b => b.onclick = openAuth);
  updateWalkButton();
  $$('[data-start-gps]',main).forEach(b => b.onclick = () => openGpsRecord(null));

  // 大卡主按钮：一边开 GPS 记录，一边把这条路线挂到这次记录上
  $$('[data-start-this]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    openGpsRecord(b.dataset.startThis);
  });

  // 大卡上的「只开导航」：不开记录，只跳 Google Maps
  $$('[data-nav-this]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const r = ROUTES.find(x => x.id === b.dataset.navThis);
    if (r) openGoogleNav(r);
  });

  // 大卡标题：点进去看详情
  $$('.hero-title[data-route]').forEach(t => {
    const go = () => openRoute(t.dataset.route);
    t.onclick = go;
    t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });

  if (state.tab === 'profile') bindProfile();

  // 轨迹卡片：点开回顾地图
  const diaryHome=main.querySelector('[data-diary-home]');
  if(diaryHome)diaryHome.onclick=()=>main.querySelector('.memory-tabs,.first-walk,.track-card')?.scrollIntoView({block:'center'});
  const atlasButton = $('[data-footprints]');
  if (atlasButton) {
    atlasButton.onclick=openFootprints;
    $('[data-week]').onclick=()=>openMemories(true);
    $('[data-month]').onclick=()=>openMemories(false);
  }
  $$('[data-track-uid]').forEach(c => {
    const rec = trackList.find(t => String(t.uid) === c.dataset.trackUid);
    const thumb = $('[data-thumb]', c);
    if (thumb && rec?.photos?.length) {
      thumb.onload = thumb.onerror = () => URL.revokeObjectURL(thumb.src);
      thumb.src = URL.createObjectURL(rec.photos[0]);
    }
    const open = () => {
      if (rec) openTrackSummary({ ...rec, fromList: true });
    };
    c.onclick = open;
    c.onkeydown = e => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } };
  });

  // 轨迹卡片上的删除按钮：不用点进去也能删
  $$('[data-del-track-uid]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    e.preventDefault();
    const rec = trackList.find(t => String(t.uid) === b.dataset.delTrackUid);
    if (!rec) return;
    if (!confirm(uiText('删掉这条轨迹？删了就找不回来了。'))) return;
    b.disabled = true;
    try {
      await deleteTrack({ id: rec.id, localId: rec.localId, source: rec.source, uid: rec.uid });
      await loadTrackList();
      render();
    } catch (err) {
      b.disabled = false;
      const msg = String((err && err.message) || err);
      alert(/未登录/.test(msg) ? uiText('这条在云端，先登录才能删。') : (uiText('删除失败：') + uiText(msg)));
    }
  });

  // 把本机轨迹同步到云端
  const auto = $('[data-auto-tracks]', main);
  if (auto) auto.onchange = () => {
    if (!setAutoSync(auto.checked)) {
      auto.checked = autoSyncEnabled();
      alert(uiText('浏览器无法保存自动同步设置。'));
      return;
    }
    if (auto.checked) retryTracks();
    render();
  };
  const syncBtn = $('[data-sync-tracks]');
  if (syncBtn) syncBtn.onclick = async () => {
    if (!confirm(uiText('将本账号未同步的 GPS 坐标、时间和日记上传到私人云端？照片仍保留在本机。'))) return;
    syncBtn.disabled = true;
    syncBtn.textContent = uiText('同步中…');
    try {
      const r = await TrackStore.syncToCloud();
      await loadTrackList();
      render();
      if (r.failed) alert(english()?`${r.done} synced, ${r.failed} failed. Try again later.`:`${r.done} 条同步好了，${r.failed} 条失败，稍后再试。`);
    } catch (e) {
      syncBtn.disabled = false;
      syncBtn.textContent = uiText('同步到云端');
      alert(uiText(String((e && e.message) || e)));
    }
  };

  bindWalkDeletes();
  renderWeather();
  const forecastPanel = document.querySelector('.forecast-panel[open]');
  if (forecastPanel) {
    if (state.tab==='today') { Radar.sync(forecastPanel); renderWeather(forecastPanel.querySelector('[data-forecast]'),true); }
    else forecastPanel.close();
  }
  if (document.body.classList.contains('scenery-only')) {
    setSceneryOnly(state.tab==='today' && canHideHomeControls());
  }
}


const walkButton = $('.walk-launch');
function walkAction() {
  if (GPS.active) return GPS.paused ? 'paused' : 'live';
  return 'start';
}
const walkLabels = {
  start:['随便走走','随便走走，开始记录散步'],
  live:['散步中','返回正在记录的散步'],
  paused:['已暂停','返回已暂停的散步']
};
function updateWalkButton() {
  const action = walkAction();
  if (walkButton.dataset.action === action) return;
  walkButton.dataset.action = action;
  const [label,description] = walkLabels[action];
  $('span',walkButton).textContent = uiText(label);
  walkButton.setAttribute('aria-label',uiText(description));
}
walkButton.onclick = () => {
  if (GPS.starting || GPS.transition) return;
  if (GPS.active) return restoreWalk();
  openGpsRecord();
};

function isTabSwipe(dx,dy) {
  return Math.abs(dx)>=65 && Math.abs(dx)>Math.abs(dy)*1.2;
}
// Render only the incoming page. Keep its controls and IDs out of the live document.
let tabSlide = null, previewSheet;
function clearTabSlide() {
  if (!tabSlide) return;
  const {preview,shell,animations} = tabSlide;
  tabSlide=null;
  animations?.forEach(a=>a.cancel());
  preview.remove();
  shell.style.removeProperty('transform');
  document.body.classList.remove('tab-sliding');
}

function prepareTabStyle() {
  // Prepare the shadow stylesheet outside the gesture's first frame.
  const link=document.querySelector('link[href^="style.css"]');
  if (!previewSheet && link.sheet && 'adoptedStyleSheets' in ShadowRoot.prototype) {
    try {
      const sheet=new CSSStyleSheet();
      sheet.replaceSync(Array.from(link.sheet.cssRules,rule=>rule.cssText).join('\n'));
      previewSheet=sheet;
    } catch { /* Fall back to a cached link on older WebViews. */ }
  }
}
if (window.requestIdleCallback) window.requestIdleCallback(prepareTabStyle,{timeout:900});
else setTimeout(prepareTabStyle,250);

function previewTab(target) {
  const preview=document.createElement('div');
  preview.className='tab-preview';
  preview.inert=true;
  preview.setAttribute('aria-hidden','true');
  const root=preview.attachShadow({mode:'open'});
  const link=document.querySelector('link[href^="style.css"]');
  if (previewSheet) root.adoptedStyleSheets=[previewSheet];
  else root.append(link.cloneNode());
  const content=document.createElement('div');
  const main=document.createElement('main');
  main.id='main';
  if (target==='today') {
    content.className='at-home';
    content.style.height='100%';
    main.innerHTML=renderToday();
    renderWeather(main.querySelector('#wx'));
  } else {
    const bar=$('.topbar').cloneNode(true);
    bar.classList.remove('compact');
    content.append(bar);
    main.innerHTML=target==='profile'?renderProfile():renderExplore();
  }
  content.append(main);
  root.append(content);
  document.body.append(preview);
  return preview;
}

function dragTab(from,dx,time) {
  if (!from.direction) {
    if (Math.abs(dx)<9) return;
    const dir=Math.sign(dx);
    if ((from.tab==='profile' && dir<0) || (from.tab==='explore' && dir>0)) return;
    from.direction=dir;
    from.target=from.tab==='today' ? (dir<0?'profile':'explore') : 'today';
    from.lastX=0;
    from.lastTime=from.time;
    from.speed=0;
    clearTabSlide();
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      const shell=$('.shell');
      const width=shell.clientWidth;
      const preview=previewTab(from.target);
      tabSlide={from,preview,shell,width};
      document.body.classList.add('tab-sliding');
    }
  }
  const elapsed=time-from.lastTime;
  if (elapsed>0 && (dx!==from.lastX || elapsed>75)) {
    from.speed=(dx-from.lastX)*from.direction/Math.max(12,elapsed);
    from.lastTime=time;
    from.lastX=dx;
  }
  const slide=tabSlide;
  if (slide?.from!==from) return;
  const amount=Math.min(slide.width,Math.max(0,dx*from.direction));
  slide.x=amount*from.direction;
  slide.shell.style.transform=`translate3d(${slide.x}px,0,0)`;
  slide.preview.style.transform=`translate3d(${slide.x-from.direction*slide.width}px,0,0)`;
}

function finishTab(from,dx,dy,time) {
  dragTab(from,dx,time);
  if (!from.direction) return;
  const distance=dx*from.direction;
  const commit=distance>Math.abs(dy)*1.2 && from.speed>-.45 &&
    (distance>=65 || (distance>=40 && from.speed>.55));
  settleTab(from,commit);
}
function settleTab(from,commit) {
  const slide=tabSlide;
  const go=()=>$(`[data-tab="${from.target}"]`).click();
  if (slide?.from!==from) {
    if (commit && !slide && from.tab===state.tab) go();
    return;
  }
  const {width,x,shell,preview}=slide;
  const end=commit?width*from.direction:0;
  const delta=Math.abs(end-x);
  const duration=Math.max(100,Math.min(280,delta/(1+Math.abs(from.speed)*.35)+55));
  const options={duration,easing:'cubic-bezier(.2,.74,.24,1)',fill:'forwards'};
  slide.animations=[shell,preview].map((el,i)=>el.animate([
    {transform:el.style.transform},
    {transform:`translate3d(${end-i*width*from.direction}px,0,0)`}
  ],options));
  slide.animations[0].onfinish=()=>{
    if (tabSlide!==slide) return;
    clearTabSlide();
    if (commit && from.tab===state.tab && !document.querySelector('dialog[open],#sheet.open')) go();
  };
}

// Let native lists, maps, text fields and the system's screen-edge gestures win.
function bindReturnSwipe(main) {
  let start;
  function cancel() {
    if (start?.direction) settleTab(start,false);
    start=null;
  }
  main.addEventListener('touchstart',e=>{
    cancel();
    if (state.tab==='today' || e.touches.length!==1 ||
        e.target.closest('.filters,.start-map,.diary-photos,.track-map,.gps-map,input,textarea,select,[contenteditable]')) return;
    const {clientX:x,clientY:y}=e.touches[0];
    if (x<18 || x>innerWidth-18) return;
    start={x,y,tab:state.tab,scroll:scrollY,time:e.timeStamp};
  },{passive:true});
  main.addEventListener('touchmove',e=>{
    if (!start) return;
    const dx=e.touches[0].clientX-start.x, dy=e.touches[0].clientY-start.y;
    if (e.touches.length!==1 || Math.abs(scrollY-start.scroll)>8 ||
        (!start.direction && Math.abs(dy)>12 && Math.abs(dy)>=Math.abs(dx))) return cancel();
    if (start.direction || Math.abs(dx)>Math.abs(dy)*1.2) dragTab(start,dx,e.timeStamp);
    if (start.direction && e.cancelable) e.preventDefault();
  },{passive:false});
  main.addEventListener('touchcancel',cancel);
  main.addEventListener('touchend',e=>{
    if (!start || state.tab!==start.tab || e.touches.length || Math.abs(scrollY-start.scroll)>8 ||
        document.querySelector('dialog[open],#sheet.open')) return cancel();
    const from=start;
    start=null;
    const dx=e.changedTouches[0].clientX-from.x, dy=e.changedTouches[0].clientY-from.y;
    if (!from.direction && !isTabSwipe(dx,dy)) return;
    if (e.cancelable) e.preventDefault();
    finishTab(from,dx,dy,e.timeStamp);
  },{passive:false});
}
bindReturnSwipe($('#main'));

$$('[data-tab]').forEach(t => t.onclick = event => {
  event.preventDefault();
  const changed=state.tab!==t.dataset.tab;
  state.tab = t.dataset.tab;
  window.scrollTo(0, 0);
  render();
  const key='return-hint-'+state.tab;
  if (changed && state.tab!=='today' && !GPS.active && !store.get(key,false) &&
      matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    store.set(key,true);
    const main=$('#main');
    const offset=state.tab==='profile'?12:-12;
    const hint=main.animate([
      {transform:'none'}, {transform:'translateX('+offset+'px)',offset:.38}, {transform:'none'}
    ],{duration:460,easing:'ease-in-out'});
    const cancel=()=>hint.cancel();
    main.addEventListener('pointerdown',cancel,{once:true});
    hint.onfinish=hint.oncancel=()=>main.removeEventListener('pointerdown',cancel);
  }
});

$('#sheet').addEventListener('click', e => {
  if (e.target.id === 'sheet') closeSheet();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    if (document.body.classList.contains('scenery-only')) setSceneryOnly(false);
    else closeSheet();
  }
});
// A keyboard user must not be able to open a second sheet over an active walk.
new MutationObserver(() => {
  const open = $('#sheet').classList.contains('open');
  $('.shell').inert = $('.tabbar').inert = open;
}).observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });

// Do not show a guest's diary while a saved session is being restored.
$('.shell').inert = $('.tabbar').inert = true;
$('#main').innerHTML = `<div class="first-walk"><img src="art/hello.webp" alt=""><p>${uiText('准备出门…')}</p></div>`;
setInterval(() => { if (!document.hidden && !state.locating) loadWeather(); }, WX_INTERVAL);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !state.locating) loadWeather();
});

// 往下滚时把顶栏收紧一点，把空间让给内容
(() => {
  const bar = $('.topbar');
  if (!bar) return;
  let ticking = false;
  const apply = () => {
    bar.classList.toggle('compact', window.scrollY > 56);
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(apply);
  }, { passive: true });
  apply();
})();

// Resolve the session before onboarding or loading any private history.
async function bootWalker() {
  await initAccount();
  $('.shell').inert = $('.tabbar').inert = false;
  if (!account.user) {
    applyHome();
    render();
    startOnboarding();
    loadWeather();
    await Promise.allSettled([Routes.refresh(), loadTrackList()]);
    render();
  }
}
bootWalker();
