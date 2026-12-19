// Simulated local weather and names only. No third-party requests.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({hasTouch:true,viewport:{width:393,height:852}});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='walk.test')return route.abort();
      return route.fulfill({path:path.join(process.cwd(),url.pathname)});
    });
    const capture=async name=>{
      if(!process.env.PREVIEW)return;
      await page.waitForTimeout(370);
      await page.screenshot({path:path.join(process.env.PREVIEW,name+'.png')});
    };
    await page.goto('https://walk.test/index.html');
    await page.fill('#ob-name','Adagio');
    await page.click('[data-ob-language]');
    assert.equal(await page.inputValue('#ob-name'),'Adagio');
    assert.equal(await page.innerText('[data-ob-next]'),'Let’s walk');
    await capture('welcome-en');
    await page.click('[data-ob-language]');
    await page.click('[data-ob-next]');
    await page.evaluate(()=>{
      const original=bayScene;
      window.bayScene=w=>original(w,new Date('2026-12-17T09:00:00Z'));
      const now=Date.parse('2026-12-17T09:00:00Z');
      setHere({state:'ok',lat:1.30,lng:103.92});
      state.weather={area:'Marine Parade',airAt:now,rainAt:now-300000,forecast:'Partly Cloudy',forecastEnd:now+5400000,rainRisk:.15,rainMm:0,airC:28,uv:2,pavementC:36};
      state.wxState='ok';
      render();
    });
    for(const lang of ['zh','en']){
      const deck=await page.evaluate(lang=>readings[lang],lang);
      assert.equal(new Set(deck.map(p=>p[0])).size,61);
      const poems=deck.filter(p=>p.length===3);
      assert.equal(poems.length,30);
      assert.equal(new Set(poems.map(p=>p[1]+p[2])).size,30);
      const days=await page.evaluate(lang=>Array.from({length:61},(_,i)=>homeReading(new Date(2026,11,17+i),lang).entry[0]),lang);
      assert.equal(new Set(days).size,61);
      for(const poem of poems) {
        assert.equal(poem.length,3);
        assert.doesNotMatch(poem.join(''),lang==='en'?/[一-龥]/:/[A-Za-z]/);
      }
    }
    await page.evaluate(()=>{
      for(const lang of ['zh','en']){
        const photos=[...scenePhotos,...drawings];
        for(let n=0;n<photos.length*3;n++){
          const view=photos[n%photos.length];
          const {entry,next}=sceneReading(view,'day',lang);
          const tags=readingThemes[lang][view.theme||'sky'];
          if(!entry || !tags[entry.length===3?0:1].includes(Math.floor(next.recent[0]/2))) throw Error('theme mismatch');
          if(new Set(next.recent).size!==next.recent.length) throw Error('recent repeat');
          store.set('reading',next);
        }
      }
      store.set('reading',null);
    });
    const settings=async()=>{
      await page.click('[data-tab=profile]');
      await page.click('[data-options]');await page.click('[data-scenes]');
    };
    const save=async()=>{
      await page.click('.scene-panel [value=save]');
      await page.waitForSelector('.scene-panel',{state:'detached'});
      await page.click('[data-tab=today]');
    };
    assert.equal(await page.locator('[data-scenes],.routes').count(),0);
    const touch=await page.context().newCDPSession(page);
    async function pull(distance){
      for(const [type,dy] of [['touchStart',0],['touchMove',distance/2],['touchMove',distance],['touchEnd',0]]){
        await touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:187,y:400+dy}]});
      }
    }
    assert.equal(await page.isVisible('.brand'),false);
    await page.touchscreen.tap(185,420);
    await page.waitForSelector('.scenery-only .bay');
    await capture('pure');
    await page.waitForSelector('.tabbar',{state:'hidden'});
    await page.touchscreen.tap(185,420);
    await page.waitForSelector('.tabbar');
    await page.tap('[data-weather]');
    assert.match(await page.innerText('.forecast-panel'),/两小时预报/);
    await page.click('.forecast-panel header button');
    const send=(type,x)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:430}]});
    const settled=()=>page.waitForSelector('.tab-preview',{state:'detached'});
    await send('touchStart',180);
    await page.waitForTimeout(680);
    await send('touchEnd');
    assert.equal(await page.evaluate(()=>sceneKeepsakes().length),0);
    assert.equal(await page.isVisible('.tabbar'),true);
    assert.equal(await page.locator('[data-save-scene],.scene-feedback').count(),0);
    await send('touchStart',180);
    await send('touchMove',65);
    await page.waitForSelector('.tab-preview');
    assert.equal(await page.evaluate(()=>document.querySelector('.shell').getBoundingClientRect().left),-115);
    await capture('mid-drag');
    await send('touchMove',175);
    await send('touchEnd');
    await settled();
    assert.equal(await page.isVisible('.bay'),true);
    // Old local keepsakes remain available without a new save action.
    await page.evaluate(()=>store.set('saved-scenes',[{src:bayArt('day'),entry:homeReading().entry}]));
    for(const [tab,x] of [['profile',65],['explore',310]]){
      await send('touchStart',180);
      await send('touchMove',x);
      await send('touchEnd');
      await page.waitForSelector('[data-tab='+tab+'][aria-current=page]');
      await settled();
      assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarWidth),'none');
      if(tab==='profile'){
        await page.click('.keepsakes summary');
        await capture('favorites');
        assert.equal(await page.locator('.keepsakes article').count(),1);
        await page.click('[data-forget-scene]');
        assert.equal(await page.locator('.keepsakes').count(),0);
      }
      // Wrong direction and short pulls must not change tabs or open a card.
      for(const end of [x,215]){
        await send('touchStart',180);
        await send('touchMove',end);
        await send('touchEnd');
        await settled();
        assert.equal(await page.getAttribute('[data-tab='+tab+']','aria-current'),'page');
      }
      await send('touchStart',180);
      await send('touchMove',tab==='profile'?310:65);
      await page.waitForFunction(()=>{
        const home=document.querySelector('.tab-preview')?.shadowRoot.querySelector('.bay');
        return home && home.getBoundingClientRect().bottom>=document.querySelector('.tabbar').getBoundingClientRect().top;
      });
      await send('touchEnd');
      await page.waitForSelector('.bay');
      await settled();
      assert.equal(await page.locator('#sheet.open,dialog[open]').count(),0);
      assert.equal(await page.getAttribute('.walk-launch','data-action'),'start');
    }
    await page.click('[data-tab=explore]');
    await page.click('[data-pins]');
    await page.waitForSelector('.find-map svg');
    const dragFrom=async(selector,dx,dy)=>{
      const el=page.locator(selector).first();
      await el.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
      const box=await el.boundingBox();
      const x=box.x+box.width/2,y=box.y+box.height/2;
      for(const [type,a,b] of [['touchStart',0,0],['touchMove',dx,dy],['touchEnd',0,0]]){
        await touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+a,y:y+b}]});
      }
    };
    await dragFrom('.find-map svg',-105,0);
    assert.equal(await page.isVisible('.find-map'),true);
    await page.click('.finds header button');
    await dragFrom('.rcard',-74,-130);
    assert.equal(await page.isVisible('.rcard'),true);
    await page.waitForFunction(()=>{
      if(window.lastScroll===scrollY) return ++window.stillFrames>=5;
      window.lastScroll=scrollY;
      window.stillFrames=0;
      return false;
    });
    await dragFrom('.rcard',-110,0);
    await page.waitForSelector('.bay');
    await settled();
    assert.equal(await page.locator('#sheet.open').count(),0);
    await page.emulateMedia({reducedMotion:'reduce'});
    await send('touchStart',180);
    await send('touchMove',295);
    assert.equal(await page.locator('.tab-preview').count(),0);
    await send('touchEnd');
    await page.waitForSelector('[data-tab=explore][aria-current=page]');
    await send('touchStart',180);
    await send('touchMove',70);
    await send('touchEnd');
    await page.waitForSelector('.bay');
    await page.emulateMedia({reducedMotion:'no-preference'});
    // Same short distance: flick advances, slow drag springs back.
    for (const ms of [220,50]){
      await page.evaluate(ms=>{
        const from={tab:'today',time:0};
        dragTab(from,-48,ms);
        finishTab(from,-48,0,ms+5);
      },ms);
      await settled();
      assert.equal(await page.evaluate(()=>state.tab),ms===50?'profile':'today');
    }
    await page.click('.brand');
    await page.waitForSelector('.bay');
    const layouts={};
    for(const id of ['illustration','photo','quiet']){
      await settings();
      if(id==='illustration')await capture('picker');
      await page.check('[name=scene][value='+id+']');
      await save();
      await page.waitForSelector('.bay.'+id);
      await page.locator('.bay-art').evaluate(img=>img.decode());
      assert.match(await page.innerText('#wx'),/Marine Parade/);
      assert.equal(await page.locator('.daily-note').count(),1);
      await capture(id);
      if(process.env.PREVIEW)layouts[id]=await page.evaluate(()=>document.querySelector('.bay').outerHTML);
      const line=()=>page.innerText('.daily-note');
      const first=await line();
      assert.equal(await page.locator('[data-change-view] svg').count(),0);
      if(id==='quiet'){
        await pull(110);
        await page.waitForFunction(old=>document.querySelector('.daily-note').innerText!==old,first);
        await capture('quiet-next');
        continue;
      }
      const src=()=>page.getAttribute('.bay-art','src');
      const original=await src();
      await pull(30);
      await pull(-120);
      await page.waitForSelector('.forecast-panel[open]');
      await capture('weather-'+id);
      await page.click('.forecast-panel header button');
      assert.equal(await src(),original);
      assert.equal(await line(),first);
      const previous=new Set();
      const count=id==='photo'?20:4;
      if(id==='photo') {
        const sources=await page.evaluate(()=>scenePhotos);
        assert.equal(new Set(sources.map(s=>s.url)).size,count);
        assert.ok(sources.every(s=>s.author && s.zh && s.en && s.url.startsWith('https://unsplash.com/photos/')));
      }
      if(id==='photo'){
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:187,y:400}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:187,y:504}]});
        await page.waitForSelector('.bay.ready');
        await page.locator('.scene-next').evaluate(img=>img.decode());
        const mix=await page.locator('.scene-reveal').evaluate(el=>Number(getComputedStyle(el).opacity));
        assert.ok(mix>.25 && mix<.8);
        assert.equal(await page.locator('.scene-reveal').evaluate(el=>getComputedStyle(el).clipPath),'none');
        assert.ok(await page.locator('.bay-art').evaluate(el=>Number(el.style.scale)>1));
        await capture('pull');
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:187,y:420}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        assert.equal(await src(),original);
        assert.equal(await line(),first);
        await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.scene-reveal')).opacity)===0);
      }
      for(let n=1;n<=count;n++){
        const before=await src();
        const oldLine=await line();
        previous.add(before);
        if(id==='photo'){
          const height=await page.locator('.bay-art').evaluate(img=>img.naturalHeight);
          assert.ok(height>=2200);
        }
        if(n===1) await pull(115);
        else await page.locator('[data-change-view]').press('Enter');
        await page.waitForFunction(old=>document.querySelector('.bay-art').getAttribute('src')!==old,before);
        await page.locator('.bay-art').evaluate(img=>img.decode());
        assert.notEqual(await line(),oldLine);
        assert.match(await page.innerText('#wx'),/Marine Parade/);
        if(n===1){
          const after=await src();
          await page.click('[data-tab=profile]');
          await page.click('[data-tab=today]');
          assert.equal(await src(),after);
        }
        if(n<count)await capture(id+n);
      }
      assert.equal(previous.size,count);
      assert.equal(await src(),original);
    }
    if(process.env.PREVIEW)fs.writeFileSync(path.join(process.env.PREVIEW,'layouts.json'),JSON.stringify({layouts,...await page.evaluate(()=>({notes:verses,header:document.querySelector('.topbar').outerHTML,nav:document.querySelector('.tabbar').outerHTML}))}));
    await settings();
    await page.check('[name=language][value=en]');
    await save();
    assert.equal(await page.innerText('.walk-launch'),'Walk');
    assert.match(await page.innerText('.walk-together'),/With Adagio/);
    assert.doesNotMatch(await page.innerText('body'),/[一-龥]/);
    await capture('english');
    assert.match(await page.innerText('.daily-note'),/[A-Za-z]/);
    if(await page.locator('.verse-credit').count())assert.match(await page.innerText('.verse-credit'),/[A-Za-z]/);
    await page.evaluate(()=>{
      const date=new Date();
      const calendar=homeReading(date);
      const seen=new Set();
      for(let i=0;i<61;i++){
        const reading=homeReading(date);
        seen.add(reading.entry[0]);
        store.set('reading',reading.next);
      }
      if(seen.size!==61 || homeReading(date).entry[0]!==calendar.entry[0])throw Error('reading rotation');
    });
    assert.equal(await page.locator('[data-verse]').count(),0);
    await settings();
    await page.check('[name=scene][value=illustration]');
    assert.equal(await page.locator('[name=drawing]').count(),0);
    await page.evaluate(()=>store.set('view-illustration',4));
    await save();
    await page.waitForSelector('[data-view=bay]');
    await capture('oil-en');
    await settings();
    await page.check('[name=scene][value=photo]');
    await save();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.reload();
    await page.waitForSelector('.bay.photo');
    assert.equal(await page.locator('.scene-reveal').count(),0);
    await pull(110);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForSelector('.bay-art[src="art/views/orchid-path.jpg"]');
    const latest=await page.innerText('.daily-note');
    await page.reload();
    await page.waitForSelector('.bay-art[src="art/views/orchid-path.jpg"]');
    assert.equal(await page.innerText('.daily-note'),latest);
    assert.match(await page.innerText('.scene-credit'),/Singapore Botanic Gardens/);
    await settings();
    await page.check('[name=scene][value=quiet]');
    await save();
    await page.click('[data-tab=profile]');
    await capture('profile-en');
    const hiddenPrompts = await page.evaluate(()=>{
      const sheetText=html=>{
        const box=document.createElement('div');
        box.innerHTML=html;
        return box.textContent;
      };
      const auth=[authFormHTML(true),authPendingHTML()].map(sheetText);
      const gps=document.createElement('div');
      gps.className='gps-hud';
      document.body.append(gps);
      gpsShowFatal('定位未获允许，这次没有开始记录。可以继续浏览路线，或在浏览器设置中允许位置后重试。');
      const result=[...auth,gps.innerText,ageLabel(''),friendlyAuthError(new Error('invalid credentials')),uiText('定位权限已关闭'),uiText('同步中…')];
      gps.remove();
      return result.join(' ');
    });
    assert.match(hiddenPrompts,/Walk not started/);
    assert.doesNotMatch(hiddenPrompts,/[一-龥]/);
    assert.doesNotMatch(await page.innerText('#main'),/[一-龥]/);
    await page.click('.brand');
    for(const [width,height] of [[320,568],[375,667],[393,852]]) {
      await page.setViewportSize({width,height});
      assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight && document.documentElement.scrollWidth<=innerWidth));
    }
    await page.click('[data-tab=explore]');
    await capture('routes-en');
    assert.doesNotMatch(await page.innerText('body'),/[一-龥]/);
    await page.click('.rcard');
    await capture('detail-en');
    assert.doesNotMatch(await page.innerText('#sheet'),/[一-龥]/);
    await page.reload();
    await page.waitForSelector('.bay.quiet');
    assert.equal(await page.getAttribute('html','lang'),'en');
    await settings();
    await page.check('[name=language][value=zh]');
    await page.uncheck('[name=notes]');
    await save();
    assert.equal(await page.innerText('.walk-launch'),'随便走走');
    await page.click('[data-tab=profile]');
    await capture('profile');
    await page.click('[data-tab=today]');
    await page.waitForSelector('.bay:not(:has(.daily-note))');
    await page.reload();
    await page.waitForSelector('.bay.quiet');
    assert.equal(await page.locator('.daily-note').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS touch and tap gallery, persisted photos, 30 poems and 31 notes per language and preference persistence');
  } finally {await browser.close()}
})();
