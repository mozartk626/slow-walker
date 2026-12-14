/* =========================================================
   gps-ui.js — 实时记录界面
   ---------------------------------------------------------
   全屏记录页：地图 + 三个大数字 + 拍照打点 + 结束
   地图用 Google Maps；没有 key 时降级为一条自绘轨迹线。
   ========================================================= */

let gmap = null;            // google.maps.Map
let gmapPath = null;        // google.maps.Polyline
let gmapDot = null;         // 当前位置
let gmapMarks = [];         // 路上拍的点
let gpsTimer = null;        // 每秒刷新计时
let gmapsLoading = null;

const MAPS_KEY = () => (window.WALK_SUPABASE && window.WALK_SUPABASE.mapsKey) || '';

/* 动态加载 Google Maps JS */
function loadGoogleMaps() {
  const key = MAPS_KEY();
  if (!key) return Promise.reject(new Error('no-key'));
  if (window.google && window.google.maps) return Promise.resolve();
  if (gmapsLoading) return gmapsLoading;

  gmapsLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=geometry`;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('maps-load-failed'));
    document.head.appendChild(s);
  });
  return gmapsLoading;
}

/* ---------------- 记录页 ---------------- */
function openGpsRecord(routeId = null) {
  // 不登录也能记 —— 轨迹先存在本机，登录后可以同步到云端。
  const sheet = $('#sheet');
  sheet.innerHTML = `
  <div class="gps-full" id="gps-full">
    <div class="gps-map" id="gps-map">
      <canvas class="gps-canvas" id="gps-canvas"></canvas>
      <div class="gps-map-fallback" id="gps-fallback" hidden></div>
    </div>

    <div class="gps-hud">
      <div class="gps-hud-top">
        <span class="gps-live-dot"></span>
        <span id="gps-status">正在定位…</span>
      </div>

      <div class="gps-nums">
        <div class="gps-num">
          <p class="v" id="gps-dist">0</p>
          <p class="k" id="gps-dist-unit">米</p>
        </div>
        <div class="gps-num">
          <p class="v" id="gps-time">0:00</p>
          <p class="k">时长</p>
        </div>
        <div class="gps-num">
          <p class="v" id="gps-pace">—</p>
          <p class="k">配速</p>
        </div>
      </div>

      <div class="gps-actions">
        <button class="gps-btn-photo" data-gps-photo aria-label="拍一张">
          ${icon('paw')}
          <span>拍一张</span>
        </button>
        <button class="gps-btn-stop" data-gps-stop>结束</button>
      </div>
    </div>

    <input type="file" accept="image/*" capture="environment" data-gps-file hidden>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  // 先起记录，再画界面。权限说明放在请求之前，
  // 否则系统弹窗先出现，用户不知道为什么要给。
  const statusEl = $('#gps-status', sheet);
  if (statusEl) statusEl.textContent = '要记录路线，需要定位权限。只在你走的时候用。';

  gpsStart(routeId).then(() => {
    gpsSetupMap();
    gpsStartTimer();
    gpsOnUpdate();
  }).catch(e => {
    gpsShowFatal(String((e && e.message) || e));
  });

  const stopBtn = $('[data-gps-stop]', sheet);
  if (stopBtn) stopBtn.onclick = () => gpsConfirmStop();

  const photoBtn = $('[data-gps-photo]', sheet);
  const fileInput = $('[data-gps-file]', sheet);
  if (photoBtn && fileInput) {
    photoBtn.onclick = () => fileInput.click();
    fileInput.onchange = () => {
      const f = fileInput.files && fileInput.files[0];
      if (f) gpsCapturePhoto(f);
      fileInput.value = '';
    };
  }
}

function gpsShowFatal(msg) {
  const hud = $('.gps-hud');
  if (!hud) return;
  hud.innerHTML = `
    <div class="gps-fatal">
      <p>${escapeHTML(msg)}</p>
      <button class="btn primary full" data-gps-close>知道了</button>
    </div>`;
  const c = $('[data-gps-close]');
  if (c) c.onclick = () => { gpsDiscard(); closeSheet(); render(); };
}

