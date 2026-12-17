/* =========================================================
   gps-ui.js — 实时记录界面
   ---------------------------------------------------------
   全屏记录页：地图 + 三个大数字 + 拍照打点 + 结束
   地图用 Google Maps；没有 key 时降级为一条自绘轨迹线。
   ========================================================= */

let gmap = null;            // google.maps.Map
let gmapPath = null;        // speed polylines and turn markers
let gmapDot = null;         // 当前位置
let gmapMarks = [];         // 路上拍的点
let gpsTimer = null;        // 每秒刷新计时
let gmapsLoading = null;

const MAPS_KEY = () => (window.WALK_SUPABASE && window.WALK_SUPABASE.mapsKey) || '';

/* 动态加载 Google Maps JS */
function loadGoogleMaps() {
  if (window.nativeWalk) return Promise.reject(new Error('local-track'));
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

function paceLegend() {
  if (window.nativeWalk) return `<div class="speed-scale">
    <div><span>${uiText('慢走')}</span><span>${uiText('散步')}</span><span>${uiText('快走')}</span><span>${uiText('小跑')}</span></div>
    <b style="background:linear-gradient(90deg,${PACE_STOPS.map(c=>'rgb('+c+')').join(',')})"></b>
    <div><small>0</small><small>2</small><small>4</small><small>6</small><small>8+ km/h</small></div></div>`;
  return `<div class="walk-bands">${WALK_BANDS.map(b =>
    `<span><i style="background:${b.color}"></i>${uiText(b.name)} ${b.range}</span>`).join('')}<small>km/h</small></div>`;
}

function paintGoogleTrack(map, layers, pts, analysis, index) {
  let count = 0;
  for (const run of analysis.runs) {
    if (run.from >= index) break;
    const end = Math.min(index,run.end);
    const layer = layers.lines[count] ||= new google.maps.Polyline({
      map,strokeColor:WALK_BANDS[run.band].color,strokeWeight:5,clickable:false,zIndex:count
    });
    if (layer.end !== end) {
      layer.setPath(pts.slice(run.from,end+1).map(p => ({lat:+p.lat,lng:+p.lng})));
      layer.end = end;
    }
    layer.setVisible(true);
    count++;
  }
  for (; count<layers.lines.length;count++) layers.lines[count].setVisible(false);
  analysis.turns.forEach((i,n) => {
    const marker = layers.turns[n] ||= new google.maps.Marker({
      position:{lat:+pts[i].lat,lng:+pts[i].lng},map,title:uiText('可能的折返点'),
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:10,fillColor:'#253c39',fillOpacity:1,strokeColor:'white',strokeWeight:2},
      label:{text:'↶',color:'white',fontSize:'16px'}
    });
    marker.setVisible(i<=index);
  });
}

function turnBadge(x,y) {
  return `<g transform="translate(${x} ${y})"><circle r="10" style="fill:#253c39;stroke:white;stroke-width:2"/>
    <text y="5" text-anchor="middle" font-size="16" fill="white">↶</text></g>`;
}

