import { webkit } from "playwright";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {webkitMemory} from "../../adibou-carbou-native/tools/benchmark-webkit.mjs";
import {installSilentAudio} from "../../adibou-carbou-native/tools/replay-native.mjs";
import net from "node:net";
const dir = "proof";
fs.mkdirSync(dir,{recursive:true});
const server = await webkit.launchServer();
const browser = await webkit.connect(server.wsEndpoint());
const p = await browser.newPage({viewport:{width:1024,height:768},deviceScaleFactor:2,hasTouch:true});
await p.addInitScript(installSilentAudio,false);
await p.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target,...args) {
    if(target instanceof AudioDestinationNode) {
      const mute=this.context.createGain();
      mute.gain.value=0;
      connect.call(mute,target);
      return connect.call(this,mute,...args);
    }
    return connect.call(this,target,...args);
  };
});
p.on("pageerror", e=>console.log("error",e.message));
p.on("console",m=>{if(!/Downloading|Cache hit/.test(m.text()))console.log(m.text().slice(0,250))});
p.on("response",r=>{if(r.status()>=400)console.log(r.status(),r.url())});
const wait=n=>p.waitForTimeout(n);
const tap=async(x,y,ms=500)=>{await p.touchscreen.tap(Math.round(x*1.6),Math.round(y*1.6));await wait(ms)};
const shot=async n=>p.screenshot({path:`${dir}/${n}.png`,scale:"css"});
const frame=()=>p.frames().find(f=>f.url().includes("/carbou/"));
const log=x=>fs.appendFileSync(`${dir}/events.jsonl`,JSON.stringify(x)+"\n");
const mem=async label=>{
  const run=(c,...a)=>execFileSync(c,a,{encoding:"utf8"}).trim();
  const rows=run("ps","-axo","pid=,ppid=,comm=").split("\n").map(line=>{
    const [,pid,parent,path]=line.match(/^\s*(\d+)\s+(\d+)\s+(.+)$/);
    return {pid:+pid,parent:+parent,path};
  });
  const sample={label};
  for(const {pid,role} of webkitMemory(server.process().pid,rows).processes){
    sample[role]=+run("footprint","--format","bytes","-p",String(pid)).match(/Footprint:\s+(\d+) B/)[1]/1048576;
  }
  log(sample);return sample;
};
await p.addInitScript(()=>{
  if(top!==window)return;
  addEventListener("message",e=>{if(e.data?.type==="carbou-exit")console.log("PHO "+JSON.stringify(e.data.pho))});
});
await p.goto("http://127.0.0.1:8701/");
process.umask(0o077);
const socket=net.createServer({allowHalfOpen:true},s=>{
  let cmd="";s.on("data",b=>cmd+=b);
  s.on("end",async()=>{try{const result=await eval(`(async()=>{${cmd}})()`);s.end(JSON.stringify(result)??"ok")}
    catch(e){s.end(String(e))}});
});
socket.listen(".session");
