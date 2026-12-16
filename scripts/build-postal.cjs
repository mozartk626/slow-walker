// node scripts/build-postal.cjs /path/to/postal_road_13_07_2023.json
// Source https://github.com/faezlatiff/SingaporePostalToLatLong
// Contains OneMap postal search data (SLA, July 2023), accessed via the above snapshot.
// Singapore Open Data Licence https://data.gov.sg/open-data-licence
const fs = require('node:fs');
const path = require('node:path');
const source = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const streets = new Map();
const codes = {};
for (const code of Object.keys(source).sort()) {
  const {lat,lon,road_name} = source[code];
  if (!/^\d{6}$/.test(code) || !(lat > 1.1 && lat < 1.5 && lon > 103.55 && lon < 104.15)) continue;
  const road = road_name === 'NIL' ? '' : road_name || '';
  if (!streets.has(road)) streets.set(road, streets.size);
  // Metre-scale precision with short integer offsets from (1,103).
  codes[code] = [Math.round((lat-1)*1e5),Math.round((lon-103)*1e5),streets.get(road)];
}
console.log(Object.keys(codes).length, 'postal codes');
fs.writeFileSync(path.join(__dirname,'../sg-postal.json'),JSON.stringify({streets:[...streets.keys()], codes}));
