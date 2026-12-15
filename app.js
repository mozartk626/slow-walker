const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const BRAND_MARK = `<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg"><g opacity=".97"><ellipse cx="34" cy="56" rx="9" ry="13" fill="currentColor" transform="rotate(-14 34 56)"/><circle cx="29" cy="36" r="3.1" fill="currentColor"/><circle cx="35.5" cy="33.5" r="3.4" fill="currentColor"/><circle cx="42" cy="33.5" r="3.2" fill="currentColor"/><circle cx="47.5" cy="36.5" r="2.6" fill="currentColor"/></g></svg>`;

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
  return '它';
}

/* ---------------- state ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('walk:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('walk:' + k, JSON.stringify(v)); } catch {} }
};

const state = {
  tab: 'today',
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

async function loadTrackList() {
  if (typeof TrackStore === 'undefined') { trackList = []; return; }
  try {
    trackList = await TrackStore.listAll();
  } catch (e) {
    console.warn('loadTrackList', e && e.message);
    trackList = [];
  }
  try {
    localPendingCount = await TrackStore.pendingCount();
  } catch { localPendingCount = 0; }
}

/* ---------------- weather ---------------- */
// Pavement temperature is a rough model: asphalt runs far hotter than air.
function pavementC(airC, uv, rainNow) {
  if (rainNow) return airC + 2;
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

async function loadWeather() {
  try {
    const [fcast, temp, uv] = await Promise.all([
      fetch('https://api.data.gov.sg/v1/environment/2-hour-weather-forecast').then(r => r.json()),
      fetch('https://api-open.data.gov.sg/v2/real-time/api/air-temperature').then(r => r.json()),
      fetch('https://api-open.data.gov.sg/v2/real-time/api/uv').then(r => r.json())
    ]);

    const item = fcast.items[0];
    // 按用户确认过的家位置，挑最近的气象区（NEA 给了每个区的中心坐标）
    const meta = Array.isArray(fcast.area_metadata) ? fcast.area_metadata : [];
    let nearest = null, nearD = Infinity;
    for (const m of meta) {
      const loc = m && m.label_location;
      if (!loc) continue;
      const d = Math.hypot(loc.latitude - HOME.lat, loc.longitude - HOME.lng);
      if (d < nearD) { nearD = d; nearest = m.name; }
    }
    const area = (nearest && item.forecasts.find(f => f.area === nearest))
      || item.forecasts.find(f => f.area === 'Tanglin')
      || item.forecasts.find(f => f.area === 'City');
    const risk = rainRisk(area?.forecast);

    const st = temp.data.stations;
    const rd = temp.data.readings[0].data;
    let best = null, bestD = 1e9;
    for (const r of rd) {
      const s = st.find(x => x.id === r.stationId);
      if (!s) continue;
      const d = Math.hypot(s.location.latitude - HOME.lat, s.location.longitude - HOME.lng);
      if (d < bestD) { bestD = d; best = r.value; }
    }

    const uvIdx = uv.data.records[0].index[0].value;

    state.weather = {
      forecast: area?.forecast || '—',
      area: area?.area || nearest || 'Tanglin',
      rainRisk: risk,
      airC: best,
      uv: uvIdx,
      pavementC: pavementC(best ?? 30, uvIdx ?? 0, risk > 0.7),
      updated: new Date(item.update_timestamp),
      source: 'NEA'
    };
    state.wxState = 'ok';
  } catch (e) {
    state.wxState = 'error';
  }
  if (state.tab === 'today' && state.wxState === 'ok') {
    const expanded = $('.more-wrap')?.open;
    render();
    if (expanded && $('.more-wrap')) $('.more-wrap').open = true;
  } else renderWeather();
}

function renderWeather() {
  const el = $('#wx');
  if (!el) return;
  const w = state.weather;

  if (state.wxState === 'loading') {
    el.innerHTML = `<span class="wx-dot"></span><span class="wx-line">正在取 NEA 天气…</span>`;
    return;
  }
  if (state.wxState === 'error' || !w) {
    el.innerHTML = `<span class="wx-dot warn"></span><span class="wx-body"><span class="wx-line">天气暂时不可用，出发前留意路况</span></span>`;
    return;
  }

  const pawDanger = w.pavementC > 52;
  const dot = pawDanger ? 'bad' : w.rainRisk > 0.5 ? 'warn' : 'ok';
  const pronoun = dogPronoun();
  const pawTxt = pawDanger ? `预计路面 ${Math.round(w.pavementC)}° 烫脚` : `预计路面 ${Math.round(w.pavementC)}°`;
  const hotNote = pawDanger ? ` · ${pronoun}的脚垫会不舒服` : '';

  el.innerHTML = `
    <span class="wx-dot ${dot}"></span>
    <span class="wx-body">
      <span class="wx-line"><b>${w.area}</b><i>·</i>${w.forecast}</span>
      <span class="wx-sub">${pawTxt}${hotNote}</span>
    </span>
    <span class="wx-temp">
      <b>${w.airC ? Math.round(w.airC) + '°' : '—'}</b>
      <small>UV ${w.uv}</small>
    </span>`;
}

/* ---------------- scoring ---------------- */
// The whole product logic lives here: mood first, then weather, then fit.
function scoreRoute(r) {
  let s = 50;

  if (state.mood) {
    if (r.mood.includes(state.mood)) s += 40;
    else s -= 25;
  }

  const w = state.weather;
  if (w) {
    const wet = w.rainRisk > 0.5;
    if (wet) {
      s += (r.shadePct >= 90 ? 18 : r.shadePct >= 75 ? 8 : -10);
      // 有盖是路线自己的属性，不是从注意事项里猜出来的
      if (r.covered) s += 22;
    }
    if (w.pavementC > 52) {
      s += r.shadePct >= 80 ? 12 : r.shadePct >= 60 ? 0 : -14;
      if (r.offleash && r.shadePct < 40) s -= 12;
    }
    if (w.uv >= 8 && r.shadePct < 40) s -= 8;
  }

  // 待确认的路线排在后面，卡片保留提示
  if (r.verified === false) s -= 28;

  // 离家距离：太远的降权。不是硬过滤——用户可能就是想跑远一点。
  // 家门口/1km 内不降，3km 以上明显降，5km 以上基本排到后面。
  const _km = (typeof routeHomeKm === 'function') ? routeHomeKm(r) : null;
  if (_km != null) {
    if (_km > 8) s -= 22;
    else if (_km > 5) s -= 14;
    else if (_km > 3) s -= 7;
  }

  // 用户自己建的路线稍微提一点：自己走出来的，值得被看见
  if (r.mine) s += 10;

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

function filteredRoutes() {
  return ROUTES.filter(r =>
    (!state.minutes || (r.walkMin > 0 && r.walkMin <= state.minutes)) &&
    (state.mood !== 'run' || r.offleash) &&
    routeFilters.every(([key, , matches]) => !state.filters.has(key) || matches(r))
  ).sort((a, b) => scoreRoute(b) - scoreRoute(a));
}

function recommendationPool(list) {
  if (state.mood === 'rain') return list.filter(r => r.covered && r.verified !== false);
  const verified = list.filter(r => r.verified !== false);
  return verified.length ? verified : list;
}

/* ---------------- views ---------------- */
function transitText(r) {
  return {
    'none': '全程走',
    'optional': '可打车回',
    'grab-home': '回程打车',
    'grab-both': '来回打车'
  }[r.transit];
}

/* 阴凉 → 左侧色块的色调。green = 很阴凉，mixed = 一半，sun = 晒 */
function shadeTone(shadePct) {
  return shadePct >= 80 ? 'green' : shadePct >= 60 ? 'mixed' : 'sun';
}

/* 「待实地确认」小标记：没走过、数据没核过的路线要自己说出来 */
function pendingTag(r) {
  return r.verified === false
    ? `<span class="tag-pending">待实地确认</span>`
    : '';
}

function routeCard(r, i) {
  const visited = state.visited.has(r.id);
  const tone = shadeTone(r.shadePct);
  const thumbIcon = r.offleash ? 'run' : (r.water.length ? 'drop' : 'leaf');

  const pills = [
    `<span class="pill"><b>${r.walkMin}</b> 分钟</span>`,
    `<span class="pill"><b>${r.distanceKm}</b> km</span>`,
    `<span class="pill">${transitText(r)}</span>`
  ];
  const hd = (typeof homeDistText === 'function') ? homeDistText(r) : null;
  if (hd) pills.push(`<span class="pill dist">${hd}</span>`);
  if (r.mine) pills.push(`<span class="pill mine">我建的</span>`);
  if (r.offleash) pills.push(`<span class="pill hot">可放绳</span>`);
  if (r.water.length) pills.push(`<span class="pill cool">${icon('drop')}水碗 ${r.water.length}</span>`);

  return `
  <article class="rcard ${visited ? 'visited' : ''}" data-route="${r.id}" tabindex="0" role="button">
    <div class="rcard-thumb tone-${tone}">
      <span class="rcard-icon">${icon(thumbIcon)}</span>
    </div>
    <div class="rcard-body">
      <h4>${r.title}${visited ? `<span class="rcard-check">${icon('check')}</span>` : ''}</h4>
      <p class="rcard-sum">${r.summary}</p>
      <div class="rcard-pills">${pills.join('')}</div>
      <div class="shadebar">
        <div class="shadebar-track"><i class="s" style="width:${r.shadePct}%"></i><i class="o" style="width:${100 - r.shadePct}%"></i></div>
        <span>阴凉 ${r.shadePct}%</span>
      </div>
      ${r.verified === false ? `<div class="rcard-flags">${pendingTag(r)}</div>` : ''}
    </div>
  </article>`;
}

/* 推荐理由：由天气和心情拼一句话，不是复述摘要 */
function reasonFor(r) {
  const w = state.weather;
  const bits = [];

  if (w) {
    if (w.pavementC > 52 && r.shadePct >= 80) {
      bits.push(`预计路面 ${Math.round(w.pavementC)}°，这条阴凉 ${r.shadePct}%`);
    } else if (w.pavementC > 52 && r.shadePct < 50) {
      bits.push(`预计路面 ${Math.round(w.pavementC)}°，这条晒，晚点再走`);
    } else if (w.rainRisk > 0.5 && r.covered) {
      bits.push(`可能会下雨，这条几乎全程有盖`);
    } else if (w.rainRisk > 0.5) {
      bits.push(`可能会下雨，出门记得带伞`);
    } else {
      bits.push(`现在 ${w.forecast}，${Math.round(w.pavementC)}°`);
    }
  }

  if (state.mood === 'run' && r.offleash) bits.push(r.verified === false ? '放绳前请先看现场标识' : '有放绳区');
  else if (state.mood === 'sit' && r.water.length) bits.push(`路上有 ${r.water.length} 个水碗`);
  else if (state.mood === 'clear' && r.shadePct >= 80) bits.push('人少，树荫厚');
  else if (state.mood === 'green') bits.push('一路有东西可看');
  else if (state.mood === 'rain' && r.covered) bits.push('沿途有遮盖');

  if (!state.visited.has(r.id)) bits.push('还没走过');
  else bits.push('走过了，可以再走');

  return bits.filter(Boolean).join('，');
}

/* 「今天走这条」大卡：结论 + 一个主按钮 */
function heroRouteCard(r, next) {
  const visited = state.visited.has(r.id);
  const tone = shadeTone(r.shadePct);

  const pills = [
    `<span class="pill"><b>${r.walkMin}</b> 分钟</span>`,
    `<span class="pill"><b>${r.distanceKm}</b> km</span>`,
    `<span class="pill">${transitText(r)}</span>`
  ];
  const hd = (typeof homeDistText === 'function') ? homeDistText(r) : null;
  if (hd) pills.push(`<span class="pill dist">${hd}</span>`);
  if (r.mine) pills.push(`<span class="pill mine">我建的</span>`);
  if (r.offleash) pills.push(`<span class="pill hot">可放绳</span>`);
  if (r.water.length) pills.push(`<span class="pill cool">${icon('drop')}水碗 ${r.water.length}</span>`);

  return `
  <article class="hero-card tone-${tone}">
    <div class="hero-card-top">
      <span class="hero-eyebrow">${icon('paw')}${r.verified === false ? '看看这条' : '今天走这条'}</span>
      ${next ? '<button class="pick-next" data-next>换一条 ↻</button>' : ''}
    </div>
    <div class="hero-status" aria-live="polite">
      ${pendingTag(r)}
      <h3 class="hero-title" data-route="${r.id}" role="button" tabindex="0">${r.title}</h3>
    </div>
    <p class="hero-why">${reasonFor(r)}</p>
    <p class="hero-sum">${r.summary}</p>
    <div class="rcard-pills">${pills.join('')}</div>
    <button class="hero-cta" data-start-this="${r.id}">
      <span>开始走这条</span>
      <small>同时开 GPS 记录 · 走完存成一条轨迹</small>
    </button>
    <button class="hero-nav" data-nav-this="${r.id}">${icon('nav')}只开 Google Maps 导航</button>
    ${visited ? `<p class="hero-note">${icon('check')}你们走过这条</p>` : ''}
  </article>`;
}

/* 「你现在在哪」——和「家」分开显示，免得以为家位置错了
   只有真的拿到位置才显示。没权限 / 不支持 / 正在定位都返回空字符串：
   首页不该出现一条像报错的东西，用户也没要求过定位。 */
function hereStripHTML() {
  if (typeof HERE === 'undefined') return '';
  if (HERE.state !== 'ok' || HERE.lat == null) return '';

  const homeName = shortLabel(HOME.label);
  const dist = hereDistanceM();
  const place = HERE.label ? shortLabel(HERE.label) : null;
  const nearHome = dist != null && dist < 120;

  if (nearHome) {
    return `<div class="here-strip">
      <span class="here-dot ok"></span>
      <span class="here-text">你现在就在家附近${place ? `（${escapeHTML(place)}）` : ''}</span>
    </div>`;
  }

  return `<div class="here-strip away">
    <span class="here-dot warn"></span>
    <span class="here-text">
      你现在在 <b>${escapeHTML(place || '外面')}</b>${dist != null ? ` · ${hereText()}` : ''}
      <small>路线和天气按「${escapeHTML(homeName)}」算</small>
    </span>
    <button class="here-btn" data-home-to-here>把这里当家</button>
  </div>`;
}

function renderToday() {
  const list = filteredRoutes();
  const dogName = journal.profile?.dog_name || localDogName();
  const pronoun = dogPronoun();
  const moodLabel = (m) => m.id === 'run' ? `让${pronoun}跑` : m.label;

  const pool = recommendationPool(list);
  const top = pool.find(r => r.id === state.picked) || pool[0];
  const rainNoCover = state.mood === 'rain' && !top && list.length > 0;
  const rest = list.filter(r => r !== top);
  const alts = rainNoCover ? [] : rest.slice(0, 2);
  const more = rest.slice(alts.length);
  const activeFilters = state.filters.size;
  const mood = MOODS.find(m => m.id === state.mood);
  const heading = mood ? moodLabel(mood) : (state.weather ? '按天气推荐' : '先看看这几条');
  return `
  <section class="walk-invite">
    <div>
      <h1>${dogName ? escapeHTML(dogName) + '，<br>出去走走？' : '一起出去<br>走走吧。'}</h1>
      <button data-start-gps>${icon('route')}直接开始记录</button>
    </div>
    <img src="art/adagio.webp" alt="" fetchpriority="high">
  </section>
  <div class="moods">
    <h2>今天想怎么走？</h2>
    <div class="mood-grid">
      ${MOODS.map(m => `
        <button class="mood" data-mood="${m.id}" aria-pressed="${state.mood === m.id}">
          <span class="m-label">${icon(m.icon)}${moodLabel(m)}</span>
          <span class="m-sub">${m.sub}</span>
        </button>`).join('')}
    </div>
  </div>

  <div class="filter-block">
    <div class="time-options" role="group" aria-label="最长步行时间">
      ${[0, 30, 40, 60].map(n => `<button data-minutes="${n}" aria-pressed="${state.minutes === n}">${n ? n + ' 分钟内' : '不限时'}</button>`).join('')}
    </div>
    <details class="filter-details" ${state.filtersOpen ? 'open' : ''}>
      <summary class="filter-head">
        <h2>路线条件${activeFilters ? ' · ' + routeFilters.filter(([k]) => state.filters.has(k)).map(([,l]) => l).join('、') : ''}</h2>
        <span class="filter-caret">${icon('back')}</span>
      </summary>
      <div class="filters">
        ${routeFilters.map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${state.filters.has(k)}">${l}</button>`).join('')}
        ${activeFilters ? '<button class="filter-clear" data-filter-clear>清空条件</button>' : ''}
      </div>
    </details>
  </div>

  <div class="routes">
    <div class="routes-head"><h3>${heading}</h3><em aria-live="polite">${rainNoCover ? '已确认有盖 0 条' : list.length + ' 条'}</em></div>
    ${rainNoCover ? `<article class="hero-card hero-empty">
      <span class="hero-eyebrow">${icon('rain')}等雨停再走吧</span>
      <p class="hero-empty-msg">符合条件的路线里，还没有实地确认过的有盖路线。</p>
    </article>` : top ? heroRouteCard(top, pool.length > 1) : ''}

    ${alts.length ? `
      <div class="alt-head">备选</div>
      ${alts.map(routeCard).join('')}` : ''}

    ${more.length ? `
      <details class="more-wrap">
        <summary class="more-toggle">${rainNoCover ? '雨停后再看' : '再看'} ${more.length} 条</summary>
        <div class="more-list">${more.map(routeCard).join('')}</div>
      </details>` : ''}

    ${!list.length ? `<div class="empty">没有符合这些条件的路线。<br><button class="pick-next" data-reset>重新挑选</button></div>` : ''}
  </div>

  ${hereStripHTML()}
  <p class="footnote">
    数据：NEA 两小时预报 / 实时气温 / UV，每 5 分钟更新一次。路线与时长是估算值，实地走一遍后修正。
    水碗标记需要人工确认，标为「确认」的是实地看过的；路线同理，没标「待实地确认」的才是实地核过的。
  </p>`;
}

function renderCollection() {
  const total = state.visited.size;
  const km = ROUTES.filter(r => state.visited.has(r.id)).reduce((a, r) => a + r.distanceKm, 0);
  const min = ROUTES.filter(r => state.visited.has(r.id)).reduce((a, r) => a + r.walkMin, 0);
  const offleash = ROUTES.filter(r => state.visited.has(r.id) && r.offleash).length;
  const dogName = (journal.profile && journal.profile.dog_name) || localDogName();

  const title = dogName ? '和 ' + escapeHTML(dogName) + ' 的足迹' : '我们的足迹';
  if (!total) {
    const empty = !trackList.length && !journal.walks.length;
    return `<div class="walk-intro"><h1>${title}</h1></div>
      ${empty ? `<section class="first-walk">
        <img src="art/adagio.webp" alt="">
        <h2>从第一次散步开始</h2>
        <p>出门时打开 GPS，回来就能在这里<br>看路线、距离和散步时长。</p>
        <button class="ob-cta" data-start-gps>记录第一次散步</button>
      </section>` : ''}
      ${trackList.length ? trackListHTML() : ''}
      ${journal.walks.length ? walkLogHTML() : ''}
      <div class="section">${accountStripHTML()}</div>`;
  }

  const badges = [
    { id: 'first', name: '第一次出门', desc: '走完任意一条路线', on: total >= 1 },
    { id: 'five', name: '五条路', desc: '走过 5 条不同的路线', on: total >= 5 },
    { id: 'all', name: '走遍这一带', desc: '走完全部路线', on: total >= ROUTES.length },
    { id: 'water', name: '找到水碗', desc: '走过 3 条有水碗的路线', on: ROUTES.filter(r => state.visited.has(r.id) && r.water.length).length >= 3 },
    { id: 'run', name: '放开跑过', desc: '去过 2 个可放绳的地方', on: offleash >= 2 },
    { id: 'rain', name: '雨天也出门', desc: '走完有盖路线', on: state.visited.has('r11') }
  ];

  return `
  <div class="walk-intro">
    <h1>${title}</h1>
    <p>一起走过 ${total} 条路线，沿途的发现都留在这里。</p>
  </div>
  <div class="section">
    ${accountStripHTML()}
  </div>

  <div class="stats-grid">
    <div class="stat"><p class="k">走过路线</p><p class="v">${total}<small>/ ${ROUTES.length}</small></p></div>
    <div class="stat"><p class="k">累计距离</p><p class="v">${km.toFixed(1)}<small>km</small></p></div>
    <div class="stat"><p class="k">累计时间</p><p class="v">${Math.floor(min / 60)}<small>h ${min % 60}m</small></p></div>
    <div class="stat"><p class="k">放绳次数</p><p class="v">${offleash}<small>处</small></p></div>
  </div>

  <div class="section"><h3>点亮的地图</h3></div>
  ${mapSVG()}

  <div class="section"><h3>徽章</h3></div>
  <div class="badge-grid">
    ${badges.map(b => `<div class="badge ${b.on ? 'on' : ''}"><p class="b-name">${b.name}</p><p class="b-desc">${b.desc}</p></div>`).join('')}
  </div>

  <div class="block">
    <div class="block-head">
      <h3>已走过 <span class="h-count">${total}</span></h3>
    </div>
    <div class="routes block-body">
      ${ROUTES.filter(r => state.visited.has(r.id)).map(r => `
        <article class="visited-row" data-route="${r.id}" tabindex="0" role="button">
          <span class="visited-dot"></span>
          <span class="visited-name">${r.title}</span>
          <span class="visited-meta">${r.walkMin} 分钟 · ${r.distanceKm} km</span>
        </article>`).join('')
        || `<div class="empty-soft">你们还没一起走过这一带。去「散步」挑一条出发吧。</div>`}
    </div>
  </div>

  ${trackListHTML()}

  ${walkLogHTML()}`;
}

/* 轨迹列表：每次 GPS 记录，点进去能再看那张路线图 */
function trackListHTML() {
  const list = (typeof trackList !== 'undefined' && trackList) ? trackList : [];
  const pending = (typeof localPendingCount !== 'undefined') ? localPendingCount : 0;

  const head = `<div class="block-head">
    <h3>轨迹 <span class="h-count">${list.length}</span></h3>
    ${pending > 0 ? `<span class="block-tag">${pending} 条在本机</span>` : ''}
  </div>`;

  if (!list.length) {
    return `<div class="block soft">
      ${head}
      <div class="block-body"><div class="empty-soft">还没有单独记过的路线。下次出门点首页的「开始记录」，走完就有一条了。</div></div>
    </div>`;
  }

  const syncBanner = (pending > 0 && account.user)
    ? `<div class="note-box info" style="margin:0 0 10px">${icon('info')}<span>有 ${pending} 条还在本机。
        <button class="link-btn" data-sync-tracks>同步到云端</button></span></div>`
    : '';

  const cards = list.map(t => {
    const dm = t.distance_m || 0;
    const dist = dm < 1000 ? `${Math.round(dm)} 米` : `${(dm / 1000).toFixed(2)} 公里`;
    const dt = new Date(t.started_at);
    const dateLabel = `${dt.getMonth() + 1} 月 ${dt.getDate()} 日`;
    const timeLabel = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const unsynced = t.source === 'local' && !t.synced;
    return `
      <article class="track-card" data-track-uid="${escapeHTML(t.uid)}" tabindex="0" role="button">
        <div class="track-thumb">${icon('route')}</div>
        <div class="track-meta">
          <p class="track-date">${dateLabel} <span>${timeLabel}</span></p>
          <p class="track-stats">${dist} · ${t.minutes || 0} 分钟${t.note ? ' · ' + escapeHTML(t.note) : ''}</p>
        </div>
        ${unsynced ? `<span class="track-badge">本机</span>` : ''}
        <button class="track-del" data-del-track-uid="${escapeHTML(t.uid)}" aria-label="删除这条轨迹">${icon('x')}</button>
      </article>`;
  }).join('');

  return `<div class="block">
    ${head}
    <div class="block-body">${syncBanner}<div class="track-list">${cards}</div></div>
  </div>`;
}

/* 遛狗日志：像 running log 一样的按天流水 */
function walkLogHTML() {
  if (typeof journal === 'undefined') return '';
  const ws = journal.walks || [];

  if (!account.user) {
    return `<div class="block">
      <div class="block-head"><h3>出门记录</h3></div>
      <div class="block-body">
        <div class="empty-soft">登录后，每次出门都能记一笔 —— 路线、时长、心情、随手记都会存下来，换手机也在。</div>
      </div>
    </div>`;
  }

  if (!ws.length) {
    return `<div class="block">
      <div class="block-head"><h3>出门记录</h3></div>
      <div class="block-body">
        <div class="empty-soft">还没有记过。打开任意一条路线，点「记一笔」就好。</div>
      </div>
    </div>`;
  }

  return `<div class="block">
    <div class="block-head"><h3>出门记录 <span class="h-count">${ws.length}</span></h3></div>
    <div class="block-body">
      <div class="walk-list">${ws.map(walkCardHTML).join('')}</div>
    </div>
  </div>`;
}

/* ---------------- account strip ---------------- */
function accountStripHTML() {
  if (typeof account === 'undefined') return '';

  if (account.status === 'signed-in') {
    const u = account.user || {};
    const synced = account.syncState === 'synced';
    return `
      <button class="acct-strip on" data-account>
        ${icon('paw')}
        <span class="acct-main">
          <b>${u.nickname || (u.email || '').split('@')[0]}</b>
          <small>${synced ? '已同步' : '同步待重试'}</small>
        </span>
        <span class="acct-dot ${synced ? 'ok' : 'warn'}"></span>
      </button>`;
  }

  if (account.status === 'offline') {
    return `
      <button class="acct-strip" data-account>
        ${icon('paw')}
        <span class="acct-main">
          <b>登录，保存到账号</b>
          <small>云端暂时未开通，点这里了解详情</small>
        </span>
        <span class="acct-cta">登录</span>
      </button>`;
  }

  if (account.status === 'pending') {
    return `
      <button class="acct-strip" data-account>
        ${icon('paw')}
        <span class="acct-main">
          <b>账号建好了，等邮箱确认</b>
          <small>${state.visited.size} 条记录先存在本机</small>
        </span>
        <span class="acct-cta">查看</span>
      </button>`;
  }

  return `
    <button class="acct-strip" data-account>
      ${icon('paw')}
      <span class="acct-main">
        <b>登录，记录跟着账号走</b>
        <small>换手机也不会丢</small>
      </span>
      <span class="acct-cta">登录</span>
    </button>`;
}

// A small schematic map: not real geography, but honest about relative position.
function mapSVG() {  const W = 420, H = 210;
  const pts = {
    home: [150, 130],
    chatsworth: [168, 122],
    nassim: [176, 88],
    emerald: [252, 118],
    tiongbahru: [118, 178],
    napiergate: [222, 96],
    tanglingate: [200, 112],
    sbg: [168, 62],
    btgate: [196, 26],
    dempsey: [110, 96],
    loewen: [128, 104],
    hollandv: [44, 78],
    hortpark: [96, 196],
    onenorth: [30, 118],
    railcorridor: [46, 140],
    mayfair: [62, 16],
    tanjong: [196, 200]
  };
  const routePts = new Set();
  ROUTES.forEach(r => r.waypoints.forEach(w => routePts.add(w)));

  const dots = Object.entries(pts).map(([id, [x, y]]) => {
    if (id === 'home') {
      return `<circle cx="${x}" cy="${y}" r="6" fill="var(--ink)"/><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="var(--ink)" stroke-width="1" opacity=".25"/>`;
    }
    const name = PLACES[id]?.name || id;
    const walked = ROUTES.some(r => r.waypoints.includes(id) && state.visited.has(r.id));
    const water = ROUTES.some(r => r.water.includes(id) && state.visited.has(r.id));
    const fill = walked ? 'var(--accent)' : 'var(--line)';
    const r = routePts.has(id) ? 4.5 : 3;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>
      ${water ? `<circle cx="${x + 8}" cy="${y - 6}" r="2.5" fill="var(--accent)" opacity=".8"/>` : ''}
      <text x="${x}" y="${y + 15}" font-size="8.5" text-anchor="middle" fill="var(--ink-3)" font-family="inherit">${name.replace('植物园 (Tyersall 一带)', '植物园')}</text>`;
  }).join('');

  return `
  <div class="map-wrap">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="已点亮的地点示意图">
      <rect width="${W}" height="${H}" fill="none"/>
      ${dots}
    </svg>
    <div class="map-legend">
      <span><i style="background:var(--accent)"></i>走过</span>
      <span><i style="background:var(--line)"></i>没去过</span>
      <span><i style="background:var(--accent);opacity:.8"></i>水碗</span>
    </div>
  </div>`;
}

