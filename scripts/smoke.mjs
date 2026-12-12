import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const allowed={'/':'text/html','/app.mjs':'text/javascript','/engine.mjs':'text/javascript','/style.css':'text/css'};
const server=createServer(async(req,res)=>{
 if(!Object.hasOwn(allowed,req.url)){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':allowed[req.url]}).end(await readFile(new URL('..'+(req.url==='/'?'/index.html':req.url),import.meta.url)));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'routedesk-'));
const browser=spawn(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','inherit']});
let socket;
const shutdown=setTimeout(()=>{console.error('Browser smoke timed out');browser.kill();process.exit(1)},60000).unref();
let spawnError;browser.on('error',error=>{spawnError=error});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
 let port;
 for(let i=0;i<300&&!port;i++){
  if(spawnError) throw spawnError;
  if(browser.exitCode!==null) throw Error('Browser exited during startup with code '+browser.exitCode);
  try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{await delay(100)}
 }
 assert.ok(port,spawnError?.message||'Chromium never activated devtools; set CHROMIUM to the browser binary');
 const [tab]=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 let id=0;const callbacks=new Map();
 socket.addEventListener('message',e=>{const r=JSON.parse(e.data);if(callbacks.has(r.id)){callbacks.get(r.id)(r);callbacks.delete(r.id)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const seq=++id;callbacks.set(seq,r=>r.error?reject(r.error):resolve(r.result));socket.send(JSON.stringify({id:seq,method,params}))});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});assert.ok(!r.exceptionDetails,JSON.stringify(r.exceptionDetails));return r.result.value};
 await send('Page.navigate',{url:base});
 for(let i=0;i<50&&!(await run("document.querySelectorAll('#rows tr').length===30"));i++)await delay(100);
 assert.equal(await run("document.querySelectorAll('#rows tr').length"),30);
 await run("document.getElementById('dispatch').click()");
 assert.equal(await run("document.querySelectorAll('#map polyline').length"),3);
 await run("document.getElementById('fail').click()");
 assert.equal(await run("document.querySelector('#rows [data-status=failed]').textContent"),'Failed');
 await run("document.getElementById('dispatch').click();document.getElementById('deliver').click()");
 assert.equal(await run("document.querySelector('#rows [data-status=delivered]').textContent"),'Delivered');
 assert.equal(await run("document.querySelectorAll('#metrics strong')[3].textContent"),'₹31');
 await run("document.getElementById('filter').value='delivered';document.getElementById('filter').dispatchEvent(new Event('change'))");
 assert.equal(await run("document.querySelectorAll('#rows tr').length"),1);
 await run("document.getElementById('filter').value='out';document.getElementById('filter').dispatchEvent(new Event('change'));document.getElementById('deliver').click()");
 assert.equal(await run("document.activeElement.dataset.id"),'203');
 assert.equal(await run("document.querySelector('#detail h3').textContent"),'RD-203');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await run("document.documentElement.scrollWidth===window.innerWidth"),true);
 await run("document.getElementById('reset').click()");
 assert.equal(await run("document.querySelectorAll('#rows tr').length"),30);
 assert.equal(await run("document.querySelectorAll('#map polyline').length"),0);
 console.log('Chromium smoke passed: dispatch, failure, retry, delivery, fees, filter, 390px layout, reset.');
} finally {
 clearTimeout(shutdown);socket?.close();
 browser.kill();
 await Promise.race([new Promise(r=>browser.once('exit',r)),delay(1500)]);
 server.close();
 await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150});
}
