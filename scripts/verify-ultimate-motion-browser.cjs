const { chromium, devices } = require(process.env.PB_PLAYWRIGHT || 'playwright-core');
const assert = require('node:assert/strict');
const {writeFileSync} = require('node:fs');
(async () => {
 const browser = await chromium.launch({executablePath:process.env.PB_CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx = await browser.newContext({...devices['Pixel 7'],viewport:{width:844,height:390},serviceWorkers:'block'});
 const page = await ctx.newPage(); const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try {
  const entry = new URL(process.env.PB_URL || 'http://127.0.0.1:3000/');
  entry.searchParams.set('perf', '1');
  entry.searchParams.set('perfDetail', '1');
  await page.goto(entry.href);
  const out = await page.evaluate(async () => {
   const {loadWasmSim} = await import('/src/sim/wasmSim.ts');
   const {createPixiCombat} = await import('/src/render/pixiCombat.ts');
   const {paintUltimateSprite,ultimateVisualState,ultimateArtSource} = await import('/src/engine/ultimateSprites.ts');
   const {renderMatchState} = await import('/src/network/matchState.ts');
   const wasm=await loadWasmSim();
   const rows=[];
   for(const fighter of ['bolivar','aquiles','lincoln','bukele','xijinping','kimjongun']) {
    const id=wasm.create([fighter,'robinson'],0,50,{mode:'training',hazard:'off',items:'off',startFullVote:true,hitstop:true});
    if(id<1) throw new Error('create '+fighter);
    const initial=wasm.snapshot(id);
    const scene=await createPixiCombat(document.createElement('canvas'),initial);
    document.body.appendChild(scene.app.canvas);
    scene.app.canvas.style.width='100vw'; scene.app.canvas.style.height='100vh';
    const canvas = document.createElement('canvas'); canvas.width=320; canvas.height=256;
    const raster=canvas.getContext('2d',{willReadFrequently:true});
    const image=new Image(); image.src=ultimateArtSource('ult_'+fighter).url; await image.decode();
    if(image.naturalWidth!==1024 || image.naturalHeight!==768) throw Error('atlas '+fighter);
    let previous=initial, preview=0, age=null, probe=null;
    const samples=[], pixels=new Set();
    for(let t=0;t<220;t++){
     wasm.step(id,t===0?[['ult'],[]]:[[],[]]); const latest=wasm.snapshot(id);
     if(latest.telegraph) preview++;
     if(latest.zones?.length && latest.zones[0].specialized) {
      scene.sync(null,latest,null,{previous,blend:.5});
      scene.app.render();
      const trace=scene.app.canvas.dataset.ultimateMotion;
      if(!trace) throw Error('no atlas in scene '+fighter);
      samples.push(trace);
      if(!probe && previous.zones?.length && previous.zones[0].t < latest.zones[0].t) {
       const world=renderMatchState(previous,latest,.5,0,new Set(),0);
       probe=[previous.zones[0].t,world.ults[0]?.t,latest.zones[0].t];
      }
      if(samples.length % 8 === 0) {
       const u=latest.zones[0], state=ultimateVisualState(u.specialized);
       raster.clearRect(0,0,320,256);
       paintUltimateSprite(raster,u,{x:160,y:128,hitWidth:state.box.w,hitHeight:state.box.h,unit:1,compact:true});
       let score=0; const data=raster.getImageData(0,0,320,256).data;
       for(let p=3;p<data.length;p+=4) score+=data[p];
       pixels.add(score);
      }
      age=latest.zones[0].t;
     } else if(age!==null) break;
     previous=latest;
     if(t % 25 === 0) await new Promise(r=>requestAnimationFrame(r));
    }
    rows.push({fighter,preview,probe,samples:samples.length,cursors:[...new Set(samples)].length,counts:[...new Set(samples.map(v=>Number(v.split(':')[1])))],canvasStates:pixels.size});
    scene.destroy();
    wasm.free(id);
   }
   return rows;
  });
  if (process.env.PB_REPORT) writeFileSync(process.env.PB_REPORT,JSON.stringify({out,errors},null,2));
  console.log(JSON.stringify({out,errors},null,2));
  assert.equal(errors.length,0);
  for(const item of out){
   assert(item.preview>0&&item.samples>15&&item.cursors>12&&item.canvasStates>2, JSON.stringify(item));
   assert.deepEqual(item.counts,[12]);
   assert(item.probe[1]>item.probe[0]&&item.probe[1]<item.probe[2], JSON.stringify(item));
  }
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
