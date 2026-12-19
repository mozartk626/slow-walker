// NEA/MSS observed precipitation. Only Singapore dates leave this device.
const Radar=(()=>{
  const api='https://api-open.data.gov.sg/v2/real-time/api/weather-radar-images/70km';
  const minute=60000, cache=new Map(), day=t=>new Date(t+28800000).toISOString().slice(0,10);
  const tr=(cn,en)=>english()?en:cn;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const fresh=(t,now=Date.now())=>t<=now && now-t<=12*minute;
  let catalog, pending, queried=0;

  async function records(date){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
    try {
      const res=await fetch(api+'?date='+date,{cache:'no-store',signal:ctrl.signal});
      if(!res.ok)throw Error('radar');
      const {data}=await res.json(),{upperLeft:a,lowerRight:b}=data.boundaryBox;
      if(!(a.longitude>103 && a.longitude<103.6 && b.longitude>104.2 && b.longitude<105 &&
        a.latitude>1.6 && a.latitude<2.2 && b.latitude<1 && b.latitude>0))throw Error('extent');
      return data.records.map(r=>({t:Date.parse(r.timestamp),url:r.image?.url,a,b}));
    } finally {clearTimeout(timer);}
  }
  async function list(force=false){
    const now=Date.now();
    if(pending)return pending;
    if(!force && catalog && now-queried<240000 && fresh(catalog.at(-1)?.t))return catalog;
    pending=(async()=>{
      let rows=await records(day(now));
      if(day(now)!==day(now-65*minute))rows=rows.concat(await records(day(now-86400000)).catch(()=>[]));
      const unique=new Map(rows.filter(r=>r.t<=now && now-r.t<=75*minute && /^https:\/\//.test(r.url)).map(r=>[r.t,r]));
      const ordered=[...unique.values()].sort((a,b)=>a.t-b.t);
      if(!ordered.length)throw Error('no frames');
      queried=now;
      catalog=ordered.filter(r=>ordered.at(-1).t-r.t<=60*minute).slice(-13);
      for(const key of cache.keys())if(!unique.has(key))cache.delete(key);
      return catalog;
    })().finally(()=>pending=null);
    return pending;
  }

  function frame(r){
    if(cache.has(r.t))return cache.get(r.t);
    const task=new Promise((resolve,reject)=>{
      const img=new Image(),timer=setTimeout(()=>{img.src='';reject(Error('timeout'));},9000);
      img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
      img.onerror=()=>{clearTimeout(timer);reject(Error('image'));};
      img.onload=()=>{
        clearTimeout(timer);
        try {
          const n=img.naturalWidth;
          if(n<100||n>1600||n!==img.naturalHeight)throw Error('size');
          const c=document.createElement('canvas');c.width=c.height=n;
          const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
          const pix=ctx.getImageData(0,0,n,n).data, mask=new Uint8Array(n*n);
          for(let i=0;i<mask.length;i++)mask[i]=+(pix[4*i+3]>128 && Math.min(pix[4*i],pix[4*i+1],pix[4*i+2])<200);
          resolve({...r,img,n,mask});
        }catch(err){reject(err);}
      };
      img.src=r.url;
    }).catch(()=>{cache.delete(r.t);return null;});
    cache.set(r.t,task);
    return task;
  }

  // Local tangent approximation within the 70 km product. Ignore isolated pixels.
  function echo(f,p,max=24){
    const {a,b,mask,n}=f, km=(b.longitude-a.longitude)*111/n;
    const x=Math.round((p.lng-a.longitude)*n/(b.longitude-a.longitude));
    const y=Math.round((a.latitude-p.lat)*n/(a.latitude-b.latitude));
    let best=null;
    const r=Math.ceil(max/km);
    for(let j=Math.max(1,y-r);j<=Math.min(n-2,y+r);j++){
      for(let i=Math.max(1,x-r);i<=Math.min(n-2,x+r);i++){
        const k=j*n+i;
        if(!mask[k]||mask[k-1]+mask[k+1]+mask[k-n]+mask[k+n]<3)continue;
        const dx=(i-x)*km,dy=(j-y)*km,d=Math.hypot(dx,dy);
        if(d<=max&&(!best||best.d>d))best={dx,dy,d};
      }
    }
    return best;
  }
  function trend(frames,p,now=Date.now()){
    const last=frames.at(-1);
    if(!last||!fresh(last.t,now))return '';
    const c=echo(last,p);
    if(c?.d<=2)return 'near';
    if(!c||c.d>18||frames.length<3)return '';
    const [first,mid]=frames.slice(-3);
    if(!first||!mid||[mid.t-first.t,last.t-mid.t].some(dt=>dt<4*minute||dt>6*minute))return '';
    const a=echo(first,p),b=echo(mid,p);
    if(!a||!b)return '';
    // Require coherent movement of the nearest rain edge, never infer an ETA.
    const step=(u,v)=>Math.hypot(u.dx-v.dx,u.dy-v.dy);
    if(step(a,b)>7||step(b,c)>7||step(a,c)<2)return '';
    if(a.d-b.d>.75&&b.d-c.d>.75)return 'in';
    if(b.d-a.d>.75&&c.d-b.d>.75)return 'out';
    return '';
  }
  function description(key){
    return ({near:tr('附近有降雨回波','Rain detected nearby'),in:tr('雨区似在靠近','Rain appears to be approaching'),
      out:tr('雨区似在远离','Rain appears to be moving away')})[key]||'';
  }
  async function home(el,p){
    if(!el||!singapore(p))return;
    try {
      const rows=await list();
      if(!fresh(rows.at(-1).t))return;
      const frames=await Promise.all(rows.slice(-3).map(frame));
      if(!el.isConnected)return;
      const key=trend(frames,p);
      if(key&&!(key==='out' && (state.weather?.rainMm>0||state.weather?.rainRisk>.5))){
        el.textContent=description(key)+' ›';
        setTimeout(()=>{if(el.isConnected)el.textContent=tr('雨图 ›','Radar ›');},Math.max(1,rows.at(-1).t+12*minute-Date.now()));
      }
    }catch{} // The regular forecast stays available independently.
  }
  function mount(root,p){
    const panel=root.closest('dialog'), owner=walkOwner(), here=p===HERE;
    const lng=p.lng,lat=p.lat,origin={lng,lat};
    const routes=ROUTES.map(r=>({r,points:r.path?.length?r.path:(r.waypoints||[]).map(w=>PLACES[w]).filter(Boolean)}))
      .filter(item=>item.points.length&&item.points.every(singapore));
    root.innerHTML=`<div class="rain-head"><strong>${tr('降雨雷达','Rain radar')}</strong><span></span></div>
      <div class="rain-view">
        <canvas width="1050" height="696" role="img" aria-label="${tr('新加坡降雨实测地图','Singapore observed rainfall')}"></canvas>
        <div class="rain-zoom"><button aria-label="${tr('放大','Zoom in')}">+</button><button aria-label="${tr('缩小','Zoom out')}">−</button></div>
        <button class="rain-center">${here?tr('我的位置','My location'):tr('家附近','Home')}</button>
        <div class="rain-key">${tr('弱','Light')} <i></i> ${tr('强','Heavy')}</div>
      </div>
      <div class="rain-bar"><button data-play disabled></button><input type="range" min="0" max="0" value="0" disabled aria-label="${tr('实测时间','Observation time')}"><button data-latest>${tr('最新','Latest')}</button></div>
      <div class="rain-route"><select aria-label="${tr('叠加路线','Show a route')}"><option value="">${tr('叠加散步路线','Show a walking route')}</option></select><small></small></div>
      <div class="rain-note" role="status"></div>
      <small class="rain-credit">NEA / MSS · data.gov.sg · Natural Earth · ${tr('实测回放，非预报','Observed, not forecast')}</small>`;
    const q=s=>root.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d');
    const play=q('[data-play]'),slider=q('input'),stamp=q('.rain-head span'),note=q('.rain-note'),select=q('select');
    for(const [i,{r}] of routes.entries())select.add(new Option(r.mine?r.title:uiText(r.title),i));
    const picked=routes.findIndex(({r})=>r.id===state.picked);
    if(picked>=0)select.value=String(picked);
    q('.rain-route').hidden=!routes.length;
    let frames=[],index=0,center=[103.83,1.34],width=69,timer,loading=false,dead=false,interacted=false;
    const current=()=>!dead&&root.isConnected&&owner===walkOwner();
    const selected=()=>routes[select.value];
    const labels=[[103.74,1.334,'Jurong'],[103.82,1.43,'Woodlands'],[103.95,1.35,'Tampines'],
      [103.85,1.29,'City'],[103.9,1.4,'Punggol'],[103.7,1.41,'Lim Chu Kang'],[103.99,1.375,'Changi'],
      [103.82,1.31,'Tanglin'],[103.78,1.31,'Clementi'],[103.85,1.35,'Bishan'],[103.91,1.32,'Bedok']];
    function draw(){
      const f=frames[index],s=350*111/width;
      const xy=(x,y)=>[175+(x-center[0])*s,116+(center[1]-y)*s];
      ctx.setTransform(3,0,0,3,0,0);ctx.fillStyle='#c9e3e6';ctx.fillRect(0,0,350,232);
      ctx.strokeStyle='#95b9ae';ctx.lineWidth=.7;ctx.fillStyle='#f5f2df';
      for(const ring of SG_COAST){
        ctx.beginPath();for(const pair of ring)ctx.lineTo(...xy(...pair));ctx.closePath();ctx.fill();ctx.stroke();
      }
      if(f){
        const {a,b,img}=f,[x,y]=xy(a.longitude,a.latitude),[r,d]=xy(b.longitude,b.latitude);
        ctx.globalAlpha=.8;ctx.drawImage(img,x,y,r-x,d-y);ctx.globalAlpha=1;
      }
      ctx.font='600 10px system-ui';ctx.textAlign='center';ctx.lineWidth=2.5;
      for(const [x,y,label] of labels.slice(0,width>43?5:11)){
        const v=xy(x,y);ctx.strokeStyle='#ffffffdc';ctx.strokeText(label,...v);ctx.fillStyle='#40565a';ctx.fillText(label,...v);
      }
      const item=selected();
      if(item){
        ctx.beginPath();ctx.lineJoin='round';
        for(const pt of item.points){
          const v=xy(pt.lng,pt.lat);
          if(!item.r.path?.length||pt.breakBefore)ctx.moveTo(...v);else ctx.lineTo(...v);
        }
        if(!item.r.path?.length||item.points.length===1){
          for(const pt of item.points){const [x,y]=xy(pt.lng,pt.lat);ctx.moveTo(x+2,y);ctx.arc(x,y,2,0,7);}
        }
        ctx.strokeStyle='white';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#7935a3';ctx.lineWidth=3;ctx.stroke();
      }
      const [x,y]=xy(lng,lat);
      ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fillStyle='#116cf4';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
      if(f){
        stamp.textContent=(index===frames.length-1?tr('实测 ','Observed '):tr('回放 ','Replay '))+(day(f.t)!==day(Date.now())?tr('昨天 ','Yesterday '):'')+sgTime(f.t)+' SGT';
        slider.value=index;slider.setAttribute('aria-valuetext',stamp.textContent);
      }
    }
    function describe(){
      const latest=frames.at(-1);
      if(!latest)return;
      const gap=frames.some((f,i)=>i&&f.t-frames[i-1].t>6*minute);
      const partial=latest.t!==catalog?.at(-1)?.t||gap||latest.t-frames[0].t<59*minute;
      const item=selected(),key=trend(frames,origin);
      const rain=item&&fresh(latest.t)&&item.points.filter((_,i)=>i%Math.ceil(item.points.length/80)===0)
        .some(pt=>echo(latest,pt,1.2));
      panel.refreshAdvice=()=>{
        const el=panel.querySelector('[data-walk-advice]');
        if(!el||!state.weather)return;
        if(!el.dataset.base)el.dataset.base=el.textContent;
        const warn=fresh(latest.t)&&(rain||key==='near'||key==='in');
        el.textContent=warn&&!pawRisk(state.weather)&&!(state.weather.rainRisk>.5)?
          tr('留意雨区移动，出发前再确认雨势。','Check the rain movement before setting out.'):el.dataset.base;
      };
      panel.refreshAdvice();
      const msg=rain?tr('路线附近有降雨回波','Rain near route'):description(key);
      note.textContent=!fresh(latest.t)?tr('资料延迟，仅供回看','Delayed observations only'):
        tr('最新 ','Latest ')+sgTime(latest.t)+(msg?' · '+msg:'')+(partial?tr(' · 回放不完整',' · Partial history'):'');
      q('.rain-route small').textContent=item?(item.r.path?.length?tr('紫色轨迹','Purple track'):tr('仅途经点','Stops only')):'';
    }
    function pause(){
      clearTimeout(timer);timer=null;
      play.textContent='▶';play.setAttribute('aria-label',tr('播放','Play'));
    }
    function start(){
      if(frames.length<2)return;
      play.textContent='Ⅱ';play.setAttribute('aria-label',tr('暂停','Pause'));
      const next=()=>{
        if(!current()||document.hidden)return pause();
        index=(index+1)%frames.length;draw();
        timer=setTimeout(next,index===frames.length-1?1900:600);
      };
      next();
    }
    async function refresh(force=false){
      if(!current()||loading||document.hidden)return;
      loading=true;
      if(!frames.length)note.textContent=tr('正在获取降雨实测…','Loading observations…');
      try {
        const rows=await list(force);
        if(!current())return;
        const last=await frame(rows.at(-1));
        if(!current())return;
        if(last&&!frames.length){frames=[last];draw();describe();}
        const valid=(await Promise.all(rows.map(frame))).filter(Boolean);
        if(!current())return;
        if(!valid.length)throw Error('no images');
        const before=index===frames.length-1?null:frames[index]?.t,resume=!!timer;
        pause();frames=valid;
        index=interacted?frames.findIndex(f=>f.t===before):-1;
        if(index<0)index=frames.length-1;
        slider.max=frames.length-1;play.disabled=slider.disabled=frames.length<2;
        draw();describe();
        if(resume||(!interacted&&!matchMedia('(prefers-reduced-motion: reduce)').matches))start();
      }catch{
        if(!current())return;
        if(frames.length)describe();
        else {
          note.textContent=tr('雷达暂不可用，点「最新」重试','Radar unavailable. Tap Latest to retry.');
          stamp.textContent=tr('暂无实测','No data');
        }
      }finally{loading=false;}
    }
    function focus(){
      const pts=selected()?.points;
      if(!pts){center=[lng,lat];width=18;draw();return;}
      const x=pts.map(p=>p.lng),y=pts.map(p=>p.lat);
      const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y);
      center=[(l+r)/2,(b+t)/2];width=clamp(Math.max((r-l)*150,(t-b)*230),9,85);draw();
    }
    select.onchange=()=>{focus();describe();};
    q('.rain-center').onclick=()=>{center=[lng,lat];width=18;draw();};
    const zoom=k=>{width=clamp(width*k,7,85);draw();};
    q('.rain-zoom button').onclick=()=>zoom(.6);
    q('.rain-zoom button:last-child').onclick=()=>zoom(1.65);
    const touches=new Map();
    const distance=()=>{
      const [a,b]=touches.values();
      return b?Math.hypot(a[0]-b[0],a[1]-b[1]):0;
    };
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);};
    canvas.onpointermove=e=>{
      const old=touches.get(e.pointerId);if(!old)return;
      const d=distance();
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(d&&distance())return zoom(d/distance());
      const scale=width/(111*canvas.clientWidth);
      center=[clamp(center[0]-(e.clientX-old[0])*scale,103.59,104.11),
        clamp(center[1]+(e.clientY-old[1])*scale,1.15,1.49)];
      draw();
    };
    canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>touches.delete(e.pointerId);
    play.onclick=()=>{interacted=true;timer?pause():start();};
    slider.oninput=()=>{interacted=true;pause();index=Number(slider.value);draw();};
    q('[data-latest]').onclick=()=>{
      interacted=true;pause();index=Math.max(0,frames.length-1);draw();
      if(!frames.length||!fresh(frames[index].t)||Date.now()-queried>240000)refresh(true);
    };
    pause();draw();refresh();
    const visibility=()=>{if(document.hidden)pause();else refresh();};
    document.addEventListener('visibilitychange',visibility);
    const poll=setInterval(()=>refresh(),5*minute),age=setInterval(describe,30000);
    return ()=>{delete panel.refreshAdvice;dead=true;pause();clearInterval(poll);clearInterval(age);document.removeEventListener('visibilitychange',visibility);};
  }
  function sync(panel){
    const root=panel.querySelector('.rain'),p=weatherOrigin();
    const id=singapore(p)?[walkOwner(),p===HERE,p.lat.toFixed(3),p.lng.toFixed(3),english()].join('/'):'';
    if(panel.radarId===id)return;
    panel.stopRadar?.();panel.radarId=id;root.hidden=!id;root.replaceChildren();
    if(id)panel.stopRadar=mount(root,p);
  }
  return {sync,home,trend,echo,day};
})();
