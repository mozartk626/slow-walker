// Synthetic diary fixtures only. No third-party requests.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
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
    await page.goto('https://walk.test/index.html');
    await page.click('[data-ob-next]');
    await page.evaluate(()=>{
      window.posts=[];window.uploads=[];
      account.user={id:'sample'};
      account.sb={
        from(table){
          if(table!=='spots') throw Error(table);
          return {select(){return this},eq(){return this},order(){return this},limit(){return {data:posts}},
            insert(row){posts.push({...row,id:5,created_at:new Date().toISOString()});return this},
            single(){return {data:posts[0]}},delete(){posts.length=0;return this}};
        },
        storage:{from(){return {upload(path,blob){uploads.push(blob.type);return {}},remove(){uploads.length=0;return {}}}}}
      };
    });
    await page.click('[data-tab=explore]');
    await page.click('[data-discover=add]');
    await page.click('[data-kind=cafe]');
    await page.fill('[data-name]','Park Café');
    await page.click('[data-tag="0"]');
    await page.click('[data-tag="1"]');
    assert.equal(await page.getAttribute('[data-tag="0"]','aria-pressed'),'false');
    await page.fill('.finds textarea','Bring water');
    await page.setInputFiles('.finds [type=file]','art/hello.webp');
    await page.waitForSelector('[data-image] img');
    if(process.env.PREVIEW)await page.screenshot({path:'/tmp/find15.png'});
    await page.click('[data-local]');
    await page.waitForSelector('dialog.finds',{state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[posts.length,uploads.length]),[0,0]);
    await page.click('[data-tab=profile]');await page.click('[data-discover=mine]');
    await page.click('[data-filter-find=mine]');
    await page.click('.find-card');
    await page.click('[data-edit]');
    assert.equal(await page.inputValue('[data-name]'),'Park Café');
    await page.click('[data-public]');
    assert.equal(await page.evaluate(()=>posts.length),0);
    await page.click('dialog.finds:last-of-type .btn.primary');
    await page.waitForFunction(()=>posts.length===1);
    assert.deepEqual(await page.evaluate(()=>[posts[0].shared,posts[0].lat,posts[0].kind,uploads[0]]),[true,null,'cafe','image/jpeg']);
    await page.click('.finds header button');await page.click('[data-tab=explore]');
    await page.click('[data-filter-find=cafe]');
    await page.fill('[data-feed] [type=search]','Park');
    await page.click('.find-card');
    await page.click('[data-heart]');
    assert(await page.evaluate(()=>Community.saved().has('spot:5')));
    page.once('dialog',dialog=>dialog.accept());
    await page.click('[data-delete]');
    await page.waitForFunction(()=>!posts.length&&!uploads.length);
    await page.waitForSelector('dialog.finds',{state:'detached'});
    await page.evaluate(()=>Discover.editor({kind:'route',rec:{distance_m:2000,minutes:40,note:'Private',points:[{lat:1,lng:103}]}}));
    await page.fill('[data-name]','The park');
    await page.click('[data-public]');
    await page.click('dialog.finds:last-of-type .btn.primary');
    await page.waitForFunction(()=>posts.length===1);
    assert.deepEqual(await page.evaluate(()=>[posts[0].note,posts[0].lat,posts[0].lng]),['2.00 km · 40 min',null,null]);
    await page.waitForSelector('dialog.finds',{state:'detached'});
    await page.evaluate(()=>{
      const track=Array.from({length:121},(_,i)=>({lat:1.3+i*.0001,lng:103.82,at:'never'}));
      Discover.editor({kind:'route',track,rec:{distance_m:1300,minutes:23}});
    });
    await page.fill('[data-name]','River walk');
    await page.setInputFiles('.finds [type=file]',['art/hello.webp','art/leash.webp']);
    await page.waitForSelector('[data-selected] button:nth-child(2)');
    await page.check('[data-share-path]');
    await page.waitForSelector('[data-outline] svg');
    await page.click('[data-public]');
    await page.click('dialog.finds:last-of-type .btn.primary');
    await page.waitForFunction(()=>posts.length===2);
    const payload=await page.evaluate(()=>posts[1].details);
    assert.equal(payload.images.length,2);
    assert(payload.path.length>2 && payload.path.every(p=>Object.keys(p).length===2&&p.lat>1.3018&&p.lat<1.3102));
    assert.deepEqual(errors,[]);
    console.log('PASS drafts, photo privacy, public preview, café filters, removal and diary isolation');
  } finally { await browser.close(); }
})();
