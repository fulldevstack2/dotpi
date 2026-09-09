'use strict';
(() => {
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const stacked=()=>matchMedia('(max-width: 900px)').matches;

  // The scene reads this and nothing else.
  const state=window.dotpi={
    ready:false,paused:reduced.matches,slow:false,trace:0,reserve:0,
    allocation:.5,phase:0,cycle:1
  };

  /* ------------------------------------------------------------------- rail
     Native scroll is left completely alone — no wheel interception, no
     hijacking, so the scrollbar, keyboard paging, find-in-page and anchors all
     behave. What is damped is the strip: the transform chases the real scroll
     position on a spring, which is what makes a notched wheel read as a glide
     instead of five jumps. */
  const rail=$('#rail'),track=$('#track');
  const panels=$$('[data-panel]');
  const links=$$('[data-index]');
  const last=panels.length-1;
  let target=0,shown=0,frame=0;

  function progress(){
    if(stacked())return current();
    const top=rail.offsetTop;
    const span=rail.offsetHeight-innerHeight;
    return span>0?clamp((scrollY-top)/span):0;
  }
  // When the panels are stacked the strip does not exist, so the active panel
  // is whichever one is closest to the middle of the viewport.
  function current(){
    let best=0,bestGap=Infinity;
    panels.forEach((panel,i)=>{
      const box=panel.getBoundingClientRect();
      const gap=Math.abs(box.top+box.height/2-innerHeight/2);
      if(gap<bestGap){bestGap=gap;best=i;}
    });
    return best/last;
  }

  const captions=[
    ['Whole','one fee, before anything happens to it'],
    ['Divided','a share is kept, the rest leaves the cycle'],
    ['Paired','the kept share buys two assets that trade together'],
    ['Held','the treasury owns the position, not the pool'],
    ['Returned','earnings can fund more liquidity, if there are trades']
  ];
  const nameEl=$('#stage-name'),noteEl=$('#stage-note');
  let shownCaption=-1;

  function paint(){
    const at=shown*last;
    state.phase=at;
    if(!stacked())track.style.transform='translate3d('+(-shown*(panels.length-1)*100).toFixed(4)+'vw,0,0)';
    const active=Math.round(at);
    links.forEach((link,i)=>{
      if(i===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    if(active!==shownCaption){
      shownCaption=active;
      nameEl.textContent=captions[active][0];
      noteEl.textContent=captions[active][1];
    }
  }

  function follow(now){
    frame=requestAnimationFrame(follow);
    const dt=Math.min(.05,(now-(follow.last||now))/1000||.016);
    follow.last=now;
    target=progress();
    // Frame-rate independent damping: the same curve at 60 and at 144.
    shown=reduced.matches?target:shown+(target-shown)*(1-Math.exp(-7.5*dt));
    if(Math.abs(target-shown)<.00015)shown=target;
    paint();
  }
  requestAnimationFrame(follow);
  addEventListener('resize',()=>{shown=target=progress();paint();});

  // A panel scrolled into view by the keyboard must not be dragged sideways by
  // the browser: the page scrolls to that panel's own segment instead.
  track.addEventListener('focusin',event=>{
    if(stacked())return;
    const panel=event.target.closest('[data-panel]');
    if(!panel)return;
    const index=Number(panel.dataset.panel);
    const span=rail.offsetHeight-innerHeight;
    const wanted=rail.offsetTop+span*(index/last);
    if(Math.abs(scrollY-wanted)>innerHeight*.2)scrollTo({top:wanted,behavior:'instant'});
    track.scrollLeft=0;
  });
  // Anchors point at panels, which are inside a transformed strip, so they are
  // translated into a scroll position by hand.
  links.concat($$('.mark')).forEach(link=>{
    link.addEventListener('click',event=>{
      const id=link.getAttribute('href');
      if(!id||!id.startsWith('#'))return;
      const panel=document.querySelector(id);
      if(!panel||!panel.dataset.panel||stacked())return;
      event.preventDefault();
      const span=rail.offsetHeight-innerHeight;
      scrollTo({top:rail.offsetTop+span*(Number(panel.dataset.panel)/last),behavior:reduced.matches?'instant':'smooth'});
    });
  });
  $('#restart').addEventListener('click',()=>{
    state.cycle+=1;
    scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'});
  });

  /* ---------------------------------------------------------------- loader */
  const bootBar=$('#boot-bar'),bootCount=$('#boot-count');
  let bootStep=0;
  const boot=fraction=>{
    if(fraction<=bootStep)return;
    bootStep=fraction;
    bootBar.style.transform='scaleX('+fraction.toFixed(3)+')';
    bootCount.textContent=String(Math.round(fraction*100)).padStart(3,'0');
  };
  state.boot=boot;
  boot(.1);
  document.fonts?.ready.then(()=>boot(.4));
  addEventListener('load',()=>boot(.62));
  const release=setTimeout(()=>{if(!state.ready)document.documentElement.classList.add('scene-ready');},9000);
  state.markReady=()=>{
    clearTimeout(release);boot(1);
    state.ready=true;
    requestAnimationFrame(()=>document.documentElement.classList.add('scene-ready'));
    $('#scene-status').textContent='Live';
    $('#send-fee').disabled=false;
  };
  state.markFailed=()=>{
    clearTimeout(release);boot(1);
    state.ready=false;
    document.documentElement.classList.remove('scene-ready');
    document.documentElement.classList.add('scene-failed');
    $('#scene-status').textContent='3D unavailable';
    $('#send-fee').disabled=true;
    $('#market-toggle').disabled=true;
  };

  /* -------------------------------------------------------------- controls */
  const allocation=$('#allocation'),allocationValue=$('#allocation-value');
  allocation.addEventListener('input',()=>{
    const kept=Number(allocation.value);
    state.allocation=kept/100;
    allocationValue.textContent=kept+' / '+(100-kept);
  });
  const feedback=$('#fee-feedback');
  $('#send-fee').addEventListener('click',()=>{
    state.trace+=1;
    feedback.textContent='One asset entered, the other left, and the pool kept a fee. Nothing was transacted.';
  });
  const answers=[
    'The marked positions belong to the proposed treasury. Ownership does not mean permanently locked or risk-free.',
    'Pools with suitable liquidity and activity. The initial assets, venues and position limits have not been selected.',
    'Treasury addresses and positions should be public at launch. No live contracts are published yet.'
  ];
  const answer=$('#reserve-answer');
  state.selectReserve=index=>{
    state.reserve=index;
    $$('[data-reserve]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    answer.textContent=answers[index];
  };
  $$('[data-reserve]').forEach((button,i)=>button.addEventListener('click',()=>state.selectReserve(i)));

  const marketToggle=$('#market-toggle'),marketFeedback=$('#market-feedback');
  marketToggle.addEventListener('click',()=>{
    state.slow=!state.slow;
    marketToggle.setAttribute('aria-pressed',String(state.slow));
    marketToggle.querySelector('span').textContent=state.slow?'Resume trading':'Slow the trading';
    marketFeedback.textContent=state.slow
      ?'Fewer swaps pass through, so fewer fees return. The position stays owned.'
      :'Activity drives fees. The pool is not a guaranteed return.';
  });
  const motion=$('#motion');
  const paintMotion=()=>{
    motion.querySelector('b').textContent=state.paused?'off':'on';
    motion.setAttribute('aria-pressed',String(state.paused));
  };
  motion.addEventListener('click',()=>{state.paused=!state.paused;paintMotion();});
  paintMotion();

  /* ----------------------------------------------------------------- sound
     Synthesised locally, never autoplayed, and stopped when the tab is hidden.
     One low tone whose filter follows the panel, so it moves with the page. */
  const sound=$('#sound');
  let audio=null,gain=null,filter=null;
  sound.addEventListener('click',async()=>{
    if(audio){
      audio.close();audio=null;
      sound.querySelector('b').textContent='off';
      sound.setAttribute('aria-pressed','false');
      return;
    }
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    audio=new Context();
    await audio.resume().catch(()=>{});
    gain=audio.createGain();gain.gain.value=0;
    filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=400;
    const a=audio.createOscillator(),b=audio.createOscillator();
    a.type=b.type='sine';a.frequency.value=55;b.frequency.value=82.5;
    a.connect(filter);b.connect(filter);filter.connect(gain);gain.connect(audio.destination);
    a.start();b.start();
    gain.gain.linearRampToValueAtTime(.05,audio.currentTime+1.2);
    sound.querySelector('b').textContent='on';
    sound.setAttribute('aria-pressed','true');
  });
  const tick=()=>{
    if(filter)filter.frequency.value=300+state.phase*260;
    if(gain)gain.gain.value=document.hidden?0:(state.paused?.012:.05);
    setTimeout(tick,140);
  };
  tick();
  document.addEventListener('visibilitychange',()=>{if(gain)gain.gain.value=document.hidden?0:.05;});

  dispatchEvent(new Event('dotpi-ui-ready'));
})();
