// node tools/probe.mjs combat,sandbox — loads each scene, fires every action, prints any shader or JS error.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { join, extname } from 'node:path';
const root=process.env.LAB_ROOT || process.cwd(); /* the folder that holds dist/test.html */ const port=8600+Math.floor(Math.random()*90);
const srv=http.createServer((req,res)=>{const p=join(root,decodeURIComponent(req.url.split('?')[0])); if(!existsSync(p)){res.writeHead(404);return res.end();} res.writeHead(200,{'content-type':extname(p)==='.html'?'text/html':'text/javascript'}); res.end(readFileSync(p));}).listen(port);
const b=await puppeteer.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome',headless:'new',protocolTimeout:600000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errs=new Set();
for (const tab of (process.argv[2]||'combat,sandbox').split(',')) {
  const p=await b.newPage(); await p.setViewport({width:900,height:600});
  p.on('pageerror',e=>errs.add('pageerror '+e.message.slice(0,300))); p.on('console',m=>{ const t=m.text(); if((m.type()==='error'||m.type()==='warning') && !/Failed to load|ERR_/.test(t)) errs.add(t.slice(0,400))});
  await p.evaluateOnNewDocument((o)=>{ try{ localStorage.setItem('mapctrl-style-lab-v3', JSON.stringify(o)); }catch(e){} }, JSON.parse(process.argv[3]||'{}'));
  await p.goto(`http://localhost:${port}/dist/test.html#${tab}`, {waitUntil:'domcontentloaded', timeout:120000});
  await p.waitForFunction((t)=>window.__lab?.scenes?.[t], {timeout:60000}, tab);
  await p.evaluate((t)=>{ const sc=window.__lab.scenes[t]; (sc.vfx||sc.cel).timeScale=1; for (const a of (sc.actions||[])) if(!a.toggle) try{a.run();}catch(e){console.error('action '+a.label+' '+e.message)} }, tab);
  await p.waitForFunction((t)=>{const sc=window.__lab.scenes[t]; return (sc.vfx||sc.cel).time>2.5;}, {timeout:300000, polling:50}, tab);
  await p.screenshot({path:`probe-${tab}.png`});
  await p.close();
}
console.log(errs.size? [...errs].join('\n') : 'no errors');
await b.close(); srv.close();