async function reviewTrack(box, pts, analysis) {
  let draw;
  // Retain isolated observations without drawing a route through the missing interval.
  const isolated = analysis.breaks.filter((i,n) => analysis.breaks[n+1] === i+1);
  try {
    await loadGoogleMaps();
    if (!box.isConnected) return;
    const path = pts.map(p => ({lat:+p.lat, lng:+p.lng}));
    const map = new google.maps.Map(box, {
      center:path[0],zoom:17,disableDefaultUI:true,gestureHandling:'greedy',styles:gpsMapStyle()
    });
    const layers = {lines:[],turns:[]};
    const point = (position,color,scale) => new google.maps.Marker({position,map,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale,fillColor:color,fillOpacity:1,strokeColor:'white',strokeWeight:2}});
    point(path[0],'#253c39',6);
    const dots = isolated.map(i => point(path[i],'#847f7a',4));
    const cursor = point(path.at(-1),'#ce5326',7);
    if (pts.length>1) {
      const bounds = new google.maps.LatLngBounds();
      path.forEach(p => bounds.extend(p));
      map.fitBounds(bounds,30);
    }
    draw = i => {
      paintGoogleTrack(map,layers,path,analysis,i);
      dots.forEach((dot,n) => dot.setVisible(isolated[n]<=i));
      cursor.setPosition(path[i]);
    };
    draw(pts.length-1);
  } catch {
    if (window.nativeWalk) {
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'width:100%;height:100%;display:block';
      canvas.setAttribute('aria-label',uiText('散步轨迹，北朝上'));
      box.replaceChildren(canvas);
      const w = box.clientWidth, h = box.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w*dpr; canvas.height = h*dpr;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr,dpr);
      const projected = projectStops(pts,w,h);
      draw = i => {
        ctx.clearRect(0,0,w,h);
        paintPace(ctx,pts,analysis,i,p=>projected[p]);
      };
      draw(pts.length-1);
    } else {
      const xy = projectStops(pts,320,214);
      const positions = xy.map(([x,y]) => x.toFixed(2)+','+y.toFixed(2));
      draw = i => {
        const lines = analysis.runs.filter(r=>r.from<i).map(r =>
          `<path d="M${positions.slice(r.from,Math.min(i,r.end)+1).join(' L')}" fill="none" stroke="${WALK_BANDS[r.band].color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
        box.innerHTML = `<div class="route-sketch offline-track">
          <svg viewBox="0 0 320 214" role="img" aria-label="${uiText('散步轨迹，北朝上')}">
            ${lines}
            ${isolated.filter(n=>n<=i).map(n=>`<circle cx="${xy[n][0]}" cy="${xy[n][1]}" r="3" style="fill:#847f7a;stroke:white;stroke-width:1"/>`).join('')}
            ${analysis.turns.filter(n=>n<=i).map(n=>turnBadge(...xy[n])).join('')}
            <circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="5" style="stroke:#253c39"/>
            <circle cx="${xy[i][0]}" cy="${xy[i][1]}" r="6" style="fill:#ce5326;stroke:white"/>
          </svg><span>${uiText('散步轨迹，北朝上')}</span></div>`;
      };
      draw(pts.length-1);
    }
  }
  const slider = box.parentElement?.querySelector('[data-replay]');
  const expand = box.parentElement?.querySelector('[data-apple-route]');
  if (expand) expand.onclick = ()=>window.walkMap.review(pts,analysis,Number(slider?.value ?? pts.length-1));
  if (!slider) return;
  const label = box.parentElement.querySelector('[data-replay-text]');
  const update = () => {
    const i = Number(slider.value);
    const date = new Date(pts[i].at);
    const clock = Number.isFinite(date.getTime()) ? date.toLocaleTimeString('en-GB',{hour12:false}) : english()?'Point '+(i+1):'第 '+(i+1)+' 点';
    const speed = analysis.speeds[i];
    const text = clock + ' · ' + (analysis.pauses?.has(i) ?
      (english() ? (analysis.inferred.has(i)?'Possible restart':'Resumed') : analysis.inferred.has(i) ? '可能暂停后继续' : '暂停后继续') :
      analysis.stops?.has(i) ? (english()?'Stopped for ':'停留约 ')+analysis.stops.get(i)+uiText(' 秒') :
      speed == null ? (english()?'Speed unavailable':'速度未知') : speed.toFixed(1)+' km/h');
    label.textContent = text;
    slider.setAttribute('aria-valuetext',text);
  };
  slider.oninput = () => { draw(Number(slider.value)); update(); };
  slider.disabled = false;
  update();
}

/* ---------------- 记录页 ---------------- */
// Detach the view only. The same GPS session, timer and native queue keep running.
let minimizedWalk = null;
function minimizeWalk() {
  if (minimizedWalk || !GPS.active || GPS.starting || GPS.transition || $('.gps-confirm,.gps-fatal')) return;
  minimizedWalk = $('#sheet #gps-full');
  if (!minimizedWalk) return;
  minimizedWalk.remove();
  window.walkMap?.hide();
  closeSheet();
  render();
  requestAnimationFrame(() => $('.walk-launch').focus({preventScroll:true}));
}
function restoreWalk() {
  if (!minimizedWalk) return;
  const sheet = $('#sheet');
  sheet.replaceChildren(minimizedWalk);
  minimizedWalk = null;
  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';
  state.route = null;
  if (!GPS.active) return;
  if (!gmap && !$('#gps-map').classList.contains('no-map')) gpsSetupMap();
  gpsOnUpdate();
  $('[data-gps-minimize]').focus({preventScroll:true});
}

async function openGpsRecord(routeId = null) {
  if (GPS.active && minimizedWalk) return restoreWalk();
  if (GPS.active || GPS.starting) return;
  GPS.starting = true;
  state.route = null;
  const key = draftKey();
  let draft;
  try {
    draft = await TrackStore.getLocal(key);
    if (key !== draftKey()) { GPS.starting = false; return; }
  } catch {
    GPS.starting = false;
    alert(uiText('无法读取上次散步，请检查本机存储后重试。'));
    return;
  }
  gmap = null; gmapPath = null; gmapDot = null; gmapMarks = [];
  if (draft) routeId = draft.route_id;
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
        <span id="gps-status" role="status">${uiText('正在定位…')}</span>
        <button type="button" data-gps-minimize aria-label="${uiText('收起散步记录')}">${uiText('收起 ﹀')}</button>
      </div>

      <div class="gps-nums">
        <div class="gps-num">
          <p class="v" id="gps-dist">0</p>
          <p class="k" id="gps-dist-unit">${uiText('米')}</p>
        </div>
        <div class="gps-num">
          <p class="v" id="gps-time">0:00</p>
          <p class="k">${uiText('时长')}</p>
        </div>
      </div>
      ${paceLegend()}
      <p class="gps-tip">${window.nativeWalk ? uiText('可锁屏，请勿强制退出。运动权限可选，暂停或结束后停止采集。') : uiText('请保持页面打开，锁屏可能中断定位。照片仅存本机。')}</p>
      <div class="gps-actions">
        <button class="gps-btn-photo" data-gps-photo aria-label="${uiText('拍一张')}">
          ${icon('paw')}
          <span id="photo-label">${uiText('拍一张')}</span>
        </button>
        <button class="gps-btn-photo" data-pause>${uiText('暂停')}</button>
        <button class="gps-btn-stop" data-gps-stop>${uiText('结束')}</button>
      </div>
    </div>

    <input type="file" accept="image/*" capture="environment" data-gps-file hidden>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';

  // 先起记录，再画界面。权限说明放在请求之前，
  // 否则系统弹窗先出现，用户不知道为什么要给。
  const statusEl = $('#gps-status', sheet);
  if (statusEl) statusEl.textContent = uiText('要记录路线，需要定位权限。只在你走的时候用。');

  gpsStart(routeId, draft).then(() => {
    if (!GPS.active) return;
    gpsSetupMap();
    gpsStartTimer();
    gpsOnUpdate();
  }).catch(e => {
    gpsDiscard();
    gpsShowFatal(String((e && e.message) || e));
  }).finally(() => { GPS.starting = false; });

  $('[data-pause]', sheet).onclick = async () => {
    if (!GPS.active || GPS.transition || GPS.starting) return;
    if (window.nativeWalk) return changeNativeState(GPS.paused);
    if (GPS.paused) watchWalk(); else pauseWalk();
  };

  $('[data-gps-minimize]',sheet).onclick = minimizeWalk;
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
  if (minimizedWalk) restoreWalk();
  const hud = $('.gps-hud');
  if (!hud) return;
  hud.innerHTML = `
    <div class="gps-fatal">
      <p>${escapeHTML(uiText(msg))}</p>
      <button class="btn primary full" data-gps-close>${uiText('知道了')}</button>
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
    if (fb) { fb.hidden = false; fb.textContent = uiText('GPS 轨迹 · 无底图'); }
    gpsDrawCanvas();
    return;
  }

  if (!box.isConnected || !GPS.active || gmap) return;
  const first = GPS.points[0];
  const center = first
    ? { lat: first.lat, lng: first.lng }
    : { lat: EXAMPLE_HOME.lat, lng: EXAMPLE_HOME.lng };

  gmap = new google.maps.Map(box, {
    center,
    zoom: first ? 17 : 11,
    disableDefaultUI: true,
    zoomControl: false,
    gestureHandling: 'greedy',
    clickableIcons: false,
    styles: gpsMapStyle()
  });

  gmapPath = {lines:[],turns:[]};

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
  gpsOnUpdate();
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
function paintPace(ctx,pts,analysis,index,xy) {
  const gaps = new Set(analysis.breaks);
  ctx.lineWidth=5; ctx.lineCap='round'; ctx.lineJoin='round';
  for (let i=1;i<=index;i++) {
    if (gaps.has(i)) continue;
    const a=xy(i-1), b=xy(i);
    const gradient=ctx.createLinearGradient(...a,...b);
    const end=analysis.speeds[i], start=end==null ? null : analysis.speeds[i-1] ?? end;
    gradient.addColorStop(0,'rgb('+paceRGB(start)+')');
    gradient.addColorStop(1,'rgb('+paceRGB(end)+')');
    ctx.strokeStyle=gradient;
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
  }
  function dot(i,r,color) {
    ctx.beginPath(); ctx.arc(...xy(i),r,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();
  }
  for (const i of gaps) if (i<=index && (i===index || gaps.has(i+1))) dot(i,4,'#847f7a');
  for (const i of analysis.turns) if(i<=index) {
    dot(i,10,'#173d36');
    ctx.fillStyle='white';ctx.font='bold 15px sans-serif';ctx.textAlign='center';
    ctx.fillText('↶',xy(i)[0],xy(i)[1]+5);
  }
  dot(0,5,'#173d36');dot(index,7,'#d75228');
}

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
    ctx.fillText(uiText('走起来就会画出轨迹'), w / 2, h / 2);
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
  const analysis = trackAnalysis(pts);
  if (window.nativeWalk) return paintPace(ctx,pts,analysis,pts.length-1,i=>[px(pts[i]),py(pts[i])]);
  for (const run of analysis.runs) {
    ctx.strokeStyle = WALK_BANDS[run.band].color;
    ctx.beginPath();
    ctx.moveTo(px(pts[run.from]),py(pts[run.from]));
    for (let i=run.from+1;i<=run.end;i++) ctx.lineTo(px(pts[i]),py(pts[i]));
    ctx.stroke();
  }
  for (const i of analysis.turns) {
    const x = px(pts[i]), y = py(pts[i]);
    ctx.fillStyle = '#253c39';
    ctx.beginPath(); ctx.arc(x,y,10,0,7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '16px sans-serif';
    ctx.fillText('↶',x,y+5);
  }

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
function liveWalkStats() {
  const d = gpsDistanceText();
  return d.v + (d.unit === 'm' ? uiText(' 米') : uiText(' 公里')) + ' · ' + gpsElapsedText();
}

function gpsOnUpdate() {
  if (GPS.batching) return;
  if (minimizedWalk) {
    updateWalkButton();
    const title = $('[data-live-title]');
    if (title) title.textContent = GPS.paused ? uiText('这趟散步已暂停') : uiText('正在散步');
    return;
  }
  if (!GPS.active && !$('#gps-full')) return;

  const d = gpsDistanceText();
  const distEl = $('#gps-dist'), unitEl = $('#gps-dist-unit');
  if (distEl) distEl.textContent = d.v;
  if (unitEl) unitEl.textContent = d.unit === 'm' ? uiText('米') : uiText('公里');

  const tEl = $('#gps-time');
  if (tEl) tEl.textContent = gpsElapsedText();

  const pEl = $('#gps-pace');
  if (pEl) pEl.textContent = gpsPaceText();

  updateFixStatus();
  const pause = $('[data-pause]');
  if (pause) pause.textContent = GPS.paused ? uiText('继续') : uiText('暂停');
  const label = $('#photo-label');
  if (label) label.textContent = GPS.photos.length ? uiText('照片 ') + GPS.photos.length : uiText('拍一张');


  // 地图
  window.walkMap?.update();
  if (gmap && gmapPath) {
    const pts = GPS.points;
    paintGoogleTrack(gmap,gmapPath,pts,trackAnalysis(pts),pts.length-1);
    if (pts.length) {
      const {lat,lng} = pts.at(-1);
      const last = {lat,lng};
      if (gmapDot) gmapDot.setPosition(last);
      if (gmap.getZoom() === 11) gmap.setZoom(17);
      gmap.panTo(last);
    }
  } else {
    gpsDrawCanvas();
  }
}

function updateFixStatus() {
  const st = $('#gps-status');
  if (!st) return;
  const age = gpsFixAge();
  const stale = !GPS.paused && age >= GPS_RETRY_MS;
  const message = GPS.paused ? uiText(GPS.error) || uiText('已暂停 · 可继续或结束保存') :
    stale ? english() ? `Waiting ${Math.floor(age/1000)} s · Retrying` : '定位已等待 ' + Math.floor(age/1000) + ' 秒 · 正在重试' :
    uiText(GPS.error) || (!GPS.points.length ? uiText('正在定位…') :
      window.nativeWalk && GPS.motionState==='still' ? uiText('停留中 · 继续计时，不累计距离') :
      window.nativeWalk && GPS.motionState==='walking' ? uiText('记录中 · GPS + 步行辅助') :
      window.nativeWalk ? uiText('记录中 · GPS 定位') :
      GPS.wakeLock ? uiText('记录中 · 已请求保持亮屏') : uiText('记录中 · 请保持屏幕亮起'));
  if (st.textContent !== message) st.textContent = message;
  $('.gps-live-dot')?.classList.toggle('warn',stale || !!GPS.error);
}

function gpsStartTimer() {
  gpsStopTimer();
  gpsTimer = setInterval(() => {
    if (!GPS.active) { gpsStopTimer(); return; }
    if (window.nativeWalk) window.nativeWalk.poll();
    else refreshGpsFix();
    if (minimizedWalk) {
      const stats = $('[data-live-stats]');
      if (stats) stats.textContent = liveWalkStats();
      return;
    }
    updateFixStatus();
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
  if (!GPS.active || !GPS.points.length) { alert(uiText('定位后再拍照吧。')); return; }
  const session = GPS.startedAt;
  const btn = $('[data-gps-photo]');
  btn.disabled = true;
  try {
    const blob = await compressImage(file, 1024, 0.8);
    if (!blob || !GPS.active || GPS.startedAt !== session) return;
    GPS.photos.push(blob);
    await saveDraft();
    gpsOnUpdate();
  } catch { alert(uiText('照片保存失败，请重试。')); }
  finally { btn.disabled = false; }
}

async function changeNativeState(resume) {
  GPS.transition = true;
  try {
    if (resume) { await window.nativeWalk.begin(); await saveDraft(); }
    else await window.nativeWalk.pause();
    return true;
  } catch (e) {
    GPS.error = e.message || uiText('暂时无法更新定位，请重试');
    gpsOnUpdate();
    return false;
  } finally { GPS.transition=false; }
}

async function gpsConfirmStop() {
  if (minimizedWalk || !GPS.active || GPS.starting || GPS.transition || $('.gps-confirm')) return;
  const wasPaused = GPS.paused;
  if (window.nativeWalk) {
    if (!wasPaused && !await changeNativeState(false)) return;
  } else pauseWalk();
  const hadPoints = GPS.points.length > 0;
  const overlay = document.createElement('div');
  overlay.className = 'gps-confirm';
  overlay.innerHTML = `<div class="gps-confirm-card">
    <h3>${hadPoints ? uiText('今天想记住什么？') : uiText('还没有收到定位')}</h3>
    ${hadPoints ? `<p class="gps-summary">${Math.round(GPS.distanceM)} ${uiText('米')} · ${gpsElapsedText()}</p>
      <textarea id="gps-title" class="note-input" maxlength="280" placeholder="${uiText('写一句散步日记（选填）')}">${escapeHTML(GPS.title || '')}</textarea>`
      : english()?'<p>Wait for GPS or exit this walk.</p>':'<p>可以等定位成功，或退出这次记录。</p>'}
    ${hadPoints ? autoSyncControl(true) : ''}
    <div class="gps-confirm-actions">
      <button class="btn ghost" data-gps-cancel>${uiText('返回')}</button>
      <button class="btn primary" data-gps-done>${hadPoints ? uiText('结束并保存') : uiText('退出记录')}</button>
    </div>
    ${hadPoints ? `<button class="ob-skip" data-discard>${english()?'Discard walk':'放弃这次记录'}</button>` : ''}
  </div>`;
  $('#sheet').appendChild(overlay);
  $('[data-gps-cancel]', overlay).onclick = () => {
    overlay.remove();
    if (!wasPaused) window.nativeWalk ? changeNativeState(true) : watchWalk();
  };
  const discard = async () => {
    if (window.nativeWalk) await window.nativeWalk.clear();
    gpsDiscard();
    await TrackStore.deleteLocal(draftKey()).catch(()=>{});
    closeSheet(); render(); showDraft();
  };
  const note = $('#gps-title', overlay);
  if (note) note.oninput = () => { GPS.title = note.value; };
  const trash = $('[data-discard]', overlay);
  if (trash) trash.onclick = () => { if (confirm(uiText('放弃本次轨迹和照片？'))) discard(); };
  $('[data-gps-done]', overlay).onclick = async () => {
    if (!hadPoints) return discard();
    if ($('[data-gps-photo]').disabled) { alert(uiText('正在处理照片，请稍等。')); return; }
    $$('button', overlay).forEach(b => b.disabled = true);
    try {
      const auto = $('[data-auto-tracks]',overlay);
      if (GPS.owner !== walkOwner()) throw new Error('账号已切换，请回到原账号保存。');
      if (auto && !setAutoSync(auto.checked)) throw new Error('无法保存同步设置，请检查浏览器存储权限。');
      const rec = await gpsStop($('#gps-title', overlay).value.trim(),autoSyncEnabled());
      gpsStopTimer();
      gmap = null; gmapPath = null; gmapDot = null; gmapMarks = [];
      closeSheet();
      retryTracks();
      const summary = openTrackSummary(rec);
      await loadTrackList();
      render();
      await summary;
    } catch (e) {
      $$('button', overlay).forEach(b => b.disabled = false);
      alert(uiText('请检查设备存储空间后重试。') + uiText(e.message));
    }
  };
}

/* ---------------- 结束后的回顾 ---------------- */
/* res 可以是 gpsStop() 的返回值，也可以是轨迹列表里的一条记录 */
async function openTrackSummary(res) {
  const sheet = $('#sheet');
  if (!sheet) return;
  const owner = walkOwner();
  const rec = res || {};
  // 刚走完：有本地记录但还没被列表接管（uid 存在时说明来自列表）
  const isFresh = !!rec.localId && !rec.fromList;
  const pts = await (typeof TrackStore !== 'undefined'
    ? TrackStore.pointsOf({ ...rec, source: rec.source || (rec.id ? 'cloud' : 'local'), id: rec.id })
    : Promise.resolve(rec.points || [])
  ).catch(() => rec.points || []);

  if (owner !== walkOwner() || (GPS.active && !minimizedWalk)) return;
  const analysis = trackAnalysis(pts);
  for (const i of analysis.breaks) pts[i].segmentStart = true;
  const distanceM = rec.distance_m != null ? rec.distance_m : (rec.distanceM || 0);
  const minutes = rec.minutes || 0;
  const startedAt = rec.started_at || rec.startedAt;

  const d = distanceM < 1000
    ? { v: Math.round(distanceM), unit: uiText('米') }
    : { v: (distanceM / 1000).toFixed(2), unit: uiText('公里') };
  const dateLabel = (() => {
    if (!startedAt) return '';
    const dt = new Date(startedAt);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const mo = dt.getMonth() + 1;
    const day = dt.getDate();
    if (english()) return dt.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+` · ${hh}:${mm}`;
    return `${mo} 月 ${day} 日 · ${hh}:${mm}`;
  })();

  const {pauses,inferred,intervals} = walkIntervals(pts,rec);
  analysis.pauses=pauses;
  analysis.inferred=inferred;
  const stopped = [...analysis.stops.values()].reduce((total,seconds)=>total+seconds,0);
  const stopText = stopped >= 60 ? Math.floor(stopped/60)+uiText(' 分 ')+stopped%60+uiText(' 秒') : stopped+uiText(' 秒');
  const longest = intervals.reduce((a,b)=>Math.max(a,b),0);
  const incomplete = longest >= 60 || analysis.suspect.length > 0 ||
    (minutes >= 2 && pts.length < 2);
  const gapText = longest >= 60 ? Math.floor(longest/60)+uiText(' 分 ')+Math.floor(longest%60)+uiText(' 秒') : Math.round(longest)+uiText(' 秒');
  const status = `<p class="gps-tip" data-walk-status="${escapeHTML(rec.localId || '')}" aria-live="polite">${trackStatus(rec)}</p>`;

  // 走够一段距离才配叫「一条路线」：太短的（在楼下转了一圈）不提供这个按钮
  const canSaveRoute = distanceM >= 300 && pts.length >= 2
    && !(typeof ROUTES !== 'undefined' && ROUTES.some(r => r.mine && r.trackId && String(r.trackId) === String(rec.id)));

  sheet.innerHTML = `
  <div class="sheet-inner">
    <div class="sheet-head">
      <button class="back" data-close aria-label="${uiText('关闭')}">${icon('back')}</button>
      <p class="sheet-title">${isFresh ? uiText('这一趟') : uiText('回顾')}</p>
      <span style="width:34px"></span>
    </div>

    <div class="detail-hero" style="padding-bottom:4px">
      <h2>${isFresh ? english() ? `${minutes} min together` : '今天，一起走了 ' + minutes + ' 分钟。' : uiText('散步日记')}</h2>
      <p>${dateLabel}</p>
      ${rec.note ? `<p class="diary-note">${escapeHTML(rec.note)}</p>` : ''}
      <div class="diary-photos"></div>
    </div>

    <div class="section">
      <div class="stats-grid" style="padding:0">
        <div class="stat"><p class="k">${uiText('距离')}</p><p class="v">${d.v}<small>${d.unit}</small></p></div>
        <div class="stat"><p class="k">${uiText('时长')}</p><p class="v">${minutes}<small>${uiText('分钟')}</small></p></div>
      </div>
    </div>

    <div class="section">
      ${stopped ? `<p class="gps-tip">${english()?`Stops · ${analysis.stops.size} · ${stopText} included in time, excluded from distance`:`停留 ${analysis.stops.size} 次，约 ${stopText} · 计入时长，不计距离`}</p>` : ''}
      ${pauses.size ? `<p class="gps-tip">${english()?`${inferred.size?'Possible pause':'Pauses · '+pauses.size}. Movement during pauses excluded.`:`${inferred.size?'推测有一次暂停':'暂停 '+pauses.size+' 次'}，暂停期间的位移未计入距离。`}</p>` : ''}
      ${incomplete ? `<div class="note-box warn" style="margin-bottom:10px">${icon('alert')}<span>${english()?'Track may be incomplete. Distance is approximate. Abnormal jumps are excluded.':`<b>轨迹可能不完整</b><br>${longest >= 60 ? '相邻定位点最长间隔 '+gapText+'。' : ''}${analysis.suspect.length ? '已跳过 '+analysis.suspect.length+' 段异常位移。' : ''}原记录距离仅供参考。`}</span></div>` : ''}
      <div class="track-map" id="track-map"></div>
      ${window.walkMap && pts.length ? `<button class="apple-route" data-apple-route>${icon('map')}${uiText('在 Apple 地图上查看')}</button>` : ''}
      ${pts.length>1 ? `${paceLegend()}
        <div class="walk-replay">
          <label for="walk-scrub">${uiText('拖动回看')}</label><output data-replay-text></output>
          <input id="walk-scrub" data-replay disabled type="range" min="0" max="${pts.length-1}" value="${pts.length-1}">
        </div>
        <p class="gps-tip">${english()?`${analysis.turns.length?'↶ Possible turn · ':''}${analysis.breaks.length?'Gaps shown as breaks. ':''}Speed is estimated between nearby points. Drag to replay overlapping sections.`:`${analysis.turns.length ? '↶ 可能的折返点 · ' : ''}${analysis.breaks.length ? '不连续的路段已断开。' : ''}速度按同一路段的相邻读数估算，重叠路段可拖动分开看。`}</p>` : ''}
    </div>

    <div class="section track-info">
      ${status}
      <p class="gps-tip">${pts.length} ${english()?'GPS points':'个定位点'}${intervals.length ? (english()?' · Longest gap ':' · 最长间隔 ')+gapText : ''}</p>
    </div>

    <div class="section">
      ${canSaveRoute ? `<button class="btn ghost full save-route-btn" data-save-route>${icon('route')}${uiText('存成一条路线')}</button>` : ''}
      <button class="btn ghost full" data-postcard>${uiText('生成散步卡片')}</button>
      <div class="postcard" hidden>
        <p class="gps-tip">${uiText('卡片不含地点、轨迹、私人照片和日记。可长按保存。')}</p>
        <img alt="${uiText('散步卡片预览')}">
        <a class="btn primary full" download="slow-walk.png">${uiText('保存图片')}</a>
      </div>
      <button class="btn ghost full" data-close>${uiText('完成')}</button>
      ${!isFresh ? `<button class="btn ghost full" data-del-track style="margin-top:10px;color:var(--danger)">${uiText('删掉这一条')}</button>` : ''}
    </div>
  </div>`;

  sheet.classList.add('open');
  document.body.style.overflow = 'hidden';
  $$('[data-close]', sheet).forEach(b => b.onclick = closeSheet);

  for (const blob of rec.photos || []) {
    const img = new Image();
    img.alt = uiText('散步照片');
    img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob);
    $('.diary-photos', sheet).appendChild(img);
  }
  const card = $('[data-postcard]', sheet);
  card.onclick = async () => {
    card.disabled = true;
    const preview = $('.postcard', sheet);
    try {
      const src = await walkPostcard(dateLabel, minutes, d.v + ' ' + d.unit);
      $('img', preview).src = $('a', preview).href = src;
      preview.hidden = false;
      card.remove();
      preview.scrollIntoView({block:'center'});
    } catch { card.textContent = uiText('重新生成卡片'); card.disabled = false; }
  };
  const saveRouteBtn = $('[data-save-route]', sheet);
  if (saveRouteBtn) {
    saveRouteBtn.onclick = async () => {
      saveRouteBtn.disabled = true;
      saveRouteBtn.textContent = uiText('保存中…');
      try {
        const res = await Routes.saveFromTrack({
          id: rec.id, localId: rec.localId, source: rec.source || (rec.id ? 'cloud' : 'local'),
          uid: rec.uid, minutes, distance_m: distanceM, distanceM, note: rec.note,
          mood: rec.mood, points: pts
        }, dateLabel + uiText(' 散步'));
        saveRouteBtn.textContent = res && res.cloud ? uiText('已存成路线 · 首页看得到') : uiText('已存成路线（本机）');
        render();
        setTimeout(() => { try { closeSheet(); } catch {} }, 800);
      } catch (e) {
        saveRouteBtn.disabled = false;
        saveRouteBtn.textContent = uiText('存成一条路线');
        alert(uiText('存失败：') + uiText(String((e && e.message) || e)));
      }
    };
  }

  const delBtn = $('[data-del-track]', sheet);
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm(uiText('删掉这条轨迹？照片和记录不会恢复。'))) return;
      delBtn.disabled = true;
      delBtn.textContent = uiText('删除中…');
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
        delBtn.textContent = uiText('删掉这一条');
        const msg = uiText(String((e && e.message) || e));
        alert(/未登录/.test(msg) ? uiText('这条在云端，先登录才能删。') : (uiText('删除失败：') + uiText(msg)));
      }
    };
  }

  // 画回顾地图
  const box = $('#track-map', sheet);
  if (!box) return;
  if (!pts.length) {
    box.innerHTML = `<div class="photo-empty">${icon('map')}<span>${uiText('这条没有轨迹点。')}</span></div>`;
    return;
  }
  await reviewTrack(box,pts,analysis);
}

// No locations, GPS geometry, user photos or notes leave the diary through this image.
async function walkPostcard(date, minutes, distance) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const art = new Image();
  art.src = 'art/welcome.webp';
  await art.decode();
  ctx.fillStyle = '#fffaf4';
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.drawImage(art, 0, -92, 1080, 1080);
  ctx.fillStyle = '#fffaf4';
  ctx.fillRect(0, 910, 1080, 440);
  ctx.fillStyle = '#175447';
  ctx.font = 'italic 52px Georgia, serif';
  ctx.fillText('Slow Walk', 64, 1010);
  ctx.font = '38px sans-serif';
  ctx.fillText(date.split(' · ')[0], 750, 1008, 275);
  ctx.font = 'bold 73px sans-serif';
  ctx.fillText(uiText('一起走了 ') + minutes + uiText(' 分钟。'), 64, 1152, 954);
  ctx.fillStyle = '#a74426';
  ctx.font = '44px sans-serif';
  ctx.fillText(distance + uiText('   ·   今天，跟着鼻子走。'), 66, 1264, 944);
  return canvas.toDataURL('image/png');
}