/* 从家出发走到这条路线第一个途经点的 Google Maps 步行导航 */
function openGoogleNav(r) {
  const dest = PLACES[r.waypoints[0]];
  if (!dest) {
    // 自建路线没有地名途经点：有轨迹就用轨迹终点，没有就不跳
    const p = r.path && r.path[r.path.length - 1];
    if (p) {
      window.open(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`, '_blank');
    }
    return;
  }
  const url = `https://www.google.com/maps/dir/?api=1&origin=${HOME.lat},${HOME.lng}&destination=${dest.lat},${dest.lng}&travelmode=walking`;
  window.open(url, '_blank');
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
  const startName = shortLabel(HOME.label) + '（家）';

  const tl = [];
  tl.push(`<div class="tl-item home">
    <p class="tl-name">${startName}</p>
    <p class="tl-meta">出发 · 0 分钟</p>
  </div>`);

  let acc = 0;
  if (r.mine && !r.waypoints.length) {
    // 自建路线没有地名途经点：用轨迹本身说一句话
    tl.push(`<div class="tl-item">
      <p class="tl-name">你走出来的那条线</p>
      <p class="tl-meta">${r.walkMin} 分钟 · ${r.distanceKm} km · ${(r.path || []).length} 个点</p>
    </div>`);
  }
  r.waypoints.forEach((w, i) => {
    const p = PLACES[w];
    const share = Math.round((r.walkMin * 0.82) / r.waypoints.length);
    acc += share;
    const wtr = WATER.filter(x => x.placeId === w);
    tl.push(`<div class="tl-item ${wtr.length ? 'water' : ''}">
      <p class="tl-name">${p.name}</p>
      <p class="tl-meta">约 ${acc} 分钟 · ${p.type === 'park' ? '公园' : p.type === 'gate' ? '园门' : p.type === 'beach' ? '海边' : p.type === 'trail' ? '步道' : '街区'}</p>
      ${wtr.map(x => `<p class="tl-note bowl">水碗 · ${x.name} — ${x.note}</p>`).join('')}
    </div>`);
  });

  if (r.transit === 'grab-home' || r.transit === 'grab-both') {
    tl.push(`<div class="tl-item warnpt">
      <p class="tl-name">打车回</p>
      <p class="tl-meta">GrabPet · 约 ${Math.max(8, Math.round(r.distanceKm * 3))} 分钟</p>
      <p class="tl-note">叫车前，请确认车型可以搭载你的狗狗。</p>
    </div>`);
  }

  const ruleNote = r.dogsAllowed === 'partial'
    ? `<div class="note-box rule">${icon('alert')}<span><b>不是全程可带狗。</b>${r.caution || ''}</span></div>`
    : '';

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="返回">${icon('back')}</button>
      <p class="sheet-title">${r.title}</p>
      <button class="icon-btn ${visited ? 'done' : ''}" data-toggle="${r.id}">
        ${visited ? icon('check') + '走过了' : '标记走完'}
      </button>
    </div>

    <div class="detail-hero">
      <h2>${r.title}</h2>
      <p>${r.summary}</p>
      <div class="metrics" style="margin-top:14px">
        <span class="metric"><b>${r.walkMin}</b> 分钟</span>
        <span class="metric"><b>${r.distanceKm}</b> km</span>
        <span class="metric">阴凉 <b>${r.shadePct}%</b></span>
        <span class="metric">${transitText(r)}</span>
        ${r.offleash ? '<span class="metric hl">可放绳</span>' : ''}
      </div>
    </div>

    <div class="detail-cta">
      <button class="cta-main" data-nav>
        ${icon('nav')}
        <span>
          <b>开始导航</b>
          <small>Google Maps · 步行 ${r.walkMin} 分钟</small>
        </span>
      </button>
      <div class="cta-row">
        <button class="cta-mini" data-gps-here>${icon('route')}<span>记录这条</span></button>
        <button class="cta-mini" data-log-walk>${icon('check')}<span>记一笔</span></button>
        <button class="cta-mini" data-add-spot>${icon('map')}<span>标记地点</span></button>
        ${(r.transit === 'grab-home' || r.transit === 'grab-both')
          ? `<button class="cta-mini" data-grab>${icon('car')}<span>叫车</span></button>`
          : ''}
      </div>
    </div>

    ${journal.spots.length ? `
    <div class="section">
      <h3>这条路上的标记 <span class="h-count">${journal.spots.length}</span></h3>
      <div class="spot-list">
        ${journal.spots.map(spotCardHTML).join('')}
      </div>
    </div>` : ''}

    <div class="section">
      <h3>这条路上</h3>
      <div class="timeline">${tl.join('')}</div>
    </div>

    ${r.verified === false ? `<div class="section"><div class="note-box warn">${icon('alert')}<span><b>这条还没实地确认。</b>标题、距离和时长都是按公开资料估的，具体哪几段能带狗走，等实地走过一次再改。</span></div></div>` : ''}
    ${r.caution ? `<div class="section"><div class="note-box caution">${icon('alert')}<span><b>注意。</b>${r.caution}</span></div></div>` : ''}
    ${ruleNote ? `<div class="section">${ruleNote}</div>` : ''}

    ${r.highlight ? `<div class="section">
      <div class="note-box info">${icon('info')}<span><b>看点。</b>${r.highlight}</span></div>
    </div>` : ''}
    <div class="section">
      <h3>今天这个时段</h3>
      ${weatherBlock(r)}
    </div>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);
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

  const spotBtn = $('[data-add-spot]', sheet);
  if (spotBtn) spotBtn.onclick = () => openAddSpot(r.id);

  bindSpotDeletes();
}

function weatherBlock(r) {
  const w = state.weather;
  if (!w) return `<div class="note-box info">${icon('info')}<span>没拿到天气，出门前看一眼天。</span></div>`;
  const wet = w.rainRisk > 0.5;
  const hot = w.pavementC > 52;
  const lines = [];
  const pronoun = dogPronoun();
  lines.push(`预报 <b>${w.forecast}</b>，降雨概率约 <b>${Math.round(w.rainRisk * 100)}%</b>。`);
  lines.push(`路面估算 <b>${Math.round(w.pavementC)}°C</b>${hot ? '，超过烫脚阈值，尽量走草地和树荫' : '，可以走' }。`);
  if (wet && r.shadePct >= 80) lines.push(`这条路线阴凉 <b>${r.shadePct}%</b>，雨来得急时能找到树冠暂避。`);
  if (wet && r.shadePct < 70) lines.push(`这条路线阴凉只有 <b>${r.shadePct}%</b>，下雨会没地方躲，建议换有盖的。`);
  if (hot && r.offleash) lines.push(`地面热，让${pronoun}放绳前先用手背贴地 7 秒试试。`);
  return `<div class="note-box ${wet || hot ? 'caution' : 'info'}">${icon('info')}<span>${lines.join(' ')}</div>`;
}

function closeSheet() {
  $('#sheet').classList.remove('open');
  document.body.style.overflow = '';
}

/* ---------------- render ---------------- */
function render() {
  const main = $('#main');
  $('#wx').hidden = state.tab !== 'today';
  if (state.tab === 'today') {
    main.innerHTML = renderToday();
  } else if (state.tab === 'profile') {
    main.innerHTML = renderProfile();
  } else {
    main.innerHTML = renderCollection();
  }

  $$('.tab').forEach(t => t.setAttribute('aria-current', t.dataset.tab === state.tab ? 'page' : 'false'));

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
    state.minutes = 0;
    state.mood = null;
    updatePicker('[data-minutes="0"]');
  };
  const next = $('[data-next]');
  if (next) next.onclick = () => {
    const pool = recommendationPool(filteredRoutes());
    const current = pool.findIndex(r => r.id === $('.hero-title').dataset.route);
    state.picked = pool.length ? pool[(current + 1) % pool.length].id : null;
    render();
    $('[data-next]')?.focus({ preventScroll: true });
  };
  $$('[data-route]').forEach(c => {
    c.onclick = () => openRoute(c.dataset.route);
    c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRoute(c.dataset.route); } };
  });
  $$('[data-account]').forEach(b => b.onclick = openAuth);
  $$('[data-start-gps]').forEach(b => b.onclick = () => openGpsRecord(null));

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

  // 「把这里当家」：用当前定位替换家位置
  const toHere = $('[data-home-to-here]');
  if (toHere) toHere.onclick = () => {
    if (HERE.lat == null) return;
    const label = HERE.label || '当前位置';
    try {
      localStorage.setItem('walk:home', label);
      localStorage.setItem('walk:home_lat', String(HERE.lat));
      localStorage.setItem('walk:home_lng', String(HERE.lng));
    } catch {}
    if (typeof applyHome === 'function') applyHome();
    if (typeof loadWeather === 'function') loadWeather();
    render();
  };

  if (state.tab === 'profile') bindProfile();

  // 轨迹卡片：点开回顾地图
  $$('[data-track-uid]').forEach(c => {
    const open = () => {
      const rec = trackList.find(t => String(t.uid) === c.dataset.trackUid);
      if (rec) openTrackSummary({ ...rec, fromList: true });
    };
    c.onclick = open;
    c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });

  // 轨迹卡片上的删除按钮：不用点进去也能删
  $$('[data-del-track-uid]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    e.preventDefault();
    const rec = trackList.find(t => String(t.uid) === b.dataset.delTrackUid);
    if (!rec) return;
    if (!confirm('删掉这条轨迹？删了就找不回来了。')) return;
    b.disabled = true;
    try {
      await deleteTrack({ id: rec.id, localId: rec.localId, source: rec.source, uid: rec.uid });
      await loadTrackList();
      render();
    } catch (err) {
      b.disabled = false;
      const msg = String((err && err.message) || err);
      alert(/未登录/.test(msg) ? '这条在云端，先登录才能删。' : ('删除失败：' + msg));
    }
  });

  // 把本机轨迹同步到云端
  const syncBtn = $('[data-sync-tracks]');
  if (syncBtn) syncBtn.onclick = async () => {
    syncBtn.disabled = true;
    syncBtn.textContent = '同步中…';
    try {
      const r = await TrackStore.syncToCloud();
      await loadTrackList();
      render();
      if (r.failed) alert(`${r.done} 条同步好了，${r.failed} 条失败，稍后再试。`);
    } catch (e) {
      syncBtn.disabled = false;
      syncBtn.textContent = '同步到云端';
      alert(String((e && e.message) || e));
    }
  };

  bindWalkDeletes();
  renderWeather();
}

