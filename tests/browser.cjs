// Run from the repo root with playwright-core and Chromium installed.
// All browser requests are intercepted. The test never touches a live account.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(3500);
    const errors = [];
    const urls = [];
    page.on('request', r => urls.push(r.url()));
    page.on('pageerror', e => { console.error(e); errors.push(e.message); });
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.host !== 'walk.test') return route.abort();
      return route.fulfill({path:path.join(process.cwd(),u.pathname)});
    });
    await page.addInitScript(() => {
      window.requests = 0;
      window.open = url => { window.navigationURL = url; };
      navigator.permissions.query = async () => ({state:'prompt'});
      navigator.geolocation.getCurrentPosition = (ok, fail) => {
        window.requests++;
        if (window.allow) ok({coords:{latitude:1.2968,longitude:103.8272}});
        else fail({code:1});
      };
      navigator.geolocation.watchPosition = (ok, fail) => {
        window.requests++;
        if (window.allow) window.position = ok;
        else setTimeout(() => fail({code:1}), 40);
        return 1;
      };
    });
    const click = s => page.click(s);
    const snap = async name => {
      await page.waitForTimeout(380);
      if (process.env.PREVIEW) await page.screenshot({path:path.join(process.env.PREVIEW,name+'.png')});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.images].filter(i => i.hasAttribute("src")).every(i => i.naturalWidth > 0)), name);
    };
    await page.goto('https://walk.test/index.html');
    await snap('welcome');
    assert.equal(await page.locator('#onboarding input').count(),1);
    await page.fill('#ob-name','Mochi');
    await snap('name');
    await click('[data-ob-next]');
    assert.equal(await page.locator('dialog').count(),0);
    assert.match(await page.innerText('.walk-invite'),/Mochi/);
    await click('[data-tab=profile]');
    assert.equal(await page.locator('[data-account]').count(),1);
    if(!await page.isVisible('[data-settings]'))await click('[data-options]');
    await click('[data-settings]');
    await page.fill('#p-display-name','Ellen');
    await click('[data-save-profile]');
    await page.reload();
    await click('[data-tab=profile]');
    assert.equal(await page.innerText('.dog-name'),'Ellen & Mochi');
    await snap('pair');
    if(!await page.isVisible('[data-preferences]'))await click('[data-options]');
    await click('[data-preferences]');
    await click('[data-pref=green]');
    await click('[data-pref=short]');
    await snap('preferences');
    await click('[data-ob-next]');
    await click('[data-tab=explore]');
    await click('.home-line');
    await snap('area');
    const lookup = async code => {
      await page.fill('#home-picker input',code);
      await click('#home-picker [type=submit]');
    };
    await lookup('18906');
    assert.match(await page.innerText('.ob-home-results'),/六位/);
    assert(!urls.some(url => url.includes('sg-postal.json')));
    await lookup('000000');
    await page.waitForFunction(() => document.querySelector('.ob-home-results').innerText.includes('没有收录'));
    await lookup('018906');
    await page.waitForSelector('[data-confirm-home]');
    assert.match(await page.innerText('.home-match'),/STRAITS BOULEVARD/);
    assert.equal(await page.evaluate(() => HOME.configured),false);
    await snap('postal');
    await lookup('200640');
    assert.match(await page.innerText('.home-match'),/ROWELL ROAD/);
    await lookup('828761');
    await click('[data-confirm-home]');
    assert(await page.evaluate(() => Math.abs(HOME.lat-1.40639)<0.00001 && Math.abs(HOME.lng-103.90215)<0.00001));
    assert.doesNotMatch(await page.innerText('body'),/828761|PUNGGOL CENTRAL/);
    assert(!urls.some(url => /018906|200640|828761/.test(url)));
    assert.equal(urls.filter(url => url.includes('sg-postal.json')).length,1);
    await click('.home-line');
    await click('[data-home-gps]');
    assert.match(await page.innerText('.ob-home-results'),/无法定位/);
    await page.evaluate(() => { window.allow = true; });
    await click('[data-home-gps]');
    await click('[data-confirm-home]');
    assert.equal(await page.evaluate(() => HOME.lat),1.2968);
    await click('.home-line');
    await click('[data-mode=area]');
    await page.fill('#home-picker input','Punggol');
    await click('[data-area="0"]');
    await snap('punggol');
    assert.deepEqual(await page.evaluate(() => {
      const saved = Routes.fromRow({id:'my-walk',source:'track',verified:true,path:[{lat:HOME.lat,lng:HOME.lng}]});
      ROUTES.push(saved);
      try { return [routeHomeKm(saved),todayPool()[0].id]; }
      finally { ROUTES.pop(); }
    }),[0,'my-walk']);
    await page.reload();
    await click('[data-tab=explore]');
    await page.waitForSelector('.park-ideas');
    assert.equal(await page.evaluate(() => HOME.label),'Punggol');
    assert.match(await page.innerText('.park-ideas'),/Punggol Waterway/);
    assert.equal(await page.locator('.hero-card').count(),0);
    await click('[data-explore]');
    assert.equal(await page.getAttribute('[data-range=near]','aria-pressed'),'true');
    await snap('further');
    await click('[data-range=far]');
    assert(await page.evaluate(() => filteredRoutes().every(r => routeHomeKm(r)>5)));
    await click('[data-tab=explore]');
    await click('.home-line');
    await click('[data-mode=area]');
    await page.fill('#home-picker input','Tanglin');
    await click('[data-area="0"]');
    await snap('tanglin');
    await click('[data-nav-this]');
    assert(!/origin=/.test(await page.evaluate(() => navigationURL)));
    assert(await page.evaluate(() => todayPool().length && todayPool().every(r => routeHomeKm(r)<=2)));
    await click('.home-line');
    await click('[data-remove-home]');
    await page.evaluate(() => {
      state.preferences = [];
      state.weather = {area:'Tanglin',forecast:'Partly Cloudy', rainRisk:0.15, pavementC:38, airC:29, uv:3};
      state.wxState = 'ok';
      render();
    });
    await click('[data-tab=today]');
    await snap('today');
    assert.match(await page.innerText('.walk-invite'),/Mochi/);
    await click('[data-tab=explore]');
    assert.match(await page.innerText('.hero-why'), /分钟/);
    const pick=await page.getAttribute('.hero-title','data-route');
    assert.equal(await page.locator('.rcard[data-route="'+pick+'"]').count(),0);
    assert.deepEqual(await page.evaluate(() => {
      state.filters.add('water');
      const ids = filteredRoutes().map(r => r.id);
      state.filters.clear();
      return [ids.includes('r4'), ids.includes('r6'), Routes.fromRow({water:['sbg','dempsey']}).water];
    }), [false,true,['dempsey']]);
    assert.equal(await page.evaluate(() => requests),0);
    await click('[data-nav-this]');
    assert(!/origin=/.test(await page.evaluate(() => navigationURL)));
    await click('[data-fav]');
    await click('[data-filter-find=saved]');
    await page.waitForSelector('.find-card');
    assert.equal(await page.locator('.find-card').count(),1);
    await click('[data-filter-find=all]');
    await click('[data-near]');
    assert.match(await page.innerText('.near-note'),/无法定位/);
    await page.evaluate(() => { window.allow = true; });
    await click('[data-near]');
    await click('[data-pins]');
    await page.waitForSelector('.find-map svg');
    await snap('explore');
    await click('.finds header button');
    await click(".route-tools>summary");
    await click('[data-minutes="40"]');
    await click('.filter-head');
    await click('[data-filter=offleash]');
    assert.equal(await page.locator('.rcard').count(),3);
    await click('[data-mood=rain]');
    assert.equal(await page.locator('.rcard').count(),0);
    await click('[data-reset]');
    await click('.rcard');
    await snap('route');
    await click('[data-close]');
    for (const tab of ['explore','profile']) {
      await click('[data-tab='+tab+']');
      assert.equal(await page.innerText('.walk-launch'),'随便走走');
      assert.equal(await page.locator('.go-home').count(),0);
      await page.evaluate(()=>{window.allow=false;});
      await snap('home-from-'+tab);
      await click('.walk-launch');
      await click('[data-gps-close]');
      assert.equal(await page.evaluate(()=>state.tab),tab);
      await click('.brand');
      assert(await page.evaluate(()=>state.tab==='today' && scrollY===0 && !GPS.active));
    }
    await page.evaluate(()=>window.scrollTo(0,350));
    assert.equal(await page.locator('.routes,.hero-card,.park-ideas,[data-scenes]').count(),0);
    assert(await page.evaluate(()=>scrollY===0 && !GPS.active && !GPS.starting));
    assert.equal(await page.innerText('.walk-launch'),'随便走走');
    await page.evaluate(() => { window.allow = false; });
    await click('[data-start-gps]');
    await click('[data-gps-close]');
    assert.deepEqual(await page.evaluate(async () => [GPS.active,(await TrackStore.listLocal()).length]),[false,0]);
    await page.evaluate(() => { window.allow = true; });
    await click('[data-tab=explore]');
    await click('[data-start-this]');
    await page.waitForFunction(() => !!window.position);
    await page.evaluate(() => {
      for (let i=0;i<5;i++) position({coords:{latitude:1.3+i*.0001,longitude:103.8+[0,0.00003,0.00016,0.00015,0.00023][i],accuracy:5,speed:[0,0.4,1,1.6,1.7][i]},timestamp:Date.now()-40000+i*8000});
    });
    const generation=await page.evaluate(()=>GPS.generation);
    await click('[data-gps-minimize]');
    await click('[data-tab=profile]');
    assert.equal(await page.innerText('.walk-launch'),'散步中');
    assert.match(await page.innerText('[data-live-stats]'),/米/);
    assert.equal(await page.locator('.first-walk [data-start-gps]').count(),0);
    await snap('walk-live');
    for(const [lang,label] of [['en','Walking'],['zh','散步中']]){
      if(!await page.isVisible('[data-scenes]'))await click('[data-options]');
    await click('[data-scenes]');
      await page.check('[name=language][value='+lang+']');
      await click('.scene-panel [value=save]');
      await page.waitForSelector('.scene-panel',{state:'detached'});
      assert.equal(await page.innerText('.walk-launch'),label);
    }
    await click('.walk-launch');
    assert.deepEqual(await page.evaluate(()=>[GPS.generation,GPS.points.length,GPS.paused]),[generation,5,false]);
    await page.setInputFiles('[data-gps-file]','art/hello.webp');
    await page.waitForFunction(() => GPS.photos.length === 1);
    await click('[data-pause]');
    await snap('record');
    await click('[data-gps-minimize]');
    assert.equal(await page.innerText('.walk-launch'),'已暂停');
    await click('.walk-launch');
    assert.equal(await page.innerText('[data-pause]'),'继续');
    assert(await page.evaluate(() => GPS.paused && GPS.watchId == null));
    await page.reload();
    await click('[data-resume]');
    await page.waitForFunction(() => GPS.active && GPS.paused);
    assert.equal(await page.evaluate(() => GPS.points.length),5);
    await page.evaluate(() => { window.allow = true; });
    await click('[data-pause]');
    await page.evaluate(() => position({coords:{latitude:1.30051,longitude:103.8005,accuracy:5},timestamp:Date.now()}));
    assert(await page.evaluate(() => GPS.distanceM < 60));
    await page.keyboard.press('Escape');
    await page.fill('#gps-title','今天遇到一只小黄蝶。');
    await click('[data-gps-done]');
    await page.waitForSelector('.diary-photos img');
    await page.waitForSelector('[data-replay]:enabled');
    await snap('summary');
    assert.equal(await page.locator('#track-map path').count(),3);
    await page.locator('[data-replay]').fill('1');
    assert.equal(await page.locator('#track-map path').count(),1);
    assert.match(await page.innerText('[data-replay-text]'),/1.4 km/);
    await page.locator('[data-replay]').fill('5');
    assert.equal(await page.locator('.offline-track').count(),1);
    await click('[data-share-menu] summary');
    await click('[data-postcard]');
    await page.waitForSelector('.postcard img');
    assert((await page.getAttribute('.postcard a','href')).startsWith('data:image/png'));
    await snap('postcard');
    if (process.env.PREVIEW) await page.locator('.postcard img').screenshot({path:path.join(process.env.PREVIEW,'card.png')});
    await click('.sheet-head [data-close]');
    await click('[data-tab=profile]');
    await snap('journal');
    assert.deepEqual(await page.evaluate(() => [walkStats().count,state.visited.size,trackList.length,GPS.active]),[1,1,1,false]);
    await click('[data-track-uid]');
    await page.waitForSelector('.diary-photos img');
    await click('.sheet-head [data-close]');
    await page.reload();
    assert.equal(await page.locator('dialog').count(),0);
    await page.waitForFunction(() => trackList.length === 1);
    for (const width of [320,430]) {
      await page.setViewportSize({width,height:780});
      for (const tab of ['today','explore','profile']) {
        if (tab!=='today' || !await page.isVisible('.bay')) await click('[data-tab='+tab+']');
        await snap(tab+width);
      }
    }
    await page.evaluate(() => resetOnboarding());
    await click('[data-ob-skip]');
    assert.equal(await page.locator('dialog').count(),0);
    await page.evaluate(() => {
      state.tab = 'today';
      state.weather = {forecast:'Thundery Showers', rainRisk:0.9, pavementC:30, airC:28, uv:2};
      state.wxState = 'ok';
      render();
    });
    assert.equal(await page.locator('[data-start-this]').count(), 0);

    assert.doesNotMatch(await page.innerText('#wx'), /undefined/);
    await snap('rain');
    await click('[data-tab=explore]');
    assert.match(await page.innerText('.hero-card'), /雨后备选/);
    await click('.hero-cta');
    await click('[data-close]');
    await click('[data-tab=today]');
    await page.evaluate(() => {
      state.weather = {area:'Tanglin',forecast:'Fair', rainRisk:0.03, pavementC:pavementC(32,10), airC:32, uv:10};
      render();
    });
    assert.match(await page.innerText('#wx'), /48°.*烫脚/);
    assert.equal(await page.locator('#wx .bad').count(),1);
    assert.match(await page.innerText('.walk-invite'), /晚点再走/);
    assert.equal(await page.locator('[data-start-this]').count(),0);
    await snap('heat');
    await page.evaluate(async () => {
      account.user = {id:'A'}; await switchWalkOwner();
      await TrackStore.saveLocal({started_at:new Date().toISOString(),points:[]});
      walkStorage.setItem('walk:dog_name','A only');
      state.visited.add('r2'); store.set('visited',['r2']);
      account.user = {id:'B'}; await switchWalkOwner();
    });
    assert.deepEqual(await page.evaluate(() => [state.visited.size,trackList.length,localDogName(),state.favorites.size]),[0,0,'',0]);
    await page.evaluate(() => signOut());
    assert.deepEqual(await page.evaluate(() => [trackList.length,localDogName()]),[1,'Mochi']);
    await page.evaluate(async () => {
      const coords=[[0,0],[12,0],[23,3],[32,11],[37,22],[37,35],[34,45],[38,55],[48,60],[58,60],[68,60],[58,60],[48,60],[38,55],[29,58],[19,60],[8,57],[0,49],[-3,34],[0,20],[0,10],[0,0]];
      const points=coords.map(([x,y],i)=>({lat:1.3+y/111195,lng:103.8+x/111195,
        speed:i<4?0.5:i<10?1.2:i<15?1.7:1,at:new Date(1700000000000+i*10000).toISOString()}));
      await openTrackSummary({points,minutes:4,distance_m:237,started_at:points[0].at,note:'模拟散步 · 原路折返'});
    });
    await page.waitForSelector('[data-replay]:enabled');
    assert.equal(await page.locator('#track-map svg text').count(),1);
    await snap('turn');
    await page.locator('[data-replay]').fill('9');
    assert.equal(await page.locator('#track-map svg text').count(),0);
    await click('.sheet-head [data-close]');
    // Simulate a signed-in phone losing its connection after the first 200 points.
    await page.evaluate(async () => {
      account.user = {id:'test-automatic',email:'walker@example.com'};
      account.status='signed-in';
      store.set('onboard',true);
      await switchWalkOwner();
      state.tab = 'profile';
      render();
    });
    assert.equal(await page.isChecked('[data-auto-tracks]'),false);
    if(!await page.isVisible('[data-auto-tracks]'))await click('[data-options]');
    await click('[data-auto-tracks]');
    await snap('autosync');
    await click('[data-tab=today]');
    await page.evaluate(()=>{ window.allow=true; window.position=null; });
    await click('[data-start-gps]');
    await page.waitForFunction(()=>!!window.position);
    await page.evaluate(()=>{
      for(let i=0;i<240;i++) position({coords:{latitude:1.3+i*.00002,longitude:103.8,accuracy:4,speed:1.1},timestamp:Date.now()-480000+i*2000});
    });
    await click('[data-gps-stop]');
    assert.match(await page.innerText('.gps-confirm'),/私人同步已开启/);
    await snap('save-auto');
    await click('[data-gps-done]');
    await page.waitForSelector('[data-walk-status]');
    assert.match(await page.innerText('[data-walk-status]'),/等待自动同步/);
    const checks = await page.evaluate(async () => {
      const tracks=[], points=[];
      let fail = true;
      account.sb = {from(table) {
        const rows = table==='tracks' ? tracks : points;
        const conditions=[];
        let update, insert;
        const query = {
          select(){return this},eq(k,v){conditions.push(r=>r[k]===v);return this},
          not(k){conditions.push(r=>r[k]!=null);return this},
          order(){return this},limit(){return this},single(){this.one=true;return this},
          insert(v){insert=v;return this},update(v){update=v;return this},
          then(resolve) {
            if (insert && table==='track_points' && points.length && fail) {
              fail=false;return resolve({error:new Error('offline')});
            }
            if (insert) rows.push(...(Array.isArray(insert)?insert:[{id:tracks.length+1,...insert}]));
            const data=rows.filter(r=>conditions.every(f=>f(r))).reverse();
            if (update) data.forEach(r=>Object.assign(r,update));
            resolve({data:this.one?data[0]:data});
          }
        };
        return query;
      }};
      const at = new Date().toISOString();
      await TrackStore.saveLocal({id:'old',started_at:at,ended_at:at,points:[]});
      const row = (await TrackStore.listLocal()).find(r=>r.autoQueued);
      await retryTracks();
      const partial=[points.length,tracks[0].ended_at,!!(await TrackStore.getLocal(row.id)).syncedTrackId];
      await Promise.all([retryTracks(),retryTracks()]);
      const result=[partial,tracks.length,points.length,new Set(points.map(p=>p.seq)).size,
        tracks[0].shared,('photos' in tracks[0]),(await TrackStore.getLocal(row.id)).syncedTrackId,
        (await TrackStore.getLocal('old')).syncedTrackId];
      account.sb=null;
      account.user=null;
      await switchWalkOwner();
      return result;
    });
    assert.deepEqual(checks,[[200,null,false],1,240,240,false,false,1,null]);
    assert.deepEqual(errors,[]);
    console.log('PASS onboarding, explore, GPS, recovery, photos, diary, account isolation');
  } finally { await browser.close(); }
})();
