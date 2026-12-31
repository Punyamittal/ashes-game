// Drives a private headless Chrome over CDP. usage: node tools/shot.mjs url step...   steps: out.png | js:<expr> | wait:<ms> | until:<expr>
import {spawn} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';
const [url,...steps]=process.argv.slice(2);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shot-'));
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--window-size=1280,720','--use-angle=d3d11','--force_high_performance_gpu','--ignore-gpu-blocklist','--mute-audio','--autoplay-policy=no-user-gesture-required','about:blank']);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let port;for(let i=0;i<250&&!port;i++){await sleep(100);try{port=fs.readFileSync(dir+'/DevToolsActivePort','utf8').split('\n')[0]}catch{}}
const t=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==='page');const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const P={},logs=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){P[m.id]?.(m);delete P[m.id]}else if(m.method==='Runtime.consoleAPICalled'&&/error|warn/.test(m.params.type)||m.method==='Runtime.exceptionThrown'){const s=m.params.exceptionDetails?(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text):m.params.args.map(a=>a.value??a.description).join(' ');if(!logs.includes(s)&&logs.length<15){logs.push(s);console.log('LOG',s.slice(0,700))}}};
const send=(method,params={})=>new Promise(r=>{P[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const ev=async x=>{const r=(await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result;return r.exceptionDetails?'ERR '+(r.exceptionDetails.exception?.description||''):r.result.value};
await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url});
const until=async(x,ms=60000)=>{const t0=Date.now();while(Date.now()-t0<ms){if(await ev(`!!(${x})`)===true)return true;await sleep(150)}console.log('TIMEOUT',x);return false};
await until('window.READY');
// also after a timeout or an interruption: close the browser and remove its temporary profile (about 35 MB each)
const wipe=()=>{for(let i=0;i<8;i++){try{fs.rmSync(dir,{recursive:true,force:true});return}catch{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,250)}}};
const done=()=>{try{ch.kill()}catch{};wipe();process.exit()};for(const s of['SIGINT','SIGTERM'])process.on(s,done);setTimeout(()=>{console.log('HARD TIMEOUT');done()},+(process.env.SHOT_MS||75000));
for(const s of steps){if(s.startsWith('jsf:'))console.log('>',JSON.stringify(await ev(fs.readFileSync(s.slice(4),'utf8'))));else if(s.startsWith('js:'))console.log('>',JSON.stringify(await ev(s.slice(3))));else if(s.startsWith('wait:'))await sleep(+s.slice(5));else if(s.startsWith('until:'))await until(s.slice(6));else{const r=await send('Page.captureScreenshot',{format:'jpeg',quality:85});fs.writeFileSync(s,Buffer.from(r.result.data,'base64'))}}
send('Browser.close');await sleep(300);setTimeout(()=>{done()},600);
