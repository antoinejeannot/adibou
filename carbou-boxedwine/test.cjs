const {chromium}=require('./tools/node_modules/playwright');
(async()=>{
 const [name='test',exe='CARBOU',opts='',build='st-jit']=process.argv.slice(2);
 const keyboardDrive=name==='audio' && process.env.AUDIO_INPUT==='keyboard';
 const screenshotPrefix=keyboardDrive?'audio-keyboard':name;
 const browser=await chromium.launch({channel:'chrome'});
 try {
 const page=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true});
 if(name==='plain')await page.route('**/*.html*',async route=>{
   const response=await route.fetch(),headers=response.headers();
   delete headers['cross-origin-opener-policy'];
   delete headers['cross-origin-embedder-policy'];
   await route.fulfill({response,headers});
 });
 page.on('console',m=>console.log(Date.now(),m.text().slice(0,500)));
 page.on('pageerror',console.error);
 if(name==='sound')await page.route('**/boxedwine-shell.js',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('if(Config.envProp.length > 0){',
     'params.push("-env","WINEDEBUG=+dsound,+mmdevapi");if(Config.envProp.length > 0){');
   await route.fulfill({response,body});
 });
 if(name==='low')await page.route('**/boxedwine-shell.js',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('FS.createDataFile(dir, name, buf, true, true);',`
     FS.createDataFile(dir,name,buf,true,true,true);
     const file=FS.lookupPath('/'+name).node;
     if(name.startsWith('TinyCore')){
       const read=file.stream_ops.read;
       file.stream_ops={...file.stream_ops,read(s,b,o,l,p){
         console.log('zipread',p,l);return read(s,b,o,l,p);
       }};
     }`);
   await route.fulfill({response,body});
 });
 await page.addInitScript(()=>{
   let draws=0,frames=0,peak=0,drivePeak=0,then=performance.now(),last=0;
   window.drivePeak=()=>drivePeak;
   window.resetDrivePeak=()=>{drivePeak=0};
   for(const cls of [WebGLRenderingContext,WebGL2RenderingContext]) for(const key of ['drawElements','drawArrays']){
     const fn=cls.prototype[key];
     cls.prototype[key]=function(...args){draws++;return fn.apply(this,args)};
   }
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(node,...args){
     if(node===this.context.destination){
       const analyser=this.context.createAnalyser(),buf=new Float32Array(2048);
       connect.call(this,analyser);
       setInterval(()=>{
         analyser.getFloatTimeDomainData(buf);
         for(const sample of buf){
           peak=Math.max(peak,Math.abs(sample));
           drivePeak=Math.max(drivePeak,Math.abs(sample));
         }
       },100);
     }
     return connect.call(this,node,...args);
   };
   requestAnimationFrame(function tick(t){
     if(draws!==last)frames++;
     last=draws;
     if(t-then>5000){
       console.log('sample',Math.round(1000*frames/(t-then)*10)/10,'draw-active RAF/s',draws,'draws',peak,'peak');
       frames=draws=last=peak=0;then=t;
     }
     requestAnimationFrame(tick);
   });
 });
 await page.goto('http://127.0.0.1:8769/'+(build==='page'?'drive.html?':`${build}/boxedwine.html?root=TinyCore15Wine11.0-web.zip&app=drive.zip&w=C:/files/APPLI_05/CONDUITE&p=${exe}.EXE&auto=true&wine-override=nomono&rootBase=../data/&appBase=../data/&`)+opts);
 if(build==='page'){
   if(keyboardDrive)await page.locator('#start').press('Enter');
   else await page.locator('#start').tap();
   const cdp=await page.context().newCDPSession(page);
   const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await page.waitForTimeout(22000);
   if(name==='sound')await page.keyboard.press('Space',{delay:450});
   await page.waitForTimeout(4000);
   await page.screenshot({path:screenshotPrefix+'-start.png'});
   const frame=page.frames()[1];
   const box=await frame.locator('#canvas').boundingBox();
   console.log('box',box,await frame.evaluate(()=>[HEAPU8.length,Module.boxedwineAudio?.snapshot(),globalThis.SDL2?.audioContext?.state]));
   await frame.evaluate(()=>window.resetDrivePeak());
   if(keyboardDrive){
     await page.keyboard.down('ArrowUp');
     await page.keyboard.down('ArrowRight');
   }else{
     const points=await page.locator('nav button').evaluateAll(bs=>[bs[1],bs[3]].map((b,id)=>{
       const r=b.getBoundingClientRect();return {x:r.x+25,y:r.y+25,id};
     }));
     await touch('touchStart',points);
   }
   await page.waitForTimeout(2200);
   await page.screenshot({path:screenshotPrefix+'-move.png'});
   if(keyboardDrive){
     await page.keyboard.up('ArrowUp');
     await page.keyboard.up('ArrowRight');
   }else await touch('touchEnd',[]);
   if(name==='audio'){
     await frame.waitForFunction(()=>window.drivePeak()>0.001,null,{timeout:5000});
     console.log('PCM before door',keyboardDrive?'keyboard':'touch',await frame.evaluate(()=>window.drivePeak()));
   }
   await page.waitForTimeout(1000);
   const x=box.x+box.width*.88,y=box.y+box.height*.905;
   await touch('touchStart',[{x,y,id:0}]);
   await page.waitForTimeout(300);
   await touch('touchEnd',[]);
   await page.waitForTimeout(4500);
   await page.screenshot({path:screenshotPrefix+'-door.png'});
   await touch('touchStart',[{x:396,y:410,id:0}]);
   await page.waitForTimeout(300);
   await touch('touchEnd',[]);
   await page.waitForTimeout(6500);
   if(page.frames()[1])console.log(await page.frames()[1].evaluate(()=>{
     const dir='/root/app/drive.zip/home/username/.wine/drive_c/files/';
     return [FS.readdir(dir),FS.readFile(dir+'TEMP/CARBOU.PHO',{encoding:'utf8'})];
   }));
   await page.screenshot({path:screenshotPrefix+'-end.png'});
   await page.locator('#result').filter({hasText:/\S/}).waitFor();
   const result=JSON.parse(await page.locator('#result').innerText());
   if(result.length!==7 || result[2]>=10000 || result[4]<=0 || result[5]!==1) throw Error('drive or exit failed');
   return;
 }
 for(const t of [5,15,30,50]){
   await page.waitForTimeout(({5:5,15:10,30:15,50:20})[t]*1000);
   await page.screenshot({path:`${name}-${t}.png`});
   if(t===30){await page.keyboard.down('ArrowUp');await page.keyboard.down('ArrowRight')}
   if(t===50){await page.keyboard.up('ArrowUp');await page.keyboard.up('ArrowRight');await page.keyboard.press('Escape',{delay:300});await page.waitForTimeout(3000);await page.screenshot({path:name+'-esc.png'})}
   if(exe==='CCARBOU' && t===15) await page.mouse.click(210,237,{delay:200});
   if(t>=30) for(const [path,data] of Object.entries(await page.frames().at(-1).evaluate(()=>{
     const out={};
     function walk(p){for(const x of FS.readdir(p)){
       if(x==='.'||x==='..') continue;
       const f=p+'/'+x;
       if(FS.isDir(FS.lstat(f).mode)) walk(f);
       else if(/\.(c3d|pho|ini)$/i.test(x)&&/carbou|mdo/i.test(x)) out[f]=Array.from(FS.readFile(f));
     }}
     walk('/root'); return out;
   }))){
     console.log(path,data.length);
     require('fs').writeFileSync(name+'-'+path.split('/').pop(),Buffer.from(data));
   }
   console.log(t,await page.frames().at(-1).evaluate(()=>[crossOriginIsolated,typeof HEAPU8==='undefined'?null:HEAPU8.length,document.body.innerText.slice(-200)]));
 }
 }finally{await browser.close()}
})();
