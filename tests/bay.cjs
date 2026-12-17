// Offline weather / time fixtures. No GPS permission or account required.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='walk.test')return route.abort();
      return route.fulfill({path:path.join(process.cwd(),url.pathname)});
    });
    await page.goto('https://walk.test/index.html');
    assert.equal(await page.title(),'Slow Walk');
    assert.match(await page.innerText('.ob-logo'),/Slow\s*Walk$/);
    await page.click('[data-ob-skip]');
    assert.match(await page.innerText('.brand'),/^Slow\s*Walk$/);
    await page.evaluate(()=>{
      walkStorage.setItem('walk:dog_name','Adagio');
      window.sceneAt=bayScene;
    });
    for(const [name,hour,forecast,airC,uv,image] of [
      ['day',9,'Fair (Day)',28,3,'day'],
      ['rain',14,'Thundery Showers',27,2,'rain'],
      ['night',20,'Fair (Night)',26,0,'night'],
      ['wet-night',22,'Showers',26,0,'rain'],
      ['hot',13,'Fair & Warm',32,10,'day'],
      ['small',12,'Heavy Thundery Showers',31,7,'rain'],
      ['small-day',10,'Fair (Day)',28,3,'day']
    ]){
      if(name==='small')await page.setViewportSize({width:320,height:568});
      await page.emulateMedia({colorScheme:hour>=19?'dark':'light'});
      await page.evaluate(({hour,forecast,airC,uv,image})=>{
        window.bayScene=w=>sceneAt(w,new Date(Date.UTC(2026,11,17,hour-8)));
        const now = Date.UTC(2026,11,17,hour-8);
        state.weather={airAt:now,rainAt:now-300000,forecastEnd:now+5400000,rainMm:image==='rain'?1:0,area:'Tanglin',forecast,airC,uv,pavementC:pavementC(airC,uv),rainRisk:rainRisk(forecast)};
        state.wxState='ok';
        render();
      },{hour,forecast,airC,uv,image});
      await page.locator('.bay-art').evaluate(img=>img.decode());
      assert.equal(await page.getAttribute('.bay-art','src'),'art/views/adagio-'+image+'.jpg');
      if(name==='small-day')assert.match(await page.locator('.bay-art').evaluate(img=>img.currentSrc),/adagio-compact.jpg$/);
      assert.equal(await page.locator('.bay.night').count(),Number(hour>=19));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        document.querySelector('.walk-launch').getBoundingClientRect().bottom<=innerHeight));
      if(process.env.PREVIEW)await page.waitForTimeout(320);
      if(process.env.PREVIEW)await page.screenshot({path:path.join(process.env.PREVIEW,name+'.png')});
    }
    for(const tab of ['explore','profile']){
      await page.click('[data-tab='+tab+']');
      assert.equal(await page.getAttribute('[data-tab='+tab+']','aria-current'),'page');
      await page.click('.brand');
      await page.waitForSelector('.bay');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS weather scenes, small screens and navigation');
  }finally{await browser.close()}
})();