$$('.tab').forEach(t => t.onclick = () => {
  state.tab = t.dataset.tab;
  render();
  window.scrollTo(0, 0);
  // 切到足迹页时刷新一次轨迹，把本机新走的也算进来
  if (state.tab === 'collection') {
    loadTrackList().then(() => { if (state.tab === 'collection') render(); }).catch(() => {});
  }
});

$('#sheet').addEventListener('click', e => {
  if (e.target.id === 'sheet') closeSheet();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

if (typeof applyHome === 'function') applyHome();
render();
if (typeof startOnboarding === 'function') startOnboarding();
loadWeather();
// 不主动要定位。只在用户点「开始走这条 / 随便走一圈」时，
// 由 GPS 记录本身去要权限（那时候用户知道为什么要）。
setInterval(loadWeather, 5 * 60 * 1000);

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

// Account button in topbar
const topbarAccount = $('#topbar-account');
if (topbarAccount) topbarAccount.onclick = openAuth;

// Account boots after first paint so the route list never waits on the network.
if (typeof initAccount === 'function') {
  initAccount()
    .then(async () => {
      if (account.user) {
        await Promise.all([
          loadWalks().catch(() => {}),
          loadProfile().catch(() => {})
        ]);
      }
      // 路线以云端为准（含用户自建的）；拿不到就继续用内置种子
      if (typeof Routes !== 'undefined') await Routes.refresh().catch(() => {});
      await loadTrackList().catch(() => {});
      render();
    })
    .catch(() => {
      loadTrackList().then(render).catch(() => render());
    });
} else {
  loadTrackList().then(render).catch(() => {});
}
