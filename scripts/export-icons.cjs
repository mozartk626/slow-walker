// Run from the repository root with Sharp installed. The system applies its own mask.
const sharp = require('sharp');
const fs = require('node:fs');
const svg = fs.readFileSync('icon.svg','utf8');
const background = svg.match(/<rect[^>]+fill="(#[0-9a-f]+)"/i)[1];
const render = (n, inset = 0) => sharp(Buffer.from(svg), {density:288})
  .resize(n-2*inset, n-2*inset).extend({top:inset,bottom:inset,left:inset,right:inset,background})
  .flatten({background}).png({compressionLevel:9});
async function build() {
  for (const n of [32,58,87,120,152,167,180,192,512,1024]) {
    await render(n).toFile('icons/'+(n===32?'favicon':'icon')+'-'+n+'.png');
  }
  for (const n of [192,512]) {
    await render(n,Math.ceil(n*.12)).toFile('icons/icon-maskable-'+n+'.png');
  }
  for (const [width,height] of [[750,1334],[1170,2532],[1284,2778]]) {
    const size = Math.round(width*.24);
    const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="100%" height="100%" rx="${size*.235}"/></svg>`);
    const icon = await sharp(await render(size).toBuffer()).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
    const title = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round(width*.13)}" viewBox="0 0 1000 130"><text x="500" y="89" text-anchor="middle" fill="#175447" font-family="Georgia,serif" font-size="83">Slow <tspan font-style="italic" fill="#c35437">Walker</tspan></text></svg>`);
    await sharp({create:{width,height,channels:3,background:'#FFFAF4'}}).composite([
      {input:icon,top:Math.round(height*.5-size*.83),left:Math.round((width-size)/2)},
      {input:title,top:Math.round(height*.5+size*.25),left:0}
    ]).png().toFile(`icons/splash-${width}x${height}.png`);
  }
}
build().catch(e => { console.error(e); process.exitCode=1; });
