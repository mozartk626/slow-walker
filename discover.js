// Private drafts, including photos, never enter the walk sync queue.
const Discover = (() => {
  const pick=(zh,en)=>english()?en:zh;
  const kinds={spot:['好去处','Spot'],cafe:['咖啡店','Café'],route:['路线','Route']};
  const tags=[
    ['室内可带狗','Indoors'],['仅限户外','Outdoor only'],['有水碗','Water bowls'],
    ['大型犬友好','Large dogs welcome'],['有遮雨','Sheltered'],['有树荫','Shady'],['有草地','Grass'],['宠物菜单','Dog menu'],['少台阶','Few stairs'],['环线','Loop'],['饮水点','Water stop'],['适合看日落','Sunset']
  ];
  const label=k=>pick(...(Object.hasOwn(kinds,k)?kinds[k]:kinds.spot));
  const coords=p=>Number.isFinite(p?.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
  const mapLink=p=>'https://maps.apple.com/?ll='+p.lat+','+p.lng+'&q='+encodeURIComponent(p.name||label(p.kind));
  const pending=new Set();
  async function local(owner,op,value) {
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('slow-walk-finds',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('drafts',{keyPath:['owner','key']}).createIndex('owner','owner');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('drafts',op==='list'?'readonly':'readwrite');
        const drafts=tx.objectStore('drafts');
        const req=op==='list'?drafts.index('owner').getAll(owner):op==='put'?drafts.put({...value,owner}):drafts.delete([owner,value]);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
      });
    } finally {db.close();}
  }
  function panel(title) {
    const d=document.createElement('dialog');
    d.className='scene-panel finds';
    d.setAttribute('aria-label',title);
    d.innerHTML=`<header><h2>${title}</h2><button aria-label="${uiText('关闭')}">×</button></header><section></section>`;
    document.body.append(d);
    d.querySelector('header button').onclick=()=>d.close();
    d.addEventListener('close',()=>{d.remove();window.walkMap?.update();});
    d.showModal();
    window.walkMap?.hide();
    return d;
  }
  function pointText(p){
    return [p.lat,p.lng].map(x=>x.toFixed(4)).join(', ');
  }
  function noteText(item){
    return [item.summary,item.tags?.map(i=>pick(...tags[i])).join(' · '),item.note].filter(Boolean).join('\n');
  }
  function editor({draft,kind='spot',route,rec,refresh,photo,point,place,original,track,along}={}) {
    const owner=walkOwner();
    const d=panel(pick('分享发现','Share a find'));
    const box=d.querySelector('section');
    const item=draft?{...draft,tags:[...draft.tags]}:{
      key:crypto.randomUUID(),kind,name:route?(route.mine?route.title:uiText(route.title)):'',
      tags:[],note:'',routeId:route&&!route.mine?route.id:null,
      summary:rec?((rec.distance_m||0)/1000).toFixed(2)+' km · '+rec.minutes+' min':''
    };
    if(original){
      Object.assign(item,{original,name:original.name||'',note:original.note||'',kind:Object.hasOwn(kinds,original.kind)?original.kind:'spot',
        routeId:original.route_id,lat:original.lat,lng:original.lng,path:Community.pathOf(original),placeId:original.place_id});
    }
    if(place)Object.assign(item,{name:place.name||'',kind:place.kind==='cafe'?'cafe':'spot',placeId:place.place_id,lat:place.lat,lng:place.lng});
    if(along&&!along.mine)item.routeId=along.id;
    const fixed=!!(original||place||item.placeId||item.summary||route);
    const allowed={cafe:[0,1,2,3,4,7],spot:[2,4,5,6,10,11],route:[4,5,6,8,9,10,11]};
    const pictures=original?Community.paths(original):[...(item.photos||(item.blob?[item.blob]:photo?[photo]:[]))];
    delete item.blob;
    const baseTrack=track||item.path||[];

    const src=f=>typeof f==='string'?photoURL(f):URL.createObjectURL(f);
    const mediaURL=new Map();
    function url(f){if(!mediaURL.has(f))mediaURL.set(f,src(f));return mediaURL.get(f);}
    d.addEventListener('close',()=>mediaURL.forEach(v=>URL.revokeObjectURL(v)));
    const valid=()=>owner===walkOwner()&&d.open;
    const photos=rec?.photos||(GPS.active?GPS.photos:[]);
    let processing=false,working=false;
    box.innerHTML=`
      <div class="find-filters">${Object.keys(kinds).filter(k=>fixed?k===item.kind:!along||k!=='route').map(k=>`<button data-kind="${k}">${label(k)}</button>`).join('')}</div>
      <button class="spot-photo" data-image>${pick('＋ 拍照或从相册选一张','＋ Take or choose a photo')}</button>
      <input type="file" accept="image/*" multiple hidden>
      <div class="find-gallery" data-selected></div><div class="find-tools">${photos.length?`<button data-reuse>${pick('用这趟散步的照片','Choose a walk photo')}</button>`:''}</div>
      <div class="find-gallery" data-existing hidden></div>
      <label class="field"><span>${pick('名称','Name')}</span><input type="text" maxlength="80" data-name></label>
      <div data-suggest></div>
      <div class="find-filters" data-tags>${tags.map((t,i)=>`<button data-tag="${i}">${pick(...t)}</button>`).join('')}</div>
      <label class="field"><span>${pick('推荐理由','Your tip')}</span><textarea maxlength="500" rows="3" placeholder="${pick('哪一侧有树荫？狗狗能坐在哪里？','Where is the shade? Where can dogs sit?')}"></textarea></label>
      <div data-pin></div>
      <div data-locate><div class="find-tools"><button data-choose>${pick('地图选点','Pick on map')}</button><button data-address>${pick('查找地点','Find place')}</button></div>
        <div data-matches></div></div>
      <div data-crop hidden><label><input type="checkbox" data-share-path> ${pick('附上裁剪后的路线','Include a cropped route')}</label>
        <div data-range-box hidden>
        <small>${pick('自动排除起点、终点和家周围约 200 米，只保留最长连续路段。请核对地图。','Hides about 200 m around both ends and home. Only the longest continuous section remains. Check before sharing.')}</small>
        <input aria-label="${pick('从这里开始','From')}" type="range" min="0" max="99" value="0">
        <input aria-label="${pick('到这里结束','To')}" type="range" min="1" max="100" value="100">
        <div data-outline></div></div></div>
      <small data-privacy></small>
      <p role="status"></p>
      <button class="btn primary full" data-local>${pick('存到我的发现 · 仅本机','Save privately on this device')}</button>
      <button class="btn ghost full" data-public>${pick('预览公开推荐','Preview public post')}</button>
      <small data-mode></small>`;
    const q=s=>box.querySelector(s);
    const name=q('[data-name]'),note=q('textarea'),pin=q('[data-pin]'),status=q('[role=status]');
    name.value=item.name||'';note.value=item.note||'';
    if(place||item.placeId&&!original)name.readOnly=true;
    const image=q('[data-image]'),file=q('[type=file]');
    function display(){
      item.photos=pictures;
      image.textContent=pick('＋ 拍照或选图 · 最多 9 张','＋ Add up to 9 photos');
      image.disabled=pictures.length>=9;
      if(pictures.length){
        const img=new Image();img.src=url(pictures[0]);img.alt=uiText('预览');image.replaceChildren(img);
      }
      const strip=q('[data-selected]');strip.replaceChildren();
      pictures.forEach((f,i)=>{
        const b=document.createElement('button'),img=new Image();
        img.src=url(f);img.alt=pick('移除照片','Remove photo')+' '+(i+1);
        b.append(img,'×');b.onclick=()=>{pictures.splice(i,1);display();};strip.append(b);
      });
      strip.hidden=!pictures.length;
    }
    display();
    image.onclick=()=>file.click();
    file.onchange=async()=>{
      const files=[...file.files].slice(0,9-pictures.length);
      if(!files.length||processing)return;
      processing=true;file.value='';status.textContent=pick('正在处理照片…','Preparing photos…');
      try{
        for(const f of files){
          const blob=await compressImage(f);
          if(!blob)throw Error();
          if(!valid())return;
          if(pictures.length<9)pictures.push(blob);
        }
        status.textContent='';
      }catch{status.textContent=pick('照片读取失败，请重新选择。','Could not read photo. Try again.');}
      finally{processing=false;if(valid())display();}
    };
    if(photos.length) q('[data-reuse]').onclick=()=>{
      const gallery=q('[data-existing]');
      gallery.hidden=!gallery.hidden;
      if(gallery.childElementCount) return;
      photos.forEach((blob,i)=>{
        const b=document.createElement('button'),img=new Image();
        img.alt=uiText('散步照片')+' '+(i+1);
        img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
        img.src=URL.createObjectURL(blob);
        b.onclick=()=>{if(pictures.length<9&&!pictures.includes(blob))pictures.push(blob);display();gallery.hidden=true;};
        b.append(img);gallery.append(b);
      });
    };
    let lookupToken=0;
    name.oninput=()=>{
      const token=++lookupToken,term=name.value.trim(),out=q('[data-suggest]');
      out.replaceChildren();
      if(term.length<2||item.kind==='route'||original||!account.sb)return;
      setTimeout(async()=>{
        if(token!==lookupToken||!valid())return;
        try{
          const {data}=await account.sb.from('spots').select('*').eq('shared',true).eq('kind',item.kind)
            .ilike('name','%'+term+'%').order('id',{ascending:false}).limit(8);
          if(!data?.length||token!==lookupToken||!valid())return;
          const seen=new Set();
          out.textContent=pick('是这里吗？选择已有地点','Add to an existing place');
          for(const r of data){
            if(!r.place_id||seen.has(r.place_id))continue;
            seen.add(r.place_id);
            const b=document.createElement('button');b.className='atlas-row';
            b.textContent=r.name+(coords(r)?' · '+pointText(r):'');
            b.onclick=()=>{item.placeId=r.place_id;name.value=r.name;name.readOnly=true;out.replaceChildren();setPoint(r);
              box.querySelectorAll('[data-kind]').forEach(el=>el.disabled=true);};
            out.append(b);
          }
          if(!seen.size)out.replaceChildren();
        }catch{}
      },350);
    };
    function setPoint(p){
      item.lat=coords(p)?Number(p.lat.toFixed(4)):null;
      item.lng=coords(p)?Number(p.lng.toFixed(4)):null;
      update();
    }
    function update(){
      const routeMode=item.kind==='route';
      if(!allowed[item.kind])return;
      for(const b of box.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===item.kind);
      for(const b of box.querySelectorAll('[data-tag]'))b.setAttribute('aria-pressed',item.tags.includes(+b.dataset.tag));
      name.placeholder=routeMode?pick('例如 河畔晚风环线','Riverside loop'):item.kind==='cafe'?pick('店名和街区','Café and area'):pick('地点或路口','Place or street');
      for(const b of box.querySelectorAll('[data-tag]'))b.hidden=!allowed[item.kind].includes(+b.dataset.tag);
      note.placeholder=routeMode?pick('从哪里出发？哪段最值得走？','Where to start? What stands out?'):item.kind==='cafe'?pick('狗狗可以坐哪里？','Where can dogs sit?'):pick('什么时候来最舒服？','When is a good time to visit?');
      pin.hidden=routeMode||!!place||!!item.placeId;
      q('[data-locate]').hidden=routeMode||!!place||!!item.placeId;
      q('[data-local]').hidden=!!original;
      pin.innerHTML=coords(item)?`<a target="_blank" rel="noreferrer" href="${mapLink(item)}">${pointText(item)} ↗</a> <button>${pick('移除位置','Remove pin')}</button>`:`<button>◎ ${pick('标记我现在的位置','Pin my current location')}</button>`;
      pin.querySelector('button').onclick=async e=>{
        if(coords(item))return setPoint(null);
        e.currentTarget.disabled=true;
        status.textContent=pick('正在定位…','Locating…');
        const p=usableFix(await positionOnce(true).catch(()=>({state:'unavailable'})));
        if(!valid()||item.kind==='route'){status.textContent='';return;}
        if(!coords(p)||p.accuracy>80){status.textContent=pick('定位不够准确，可以先写街区。','No precise fix. Add the area in the name.');update();return;}
        status.textContent='';setPoint(p);
      };
      q('[data-privacy]').textContent=routeMode?[item.summary,pick('默认不附轨迹。开启后只公开预览中的路段，日记仍然私密。','Tracks are optional. Only the previewed section is shared. Your diary stays private.')].filter(Boolean).join(' · '):
        pick('位置可选。公开前请核对地图，避免标记住址。','Location is optional. Check the map and avoid marking your home.');
      const canPost=!!account.user && !GPS.active;
      q('[data-public]').hidden=!canPost;
      q('[data-mode]').textContent=canPost?'':GPS.active?pick('散步继续记录。结束后到「我的发现」发布。','Recording continues. Publish from My finds after the walk.'):pick('访客草稿只在本机访客模式可见，登录后可新建公开推荐。','Guest drafts stay in guest mode. Sign in to create public posts.');
    }
    for(const b of box.querySelectorAll('[data-kind]'))b.onclick=()=>{
      lookupToken++;q('[data-suggest]').replaceChildren();item.kind=b.dataset.kind;item.tags=item.tags.filter(i=>allowed[item.kind].includes(i));
      if(item.kind==='route')setPoint(null);
      update();
    };
    for(const b of box.querySelectorAll('[data-tag]'))b.onclick=()=>{
      const i=+b.dataset.tag;
      if(item.tags.includes(i))item.tags=item.tags.filter(n=>n!==i);
      else {if(i<2)item.tags=item.tags.filter(n=>n>1);item.tags.push(i);}
      update();
    };
    update();
    q('[data-choose]').onclick=()=>Community.locate(coords(item)?item:routeOrigin(),p=>{if(valid()&&item.kind!=='route')setPoint(p);}).catch(()=>status.textContent=pick('地图暂不可用','Map unavailable'));
    q('[data-address]').onclick=async()=>{
      const query=prompt(pick('搜索店名、街区或地址 · 将发送给 OpenStreetMap','Search via OpenStreetMap'),name.value);
      if(!query?.trim())return;
      const matches=q('[data-matches]');
      matches.textContent=pick('正在查找…','Searching…');
      try{
        const rows=await nearbyJSON('https://nominatim.openstreetmap.org/search?format=json&limit=5&q='+encodeURIComponent(query));
        matches.textContent=rows.length?'':pick('未找到匹配地点','No matches');
        for(const row of rows){
          const b=document.createElement('button');b.className='atlas-row';b.textContent=row.display_name;
          b.onclick=()=>{setPoint({lat:+row.lat,lng:+row.lon});if(!name.value)name.value=row.display_name.split(',')[0];matches.replaceChildren();};
          matches.append(b);
        }
      }catch{matches.textContent=pick('搜索暂不可用','Search unavailable');}
    };
    if(baseTrack.length){
      const toggle=q('[data-share-path]'),ranges=box.querySelectorAll('[type=range]');
      q('[data-crop]').hidden=false;
      toggle.checked=!!item.path?.length;
      const redraw=()=>{
        q('[data-range-box]').hidden=!toggle.checked;
        item.path=toggle.checked?(track?Community.clip(baseTrack,+ranges[0].value,+ranges[1].value):
          baseTrack.slice(Math.floor(baseTrack.length*ranges[0].value/100),Math.ceil(baseTrack.length*ranges[1].value/100))):[];
        q('[data-outline]').innerHTML=Community.sketch(item.path)||pick('路段过短，请调整范围或不附轨迹。','Too short. Adjust range or omit the path.');
      };
      toggle.onchange=redraw;ranges.forEach(r=>r.oninput=redraw);redraw();
    }
    if(coords(point))setPoint(point);
    else if(!photo&&!draft&&!place&&!original&&GPS.active&&kind!=='route'&&!GPS.paused){
      const p=GPS.points.at(-1);
      if(coords(p)&&Date.now()-Date.parse(p.at)<15000&&p.accuracy<=35)setPoint(p);
    }
    function read(){
      if(processing||working||!valid())return false;
      item.name=name.value.trim();item.note=note.value.trim();
      if(q('[data-share-path]').checked&&!Community.sketch(item.path))return false;
      if(!original&&item.kind==='route'&&!item.routeId&&!item.summary&&!item.note&&!item.path?.length){
        status.textContent=pick('请写下路线经过的地点。','Describe where the walk goes.');note.focus();return false;
      }
      if(!item.name){name.focus();status.textContent=pick('先写一个名称。','Add a name first.');return false;}
      return true;
    }
    d.oncancel=e=>{if(working)e.preventDefault();};
    async function save(publish){
      if(!read()||pending.has(item.key))return;
      if(publish && (!account.user||GPS.active))return;
      pending.add(item.key);working=true;box.inert=true;d.querySelector('header button').disabled=true;
      status.textContent=pick('正在保存…','Saving…');
      try{
        if(publish){
          await Community.publish(item,pictures,noteText(item),owner);
          if(draft)await local(owner,'delete',item.key).catch(()=>{});
        } else await local(owner,'put',{...item,updated:Date.now()});
        d.close();
        if(owner!==walkOwner())return;
        if(refresh)refresh();
        if(publish && item.routeId && state.route?.id===item.routeId)openRoute(item.routeId);
        toast(publish?pick('已公开推荐','Published'):pick('已保存到「我的发现」','Saved to My finds'));
      }catch(e){
        status.textContent=e.message==='upgrade'?pick('云端尚未升级，多图或轨迹请先存本机。','Cloud upgrade needed. Save privately for now.'):publish?pick('发布失败，请检查网络或先存到本机。','Could not publish. Check your connection or save privately.'):pick('无法保存，请检查本机空间。','Check available device storage.');
      }finally{pending.delete(item.key);working=false;box.inert=false;d.querySelector('header button').disabled=false;}
    }
    q('[data-local]').onclick=()=>save(false);
    q('[data-public]').onclick=()=>{
      if(!read())return;
      const confirmPanel=panel(pick('公开预览','Public preview'));
      const body=confirmPanel.querySelector('section');
      body.innerHTML=`<h3>${escapeHTML(item.name)}</h3><p class="find-note">${escapeHTML(noteText(item))}</p>
        <small>${item.path?.length?pick('包含上图所示路段','Includes the section above'):coords(item)?pick('公开坐标','Public coordinates')+' · '+pointText(item):pick('不含坐标','No coordinates')}
        · ${pick('所有人可见，照片会上传至公开相册。请检查人脸、门牌及地址。','Anyone can see this. Photos go to public storage. Check faces and addresses.')}</small>
        <button class="btn primary full">${pick('确认公开发布','Publish publicly')}</button>`;
      for(const f of [...pictures].reverse()){const img=new Image();img.src=url(f);img.className='find-cover';body.prepend(img);}
      if(item.path?.length)body.insertAdjacentHTML('afterbegin',Community.sketch(item.path));
      body.querySelector('button').onclick=()=>{confirmPanel.close();save(true);};
    };
  }
  function toast(text){
    const el=document.createElement('div');el.className='find-toast';el.setAttribute('role','status');
    el.textContent=text;document.body.append(el);setTimeout(()=>el.remove(),2400);
  }
  function browse(mine=false,inline=null,initial='all'){
    const owner=walkOwner(), d=inline?null:panel(mine?pick('我的发现','My finds'):pick('大家的发现','Discoveries'));
    const box=inline||d.querySelector('section');
    const filters=inline?['all','route','cafe','spot','saved']:['mine','saved'];
    const titles={all:pick('附近','Nearby'),saved:pick('收藏','Saved'),mine:pick('我的发现','My finds')};
    box.innerHTML=`
      <div class="search-line"><input type="search" placeholder="${pick('搜索路线、地点或咖啡店','Search walks, spots or cafés')}">
      <button data-pins>${icon('map')}${pick('地图','Map')}</button></div>
      <div class="find-filters">${filters.map(k=>`<button data-filter-find="${k}">${titles[k]||label(k)}</button>`).join('')}</div>
      ${!inline?`<button class="btn primary full" data-create>＋ ${pick('添加发现','Add a find')}</button><button class="btn ghost full" data-import hidden>${pick('导入此设备的访客草稿','Import guest drafts')}</button>`:''}
      <p role="status"></p><div class="find-grid"></div>
      <button class="atlas-row" data-more hidden>${pick('查看更多','Load more')}</button>`;
    let tab=initial,rows=[],serial=0,offset=0,visible=[],timer;
    const search=box.querySelector('input'),grid=box.querySelector('.find-grid'),status=box.querySelector('p'),more=box.querySelector('[data-more]');
    const valid=()=>owner===walkOwner()&&box.isConnected&&(!d||d.open);
    const isMine=r=>r.key||r.user_id===owner;
    const idOf=r=>r.park?'park:'+r.name:'spot:'+r.id;
    function imageFor(r){
      const img=new Image();
      const blob=r.photos?.[0]||r.blob;
      if(blob){
        img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
        img.src=URL.createObjectURL(blob);
      }else if(Community.paths(r).length)img.src=photoURL(Community.paths(r)[0]);
      else return null;
      img.className='find-cover';img.alt=r.name||label(r.kind);img.loading='lazy';
      return img;
    }
    const date=r=>new Date(r.updated||r.created_at).toLocaleDateString(english()?'en-GB':'zh-CN',{year:'numeric',month:'short',day:'numeric'});
    function detail(r){
      if(!valid())return;
      if(r.catalog){d?.close();openRoute(r.catalog.id);return;}
      const view=panel(label(r.kind)),body=view.querySelector('section');
      const existing=routeById(r.route_id);
      const route=existing&&!existing.mine?existing:null;
      const path=r.key?r.path:Community.pathOf(r);
      const pin=Community.pin(r);
      const related=rows.filter(x=>x!==r&&x.place_id&&x.place_id===r.place_id&&!store.get('blocked',[]).includes(x.user_id));
      const message=r.key?noteText(r):r.note||'';
      body.innerHTML=`<h3>${escapeHTML(r.name||label(r.kind))}</h3>
        <small>${r.key?pick('仅本机','Private'):r.park?pick('公园','Park'):pick('分享于 ','Shared ')+date(r)}</small>
        <p class="find-note">${escapeHTML(message)}</p>
        ${Community.sketch(path)}
        ${coords(pin)?`<a href="${mapLink({...pin,name:r.name})}" rel="noreferrer" target="_blank">${pick('在地图上查看','View on map')} ↗</a>`:''}
        ${route?`<button class="btn ghost full" data-view-route>${uiText('查看路线')}</button>`:''}
        ${!GPS.active&&path?.length>1?`<button class="btn primary full" data-follow>${pick('沿着这段走','Follow this section')}</button>`:''}
        ${!r.key?`<button class="btn ghost full" data-heart></button>`:''}
        ${r.kind==='cafe'?`<small>${pick('到访前请确认当前宠物规定。','Check current pet rules before visiting.')}</small>`:''}
        ${!r.key&&r.kind!=='route'?`<button class="btn ghost full" data-experience>${pick('我也来过 · 补充体验','Add my experience')}</button>`:''}
        ${related.length?`<strong>${pick('其他体验','More visits')}</strong>`:''}
        ${isMine(r)?`<button class="btn ghost full" data-edit>${pick('编辑发现','Edit find')}</button>
        <button class="btn ghost full" data-delete>${r.key?pick('删除草稿','Delete draft'):pick('撤回推荐','Remove public post')}</button>`:''}
        ${!isMine(r)&&!r.park?`<button class="atlas-row" data-report>${pick('纠错或举报','Suggest a correction or report')}</button>
          <button class="atlas-row" data-block>${pick('隐藏此作者的内容','Hide this contributor')}</button>`:''}
        <p role="status"></p>`;
      const gallery=document.createElement('div');gallery.className='find-album';
      for(const pic of r.key?(r.photos||[r.blob].filter(Boolean)):Community.paths(r)){
        const img=new Image();
        if(typeof pic==='string')img.src=photoURL(pic);
        else {img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);img.src=URL.createObjectURL(pic);}
        img.alt=r.name||label(r.kind);gallery.append(img);
      }
      if(gallery.childElementCount)body.prepend(gallery);
      function addVisit(entry){
        const b=document.createElement('button');b.className='atlas-row';
        b.textContent=date(entry)+' · '+(entry.note||entry.name);
        b.onclick=()=>{view.close();detail(entry);};
        body.insertBefore(b,body.querySelector('[data-edit],[data-report],[role=status]'));
      }
      related.forEach(addVisit);
      if(r.place_id&&!r.key&&account.sb){
        account.sb.from('spots').select('*').eq('place_id',r.place_id).eq('shared',true).order('id',{ascending:false}).limit(100).then(({data})=>{
          if(!valid()||!view.open||!data)return;
          const blocked=store.get('blocked',[]);
          for(const x of data)if(x.id!==r.id&&!related.some(v=>v.id===x.id)&&!blocked.includes(x.user_id))addVisit(x);
        }).catch(()=>{});
      }
      const on=(key,fn)=>{const b=body.querySelector('[data-'+key+']');if(b)b.onclick=fn;};
      const close=()=>{view.close();d?.close();};
      on('view-route',()=>{close();openRoute(route.id);});
      on('follow',()=>{close();openGpsRecord(null,path);});
      on('experience',()=>{view.close();editor({place:r,refresh:()=>load()});});
      const heart=body.querySelector('[data-heart]');
      const updateHeart=()=>{if(heart)heart.textContent=Community.saved().has(idOf(r))?pick('♥ 已收藏','♥ Saved'):pick('♡ 想去','♡ Save');};
      updateHeart();
      on('heart',()=>{Community.toggle(idOf(r));updateHeart();draw();});
      on('edit',()=>{view.close();editor({draft:r.key?r:null,original:r.key?null:r,refresh:()=>load()});});
      on('delete',async e=>{
        if(!valid()||!confirm(pick('确认删除这条发现和所附照片？','Remove this find and its photo?')))return;
        const b=e.currentTarget;b.disabled=true;
        try{
          if(r.key)await local(owner,'delete',r.key);
          else await deleteSpot(r.id,r);
          view.close();load();
        }catch{b.disabled=false;body.querySelector('[role=status]').textContent=pick('删除失败，请重试。','Could not remove. Try again.');}
      });
      on('block',()=>{
        if(!confirm(pick('在本机隐藏这位作者的公开发现？','Hide posts from this contributor on this device?')))return;
        store.set('blocked',[...new Set([...store.get('blocked',[]),r.user_id])]);
        view.close();draw();
      });
      on('report',async e=>{
        const msg=body.querySelector('[role=status]');
        if(!account.user){msg.textContent=pick('请先登录。','Sign in first.');return;}
        const reason=prompt(pick('请说明问题或最新情况','What should we check?'))?.trim();
        if(!reason)return;
        const b=e.currentTarget;b.disabled=true;
        try{
          const {error}=await account.sb.from('spot_reports').insert({spot_id:r.id,reporter:owner,reason:reason.slice(0,600)});
          if(error)throw error;
          msg.textContent=pick('已提交，等待审核。','Sent for review.');
        }catch{b.disabled=false;msg.textContent=pick('未提交。审核服务暂不可用。','Not sent. Review service unavailable.');}
      });
    }
    function draw(){
      if(!valid())return;
      box.querySelectorAll('[data-filter-find]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filterFind===tab));
      const term=search.value.trim().toLowerCase(),saved=Community.saved(),blocked=store.get('blocked',[]);
      const match=r=>[r.name,r.key?noteText(r):r.note].join(' ').toLowerCase().includes(term);
      const catalog=ROUTES.filter(r=>tab==='saved'?state.favorites.has(r.id):!routeOrigin()||routeHomeKm(r)<50)
        .map(r=>({...routeStart(r),name:r.mine?r.title:uiText(r.title),kind:'route',catalog:r})).filter(match);
      const parks=PET_PARKS.map(p=>({...p,kind:'spot',park:true})).filter(p=>match(p)&&(tab==='saved'?saved.has(idOf(p)):Community.distance(p)<=5000));
      let filtered=rows.filter(r=>!blocked.includes(r.user_id)&&match(r)&&(tab==='mine'?isMine(r):!r.key&&
        (tab==='saved'?saved.has(idOf(r)):tab==='all'||(tab==='spot'?!['cafe','route'].includes(r.kind):r.kind===tab))));
      if(tab!=='mine'){
        const seen=new Set();
        filtered=filtered.filter(r=>!r.place_id||tab==='saved'||(!seen.has(r.place_id)&&seen.add(r.place_id)));
        if(tab!=='saved')filtered.sort((a,b)=>Community.distance(a)-Community.distance(b));
      }
      const showRoutes=inline&&!term&&(tab==='all'||tab==='route');
      if(tab==='all' && !term)filtered=filtered.filter(r=>!coords(Community.pin(r))||Community.distance(r)<=5500);
      if(inline)$('#route-browser').hidden=!showRoutes;
      if(tab==='saved'||(term&&['all','route'].includes(tab)))filtered.push(...catalog);
      if(tab==='saved'||tab==='spot'||(term&&tab==='all'))filtered.push(...parks);
      visible=[...filtered,...(showRoutes?catalog:[]),...(tab==='all'&&!term?parks:[])];
      grid.replaceChildren();
      if(!filtered.length&&!showRoutes&&!status.textContent){
        const empty=document.createElement('p');
        empty.textContent=tab==='saved'?pick('点心形，把想去的地方留在这里。','Tap a heart to save a place.'):pick('还没有符合条件的发现。','No matching finds yet.');
        grid.append(empty);
      }
      for(const r of filtered){
        const b=document.createElement('button');b.className='find-card';
        const metres=Community.distance(r);
        const meta=[r.park?pick('公园','Park'):label(r.kind),r.key?pick('仅本机','Private'):Number.isFinite(metres)?(metres/1000).toFixed(1)+' km':'',
          saved.has(idOf(r))||r.catalog&&state.favorites.has(r.catalog.id)?'♥':''].filter(Boolean).join(' · ');
        b.innerHTML=`<small>${meta}</small><strong>${escapeHTML(r.name||label(r.kind))}</strong><span>${escapeHTML(r.key?noteText(r):r.note||'')}</span>`;
        const img=imageFor(r);if(img)b.prepend(img);
        b.onclick=()=>detail(r);grid.append(b);
      }
    }
    box.querySelector('[data-pins]').onclick=async()=>{
      const items=visible.filter(r=>coords(Community.pin(r))).slice(0,200);
      if(!items.length){status.textContent=pick('这里还没有可定位的内容。','No mapped results here.');return;}
      const pins=items.map(r=>({lat:Community.pin(r).lat,lng:Community.pin(r).lng,name:r.name,entry:r}));
      try{await Community.locate(routeOrigin(),p=>{if(valid()&&p.entry)detail(p.entry);},pins);}
      catch{status.textContent=pick('暂时无法打开地图','Map unavailable');}
    };
    async function load(append=false){
      const id=++serial;
      if(!append){offset=0;rows=[];more.hidden=true;}
      status.textContent=pick('正在读取…','Loading…');draw();
      let failed=false;
      if(tab==='mine'&&!append){
        const drafts=await local(owner,'list').catch(()=>{failed=true;return [];});
        if(!valid()||id!==serial)return;
        rows=drafts.sort((a,b)=>b.updated-a.updated);draw();
      }
      try{
        if(tab==='mine'&&!account.user||tab==='saved'&&!Community.saved().size){status.textContent='';draw();return;}
        let query=account.sb.from('spots').select('*').eq('shared',true);
        if(tab==='mine')query=query.eq('user_id',owner);
        if(tab==='cafe'||tab==='route')query=query.eq('kind',tab);
        if(tab==='spot')query=query.not('kind','in','(cafe,route)');
        if(tab==='saved'){
          const ids=[...Community.saved()].filter(v=>/^spot:\d+$/.test(v)).map(v=>v.slice(5));
          if(!ids.length){status.textContent='';draw();return;}
          query=query.in('id',ids);
        }
        const phrase=search.value.trim().replace(/[^\p{L}\p{N} -]/gu,' ').trim();
        if(phrase&&query.or)query=query.or(`name.ilike.*${phrase}*,note.ilike.*${phrase}*`);
        const p=routeOrigin();
        if(p&&tab==='all'&&!search.value.trim()&&query.or){
          const dx=.046/Math.max(.05,Math.cos(p.lat*Math.PI/180));
          const a=+p.lat.toFixed(2),b=+p.lng.toFixed(2);
          query=query.or(`lat.is.null,and(lat.gte.${a-.052},lat.lte.${a+.052},lng.gte.${b-dx-.006},lng.lte.${b+dx+.006})`);
        }
        const ordered=query.order('id',{ascending:false});
        const {data,error}=await (ordered.range?ordered.range(offset,offset+39):ordered.limit(40));
        if(error)throw error;
        if(!valid()||id!==serial)return;
        rows.push(...data);offset+=data.length;more.hidden=data.length<40;
      }catch{failed=true;}
      if(!valid()||id!==serial)return;
      status.textContent=failed&&(!inline||tab!=='all')?pick('暂时无法读取全部内容。','Some finds are unavailable.'):'';
      more.disabled=false;draw();
    }
    more.onclick=()=>{more.disabled=true;load(true);};
    search.oninput=()=>{clearTimeout(timer);draw();timer=setTimeout(()=>{if(valid())load();},350);};
    if(!inline){
      box.querySelector('[data-create]').onclick=()=>editor({refresh:()=>{tab='mine';search.value='';load();}});
      const imp=box.querySelector('[data-import]');
      if(account.user)local('guest','list').then(list=>{
        if(!valid()||!list.length)return;
        imp.hidden=false;
        imp.onclick=async()=>{
          if(!valid()||!confirm(pick('把本机访客草稿复制到当前账号？仅在你自己的设备上操作。','Copy guest drafts into this account? Only do this on your own device.')))return;
          const existing=await local(owner,'list');
          try{
            for(const r of list)if(valid()&&!existing.some(x=>x.key===r.key))await local(owner,'put',r);
          }catch{status.textContent=pick('未能完成导入，访客原稿仍保留。','Import incomplete. Guest drafts are unchanged.');return;}
          imp.hidden=true;tab='mine';load();
        };
      }).catch(()=>{});
    }
    box.querySelectorAll('[data-filter-find]').forEach(b=>b.onclick=()=>{tab=b.dataset.filterFind;load();});
    box.addEventListener('refresh-finds',()=>load());
    load();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-discover]');
    if(!b)return;
    if(b.dataset.discover==='add')editor({refresh:()=>document.querySelector('[data-feed]')?.dispatchEvent(new Event('refresh-finds'))});
    else browse(true,null,b.dataset.discover==='saved'?'saved':'mine');
  });
  return {editor,browse,panel,toast};
})();
