// Private drafts, including photos, never enter the walk sync queue.
const Discover = (() => {
  const pick=(zh,en)=>english()?en:zh;
  const kinds={spot:['好去处','Spot'],cafe:['咖啡店','Café'],route:['路线','Route']};
  const tags=[
    ['室内可带狗','Indoors'],['仅限户外','Outdoor only'],['有水碗','Water bowls'],
    ['大型犬友好','Large dogs welcome'],['有遮雨','Sheltered'],['有树荫','Shady'],['有草地','Grass'],['宠物菜单','Dog menu']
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
  function editor({draft,kind='spot',route,rec,refresh}={}) {
    const owner=walkOwner();
    const d=panel(pick('分享发现','Share a find'));
    const box=d.querySelector('section');
    const item=draft?{...draft,tags:[...draft.tags]}:{
      key:crypto.randomUUID(),kind,name:route?(route.mine?route.title:uiText(route.title)):'',
      tags:[],note:'',routeId:route&&!route.mine?route.id:null,
      summary:rec?((rec.distance_m||0)/1000).toFixed(2)+' km · '+rec.minutes+' min':''
    };
    const fixed=!!(item.routeId||item.summary||route);
    const valid=()=>owner===walkOwner()&&d.open;
    const photos=rec?.photos||(GPS.active?GPS.photos:[]);
    let preview,processing=false,working=false;
    box.innerHTML=`
      <div class="find-filters">${Object.keys(kinds).filter(k=>!fixed||k==='route').map(k=>`<button data-kind="${k}">${label(k)}</button>`).join('')}</div>
      <button class="spot-photo" data-image>${pick('＋ 拍照或从相册选一张','＋ Take or choose a photo')}</button>
      <input type="file" accept="image/*" hidden>
      <div class="find-tools"><button data-remove hidden>${pick('移除照片','Remove photo')}</button>${photos.length?`<button data-reuse>${pick('用这趟散步的照片','Choose a walk photo')}</button>`:''}</div>
      <div class="find-gallery" hidden></div>
      <label class="field"><span>${pick('名称','Name')}</span><input type="text" maxlength="80" data-name></label>
      <div class="find-filters" data-tags>${tags.map((t,i)=>`<button data-tag="${i}">${pick(...t)}</button>`).join('')}</div>
      <label class="field"><span>${pick('推荐理由','Your tip')}</span><textarea maxlength="500" rows="3" placeholder="${pick('哪一侧有树荫？狗狗能坐在哪里？','Where is the shade? Where can dogs sit?')}"></textarea></label>
      <div data-pin></div>
      <small data-privacy></small>
      <p role="status"></p>
      <button class="btn primary full" data-local>${pick('存到我的发现 · 仅本机','Save privately on this device')}</button>
      <button class="btn ghost full" data-public>${pick('预览公开推荐','Preview public post')}</button>
      <small data-mode></small>`;
    const q=s=>box.querySelector(s);
    const name=q('[data-name]'),note=q('textarea'),pin=q('[data-pin]'),status=q('[role=status]');
    name.value=item.name;note.value=item.note;
    const image=q('[data-image]'),file=q('[type=file]');
    function display(){
      if(preview)URL.revokeObjectURL(preview);
      image.textContent=pick('＋ 拍照或从相册选一张','＋ Take or choose a photo');
      q('[data-remove]').hidden=!item.blob;
      if(item.blob){
        const img=new Image();
        img.src=preview=URL.createObjectURL(item.blob);
        img.alt=uiText('预览');
        image.replaceChildren(img);
      }
    }
    d.addEventListener('close',()=>{if(preview)URL.revokeObjectURL(preview);});
    display();
    image.onclick=()=>file.click();
    q('[data-remove]').onclick=()=>{item.blob=null;display();};
    file.onchange=async()=>{
      const f=file.files[0]; if (!f) return;
      processing=true;file.value='';
      status.textContent=pick('正在处理照片…','Preparing photo…');
      try {
        const blob=await compressImage(f);
        if (!blob) throw Error();
        item.blob=blob;display();status.textContent='';
      } catch {status.textContent=pick('照片读取失败，请重新选择。','Could not read photo. Choose another.');}
      finally{processing=false;}
    };
    if(photos.length) q('[data-reuse]').onclick=()=>{
      const gallery=q('.find-gallery');
      gallery.hidden=!gallery.hidden;
      if(gallery.childElementCount) return;
      photos.forEach((blob,i)=>{
        const b=document.createElement('button'),img=new Image();
        img.alt=uiText('散步照片')+' '+(i+1);
        img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
        img.src=URL.createObjectURL(blob);
        b.onclick=()=>{item.blob=blob;display();gallery.hidden=true;};
        b.append(img);gallery.append(b);
      });
    };
    function setPoint(p){
      item.lat=coords(p)?Number(p.lat.toFixed(4)):null;
      item.lng=coords(p)?Number(p.lng.toFixed(4)):null;
      update();
    }
    function update(){
      const routeMode=item.kind==='route';
      for(const b of box.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===item.kind);
      for(const b of box.querySelectorAll('[data-tag]'))b.setAttribute('aria-pressed',item.tags.includes(+b.dataset.tag));
      name.placeholder=routeMode?pick('例如 河畔晚风环线','Riverside loop'):item.kind==='cafe'?pick('店名和街区','Café and area'):pick('地点或路口','Place or street');
      pin.hidden=routeMode;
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
      q('[data-privacy]').textContent=routeMode?[item.summary,pick('只推荐路线和选中的照片，不分享私人轨迹、起终点或日记。','Only your tip and selected photo are shared. Private tracks, endpoints and diary stay private.')].filter(Boolean).join(' · '):
        pick('位置可选。公开前请核对地图，避免标记住址。','Location is optional. Check the map and avoid marking your home.');
      const canPost=!!account.user && !GPS.active;
      q('[data-public]').hidden=!canPost;
      q('[data-mode]').textContent=canPost?'':GPS.active?pick('散步继续记录。结束后到「我的发现」发布。','Recording continues. Publish from My finds after the walk.'):pick('访客草稿只在本机访客模式可见，登录后可新建公开推荐。','Guest drafts stay in guest mode. Sign in to create public posts.');
    }
    for(const b of box.querySelectorAll('[data-kind]'))b.onclick=()=>{
      item.kind=b.dataset.kind;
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
    if(!draft&&GPS.active&&kind!=='route'&&!GPS.paused){
      const p=GPS.points.at(-1);
      if(coords(p)&&Date.now()-Date.parse(p.at)<15000&&p.accuracy<=35)setPoint(p);
    }
    function read(){
      if(processing||working||!valid())return false;
      item.name=name.value.trim();item.note=note.value.trim();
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
          await addSpot({routeId:item.routeId||'discover-v1',name:item.name,kind:item.kind,note:noteText(item),
            file:item.blob,shared:true,lat:item.lat??null,lng:item.lng??null});
          if(draft)await local(owner,'delete',item.key).catch(()=>{});
        } else await local(owner,'put',{...item,updated:Date.now()});
        d.close();
        if(owner!==walkOwner())return;
        if(refresh)refresh();
        if(publish && item.routeId && state.route?.id===item.routeId)openRoute(item.routeId);
        toast(publish?pick('已公开推荐','Published'):pick('已保存到「我的发现」','Saved to My finds'));
      }catch{
        status.textContent=publish?pick('发布失败，请检查网络或先存到本机。','Could not publish. Check your connection or save privately.'):pick('无法保存，请检查本机空间。','Check available device storage.');
      }finally{pending.delete(item.key);working=false;box.inert=false;d.querySelector('header button').disabled=false;}
    }
    q('[data-local]').onclick=()=>save(false);
    q('[data-public]').onclick=()=>{
      if(!read())return;
      const confirmPanel=panel(pick('公开预览','Public preview'));
      const body=confirmPanel.querySelector('section');
      body.innerHTML=`<h3>${escapeHTML(item.name)}</h3><p class="find-note">${escapeHTML(noteText(item))}</p>
        <small>${coords(item)?pick('公开坐标','Public coordinates')+' · '+pointText(item):pick('不含坐标','No coordinates')}
        · ${pick('所有人可见，照片会上传至公开相册。请检查人脸、门牌及地址。','Anyone can see this. Photos go to public storage. Check faces and addresses.')}</small>
        <button class="btn primary full">${pick('确认公开发布','Publish publicly')}</button>`;
      if(preview){const img=new Image();img.src=preview;img.className='find-cover';body.prepend(img);}
      body.querySelector('button').onclick=()=>{confirmPanel.close();save(true);};
    };
  }
  function toast(text){
    const el=document.createElement('div');el.className='find-toast';el.setAttribute('role','status');
    el.textContent=text;document.body.append(el);setTimeout(()=>el.remove(),2400);
  }
  function browse(mine=false){
    const owner=walkOwner(),d=panel(mine?pick('我的发现','My finds'):pick('大家的发现','Discoveries'));
    const box=d.querySelector('section');
    box.innerHTML=`<button class="btn primary full" data-create>＋ ${pick('添加发现','Add a find')}</button>
      <div class="find-filters">${['all','cafe','spot','route','mine'].map(k=>`<button data-filter-find="${k}">${k==='all'?pick('全部','All'):k==='mine'?pick('我的','Mine'):label(k)}</button>`).join('')}</div>
      <input type="search" placeholder="${pick('搜索名称、街区或推荐理由','Search places or tips')}">
      <p role="status"></p><div class="find-grid"></div>`;
    let tab=mine?'mine':'all',rows=[],serial=0;
    const search=box.querySelector('input'),grid=box.querySelector('.find-grid'),status=box.querySelector('p');
    const valid=()=>owner===walkOwner()&&d.open;
    const isMine=r=>r.key||r.user_id===owner;
    function imageFor(r){
      const img=new Image();
      if(r.blob){
        img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
        img.src=URL.createObjectURL(r.blob);
      }else if(r.photo_path?.startsWith(r.user_id+'/')&&/^[a-zA-Z0-9-]+\/[\w-]+\.jpg$/.test(r.photo_path)){
        img.src=photoURL(r.photo_path);
      }else return null;
      img.className='find-cover';img.alt=r.name||label(r.kind);
      return img;
    }
    function detail(r){
      if(!valid())return;
      const view=panel(label(r.kind)),body=view.querySelector('section');
      const existing=routeById(r.route_id);
      const route=existing&&!existing.mine?existing:null;
      body.innerHTML=`<h3>${escapeHTML(r.name||label(r.kind))}</h3><p class="find-note">${escapeHTML(r.key?noteText(r):r.note||'')}</p>
        ${coords(r)?`<a href="${mapLink(r)}" rel="noreferrer" target="_blank">${pick('在地图上查看','View on map')} ↗</a>`:''}
        ${route?`<button class="btn ghost full" data-view-route>${uiText('查看路线')}</button>`:''}
        <small>${r.key?pick('仅存本机','On this device'):pick('用户分享 · 请到店前确认宠物规定','Community tip · Check current pet rules before visiting')}</small>
        ${r.key?`<button class="btn primary full" data-edit>${pick('编辑发现','Edit find')}</button>`:''}
        ${isMine(r)?`<button class="btn ghost full" data-delete>${r.key?pick('删除草稿','Delete draft'):pick('撤回推荐','Remove public post')}</button>`:''}
        <p role="status"></p>`;
      const img=imageFor(r);if(img)body.prepend(img);
      if(route)body.querySelector('[data-view-route]').onclick=()=>{view.close();d.close();openRoute(route.id);};
      if(r.key)body.querySelector('[data-edit]').onclick=()=>{view.close();editor({draft:r,refresh:load});};
      if(isMine(r))body.querySelector('[data-delete]').onclick=async e=>{
        if(!valid()||!confirm(pick('确认删除这条发现和所附照片？','Remove this find and its photo?')))return;
        const b=e.currentTarget;b.disabled=true;
        try{
          if(r.key)await local(owner,'delete',r.key);
          else await deleteSpot(r.id,r);
          view.close();load();
        }catch{b.disabled=false;body.querySelector('[role=status]').textContent=pick('删除失败，请重试。','Could not remove. Try again.');}
      };
    }
    function draw(){
      if(!valid())return;
      box.querySelectorAll('[data-filter-find]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filterFind===tab));
      grid.replaceChildren();
      const query=search.value.trim().toLowerCase();
      const filtered=rows.filter(r=>(tab==='mine'?isMine(r):!r.key&&(tab==='all'||(tab==='spot'?!['cafe','route'].includes(r.kind):r.kind===tab))) &&
        [r.name,r.key?noteText(r):r.note].join(' ').toLowerCase().includes(query));
      if(!filtered.length){
        const empty=document.createElement('p');
        empty.textContent=pick('还没有符合条件的发现。','No matching finds yet.');
        grid.append(empty);
      }
      for(const r of filtered){
        const b=document.createElement('button');b.className='find-card';
        const where=coords(r)&&routeOrigin()? (haversineM(routeOrigin(),r)/1000).toFixed(1)+' km':'';
        const meta=[label(r.kind),r.key?pick('仅本机','Private'):where,new Date(r.updated||r.created_at).toLocaleDateString(english()?'en-GB':'zh-CN',{month:'short',day:'numeric'})].filter(Boolean).join(' · ');
        b.innerHTML=`<small>${meta}</small><strong>${escapeHTML(r.name||label(r.kind))}</strong><span>${escapeHTML(r.key?noteText(r):r.note||'')}</span>`;
        const img=imageFor(r);if(img)b.prepend(img);
        b.onclick=()=>detail(r);grid.append(b);
      }
    }
    async function load(){
      const id=++serial;
      status.textContent=pick('正在读取…','Loading…');
      let failed=false;
      const drafts=await local(owner,'list').catch(()=>{failed=true;return [];});
      if(!valid()||id!==serial)return;
      rows=drafts.sort((a,b)=>b.updated-a.updated);draw();
      try{
        let query=account.sb.from('spots').select('id,route_id,user_id,name,kind,note,lat,lng,created_at,photo_path').eq('shared',true);
        if(tab==='mine' && account.user)query=query.eq('user_id',owner);
        const {data,error}=await query.order('created_at',{ascending:false}).limit(100);
        if(error)throw error;
        if(!valid()||id!==serial)return;
        rows.push(...data);
      }catch{failed=true;}
      if(!valid()||id!==serial)return;
      status.textContent=failed?pick('部分内容暂无连接，仍可保存到本机。','Some finds are unavailable. You can still save locally.'):'';
      draw();
    }
    search.oninput=draw;
    box.querySelector('[data-create]').onclick=()=>editor({refresh:()=>{tab='mine';search.value='';load();}});
    box.querySelectorAll('[data-filter-find]').forEach(b=>b.onclick=()=>{const next=b.dataset.filterFind;
      const reload=tab==='mine'||next==='mine';
      tab=next;
      if(reload)load();else draw();});
    load();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-discover]');
    if(!b)return;
    if(b.dataset.discover==='add')editor();
    else browse(b.dataset.discover==='mine');
  });
  return {editor,browse};
})();
