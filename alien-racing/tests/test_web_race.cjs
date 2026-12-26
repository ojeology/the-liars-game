'use strict';
// Test-only steering automation. No AI opponents are included in the game.
const {chromium}=require('playwright');const assert=require('node:assert/strict');
const url=process.env.ALIEN_URL||'http://127.0.0.1:8334/';
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:800,height:450}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.waitForFunction(()=>window.AlienRacingTelemetry,{timeout:90000});
 const box=await page.locator('canvas').boundingBox();await page.mouse.click(box.x+box.width*.5,box.y+box.height*(428/720));
 await page.waitForFunction(()=>window.AlienRacingTelemetry?.phase==='racing',null,{timeout:20000});
 const points=Array.from({length:80},(_,i)=>{let t=2*Math.PI*i/80;return {x:Math.sin(t)*(55+5*Math.cos(2*t))+4*Math.sin(3*t),z:-Math.cos(t)*(38+3*Math.sin(t))+3*Math.sin(2*t)}});
 let key='',lastLap=0,deadline=Date.now()+150000,telemetry;
 while(Date.now()<deadline){
  telemetry=await page.evaluate(()=>window.AlienRacingTelemetry);
  if(telemetry.phase==='finished')break;
  if(telemetry.lap!==lastLap){lastLap=telemetry.lap;console.log('Browser racing lap',lastLap)}
  let best=0,dist=Infinity;for(let i=0;i<80;i++){let d=(points[i].x-telemetry.x)**2+(points[i].z-telemetry.z)**2;if(d<dist){dist=d;best=i}}
  let target=points[(best+4)%80],desired=Math.atan2(-(target.x-telemetry.x),-(target.z-telemetry.z));
  let error=((desired-telemetry.yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  let next=error<-.12?'ArrowRight':error>.12?'ArrowLeft':'';
  if(next!==key){if(key)await page.keyboard.up(key);if(next)await page.keyboard.down(next);key=next}
  await page.waitForTimeout(65);
 }
 if(key)await page.keyboard.up(key);
 assert.equal(telemetry.phase,'finished',`race did not finish: ${JSON.stringify(telemetry)}`);
 assert(telemetry.best>0);console.log('Browser completed 3 laps, best:',telemetry.best,'recoveries:',telemetry.recoveries-1);
 if(process.env.ALIEN_RESULT_SCREENSHOT)await page.screenshot({path:process.env.ALIEN_RESULT_SCREENSHOT});
 await page.keyboard.press('Enter');await page.waitForFunction(()=>window.AlienRacingTelemetry?.phase==='countdown'&&window.AlienRacingTelemetry?.lap===1&&window.AlienRacingTelemetry?.total===0,null,{timeout:10000});console.log('Result-screen restart begins a new countdown.');
 await page.waitForTimeout(1500);await page.reload();await page.waitForFunction(()=>window.AlienRacingTelemetry?.phase==='ready',{timeout:90000});
 let restored=await page.evaluate(()=>window.AlienRacingTelemetry.best);assert(Math.abs(restored-telemetry.best)<.1,`best lap did not survive reload: ${restored} vs ${telemetry.best}`);
 assert.deepEqual(errors,[]);console.log('Browser best lap survived reload.');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
