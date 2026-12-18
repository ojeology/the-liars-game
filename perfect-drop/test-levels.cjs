'use strict';
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('perfect-drop.progress.v2',JSON.stringify({version:2,entered:true,muted:true,completed:[1],daily:{},attempts:0,wins:1,seen:true,streak:0,lastDaily:null}))});
 await page.goto(process.env.PERFECT_URL||'http://127.0.0.1:8320/perfect-drop/');
 assert.equal(await page.locator('.levelNode').count(),10);
 assert.equal(await page.locator('.levelNode:disabled').count(),8);
 for(let id=2;id<=10;id++){
   await page.locator('.levelNode').nth(id-1).click();
   assert(await page.locator('#levelIntro').isVisible());
   await page.click('#levelIntroGo');
   // Intentionally waste every stone; the boss fixture starts at one second.
   if(id===10)await page.waitForFunction(()=>perfectDropDebug.getState().advanced.tick>=240);
   for(let n=0;n<(id===3||id===4?1:id===10?3:2);n++){
     await page.waitForFunction(()=>perfectDropDebug.getState().phase==='waiting',null,{timeout:15000});
     await page.locator('canvas').click({position:{x:20,y:300}});
     await page.waitForFunction(()=>['waiting','settling','result'].includes(perfectDropDebug.getState().phase),null,{timeout:15000});
     if((await page.evaluate(()=>perfectDropDebug.getState())).phase!=='waiting')break;
   }
   await page.waitForFunction(()=>perfectDropDebug.getState().phase==='result',null,{timeout:15000});
   let state=await page.evaluate(()=>perfectDropDebug.getState());
   assert.notEqual(state.outcome,'win',`level ${id}: expected failure`);
   assert.equal(state.advanced.stones,0,`level ${id}: stones depleted`);
   await page.click('#retry');
   assert.equal((await page.evaluate(()=>perfectDropDebug.getState())).phase,'waiting');
   let plan=id===2?[2.1,4.85]:id===3?[3]:id===4?[2]:[2,4];
   for(let t of plan){
      await page.waitForFunction(target=>perfectDropDebug.getState().advanced.tick>=target,Math.round((t-.08)*240),{timeout:15000});
      await page.locator('canvas').click({position:{x:20,y:300}});
      await page.waitForFunction(()=>['waiting','settling','result'].includes(perfectDropDebug.getState().phase),null,{timeout:15000});
   }
   await page.waitForFunction(()=>perfectDropDebug.getState().phase==='result',null,{timeout:15000});
   state=await page.evaluate(()=>perfectDropDebug.getState());
   assert.equal(state.outcome,'win',`level ${id}: ${JSON.stringify(state.advanced)}`);
   assert.equal(state.save.stars[id],3);assert.equal(state.save.best[id],plan.length);
   if(id===10)console.log('L10 browser-measured fps',state.fps);
   console.log(`Level ${id} failure, no stones, retry, win, stars passed`);
   await page.click('#resultHome');
   if(id<10)assert(await page.locator('.levelNode').nth(id).isEnabled());
   if(id<9)assert(await page.locator('.levelNode').nth(id+1).isDisabled());
 }
 assert.deepEqual(errors,[]);
 await page.reload();assert.equal(await page.locator('.levelNode:disabled').count(),0);
 console.log('Migration, unlock order, locked nodes, star persistence passed');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
