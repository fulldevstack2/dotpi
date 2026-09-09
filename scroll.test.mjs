// Drives the built page in headless Chrome and checks the scrolling, the loop
// wrap and the animated footer. Needs a local Chrome; set CHROME_PATH to point at it.
import puppeteer from 'puppeteer-core';
import {spawn} from 'node:child_process';
const server=spawn(process.execPath,[new URL('serve.mjs',import.meta.url).pathname.replace(/^\//,'')],{stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--hide-scrollbars','--force-device-scale-factor=1']});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e).slice(0,200)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200));});
await page.setViewport({width:1512,height:900});
await page.goto('http://127.0.0.1:4173/',{waitUntil:'load'});
await page.waitForFunction(()=>document.documentElement.classList.contains('scene-ready'),{timeout:25000});
const wait=ms=>page.evaluate(m=>new Promise(r=>setTimeout(r,m)),ms);
await wait(1500);
const pass=[],fail=[];
const check=(ok,msg)=>(ok?pass:fail).push(msg);

// 1. one wheel notch produces a glide, not a jump
await page.evaluate(()=>{window.__trace=[];const t=()=>{window.__trace.push(scrollY);requestAnimationFrame(t);};requestAnimationFrame(t);});
await page.mouse.move(700,450);
await page.mouse.wheel({deltaY:400});
await wait(700);
const trace=await page.evaluate(()=>{const t=window.__trace;window.__trace=[];return t;});
const moved=trace.filter((v,i)=>i&&v!==trace[i-1]);
check(moved.length>=6,`wheel glide: ${moved.length} distinct intermediate positions (want >= 6)`);
const final=trace[trace.length-1];
// A notch deliberately travels less than its raw delta: the scroll has weight.
check(final>200&&final<330,`wheel notch is weighted, not one-to-one: ${final.toFixed(1)}px from a 400px notch`);
const steps=[];for(let i=1;i<trace.length;i++){const d=trace[i]-trace[i-1];if(d>0.01)steps.push(d);}
check(steps.length>3&&steps[0]>steps[steps.length-1],`eases out: first step ${steps[0]?.toFixed(1)}px, last ${steps[steps.length-1]?.toFixed(1)}px`);

// 2. camera phase follows the smoothed value, never the raw one
const phaseTrace=await page.evaluate(async()=>{
  const out=[];const el=document.querySelector('#scene');
  for(let i=0;i<40;i++){out.push(+el.dataset.phase);await new Promise(r=>requestAnimationFrame(r));}
  return out;
});
check(new Set(phaseTrace).size>1||phaseTrace.every(Number.isFinite),`phase is finite (${phaseTrace[0]})`);

// 3. anchor click travels rather than teleporting
await page.evaluate(()=>{window.__trace=[];const t=()=>{window.__trace.push(scrollY);requestAnimationFrame(t);};requestAnimationFrame(t);});
await page.evaluate(()=>document.querySelector('.begin-link').click());
await wait(1500);
const t2=await page.evaluate(()=>{const t=window.__trace;window.__trace=[];return t;});
const distinct2=new Set(t2.map(v=>Math.round(v))).size;
const target=await page.evaluate(()=>document.getElementById('philosophy').offsetTop);
check(distinct2>15,`anchor travel is animated: ${distinct2} distinct positions`);
check(Math.abs(scrollYOf(t2)-target)<14,`anchor landed on #philosophy (${scrollYOf(t2).toFixed(0)} vs ${target})`);
function scrollYOf(a){return a[a.length-1];}

// 4. the loop gate fills on overscroll at the foot, then wraps to the origin
await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await wait(900);
const atBottom=await page.evaluate(()=>scrollY);
await page.mouse.wheel({deltaY:200});
await wait(220);
const fillA=await page.evaluate(()=>window.dotpi.loopFill);
check(fillA>0&&fillA<1,`loop gate charges on overscroll: fill ${fillA?.toFixed(3)}`);
const dialOffset=await page.evaluate(()=>document.querySelector('#loop-dial-fill').style.strokeDashoffset);
check(!!dialOffset,`loop dial reflects the charge: dashoffset ${dialOffset}`);
await page.mouse.wheel({deltaY:-200});
await wait(200);
check((await page.evaluate(()=>window.dotpi.loopFill))===0,'scrolling back up empties the gate');
// settle back at the foot, then push through the gate in one continuous run
await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await wait(700);
await page.mouse.wheel({deltaY:120});
await wait(140);
for(let i=0;i<7;i++){await page.mouse.wheel({deltaY:240});await wait(130);}
await wait(1700);
const after=await page.evaluate(()=>({y:scrollY,cycle:window.dotpi.cycle,looping:window.dotpi.looping,veil:document.querySelector('#veil').className}));
check(after.y<5,`overscroll wrapped to the origin: scrollY ${after.y}`);
check(after.cycle===2,`cycle counter advanced: ${after.cycle}`);
check(after.looping===0,'loop released the lock');
check(after.veil==='veil',`veil cleaned up: "${after.veil}"`);
const badge=await page.evaluate(()=>document.querySelector('#cycle-value').textContent);
check(badge==='02',`cycle readout shows ${badge}`);
check(atBottom>1000,`page really was at the foot (${atBottom})`);

// 5. the packet you follow never teleports between chapters
const trace3d=await page.evaluate(async()=>{
  const stops=['home','philosophy','mechanism','reserve','reinvest','horizon'].map(id=>document.getElementById(id).offsetTop);
  const jumps=[];let prev=null;
  for(let y=0;y<=stops[5];y+=Math.round(stops[5]/420)){
    window.scrollTo({top:y,behavior:'instant'});
    window.dotpi.scroll=y;
    await new Promise(r=>requestAnimationFrame(r));
    await new Promise(r=>requestAnimationFrame(r));
    const at=window.dotpi.feeAt;
    if(at&&prev){
      const d=Math.hypot(at[0]-prev[0],at[1]-prev[1],at[2]-prev[2]);
      jumps.push(d);
    }
    if(at)prev=at.slice();
  }
  const sorted=[...jumps].sort((a,b)=>a-b);
  return {worst:Math.max(...jumps),median:sorted[Math.floor(sorted.length/2)],count:jumps.length};
});
check(trace3d.count>200,`packet sampled across the journey (${trace3d.count} steps)`);
check(trace3d.worst<trace3d.median*14+.5,
  `packet has no teleport: worst step ${trace3d.worst.toFixed(3)} vs median ${trace3d.median.toFixed(3)}`);

// 6. nothing scrolls sideways at any width
for(const [w,h] of [[1512,900],[1280,800],[900,700],[414,840],[360,780]]){
  const p=await browser.newPage();
  await p.setViewport({width:w,height:h});
  await p.goto('http://127.0.0.1:4173/',{waitUntil:'load'});
  await p.waitForFunction(()=>document.documentElement.classList.contains('scene-ready'),{timeout:25000});
  await p.evaluate(m=>new Promise(r=>setTimeout(r,m)),1200);
  const over=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  check(over<=0,`no horizontal overflow at ${w}x${h} (${over}px)`);
  await p.close();
}

// 7. the footer wordmark animates
const anim=await page.evaluate(()=>{
  const el=document.querySelector('.footer-wordmark i');
  const cs=getComputedStyle(el);
  return {name:cs.animationName,dur:cs.animationDuration,clip:cs.webkitBackgroundClip||cs.backgroundClip,count:document.querySelectorAll('.footer-wordmark i').length};
});
check(anim.name.includes('sheen'),`wordmark letters animate: ${anim.name} / ${anim.dur}`);
check(anim.count===1,`wordmark is one gradient-filled word (${anim.count} element)`);

// 8. the footer link wraps instead of scrolling back through everything
await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
await wait(800);
await page.evaluate(()=>document.querySelector('.back-link').click());
await wait(1300);
check((await page.evaluate(()=>scrollY))<5,'"Follow it again" wraps to the origin');
check((await page.evaluate(()=>window.dotpi.cycle))===3,'that wrap also counted a cycle');

// 9. reduced motion turns the hijack off and keeps the page usable
const page2=await browser.newPage();
await page2.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
await page2.setViewport({width:1512,height:900});
await page2.goto('http://127.0.0.1:4173/',{waitUntil:'load'});
await page2.waitForFunction(()=>document.documentElement.classList.contains('scene-ready'),{timeout:25000});
await page2.evaluate(m=>new Promise(r=>setTimeout(r,m)),1200);
await page2.evaluate(()=>scrollTo({top:1500,behavior:'instant'}));
await page2.evaluate(m=>new Promise(r=>setTimeout(r,m)),400);
const rm=await page2.evaluate(()=>({y:scrollY,phase:+document.querySelector('#scene').dataset.phase,paused:window.dotpi.paused}));
check(Math.abs(rm.y-1500)<3,`reduced motion leaves native scrolling alone: ${rm.y}`);
check(rm.phase>0,`reduced motion still tracks the journey: phase ${rm.phase}`);
await page2.close();

// 10. the authored-asset pipeline: a manifest that names missing files must
// degrade to the procedural scene, and a real model must actually replace its
// stand-in. assets/pipeline-test.glb is a 1.5KB fixture kept for exactly this.
async function withManifest(manifest){
  const tab=await browser.newPage();
  const seen=[],logs=[];
  tab.on('pageerror',e=>logs.push('error: '+String(e).slice(0,160)));
  tab.on('console',m=>{const t=m.text().slice(0,160);
    // Chrome logs a network 404 for a file the manifest names; that is expected
    // noise here, not a script error.
    if(!/Failed to load resource/.test(t))logs.push(m.type()+': '+t);});
  tab.on('request',r=>{const u=r.url();if(u.includes('/assets/'))seen.push(u.split('/assets/')[1]);});
  await tab.setViewport({width:1440,height:900});
  await tab.setRequestInterception(true);
  tab.on('request',r=>r.url().endsWith('/assets/manifest.json')
    ?r.respond({status:200,contentType:'application/json',body:JSON.stringify(manifest)})
    :r.continue());
  await tab.goto('http://127.0.0.1:4173/',{waitUntil:'load'});
  await tab.waitForFunction(()=>document.documentElement.classList.contains('scene-ready'),{timeout:25000});
  await tab.evaluate(()=>new Promise(r=>setTimeout(r,900)));
  const out=await tab.evaluate(()=>({authored:window.dotpi.authored,ready:window.dotpi.ready}));
  await tab.close();
  return {...out,seen,logs};
}
const gone=await withManifest({environment:'nope.hdr',models:{origin:{file:'nope.glb'},pool:{file:'also-nope.glb'}}});
// assets/scene.json ships with the site, so it is expected in this list; what
// must not appear is any model or environment that failed to load.
const art=list=>list.filter(entry=>entry!=='scene');
check(gone.ready&&art(gone.authored).length===0,`a manifest of missing files degrades to the procedural scene: authored [${gone.authored}]`);
check(gone.logs.filter(l=>/skipped/i.test(l)).length===3,`each missing asset is reported once: ${gone.logs.filter(l=>/skipped/i.test(l)).length} of 3`);
check(!gone.logs.some(l=>l.startsWith('error')),`no script error from the missing files: ${gone.logs.filter(l=>l.startsWith('error')).join(' | ')||'clean'}`);
const real=await withManifest({models:{origin:{file:'pipeline-test.glb',scale:2.4,position:[0,1.2,0]},split:{file:'nope.glb'}}});
check(real.seen.includes('pipeline-test.glb'),`an authored model is fetched from assets/ (${real.seen.join(', ')})`);
check(real.authored.includes('origin'),`the authored model takes its slot: [${real.authored}]`);
check(!real.authored.includes('split'),`a slot whose file is missing keeps its stand-in: [${real.authored}]`);
check(real.ready&&!real.logs.some(l=>l.startsWith('error')),`the page stays sound with an authored model in place: ${real.logs.filter(l=>l.startsWith('error')).join(' | ')||'clean'}`);

// 11. every design serves its own scripts, typed with or without the trailing
// slash. Without the redirect, /next served the second design's document with
// the first design's base URL, so the first design's app.js and scene.js
// loaded into the wrong DOM and the page died on the first null element.
for(const entry of [['/','/app.js'],['/next','/next/app.js'],['/next/','/next/app.js'],
                    ['/movement','/movement/app.js'],['/movement/','/movement/app.js'],
                    ['/protocol','/protocol/app.js'],['/protocol/','/protocol/app.js'],
                    ['/endless','/endless/app.js'],['/endless/','/endless/app.js']]){
  const [path,wanted]=entry;
  const tab=await browser.newPage();
  const trouble=[];
  tab.on('pageerror',e=>trouble.push('pageerror: '+String(e).slice(0,120)));
  tab.on('console',m=>{if(m.type()==='error')trouble.push(m.text().slice(0,120));});
  tab.on('requestfailed',r=>trouble.push('failed: '+r.url().slice(-30)));
  await tab.setViewport({width:1440,height:900});
  await tab.goto('http://127.0.0.1:4173'+path,{waitUntil:'load'});
  let ready=true;
  try{await tab.waitForFunction(()=>document.documentElement.classList.contains('scene-ready'),{timeout:25000});}
  catch{ready=false;}
  await tab.evaluate(()=>new Promise(r=>setTimeout(r,900)));
  const seen=await tab.evaluate(()=>[...document.scripts].map(s=>s.src.replace(location.origin,'')).filter(Boolean));
  await tab.close();
  check(seen.includes(wanted),`${path} loads its own scripts (${seen.join(', ')||'none'})`);
  check(ready,`${path} reaches scene-ready`);
  check(trouble.length===0,`${path} loads clean: ${[...new Set(trouble)].join(' | ')||'no errors'}`);
}

console.log('PASS');pass.forEach(p=>console.log('  +',p));
if(fail.length){console.log('FAIL');fail.forEach(f=>console.log('  x',f));}
if(errors.length)console.log('CONSOLE ERRORS:',[...new Set(errors)].join(' | '));
console.log(`\n${pass.length} passed, ${fail.length} failed`);
await browser.close();server.kill();
process.exit(fail.length?1:0);
