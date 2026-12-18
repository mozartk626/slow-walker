// Overseas opt-in and nearby loop UI using intercepted requests only.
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
    const requests=[];
    await page.route('https://api.open-meteo.com/**',route=>{
      requests.push(route.request().url());
      const t=Math.floor(Date.now()/1000);
      return route.fulfill({json:{utc_offset_seconds:0,current:{time:t,temperature_2m:21,is_day:1,precipitation:0},
        hourly:{time:[t-60,t+3500],temperature_2m:[21,20],uv_index:[3,2],weather_code:[1,1],precipitation_probability:[0,10]}}});
    });
    await page.route('https://overpass-api.de/**',route=>route.fulfill({json:{elements:[{
      tags:{highway:'footway'},nodes:[1,2,3,4,1],geometry:[[0,0],[0,.006],[.004,.006],[.004,0],[0,0]].map(([x,y])=>({lat:51.51+x,lon:-.12+y}))
    }]}}));
    await page.evaluate(async()=>{
      window.coords={latitude:51.510112,longitude:-.120321,accuracy:10};
      await loadWeather();
    });
    assert.equal(requests.length,0);
    await page.click('#wx .home-prompt');
    await page.waitForSelector('[data-weather]');
    assert.equal(requests.length,1);
    assert.equal(new URL(requests[0]).searchParams.get('longitude'),'-0.12');
    await page.click('[data-weather]');
    await page.waitForSelector('.hour-strip');
    assert.match(await page.innerText('.hourly'),/20°/);
    await page.click('.forecast-panel header button');
    await page.click('[data-tab=explore]');
    assert.equal(await page.locator('.park-ideas,.rcard,.hero-card').count(),0);
    await page.click('.loops summary');
    await page.click('[data-find-loop]');
    await page.waitForSelector('[data-loop-result] svg');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log('PASS overseas weather consent, coordinate rounding, hourly detail and walking loop preview');
  } finally { await browser.close(); }
})();
