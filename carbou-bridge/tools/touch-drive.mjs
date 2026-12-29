import {readFileSync} from "node:fs";
export async function drive(frame, place) {
  const {steps} = JSON.parse(readFileSync(`../adibou-carbou-native/.m2b/places/${place}.json`));
  const route = steps.flatMap(s=>Array(s.ticks||0).fill(s.keys));
  return frame.evaluate(route=>new Promise(resolve=>{
    const pads = {ArrowUp:"pGas",ArrowLeft:"pLeft",ArrowRight:"pRight",ArrowDown:"pBrake"};
    const held = new Set();
    const start = carbou.ticks;
    function update(){
      const step = carbou.ticks-start;
      const done = carbou.state.ask || step >= route.length;
      const keys = done ? [] : route[step];
      for (const [key,id] of Object.entries(pads)) {
        const down = keys.includes(key);
        if (down===held.has(key)) continue;
        const el = document.getElementById(id);
        const b = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent(down?"pointerdown":"pointerup",{
          pointerType:"touch",pointerId:Object.keys(pads).indexOf(key)+1,
          clientX:b.x+b.width/2,clientY:b.y+b.height/2,buttons:down?1:0,bubbles:true,cancelable:true
        }));
        if(down) held.add(key); else held.delete(key);
      }
      if (!done) return requestAnimationFrame(update);
      resolve({step,ask:carbou.state.ask,position:carbou.car3,distance:carbou.state.distance});
    }
    update();
  }),route);
}
