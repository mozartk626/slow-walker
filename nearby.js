// Public test providers receive rounded coordinates only after a user action.
function singapore(p) {
  return !!p && p.lat>=1.15 && p.lat<=1.49 && p.lng>=103.59 && p.lng<=104.11;
}
function regionOf(p) { return [p.lat.toFixed(2),p.lng.toFixed(2)]; }
async function nearbyJSON(url, timeout=12000) {
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),timeout);
  try {
    const response=await fetch(url,{signal:ctrl.signal,referrerPolicy:'no-referrer',credentials:'omit'});
    if (!response.ok) throw Error('unavailable');
    return await response.json();
  } finally { clearTimeout(timer); }
}
function hourlyWeather(data,now=Date.now()) {
  const c=data?.current, h=data?.hourly;
  if (!Number.isFinite(c?.temperature_2m) || !Number.isFinite(c.time) ||
      Math.abs(now-c.time*1000)>3600000 || !Array.isArray(h?.time)) return null;
  const slots=[];
  for (const [i,time] of h.time.entries()) {
    const at=time*1000;
    const temp=h.temperature_2m?.[i], uv=h.uv_index?.[i], rain=h.precipitation_probability?.[i], code=h.weather_code?.[i];
    if (![at,temp,uv,rain,code].every(Number.isFinite) || at<now-3600000 || at>now+8*3600000) continue;
    slots.push({at,temp,uv,rain,code});
  }
  const upcoming=slots.filter(s=>s.at>now);
  const rainChance=upcoming.slice(0,2).reduce((v,s)=>Math.max(v,s.rain),0);
  const thunder=upcoming.slice(0,2).some(s=>s.code>=95) || c.weather_code>=95;
  const uv=slots.find(s=>s.at<=now)?.uv ?? null;
  const offset=Number(data.utc_offset_seconds)||0;
  const airC=c.temperature_2m;
  const best=upcoming.filter(s=>s.code<=3 && s.rain<=25 && s.temp>=5 && s.uv<=5 &&
    pavementC(s.temp,s.uv)<40).sort((a,b)=>(a.temp+a.uv*1.5+a.rain/10)-(b.temp+b.uv*1.5+b.rain/10))[0];
  return {source:'Open-Meteo',offset,night:c.is_day===0,airC,airAt:c.time*1000,uv,
    pavementC:uv==null?null:pavementC(airC,uv),rainMm:c.precipitation??null,
    rainRisk:thunder||c.precipitation>0 ? 1 : rainChance/100,
    forecast:thunder?'Thundery Showers':!upcoming.length?'':rainChance>=50?'Showers':upcoming[0].code===0?'Fair':upcoming[0].code<=3?'Cloudy':'Changeable',
    best,slots:upcoming};
}
async function regionalForecast(point) {
  const [lat,lon]=regionOf(point);
  const url='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+
    '&current=temperature_2m,precipitation,is_day,weather_code&hourly=temperature_2m,precipitation_probability,uv_index,weather_code&timezone=auto&timeformat=unixtime&forecast_days=2';
  try {
    const w=hourlyWeather(await nearbyJSON(url));
    if (w) w.area=point===HERE ? uiText('当前位置') : shortLabel(point.label);
    return w;
  } catch { return null; }
}
function forecastClock(w,at) {
  return new Date(at+w.offset*1000).toISOString().slice(11,16);
}
function addHourlyForecast(el,point,w) {
  const en=english(), owner=walkOwner();
  const box=document.createElement('div');
  box.className='hourly';
  el.append(box);
  function show(data) {
    const s=data?.best;
    const line=s ? forecastClock(data,s.at)+' · '+Math.round(s.temp)+'° · '+(en?'Rain ':'降水概率 ')+s.rain+'%' : '';
    box.innerHTML=`<strong>${en?'Next 8 hours · local time':'未来 8 小时 · 当地时间'}</strong>
      <p>${s?(en?'Consider going around ':'可以考虑 ')+line:
        !data?.slots.length?(en?'Hourly forecast unavailable':'暂无逐小时预报'):(en?'No clear window. Check again later.':'暂时没有合适的时段，稍后再看。')}</p>
      <div class="hour-strip">${(data?.slots||[]).map(h=>`<span>${forecastClock(data,h.at)}<b>${Math.round(h.temp)}°</b>${h.rain}%</span>`).join('')}</div>
      <small>${en?'Model forecast · % chance of precipitation':'模型预报 · 百分比为降水概率'} · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></small>`;
  }
  if (w?.source==='Open-Meteo') show(w);
  else {
    box.innerHTML=`<button>${en?'Find a walking time':'看看几点适合出门'} ›</button><small>${en?'Sends approximate area to Open-Meteo once.':'仅本次将大致区域发给 Open-Meteo。'}</small>`;
    box.querySelector('button').onclick=async()=>{
      box.textContent=en?'Loading…':'正在查询…';
      const result=await regionalForecast(point);
      if (owner===walkOwner() && box.isConnected) show(result);
    };
  }
  if (!singapore(point) && walkStorage.getItem('globalWeather')==='yes') {
    const off=document.createElement('button');
    off.textContent=en?'Turn off overseas weather':'关闭海外天气';
    off.onclick=()=>{ walkStorage.removeItem('globalWeather'); el.closest('dialog')?.close(); loadWeather(); };
    el.append(off);
  }
}

