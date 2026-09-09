'use strict';
(() => {
  const $=s=>document.querySelector(s);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const state=window.dotpi={ready:false,paused:reduced.matches,slow:false,trace:0,reserve:0,allocation:.5,phase:0};
  const steps=[...document.querySelectorAll('[data-step]')];
  const span=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight);
  let shown=0,at=0,mark=0;
  const follow=now=>{
    requestAnimationFrame(follow);
    const dt=Math.min(.05,(now-mark)/1000||.016);mark=now;
    at=steps.length>1?(scrollY/span())*(steps.length-1):0;
    shown=reduced.matches?at:shown+(at-shown)*(1-Math.exp(-7.5*dt));
    state.phase=shown;
  };
  requestAnimationFrame(follow);
  const bootCount=$('#boot-count');
  let step=0;
  state.boot=f=>{if(f>step){step=f;bootCount.textContent=String(Math.round(f*100)).padStart(3,'0');}};
  state.boot(.1);
  const release=setTimeout(()=>document.documentElement.classList.add('scene-ready'),9000);
  state.markReady=()=>{
    clearTimeout(release);state.boot(1);state.ready=true;
    requestAnimationFrame(()=>document.documentElement.classList.add('scene-ready'));
    $('#scene-status').textContent='Live';
  };
  state.markFailed=()=>{clearTimeout(release);document.documentElement.classList.add('scene-failed');$('#scene-status').textContent='3D unavailable';};
  state.selectReserve=i=>{state.reserve=i;};
  const motion=$('#motion');
  motion.addEventListener('click',()=>{
    state.paused=!state.paused;
    motion.querySelector('b').textContent=state.paused?'off':'on';
    motion.setAttribute('aria-pressed',String(state.paused));
  });
  dispatchEvent(new Event('dotpi-ui-ready'));
})();
