// Shared, testable rules for the discovery feed and the public preview.
const Community=(()=>{
  const t=(zh,en)=>english()?en:zh;
  const valid=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
  const safePath=path=>Array.isArray(path)&&path.length>1&&path.length<=600&&path.every(valid)?path:[];
  const point=p=>({lat:+p.lat.toFixed(5),lng:+p.lng.toFixed(5)});
  // Exclude both endpoint neighbourhoods even on loops. Never bridge a hidden stretch.
  function clip(points,start=0,end=100,radius=210){
    if(!points?.length||!points.every(valid)||end<=start)return [];
    const privatePoints=[points[0],points.at(-1)];
    if(HOME.configured)privatePoints.push(HOME);
    const legs=[];
    let run=[],len=0;
    function flush(){
      if(run.length>1&&len>60)legs.push({run,len});
      run=[];len=0;
    }
    const from=Math.ceil((points.length-1)*start/100),to=Math.floor((points.length-1)*end/100);
    for(let i=from;i<=to;i++){
      const p=points[i],prev=run.at(-1);
      const step=prev?haversineM(prev,p):0;
      if(p.segmentStart||step>50)flush();
      if(privatePoints.some(a=>haversineM(a,p)<radius)){flush();continue;}
      if(run.length)len+=step;
      run.push(p);
    }
    flush();
    const best=legs.sort((a,b)=>b.len-a.len)[0]?.run||[];
    const result=[];
    for(const p of best){
      const last=result.at(-1);
      if(!last||haversineM(last,p)>=6)result.push(point(p));
      if(result.length===600)break;
    }
    return result.length>=2?result:[];
  }
  function sketch(path){
    if(!safePath(path).length)return '';
    const xy=projectStops(path,320,180);
    return `<svg class="atlas-map" viewBox="0 0 320 180" role="img" aria-label="${t('公开路段','Public section')}"><path class="highlight" d="M${xy.map(p=>p.join(',')).join('L')}"/><circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="6" fill="currentColor"/></svg>`;
  }
  const pathOf=r=>safePath(r.details?.path);
  const pin=r=>valid(r)?r:pathOf(r)[0]||routeById(r.route_id)?.path?.[0];
  const distance=r=>routeOrigin()&&valid(pin(r))?haversineM(routeOrigin(),pin(r)):Infinity;
  const saved=()=>new Set(store.get('savedFinds',[]));
  function toggle(id){
    const ids=saved();
    if(ids.has(id))ids.delete(id);else ids.add(id);
    store.set('savedFinds',[...ids]);return ids.has(id);
  }
  function paths(r){
    return [...new Set([r.photo_path,...(Array.isArray(r.details?.images)?r.details.images:[])])]
      .filter(p=>typeof p==='string'&&p.startsWith(r.user_id+'/')&&/^[a-zA-Z0-9-]+\/[\w-]+\.jpg$/.test(p)).slice(0,9);
  }
  async function publish(item,photos,text,owner){
    const uploaded=[];
    const old=item.original;
    const rich=photos.length>1||item.path?.length||item.placeId||old?.details;
    const table=account.sb.from('spots');
    const assertOwner=()=>{if(owner!==walkOwner()||!account.user||GPS.active)throw Error('session');};
    assertOwner();
    if(rich){
      const check=await table.select('details,place_id').limit(0);
      if(check.error) throw Error('upgrade');
    }
    try{
      const images=[];
      for(const photo of photos){
        assertOwner();
        if(typeof photo==='string'){
          if(!old||!paths(old).includes(photo))throw Error('photo');
          images.push(photo);
        }else{
          const path=await uploadPhoto(photo,'spot');
          uploaded.push(path);images.push(path);
        }
      }
      assertOwner();
      const row={route_id:item.routeId||'discover-v1',user_id:owner,name:item.name,kind:item.kind,
        shared:true,note:text,photo_path:images[0]||null,lat:item.lat??null,lng:item.lng??null};
      if(rich){
        row.details={images,path:safePath(item.path).map(point)};
        if(item.placeId)row.place_id=item.placeId;
      }
      const q=account.sb.from('spots');
      const write=old?q.update(row).eq('id',old.id).eq('user_id',owner):q.insert(row);
      const {error,data}=await write.select().single();
      if(error||!data)throw Error('publish');
      if(old)for(const p of paths(old))if(!images.includes(p))await removePhoto(p);
      return data;
    }catch(e){
      await Promise.all(uploaded.map(removePhoto));throw e;
    }
  }
  async function locate(origin,select,pins=[]){
    const native=window.Capacitor?.Plugins?.WalkMap;
    if(native?.places){
      const reply=await native.places({center:valid(origin)?[origin.lat,origin.lng]:[],english:english(),
        pins:pins.map(p=>({lat:p.lat,lng:p.lng,title:p.name||''}))});
      if(Number.isInteger(reply.index))select(pins[reply.index]);
      else if(valid(reply))select(reply);
      return;
    }
    const d=document.createElement('dialog');
    d.className='finds scene-panel';
    d.innerHTML=`<header><h2>${pins.length?t('附近地图','Nearby'):t('点地图选位置','Choose a point')}</h2><button>×</button></header><div class="find-map"></div>`;
    document.body.append(d);d.onclose=()=>d.remove();d.querySelector('button').onclick=()=>d.close();d.showModal();
    const box=d.querySelector('.find-map');
    function choose(p){if(d.open){d.close();select(p);}}
    try{
      await loadGoogleMaps();
      if(!d.open)return;
      const map=new google.maps.Map(box,{center:valid(origin)?origin:pins[0]||EXAMPLE_HOME,zoom:15,disableDefaultUI:true,gestureHandling:'greedy'});
      const bounds=new google.maps.LatLngBounds();
      for(const p of pins){
        const pos={lat:p.lat,lng:p.lng};
        bounds.extend(pos);
        const mark=new google.maps.Marker({map,position:pos,title:p.name});
        mark.addListener('click',()=>choose(p));
      }
      if(pins.length>1)map.fitBounds(bounds,30);
      if(!pins.length)map.addListener('click',ev=>choose(ev.latLng.toJSON()));
    }catch{
      box.textContent=t('地图暂不可用，请用搜索或当前位置。','Map unavailable. Use search or current location.');
      if(pins.length){
        const projected=projectStops(pins,320,240),used=[];
        const numbered=projected.map(([x,y],i)=>{
          for(let j=0;j<400;j++){
            const a=x+Math.sqrt(j)*6*Math.cos(j*2.4),b=y+Math.sqrt(j)*6*Math.sin(j*2.4);
            if(a<15||b<15||a>305||b>225||used.some(([u,v])=>Math.hypot(u-a,v-b)<28))continue;
            used.push([a,b]);
            return `<g data-marker="${i}"><line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="currentColor" opacity=".35"/><circle cx="${x}" cy="${y}" r="2" fill="currentColor"/><circle cx="${a}" cy="${b}" r="12" fill="currentColor"/><text font-size="11" fill="var(--bg)" x="${a}" y="${b+4}" text-anchor="middle">${i+1}</text></g>`;
          }
          return '';
        });
        box.style.height='auto';
        box.innerHTML=`<p>${t('离线示意图 · 北朝上','Offline · north up')}</p><svg class="atlas-map" viewBox="0 0 320 240">${numbered.join('')}</svg>`;
        box.querySelectorAll('g').forEach(g=>g.onclick=()=>choose(pins[g.dataset.marker]));
        pins.forEach((p,i)=>{
          const b=document.createElement('button');b.className='atlas-row';
          b.textContent=(i+1)+' · '+p.name;b.onclick=()=>choose(p);box.append(b);
        });
      }
    }
  }
  return {valid,clip,sketch,pin,pathOf,distance,saved,toggle,paths,publish,locate};
})();