function walkPattern(rows) {
  const recent=rows.filter(r=>r.minutes>=5 && r.minutes<=180 && r.distance_m>100).slice(0,20);
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  if (recent.length<3) return {minutes:30,mpm:65,learned:false};
  return {minutes:median(recent.map(r=>r.minutes)),learned:true,
    mpm:Math.min(100,Math.max(20,median(recent.map(r=>r.distance_m/r.minutes))))};
}

// A spanning tree plus a non-tree edge yields a real cycle. Connect only shared
// OSM node IDs, never intersecting lines or arbitrary points across a street.
function nearbyLoops(elements,origin,target) {
  const graph=new Map();
  for (const way of elements) {
    const t=way.tags;
    if (!t || !['footway','pedestrian','path','living_street'].includes(t.highway) ||
        t.area==='yes' || t.indoor==='yes' || t.construction || t['oneway:foot']==='yes' ||
        ['access','foot','dog'].some(k=>t[k]&&!['yes','designated','permissive','leashed'].includes(t[k]))) continue;
    if (!way.geometry || way.geometry.length!==way.nodes?.length) continue;
    let prev;
    way.geometry.forEach((p,i)=>{
      if (!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon)) { prev=null; return; }
      const id=way.nodes[i];
      if (!graph.has(id)) graph.set(id,{lat:p.lat,lng:p.lon,edges:new Set()});
      const v=graph.get(id);
      if (prev && prev!==v) { v.edges.add(prev); prev.edges.add(v); }
      prev=v;
    });
  }
  const starts=Array.from(graph.values()).map(v=>({v,away:haversineM(origin,v)}))
    .filter(a=>a.away<400).sort((a,b)=>a.away-b.away);
  const candidates=[], roots=[];
  for (const {v:root,away} of starts) {
    if (roots.some(p=>haversineM(p,root)<65)) continue;
    roots.push(root);
    const parent=new Map([[root,null]]),queue=[root];
    const chain=v=>{const leg=[];while(v){leg.push(v);v=parent.get(v);}return leg;};
    for (const a of queue) for (const b of a.edges) {
      if (!parent.has(b)) {parent.set(b,a);queue.push(b);continue;}
      if (parent.get(a)===b || parent.get(b)===a) continue;
      const left=chain(a),right=chain(b);
      if (left.at(-2)===right.at(-2)) continue;
      const path=left.reverse().concat(right);
      const metres=path.reduce((s,p,i)=>i?s+haversineM(p,path[i-1]):0,0);
      if (metres<Math.max(200,target*.48)||metres>target*1.45) continue;
      candidates.push({path:path.map(({lat,lng})=>({lat,lng})),metres,away,score:Math.abs(metres-target)+away*1.5});
    }
    if (roots.length===10) break;
  }
  const chosen=[];
  for (const loop of candidates.sort((a,b)=>a.score-b.score)) {
    if (!chosen.some(r=>Math.abs(r.metres-loop.metres)<50 && haversineM(r.path[0],loop.path[0])<90)) chosen.push(loop);
    if (chosen.length>=3) break;
  }
  return chosen;
}
function footwayURL(origin) {
  const [lat,lng]=regionOf(origin);
  const dx=.013/Math.max(.15,Math.cos(Number(lat)*Math.PI/180));
  const bounds=[+lat-.013,+lng-dx,+lat+.013,+lng+dx].map(x=>x.toFixed(3)).join(',');
  const q=`[out:json][timeout:12];way(${bounds})["highway"~"^(footway|path|pedestrian|living_street)$"]["access"!~"^(private|no)$"]["foot"!="no"]["dog"!="no"];out geom;`;
  return 'https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q);
}
function returnsNearStart(path) {
  return path?.length>=3 && !path.some((p,i)=>i && p.segmentStart) &&
    haversineM(path[0],path.at(-1))<=60;
}
function loopPlanner() {
  const en=english(),pattern=walkPattern(trackList);
  const mins=[15,30,45,60];
  const selected=mins.reduce((a,b)=>Math.abs(a-pattern.minutes)<=Math.abs(b-pattern.minutes)?a:b);
  return `<details class="loops"><summary>${en?'Plan a nearby loop':'在附近找一条环线'}</summary>
    <p>${pattern.learned?(en?`Your usual walk is about ${pattern.minutes} min.`:`你们平常走约 ${pattern.minutes} 分钟。`):(en?'How long do you have?':'今天想走多久？')}</p>
    <div class="time-options">${mins.map(m=>`<button data-loop-min="${m}" aria-pressed="${m===selected}">${m} ${en?'min':'分钟'}</button>`).join('')}</div>
    <div data-local-loops></div>
    <p>${en?'Search shares an approximate area with Overpass. Dog access and crossings are unverified.':'查询会将大致区域发给 Overpass。能否带狗、过街条件请现场确认。'}</p>
    <button class="btn primary" data-find-loop>${en?'Find a loop':'查找环线'}</button>
    <div data-loop-result aria-live="polite"></div>
    <small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small></details>`;
}
function bindLoops(box) {
  const owner=walkOwner(),en=english(),point={...routeOrigin()};
  const find=$('[data-find-loop]',box),result=$('[data-loop-result]',box);
  let ways;
  function draw(){
    const mpm=walkPattern(trackList).mpm;
    const mins=Number($('[data-loop-min][aria-pressed=true]',box).dataset.loopMin);
    const loops=nearbyLoops(ways,point,mpm*mins);
    if (!loops.length) {
      result.textContent=en?'No matching loop within 400 m. Try another duration.':'400 米内没有找到合适的环线，试试其他时长。';
      return;
    }
    result.innerHTML=loops.map(({path,metres,away},i)=>{
      const xy=projectStops(path,320,214);
      return `<article><svg class="atlas-map" viewBox="0 0 320 214" role="img" aria-label="${en?'Walking loop, north up':'环线，北朝上'}">
        <path class="highlight" d="M${xy.map(pair=>pair.join(',')).join('L')}"/>
        <circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="6" fill="currentColor" stroke="white"/></svg>
        <b>${(metres/1000).toFixed(2)} km · ≈ ${Math.round(metres/mpm)} ${en?'min':'分钟'}</b>
        <p>${en?'Start · straight-line distance':'到起点直线距离'} ${Math.round(away)} m</p>
        <a href="https://www.openstreetmap.org/?mlat=${path[0].lat}&mlon=${path[0].lng}#map=18/${path[0].lat}/${path[0].lng}" target="_blank" rel="noopener noreferrer">${en?'View start':'查看起点'} ↗</a>
        ${window.walkMap?.atlas?`<button class="apple-route" data-preview="${i}">${uiText('在 Apple 地图上查看')}</button>`:''}</article>`;
    }).join('');
    $$('[data-preview]',box).forEach(b=>b.onclick=()=>window.walkMap.atlas([{legs:[loops[b.dataset.preview].path]}],en?'Nearby loop':'附近环线'));
  }
  const buttons=$$('[data-loop-min]',box);
  function known() {
    const mins=Number($('[data-loop-min][aria-pressed=true]',box).dataset.loopMin);
    const matches=ROUTES.filter(r=>r.mine && returnsNearStart(r.path) &&
      haversineM(point,r.path[0])<400 && Math.abs(r.walkMin-mins)<=mins*.35)
      .sort((a,b)=>Math.abs(a.walkMin-mins)-Math.abs(b.walkMin-mins)).slice(0,3);
    const local=$('[data-local-loops]',box);
    local.replaceChildren();
    for (const r of matches) {
      const button=document.createElement('button');
      button.className='atlas-row';
      button.textContent=(en?'Walked before · ':'走过的路线 · ')+r.title+' · '+r.walkMin+' min ›';
      button.onclick=()=>openRoute(r.id);
      local.append(button);
    }
  }
  known();
  buttons.forEach(b=>b.onclick=()=>{
    buttons.forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    known();
    if (ways) draw();
  });
  find.onclick=async()=>{
    find.disabled=true;
    result.textContent=en?'Looking for footpaths…':'正在查找附近步道…';
    try {
      const data=await nearbyJSON(footwayURL(point),18000);
      if (!box.isConnected||owner!==walkOwner()) return;
      if (!Array.isArray(data.elements)||data.remark) throw Error('incomplete');
      ways=data.elements;
      draw();
      find.hidden=true;
    } catch {
      ways=null;
      result.textContent=en?'Path data unavailable. Try again later.':'暂时无法获取步道数据，请稍后再试。';
    } finally { find.disabled=false; }
  };
}
