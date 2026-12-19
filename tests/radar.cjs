const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors=[],live=process.env.LIVE_RADAR==='1';
    let img;
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(16000);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='walk.test')return route.fulfill({path:path.join(process.cwd(),'www',url.pathname)});
      if(url.pathname.includes('/weather-radar-images/70km')){
        assert.deepEqual([...url.searchParams.keys()],['date']);
        if(live)return route.continue();
        const records=Array.from({length:13},(_,i)=>({timestamp:new Date(Date.now()-300000*i-30000).toISOString(),
          image:{url:'https://images.test/'+i}}));
        return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{data:{records,boundaryBox:{
          upperLeft:{latitude:1.97854,longitude:103.342685},lowerRight:{latitude:.719515,longitude:104.602315}
        }}}});
      }
      if(live&&url.hostname.endsWith('.amazonaws.com'))return route.continue();
      if(url.hostname==='images.test')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},body:img,contentType:'image/png'});
      return route.abort();
    });
    await page.goto('https://walk.test/index.html');
    img=Buffer.from(await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=c.height=480;
      c.getContext('2d').fillRect(178,250,10,10);return c.toDataURL().split(',')[1];
    }),'base64');
    await page.tap('[data-ob-next]');
    await page.evaluate(()=>{
      setHere({state:'ok',lat:1.3,lng:103.82});
      state.weather={source:'NEA',area:'Tanglin',airC:28,forecast:'Cloudy',rainMm:0,forecastEnd:Date.now()+3600000};
      state.wxState='ok';render();
    });
    await page.tap('[data-weather]');
    await page.waitForSelector('.rain input:enabled');
    console.log(await page.innerText('.rain-note'),await page.getAttribute('.rain input','max'));
    if(!live)assert.match(await page.innerText('.rain-note'),/附近有降雨/);
    await page.waitForTimeout(850);
    await page.tap('[data-play]');
    await page.locator('.rain input').fill('0');
    const first=await page.innerText('.rain-head span');
    await page.tap('[data-latest]');
    assert.notEqual(await page.innerText('.rain-head span'),first);
    assert(await page.evaluate(()=>document.querySelector('.forecast-panel').scrollWidth<=390));
    if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+'/radar.png'});
    await page.selectOption('.rain select','0');
    await page.tap('.rain-zoom button');await page.tap('.rain-center');
    assert.match(await page.innerText('.rain-route small'),/途经点|轨迹/);
    await page.tap('.forecast-panel header button');
    await page.waitForSelector('.forecast-panel',{state:'detached'});
    await page.evaluate(()=>{document.documentElement.lang='en';showWeatherDetails();});
    await page.waitForSelector('.rain input:enabled');
    assert.match(await page.innerText('.rain'),/Observed, not forecast/);
    assert.deepEqual(errors,[]);
    console.log('PASS radar playback, scrubbing, route, zoom and bilingual controls');
  } finally {await browser.close();}
})();
