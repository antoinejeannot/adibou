const {chromium}=require('../adibou-web/tools/node_modules/playwright');
(async()=>{
  const [build='st-jit',seconds='42',options='',name=build]=process.argv.slice(2);
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const p=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true});
    p.on('console',m=>{if(/stats|ERROR|Abort|exception|oom|grow|failed|err:|WINEDLLOVERRIDES/i.test(m.text()))console.log(m.text().slice(0,420))});
    p.on('pageerror',console.error);
    await p.addInitScript(()=>{
      let total=0,frames=0,then=performance.now(),draws=0;
      const grow=WebAssembly.Memory.prototype.grow;
      WebAssembly.Memory.prototype.grow=function(n){console.log('grow',this.buffer.byteLength/1048576,n/16);return grow.call(this,n)};
      const draw=WebGL2RenderingContext.prototype.drawElements;
      WebGL2RenderingContext.prototype.drawElements=function(...args){draws++;return draw.apply(this,args)};
      requestAnimationFrame(function tick(t){
        if(draws)frames++;total+=draws;draws=0;
        if(t-then>3000){
          const files=['drive.zip','TinyCore15Wine11.0-web.zip'].map(k=>{try{return FS.lookupPath('/'+k).node.contents.buffer===HEAPU8.buffer}catch{return null}});
          console.log('stats',Math.round(t/1000),HEAPU8.length/1048576,(1000*frames/(t-then)).toFixed(1),total,JSON.stringify(files),performance.memory.usedJSHeapSize/1048576);
          then=t;total=frames=0;
        }
        requestAnimationFrame(tick);
      });
    });
    const base='http://127.0.0.1:8769/';
    await p.goto(base+build+'/boxedwine.html?root=TinyCore15Wine11.0-web.zip&app=drive.zip&w=C:/files/APPLI_05/CONDUITE&p=HOST.EXE&auto=true&storage=memory&wine-override=nomono&rootBase=../data/&appBase=../data/&args=0%201%2010000%201%204%20100%200%201&'+options);
    await p.waitForTimeout(seconds*650);
    await p.screenshot({path:name+'-before.png'});
    await p.keyboard.down('ArrowUp');await p.keyboard.down('ArrowRight');
    await p.waitForTimeout(seconds*350);
    await p.screenshot({path:name+'-after.png'});
  }finally{await browser.close()}
})();