/* ---------------- 地图 ---------------- */
async function gpsSetupMap() {
  const box = $('#gps-map');
  if (!box) return;

  try {
    await loadGoogleMaps();
  } catch (e) {
    // 没有 key 或加载失败 → 用自绘 canvas
    box.classList.add('no-map');
    const fb = $('#gps-fallback');
    if (fb) { fb.hidden = false; fb.textContent = ''; }
    gpsDrawCanvas();
    return;
  }

  const first = GPS.points[0];
  const center = first
    ? { lat: first.lat, lng: first.lng }
    : { lat: HOME.lat, lng: HOME.lng };

  gmap = new google.maps.Map(box, {
    center,
    zoom: 17,
    disableDefaultUI: true,
    zoomControl: false,
    gestureHandling: 'greedy',
    clickableIcons: false,
    styles: gpsMapStyle()
  });

  gmapPath = new google.maps.Polyline({
    path: [],
    strokeColor: '#D56C4F',
    strokeOpacity: 0.95,
    strokeWeight: 5,
    map: gmap
  });

  gmapDot = new google.maps.Marker({
    position: center,
    map: gmap,
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      scale: 7,
      fillColor: '#D56C4F',
      fillOpacity: 1,
      strokeColor: '#ffffff',
      strokeWeight: 3
    }
  });
}

