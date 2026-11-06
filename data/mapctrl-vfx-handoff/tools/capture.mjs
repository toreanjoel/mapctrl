// Opens the lab's combat scene headless (swiftshader), runs code with c (scene), D (debug handle), V (vfx), and saves frames at game times.
// node tools/capture.mjs '[{"name":"rage","code":"D.playAround(V,\"rage\",{target:D.playerTarget,fb:D.fb})","times":[0.3,1.2],"clip":{"x":330,"y":150,"w":340,"h":300}}]'
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { join, extname } from 'node:path';
const root=process.env.LAB_ROOT || process.cwd(); /* the folder that holds dist/test.html */ const port=8800+Math.floor(Math.random()*90);
const srv=http.createServer((req,res)=>{const p=join(root,decodeURIComponent(req.url.split('?')[0])); if(!existsSync(p)){res.writeHead(404);return res.end();} res.writeHead(200,{'content-type':extname(p)==='.html'?'text/html':'text/javascript'}); res.end(readFileSync(p));}).listen(port);
const b=await puppeteer.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome',headless:'new',protocolTimeout:900000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const jobs=JSON.parse(process.argv[2]);
for (const j of jobs) {
  const p=await b.newPage(); await p.setViewport({width:1000,height:640,deviceScaleFactor:j.dpr??2});
  p.on('pageerror',e=>console.log('pageerror',e.message)); p.on('console',m=>{ if(m.type()==='error' && !/Failed to load/.test(m.text())) console.log('console',m.text().slice(0,300))});
  await p.evaluateOnNewDocument((o)=>{ try{ localStorage.setItem('mapctrl-style-lab-v3', JSON.stringify(o)); }catch(e){} }, j.set||{});
  await p.goto(`http://localhost:${port}/dist/test.html#combat`, {waitUntil:'domcontentloaded', timeout:120000});
  await p.waitForFunction(()=>window.__lab?.scenes?.combat?.vfx, {timeout:60000});
  await p.evaluate(()=>window.__lab.scenes.combat.vfx.ready);
  await p.evaluate(()=>{ const c=window.__lab.scenes.combat; c.actions.find(a=>a.label==='Loop').run(false); c.vfx.timeScale = 0.25; });
  await p.waitForFunction(()=>window.__lab.scenes.combat.vfx.time >= 0.6, {timeout:600000, polling:10});
  await p.evaluate((code)=>{ const c=window.__lab.scenes.combat, D=c.debug, V=c.vfx; window.__t0=V.time; (new Function('c','D','V', code))(c,D,V); }, j.code);
  await p.evaluate(()=>{ const r=document.querySelector('.rail'); if(r) r.style.display='none'; });
  for (const t of j.times) {
    await p.waitForFunction((t)=>window.__lab.scenes.combat.vfx.time >= t + window.__t0, {timeout:600000, polling:10}, t);
    if (j.focus) {
      // crop boxes centred on world points: [[x,y,z], ...] → one tile each, pasted side by side later
      const boxes = await p.evaluate((pts, wh)=>{ const c=window.__lab.scenes.combat, cv=document.getElementById('view'), r=cv.getBoundingClientRect();
        return pts.map(([x,y,z])=>{ const v=new c.camera.position.constructor(x,y,z).project(c.camera); return { x: r.left + (v.x*0.5+0.5)*r.width - wh[0]/2, y: r.top + (-v.y*0.5+0.5)*r.height - wh[1]/2 }; }); }, j.focus, j.box ?? [220, 220]);
      for (let i = 0; i < boxes.length; i++) { const bx = boxes[i]; await p.screenshot({path:`s-${j.name}-${t}-${i}.png`, clip:{x:Math.max(0,bx.x), y:Math.max(0,bx.y), width:(j.box??[220,220])[0], height:(j.box??[220,220])[1]}}); }
    } else {
      const c=j.clip??{x:0,y:56,w:1000,h:470};
      await p.screenshot({path:`s-${j.name}-${t}.png`, clip:{x:c.x,y:c.y,width:c.w,height:c.h}});
    }
  }
  await p.close(); console.log('done', j.name);
}
await b.close(); srv.close();
