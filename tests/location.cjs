// Test switching between two Singapore weather areas without any real network or location.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='walk.test')return route.abort();
      return route.fulfill({path:path.join(process.cwd(),url.pathname)});
    });
    await page.addInitScript(()=>{
      navigator.permissions.query=async()=>({state:'granted'});
      window.coords={latitude:1.30317,longitude:103.9206,accuracy:25};
      navigator.geolocation.getCurrentPosition=(ok,fail)=>window.coords?ok({coords:window.coords,timestamp:Date.now()}):fail({code:1});
    });
    await page.goto('https://walk.test/index.html');
    await page.click('[data-ob-skip]');
    await page.evaluate(async()=>{
      Object.assign(HOME,{lat:1.3,lng:103.82,label:'Tanglin',configured:true});
      const stamp=n=>new Date(Date.now()+n*60000).toISOString();
      const coords=[{latitude:1.3,longitude:103.82},{latitude:1.30317,longitude:103.9206}];
      const areas=['Tanglin','Marine Parade'];
      const station=values=>({stations:coords.map((location,id)=>({id,location})),readings:[{timestamp:stamp(-5),data:values.map((value,stationId)=>({stationId,value}))}]});
      window.neaFeed=async name=>({
        'air-temperature':station([27,28]),rainfall:station([2,0]),
        uv:{records:[{index:[{hour:stamp(-10),value:3}]}]},
        'two-hr-forecast':{area_metadata:areas.map((name,i)=>({name,label_location:coords[i]})),
          items:[{valid_period:{start:stamp(-5),end:stamp(115)},forecasts:areas.map((area,i)=>({area,forecast:i?'Fair':'Showers'}))}]}
      })[name];
      await loadWeather();
    });
    assert.match(await page.innerText('#wx'),/Marine Parade/);
    assert.equal(await page.locator('.park-ideas').count(),0);
    assert.equal(await page.evaluate(()=>todayPool().length),0);
    assert.equal(await page.evaluate(()=>HOME.label),'Tanglin');
    await page.click('[data-tab=explore]');
    assert.match(await page.innerText('.park-ideas'),/East Coast Park/);
    assert.equal(await page.getAttribute('[data-near]','aria-pressed'),'true');
    await page.click('[data-use-home]');
    assert.deepEqual(await page.evaluate(()=>[routeWeather().area,state.weather.area,routeOrigin()===HOME,todayPool().length>0]),['Tanglin','Marine Parade',true,true]);
    await page.click('[data-near]');
    await page.waitForFunction(()=>state.weather?.area==='Marine Parade' && routeOrigin()===HERE);
    await page.evaluate(async()=>{window.coords={latitude:1.30,longitude:103.82};await loadWeather()});
    assert.equal(await page.evaluate(()=>state.weather.area),'Tanglin');
    await page.evaluate(async()=>{window.coords=null;await loadWeather()});
    assert.deepEqual(await page.evaluate(()=>[HERE.lat,routeOrigin()===HOME,state.weather.area]),[null,true,'Tanglin']);
    await page.evaluate(async()=>{HOME.configured=false;await loadWeather()});
    assert.deepEqual(await page.evaluate(()=>[routeOrigin(),state.wxState,state.range]),[null,'unset','all']);
    assert.deepEqual(errors,[]);
    console.log('PASS current location, weather, home override, movement and fallback');
  } finally {await browser.close()}
})();