function gpsMapStyle() {
  return [
    { elementType: 'geometry', stylers: [{ color: '#FCEDE4' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#6B5B50' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFAF4' }] },
    { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#EAF4EF' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#DDECE4' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFEFD' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#F3E3D8' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#D8E8E4' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] }
  ];
}

/* 无底图时的降级：自绘轨迹 */
function gpsDrawCanvas() {
  const cv = $('#gps-canvas');
  if (!cv) return;
  const box = cv.parentElement;
  const w = box.clientWidth, h = box.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';

  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const pts = GPS.points;
  if (pts.length < 2) {
    ctx.fillStyle = '#9A8B80';
    ctx.font = '13px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('走起来就会画出轨迹', w / 2, h / 2);
    return;
  }

  const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const pad = 28;

  const spanLat = Math.max(maxLat - minLat, 1e-6);
  const spanLng = Math.max(maxLng - minLng, 1e-6);
  const scale = Math.min((w - pad * 2) / spanLng, (h - pad * 2) / spanLat);

  const cx = (minLng + maxLng) / 2, cy = (minLat + maxLat) / 2;
  const px = p => w / 2 + (p.lng - cx) * scale;
  const py = p => h / 2 - (p.lat - cy) * scale;

  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#D56C4F';
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p)));
  ctx.stroke();

  // 起点
  ctx.fillStyle = '#9A8B80';
  ctx.beginPath(); ctx.arc(px(pts[0]), py(pts[0]), 5, 0, 7); ctx.fill();
  // 当前
  const last = pts[pts.length - 1];
  ctx.fillStyle = '#D56C4F';
  ctx.beginPath(); ctx.arc(px(last), py(last), 7, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
}

/* ---------------- 刷新数字 ---------------- */
function gpsOnUpdate() {
  if (!GPS.active && !$('#gps-full')) return;

  const d = gpsDistanceText();
  const distEl = $('#gps-dist'), unitEl = $('#gps-dist-unit');
  if (distEl) distEl.textContent = d.v;
  if (unitEl) unitEl.textContent = d.unit === 'm' ? '米' : '公里';

  const tEl = $('#gps-time');
  if (tEl) tEl.textContent = gpsElapsedText();

  const pEl = $('#gps-pace');
  if (pEl) pEl.textContent = gpsPaceText();

  const st = $('#gps-status');
  if (st) {
    if (GPS.error) st.textContent = GPS.error;
    else if (!GPS.points.length) st.textContent = '正在定位…';
    else st.textContent = GPS.wakeLock ? '记录中 · 屏幕会保持亮着' : '记录中';
  }

  const dot = $('.gps-live-dot');
  if (dot) dot.classList.toggle('warn', !!GPS.error);

  // 地图
  if (gmap && gmapPath) {
    const path = GPS.points.map(p => ({ lat: p.lat, lng: p.lng }));
    gmapPath.setPath(path);
    if (path.length) {
      const last = path[path.length - 1];
      if (gmapDot) gmapDot.setPosition(last);
      gmap.panTo(last);
    }
  } else {
    gpsDrawCanvas();
  }
}

function gpsStartTimer() {
  gpsStopTimer();
  gpsTimer = setInterval(() => {
    if (!GPS.active) { gpsStopTimer(); return; }
    const tEl = $('#gps-time');
    if (tEl) tEl.textContent = gpsElapsedText();
    const pEl = $('#gps-pace');
    if (pEl) pEl.textContent = gpsPaceText();
  }, 1000);
}

function gpsStopTimer() {
  if (gpsTimer) { clearInterval(gpsTimer); gpsTimer = null; }
}

/* ---------------- 路上拍照打点 ---------------- */
async function gpsCapturePhoto(file) {
  const last = GPS.points[GPS.points.length - 1];
  if (!last) {
    alert('还没拿到位置，等几秒再拍。');
    return;
  }

  const box = $('.gps-map');
  const toast = document.createElement('div');
  toast.className = 'gps-toast';
  toast.textContent = '存照片中…';
  if (box) box.appendChild(toast);

  try {
    const path = await uploadPhoto(file, 'spot');
    const { data, error } = await account.sb.from('spots').insert({
      user_id: account.user.id,
      route_id: GPS.startedFromRoute || null,
      name: null,
      kind: 'photo',
      note: null,
      photo_path: path,
      lat: last.lat,
      lng: last.lng,
      shared: true
    }).select().single();
    if (error) throw error;

    if (gmap) {
      const m = new google.maps.Marker({
        position: { lat: last.lat, lng: last.lng },
        map: gmap,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 5,
          fillColor: '#F7A468',
          fillOpacity: 1,
          strokeColor: '#fff',
          strokeWeight: 2
        }
      });
      gmapMarks.push(m);
    }
    toast.textContent = '已标记 · 走完可以补说明';
    setTimeout(() => toast.remove(), 1800);
  } catch (e) {
    toast.textContent = '存失败：' + String((e && e.message) || e);
    setTimeout(() => toast.remove(), 2600);
  }
}

/* ---------------- 结束 ---------------- */
function gpsConfirmStop() {
  const sheet = $('#sheet');
  if (!sheet) return;

  const d = gpsDistanceText();
  const distTxt = d.unit === 'm' ? `${d.v} 米` : `${d.v} 公里`;

  const overlay = document.createElement('div');
  overlay.className = 'gps-confirm';
  overlay.innerHTML = `
    <div class="gps-confirm-card">
      <h3>结束这一趟？</h3>
      <p class="gps-summary">${distTxt} · ${gpsElapsedText()} · 配速 ${gpsPaceText()}</p>
      <label class="field" style="text-align:left">
        <span>这条路线叫什么（可不填）</span>
        <input id="gps-title" type="text" placeholder="例如 傍晚绕一圈">
      </label>
      <div class="gps-confirm-actions">
        <button class="btn ghost" data-gps-cancel>继续走</button>
        <button class="btn primary" data-gps-done>结束并保存</button>
      </div>
    </div>`;
  sheet.appendChild(overlay);

  $('[data-gps-cancel]', overlay).onclick = () => overlay.remove();
  $('[data-gps-done]', overlay).onclick = async () => {
    const btn = $('[data-gps-done]', overlay);
    btn.disabled = true;
    btn.textContent = '保存中…';
    const title = $('#gps-title', overlay).value.trim();

    try {
      const res = await gpsStop(title);
      gpsStopTimer();

      // 同时写一条 walks 记录，让「出门记录」流水里也能看到。
      // 没登录也写本地，这样保存完一定能看见。
      if (res && (res.minutes >= 1 || res.distanceM > 0)) {
        try {
          await addWalk({
            routeId: res.routeId || 'gps',
            minutes: res.minutes,
            mood: state.mood || null,
            note: title || null,
            weather: state.weather ? `${state.weather.forecast} · ${Math.round(state.weather.tempC)}°C` : null,
            trackId: res.id || null,
            distanceM: res.distanceM || 0
          });
        } catch (e) { console.warn('addWalk after gps', e && e.message); }
      }

      gmap = null; gmapPath = null; gmapDot = null; gmapMarks = [];
      closeSheet();
      await loadTrackList().catch(() => {});
      render();

      if (res && (res.localId || res.id)) openTrackSummary(res);
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '结束并保存';
      alert(String((e && e.message) || e));
    }
  };
}

/* ---------------- 结束后的回顾 ---------------- */
/* res 可以是 gpsStop() 的返回值，也可以是轨迹列表里的一条记录 */
async function openTrackSummary(res) {
  const sheet = $('#sheet');
  if (!sheet) return;

  const rec = res || {};
  // 刚走完：有本地记录但还没被列表接管（uid 存在时说明来自列表）
  const isFresh = !!rec.localId && !rec.fromList;
  const pts = await (typeof TrackStore !== 'undefined'
    ? TrackStore.pointsOf({ ...rec, source: rec.source || (rec.id ? 'cloud' : 'local'), id: rec.id })
    : Promise.resolve(rec.points || [])
  ).catch(() => rec.points || []);

  const distanceM = rec.distance_m != null ? rec.distance_m : (rec.distanceM || 0);
  const minutes = rec.minutes || 0;
  const startedAt = rec.started_at || rec.startedAt;

  const d = distanceM < 1000
    ? { v: Math.round(distanceM), unit: '米' }
    : { v: (distanceM / 1000).toFixed(2), unit: '公里' };
  const pace = (() => {
    const km = distanceM / 1000;
    if (km < 0.05 || minutes < 0.2) return '—';
    const p = minutes / km;
    return `${Math.floor(p)}'${String(Math.round((p - Math.floor(p)) * 60)).padStart(2, '0')}"/km`;
  })();

  const dateLabel = (() => {
    if (!startedAt) return '';
    const dt = new Date(startedAt);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const mo = dt.getMonth() + 1;
    const day = dt.getDate();
    return `${mo} 月 ${day} 日 · ${hh}:${mm}`;
  })();

  const unsyncedNote = (rec.source === 'local' && !rec.synced && !isFresh)
    ? `<div class="note-box info" style="margin-top:12px">${icon('info')}<span>这条还在本机，登录之后可以同步到云端。</span></div>`
    : '';

  // 走够一段距离才配叫「一条路线」：太短的（在楼下转了一圈）不提供这个按钮
  const canSaveRoute = distanceM >= 300 && pts.length >= 2
    && !(typeof ROUTES !== 'undefined' && ROUTES.some(r => r.mine && r.trackId && String(r.trackId) === String(rec.id)));

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="关闭">${icon('back')}</button>
      <p class="sheet-title">${isFresh ? '这一趟' : '回顾'}</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:4px">
      <h2>${isFresh ? '走完了' : (rec.note ? escapeHTML(rec.note) : '这一趟')}</h2>
      <p>${dateLabel ? dateLabel + ' · ' : ''}${pts.length} 个轨迹点。</p>
    </div>

    <div class="section">
      <div class="stats-grid" style="padding:0">
        <div class="stat"><p class="k">距离</p><p class="v">${d.v}<small>${d.unit}</small></p></div>
        <div class="stat"><p class="k">时长</p><p class="v">${minutes}<small>分钟</small></p></div>
        <div class="stat"><p class="k">配速</p><p class="v" style="font-size:17px">${pace}</p></div>
        <div class="stat"><p class="k">轨迹点</p><p class="v">${pts.length}<small>个</small></p></div>
      </div>
    </div>

    <div class="section">
      <div class="track-map" id="track-map"></div>
    </div>

    ${unsyncedNote}

    <div class="section">
      ${canSaveRoute ? `<button class="btn ghost full save-route-btn" data-save-route>${icon('route')}存成一条路线</button>` : ''}
      <button class="btn ghost full" data-close>好</button>
      ${!isFresh ? `<button class="btn ghost full" data-del-track style="margin-top:10px;color:var(--danger)">删掉这一条</button>` : ''}
    </div>
  </div>`;

  sheet.classList.add('open');
  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);

  const saveRouteBtn = $('[data-save-route]', sheet);
  if (saveRouteBtn) {
    saveRouteBtn.onclick = async () => {
      saveRouteBtn.disabled = true;
      saveRouteBtn.textContent = '保存中…';
      try {
        const res = await Routes.saveFromTrack({
          id: rec.id, localId: rec.localId, source: rec.source || (rec.id ? 'cloud' : 'local'),
          uid: rec.uid, minutes, distance_m: distanceM, distanceM, note: rec.note,
          mood: rec.mood, points: pts
        }, rec.note || null);
        saveRouteBtn.textContent = res && res.cloud ? '已存成路线 · 首页看得到' : '已存成路线（本机）';
        render();
        setTimeout(() => { try { closeSheet(); } catch {} }, 800);
      } catch (e) {
        saveRouteBtn.disabled = false;
        saveRouteBtn.textContent = '存成一条路线';
        alert('存失败：' + String((e && e.message) || e));
      }
    };
  }

  const delBtn = $('[data-del-track]', sheet);
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm('删掉这条轨迹？照片和记录不会恢复。')) return;
      delBtn.disabled = true;
      delBtn.textContent = '删除中…';
      try {
        await deleteTrack({
          id: rec.id,
          localId: rec.localId,
          source: rec.source || (rec.id ? 'cloud' : 'local'),
          uid: rec.uid
        });
        // 删完必须重新拉一次列表，否则界面上那张卡片还在
        try { await loadTrackList(); } catch (e) { console.warn('loadTrackList', e && e.message); }
        closeSheet();
        render();
      } catch (e) {
        delBtn.disabled = false;
        delBtn.textContent = '删掉这一条';
        const msg = String((e && e.message) || e);
        alert(/未登录/.test(msg) ? '这条在云端，先登录才能删。' : ('删除失败：' + msg));
      }
    };
  }

  // 画回顾地图
  const box = $('#track-map', sheet);
  if (!box) return;
  if (!pts.length) {
    box.innerHTML = `<div class="photo-empty">${icon('map')}<span>这条没有轨迹点</span></div>`;
    return;
  }
  try {
    await loadGoogleMaps();
    const path = pts.map(p => ({ lat: Number(p.lat), lng: Number(p.lng) }));
    const map = new google.maps.Map(box, {
      zoom: 16,
      disableDefaultUI: true,
      gestureHandling: 'greedy',
      styles: gpsMapStyle()
    });
    const line = new google.maps.Polyline({
      path,
      strokeColor: '#D56C4F',
      strokeWeight: 5,
      map
    });
    new google.maps.Marker({
      position: path[0], map,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: '#9A8B80', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 }
    });
    new google.maps.Marker({
      position: path[path.length - 1], map,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 7, fillColor: '#D56C4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 }
    });
    const bounds = new google.maps.LatLngBounds();
    path.forEach(p => bounds.extend(p));
    map.fitBounds(bounds, 28);
  } catch (e) {
    box.innerHTML = `<div class="photo-empty">${icon('map')}<span>地图没加载出来（缺 Maps key）</span></div>`;
  }
}
