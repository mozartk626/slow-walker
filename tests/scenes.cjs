// Simulated local weather and names only. No third-party requests.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852}});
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
      await page.waitForTimeout(270);
      await page.screenshot({path:path.join(process.env.PREVIEW,name+'.png')});
    };
    await page.goto('https://walk.test/index.html');
    await page.fill('#ob-name','Adagio');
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
    assert(await page.evaluate(()=>dailyWalkNote(new Date(2026,11,17,23))===dailyWalkNote(new Date(2026,11,17,1)) &&
      new Set(Array.from({length:31},(_,i)=>dailyWalkNote(new Date(2026,11,17+i)))).size===31));
    const layouts={};
    for(const id of ['illustration','photo','quiet']){
      await page.click('[data-scenes]');
      if(id==='illustration')await capture('picker');
      await page.check('[name=scene][value='+id+']');
      await page.click('.scene-panel [value=save]');
      await page.waitForSelector('.bay.'+id);
      await page.locator('.bay-art').evaluate(img=>img.decode());
      assert.match(await page.innerText('#wx'),/Marine Parade/);
      assert.equal(await page.locator('.daily-note').count(),1);
      await capture(id);
      if(process.env.PREVIEW)layouts[id]=await page.evaluate(()=>document.querySelector('.bay').outerHTML);
    }
    if(process.env.PREVIEW)fs.writeFileSync(path.join(process.env.PREVIEW,'layouts.json'),JSON.stringify({layouts,...await page.evaluate(()=>({notes:walkNotes,header:document.querySelector('.topbar').outerHTML,nav:document.querySelector('.tabbar').outerHTML}))}));
    await page.reload();
    await page.waitForSelector('.bay.quiet');
    await page.click('[data-scenes]');
    await page.uncheck('[name=notes]');
    await page.click('.scene-panel [value=save]');
    await page.waitForSelector('.bay:not(:has(.daily-note))');
    await page.reload();
    await page.waitForSelector('.bay.quiet');
    assert.equal(await page.locator('.daily-note').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS home scene selection, 31 local dates and preference persistence');
  } finally {await browser.close()}
})();
