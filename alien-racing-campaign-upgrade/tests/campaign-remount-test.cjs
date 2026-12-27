'use strict';
// Full-App regression: explicitly select and finish three campaign races.
// Uses deterministic synthetic finish events, not real driving or physical-device input.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const http=require('node:http'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'alien-campaign-'));
 const harness=path.join(tmp,'harness.js');
 execFileSync(path.resolve('node_modules/.bin/esbuild'),['tests/campaignHarness.tsx','--bundle','--format=iife','--jsx=automatic',`--outfile=${harness}`,'--log-level=warning','--define:process.env.NODE_ENV="production"']);
 const css=[...fs.readFileSync('dist/index.html','utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('');
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><script src="/harness.js"></script></body></html>`;
 const server=http.createServer((req,res)=>{if(req.url==='/harness.js'){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(harness));}else{res.setHeader('Content-Type','text/html');res.end(html);}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:1000,height:600}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=`http://127.0.0.1:${server.address().port}/?app=1`;
  await page.goto(url);
  await page.evaluate(()=>localStorage.setItem('alienRacing.campaign.v1',JSON.stringify({version:1,techParts:80,styleTokens:25,upgrades:{engine:2,energy:1,shield:0,recovery:0},cosmetics:{owned:['paint-magenta','outfit-vanguard','trail-cyan','paint-solar'],equipped:{paint:'paint-solar',outfit:'outfit-vanguard',trail:'trail-cyan'}},characters:['hero'],selectedCharacter:'hero',races:{},bossDefeated:false,stageCompleted:false})));
  await page.reload();
  await page.getByRole('button',{name:/tap to begin/i}).click({timeout:30000});
  await page.getByRole('button',{name:/skip introduction/i}).click({timeout:30000});
  await page.getByRole('button',{name:'Start race',exact:true}).click({timeout:30000});
  await page.waitForFunction(()=>window.__w && window.__worldStarts===1,{timeout:30000,polling:100});
  await page.waitForTimeout(300);
  await page.evaluate(()=>{const w=window.__w;w.session.phase='racing';w.session.finish('win');});
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('alienRacing.campaign.v1')||'null')?.races?.race1?.completed,null,{timeout:30000,polling:100});
  await page.waitForTimeout(500);
  const now=await page.evaluate(()=>({starts:window.__worldStarts,phase:window.__w.session.phase,save:JSON.parse(localStorage.getItem('alienRacing.campaign.v1')||'null'),text:document.body.innerText}));
  assert.equal(now.starts,1,'first completion unexpectedly created a second race world');assert.equal(now.phase,'finished');assert(now.text.includes('Continue'));
  assert.equal(now.save.techParts,100);assert.equal(now.save.upgrades.engine,2);assert.equal(now.save.styleTokens,25);assert.equal(now.save.cosmetics.equipped.paint,'paint-solar');
  console.log('PASS: first completion retains results without a new race and preserves the existing save');
  for (let index=2;index<=3;index++) {
   await page.getByRole('button',{name:'Continue',exact:true}).click();await page.waitForSelector('.race-grid');
   assert.equal(await page.evaluate(()=>window.__worldStarts),index-1,'a new race started without selection');
   const name=index===2?'The Pursuit':'Heavy Metal';await page.getByRole('button',{name:new RegExp(name)}).click();
   assert.equal(await page.evaluate(()=>window.__worldStarts),index-1,'selecting a race started it automatically');
   await page.getByRole('button',{name:'Start race',exact:true}).click();
   await page.waitForFunction(n=>window.__worldStarts===n,index,{timeout:30000,polling:100});await page.waitForTimeout(300);
   await page.evaluate(()=>{const w=window.__w;w.session.phase='racing';w.session.finish('win')});
   await page.waitForFunction(n=>{const v=JSON.parse(localStorage.getItem('alienRacing.campaign.v1')||'null');return !!v?.races?.['race'+n]?.completed},index,{timeout:30000,polling:100});
   await page.waitForTimeout(500);
   const state=await page.evaluate(()=>({starts:window.__worldStarts,phase:window.__w.session.phase,text:document.body.innerText}));
   assert.equal(state.starts,index,'completion created another race world');assert.equal(state.phase,'finished');assert(state.text.includes('Continue'));
   console.log(`PASS: race ${index} started only after selection and showed one result`);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
