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
      const sample=(n,date)=>({
        uid:'fixture'+n,started_at:date,minutes:2,distance_m:100,elapsed:120000,
        points:[[0,0,0],[4,3,4],[8,6,9],[8,6,29],[5,4,33],[1,1,37],[1,2,45],[4,3,49]].map(([x,y,t],i)=>({
          lat:1.31+(x+n*2)*.00001,lng:103.8+(y+n)*.00001,at:new Date(Date.parse(date)+t*1000).toISOString(),
          speed:i===2||i===3?0:1,segmentStart:i===6,resumed:i===6
        }))
      });
      trackList=[sample(0,'2026-02-15T10:00:00Z'),sample(1,'2026-01-14T10:00:00Z')];
      trackList[0].photos=[new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="teal"/></svg>'],{type:'image/svg+xml'})];
      trackList[0].photoPoints=[3];
      state.tab='profile'; render();
    });
    for(const period of ['week','month']){
      await page.click('[data-'+period+']');
      await page.waitForSelector('.memory');
      assert.equal(await page.locator('.atlas option').count(),2);
      assert.match(await page.innerText('.memory'),/0.10 km/);
      await page.click('#sheet [data-close]');
    }
    await page.click('[data-footprints]');
    await page.waitForSelector('[data-leg]');
    assert.equal(await page.locator('[data-leg]').count(),2);
    assert.equal((await page.getAttribute('[data-leg]','d')).split('M').length,3);
    await page.click('[data-pick="1"]');
    assert.equal(await page.getAttribute('.highlight','d'),await page.getAttribute('[data-leg="1"]','d'));
    if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+'/atlas.png'});
    await page.selectOption('.atlas select','2026-02');
    assert.equal(await page.locator('[data-leg]').count(),1);
    await page.click('[data-diary]');
    await page.waitForSelector('.walk-rhythm');
    await page.click('[data-play-walk]');
    await page.waitForFunction(()=>Number(document.querySelector('#walk-scrub').value)<7);
    await page.click('[data-play-walk]');
    assert.equal(await page.getAttribute('[data-play-walk]','aria-pressed'),'false');
    await page.click('.photo-pin');
    assert.equal(await page.inputValue('#walk-scrub'),'3');
    assert.equal(await page.locator('.photo-pin').count(),1);
    assert.match(await page.innerText('[data-replay-text]'),/20/);
    if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+'/rhythm.png'});
    assert.deepEqual(errors,[]);
    console.log('Footprints, gaps, filtering, replay and stop timing passed');
  } finally { await browser.close(); }
})();
