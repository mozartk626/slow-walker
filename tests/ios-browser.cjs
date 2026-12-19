// Exercise the bundled UI with a simulated iOS process that keeps collecting while JS sleeps.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror', e=>{errors.push(e.message);console.error(e)});
    page.setDefaultTimeout(5000);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='walk.test')return route.abort();
      return route.fulfill({path:path.join(process.cwd(),'www',url.pathname)});
    });
    await page.addInitScript(()=>{
      const get=()=>JSON.parse(sessionStorage.getItem('fixes')||'[]');
      window.sample=(i,m)=>sessionStorage.setItem('fixes',JSON.stringify([...get(),{
        timestamp:1700000000000+i*2000,latitude:1.3+m/111195,longitude:103.8,
        accuracy:4,speed:1,segmentStart:!!sessionStorage.first
      }]));
      window.batch=(start,count,base)=>{
        for(let i=0;i<count;i++){sample(start+i,base+i*2);delete sessionStorage.first;}
      };
      window.Capacitor={Plugins:{WalkMap:{
        async show(data){window.mapRequest=data},
        async hide(){window.mapRequest=null}
      },WalkLocation:{
        async recordingState(){return {running:sessionStorage.running==='yes'}},
        async begin(){sessionStorage.running='yes';sessionStorage.first='yes'},
        async read({offset}){return {rows:get().slice(offset),offset:get().length,precise:true,running:sessionStorage.running==='yes'}},
        async pause(opts){delete sessionStorage.running;return this.read(opts)},
        async clear(){delete sessionStorage.fixes;delete sessionStorage.running}
      }}};
      navigator.geolocation.watchPosition=()=>{throw new Error('unexpected browser GPS')};
    });
    await page.goto('https://walk.test/index.html');
    await page.click('[data-ob-skip]');
    await page.click('[data-start-gps]');
    await page.waitForFunction(()=>sessionStorage.running && !GPS.starting);
    await page.evaluate(()=>batch(0,5,0));
    await page.waitForFunction(()=>GPS.points.length===5);
    await page.waitForFunction(()=>window.mapRequest?.points.length===5);
    assert.equal(await page.evaluate(()=>mapRequest.points[1].length),7);
    await page.click('#gps-full [data-discover=add]');
    await page.waitForFunction(()=>window.mapRequest===null);
    assert.equal(await page.isVisible('[data-public]'),false);
    await page.fill('[data-name]','A shaded bench');
    await page.click('[data-local]');
    await page.waitForFunction(()=>window.mapRequest?.points.length===5 && GPS.active && !GPS.paused);

    await page.click('[data-gps-minimize]');
    await page.waitForFunction(()=>window.mapRequest===null);
    await page.click('[data-tab=explore]');
    await page.evaluate(()=>batch(5,3,10));
    await page.waitForFunction(()=>GPS.points.length===8);
    assert.equal(await page.evaluate(()=>window.mapRequest),null);
    await page.click('.walk-launch');
    await page.waitForFunction(()=>window.mapRequest?.points.length===8);
    assert.equal(await page.evaluate(()=>GPS.points[5].segmentStart),undefined);
    await page.evaluate(()=>batch(8,597,16));
    await page.reload();
    await page.waitForFunction(()=>GPS.active && !GPS.paused && GPS.points.length===605 && !GPS.starting);
    assert.equal(await page.evaluate(()=>sessionStorage.running),'yes');
    // Whole process loss stops Core Location. Never restart it without user intent.
    await page.evaluate(()=>delete sessionStorage.running);
    await page.reload();
    await page.click('[data-resume]');
    await page.waitForFunction(()=>GPS.paused && GPS.points.length===605 && !GPS.starting);
    assert.equal(await page.evaluate(()=>Math.round(GPS.distanceM)),1208);
    await page.click('[data-pause]');
    await page.waitForFunction(()=>!GPS.paused && !GPS.transition);
    await page.evaluate(()=>batch(605,6,2000));
    await page.click('[data-gps-stop]');
    await page.waitForSelector('[data-gps-done]');
    await page.waitForFunction(()=>window.mapRequest===null);
    assert.equal(await page.evaluate(()=>sessionStorage.running),undefined);
    assert.equal(await page.evaluate(()=>Math.round(GPS.distanceM)),1218);
    await page.click('[data-gps-done]');
    await page.waitForSelector('[data-replay]');
    await page.click('[data-apple-route]');
    assert.deepEqual(await page.evaluate(()=>[mapRequest.review,mapRequest.points.length,mapRequest.points[605][5]]),[true,611,1]);
    await page.locator('[data-replay]').fill('5');
    await page.click('[data-apple-route]');
    assert.equal(await page.evaluate(()=>mapRequest.points.length),6);
    assert.deepEqual(await page.evaluate(async()=>{
      const rows=await TrackStore.listLocal();
      return [rows.length,rows[0].points.length,rows[0].points[605].segmentStart,!!sessionStorage.fixes];
    }),[1,611,true,false]);
    assert.deepEqual(errors,[]);
    console.log('PASS simulated iOS background batch, reload recovery, pause gap and final commit');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
