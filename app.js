'use strict';
(() => {
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const state=window.dotpi={ready:false,paused:reduced.matches,slow:false,trace:0,reserve:0,allocation:.5,cycle:1,scroll:scrollY,loopFill:0,looping:0};

  /* ---------------------------------------------------------------- scrolling
     The camera follows one damped scroll value instead of raw wheel steps, so a
     notched mouse wheel reads as a glide rather than a series of jumps. The
     native scrollbar, anchors and keyboard paging all keep working because the
     page is still really scrolled - only the position is smoothed. */
  const scroller={target:scrollY,current:scrollY,applied:scrollY,active:!reduced.matches,travel:null};
  const maxScroll=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight);
  const LOOP_CAPACITY=780;
  const modal=()=>$('#navigation').open;

  function push(delta){
    // While the loop is wrapping, input is held so the origin is actually seen.
    if(!scroller.active||modal()||state.looping)return;
    scroller.travel=null;
    const max=maxScroll(),raw=scroller.target+delta;
    // Charge only once the target is already pinned to the foot, so a single
    // overshooting notch lands at the bottom instead of starting the loop.
    if(raw>max&&scroller.target>=max-.5)gate((raw-max)/LOOP_CAPACITY);
    else if(delta<0)gate(-1);
    // The target stays within reach of the camera, so a fast flick still reads
    // as travel rather than as a cut.
    const lead=innerHeight*1.15;
    scroller.target=clamp(Math.max(scroller.current-lead,Math.min(scroller.current+lead,raw)),0,max);
  }
  function travelTo(position,duration){
    const max=maxScroll(),to=clamp(position,0,max);
    if(!scroller.active){scrollTo(0,to);scroller.target=scroller.current=to;return;}
    const span=Math.abs(to-scroller.current);
    scroller.travel={from:scroller.current,to,elapsed:0,duration:duration??clamp(.5+span/innerHeight*.16,.55,1.35)};
    scroller.target=to;
  }
  addEventListener('wheel',event=>{
    if(!scroller.active)return;
    if(event.ctrlKey||event.target.closest?.('dialog'))return;
    event.preventDefault();
    const scale=event.deltaMode===1?16:event.deltaMode===2?innerHeight:1;
    const notch=Math.max(-innerHeight*.55,Math.min(innerHeight*.55,event.deltaY*scale));
    push(notch*.66);
  },{passive:false});
  addEventListener('keydown',event=>{
    if(!scroller.active||event.defaultPrevented||modal()||event.metaKey||event.ctrlKey||event.altKey)return;
    const tag=event.target.tagName;
    if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||event.target.isContentEditable)return;
    const interactive=tag==='BUTTON'||tag==='A'||tag==='SUMMARY'||tag==='DETAILS';
    const page=innerHeight*.85;
    const moves={PageDown:page,PageUp:-page,ArrowDown:120,ArrowUp:-120,End:maxScroll(),Home:-maxScroll()};
    if(event.key===' '&&!interactive){event.preventDefault();push(event.shiftKey?-page:page);return;}
    if(!(event.key in moves))return;
    if(event.key==='Home'||event.key==='End'){event.preventDefault();travelTo(event.key==='End'?maxScroll():0);return;}
    event.preventDefault();push(moves[event.key]);
  });
  // Touch keeps its native momentum; only the loop gate listens in.
  let touchY=0;
  addEventListener('touchstart',event=>{touchY=event.touches[0].clientY;},{passive:true});
  addEventListener('touchmove',event=>{
    const y=event.touches[0].clientY,delta=touchY-y;touchY=y;
    if(delta>0&&scrollY>=maxScroll()-4)gate(delta/LOOP_CAPACITY);else if(delta<0)gate(-1);
  },{passive:true});
  addEventListener('scroll',()=>{
    if(!scroller.active){scroller.target=scroller.current=state.scroll=scrollY;return;}
    if(Math.abs(scrollY-scroller.applied)>3){scroller.travel=null;scroller.target=scroller.current=scrollY;}
  },{passive:true});
  addEventListener('resize',()=>{scroller.target=clamp(scroller.target,0,maxScroll());});
  reduced.addEventListener('change',event=>{
    scroller.active=!event.matches;state.paused=event.matches;motion();
    document.documentElement.style.scrollBehavior=scroller.active?'auto':'';
  });
  if(scroller.active)document.documentElement.style.scrollBehavior='auto';

  /* ------------------------------------------------------------------- looping
     The journey ends where it started. Overscrolling at the foot fills a gate;
     when it fills, the page wraps to the origin behind a short veil while the
     camera is already sitting in its opening pose, so the cut is invisible. */
  const veil=$('#veil'),dial=$('#loop-dial-fill'),gateEl=$('#loop-gate');
  const dialLength=2*Math.PI*19;
  dial.style.strokeDasharray=String(dialLength);
  function gate(pushed){
    if(state.looping)return;
    const next=pushed<0?0:clamp(state.loopFill+pushed);
    if(next===state.loopFill)return;
    state.loopFill=next>=1?0:next;
    dial.style.strokeDashoffset=String(dialLength*(1-state.loopFill));
    gateEl.classList.toggle('charging',state.loopFill>.02);
    if(next>=1)runLoop();
  }
  function runLoop(){
    if(state.looping)return;
    state.looping=1;veil.classList.add('on');state.loopFill=0;
    dial.style.strokeDashoffset=String(dialLength);gateEl.classList.remove('charging');
    // Whatever triggered the wrap is now scrolled away, so its focus ring must
    // not be left behind at the origin.
    const trigger=document.activeElement;
    if(trigger&&trigger!==document.body&&typeof trigger.blur==='function')trigger.blur();
    setTimeout(()=>{
      scrollTo(0,0);scroller.target=scroller.current=scroller.applied=state.scroll=0;scroller.travel=null;
      state.cycle++;$('#cycle-value').textContent=String(state.cycle).padStart(2,'0');
      history.replaceState(null,'','#home');
      $('#hero-title').setAttribute('tabindex','-1');$('#hero-title').focus({preventScroll:true});
      state.onLoop?.();
      veil.classList.add('reveal');
      setTimeout(()=>{veil.classList.remove('on','reveal');state.looping=0;},760);
    },reduced.matches?0:260);
  }
  state.runLoop=runLoop;
  gateEl.addEventListener('click',runLoop);
  $$('a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
    const id=link.getAttribute('href').slice(1),el=document.getElementById(id);
    if(!el)return;
    event.preventDefault();
    history.replaceState(null,'','#'+id);
    if(id==='home'&&scrollY>innerHeight*1.4){runLoop();return;}
    travelTo(el.getBoundingClientRect().top+scrollY);
    const focusTarget=el.querySelector('h1,h2')||el;
    focusTarget.setAttribute('tabindex','-1');focusTarget.focus({preventScroll:true});
  }));

  /* ------------------------------------------------------------------ readouts
     These are narrative states, not fabricated economic metrics. */
  const readouts=$$('.readout');
  const shown={};
  const write=(id,value)=>{const el=$('#'+id);if(shown[id]!==value){shown[id]=value;el.textContent=value;}};
  const bar=(id,value)=>{const el=$('#'+id),v=(value*100).toFixed(1)+'%';if(shown[id]!==v){shown[id]=v;el.style.transform='scaleX('+value.toFixed(3)+')';}};
  state.report=data=>{
    $('#nav-progress').style.transform='scaleY('+data.progress.toFixed(4)+')';
    bar('kept-bar',data.kept);bar('depth-bar',data.depth);bar('sealed-bar',data.sealed/3);
    bar('loop-bar',data.loop);
    const active=Math.round(data.phase);
    const live=active>0&&active<5&&Math.abs(data.phase-active)<.34;
    readouts.forEach(el=>el.classList.toggle('live',live&&Number(el.dataset.readout)===active));
    document.documentElement.classList.toggle('hud',live);
  };
  // The closing section is ordinary document flow, so it gets an ordinary reveal.
  // Nothing may stay hidden for good, so reaching the foot reveals the rest.
  const revealed=$$('.horizon>div,.development-copy>*');
  revealed.forEach(el=>el.classList.add('reveal-up'));
  const revealAll=()=>revealed.forEach(el=>el.classList.add('shown'));
  if(!reduced.matches&&'IntersectionObserver'in window){
    const watcher=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.add('shown');watcher.unobserve(entry.target);}
    }),{rootMargin:'0px 0px -16% 0px'});
    revealed.forEach((el,i)=>{el.style.transitionDelay=(i%4*.08).toFixed(2)+'s';watcher.observe(el);});
    addEventListener('scroll',()=>{if(scrollY>=maxScroll()-2)revealAll();},{passive:true});
  }else revealAll();

  /* ----------------------------------------------------------------- controls */
  $('#allocation').addEventListener('input',event=>{
    state.allocation=Number(event.target.value)/100;
    $('#allocation-value').textContent=event.target.value+'% retained';
    event.target.style.setProperty('--allocation',event.target.value+'%');
  });
  const reserveAnswers=[
    'The π-marked positions belong to the proposed treasury. Ownership does not mean permanently locked or risk-free.',
    'Pools with suitable liquidity and activity. The initial assets, venues and position limits have not been selected.',
    'Treasury addresses and positions should be public at launch. No live contracts are published yet.'
  ];
  let answerTimer;
  state.selectReserve=index=>{
    if(state.reserve===index&&$('#reserve-answer').textContent===reserveAnswers[index])return;
    state.reserve=index;state.reserveAt=performance.now();
    $$('[data-reserve]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    // The answer crosses over instead of being swapped under the reader.
    const answer=$('#reserve-answer');
    answer.classList.add('turning');
    clearTimeout(answerTimer);
    answerTimer=setTimeout(()=>{answer.textContent=reserveAnswers[index];answer.classList.remove('turning');},reduced.matches?0:300);
  };
  $$('[data-reserve]').forEach((button,i)=>button.addEventListener('click',()=>state.selectReserve(i)));
  const nav=$('#navigation');
  $('.menu-toggle').addEventListener('click',()=>nav.showModal());
  $('#menu-close').addEventListener('click',()=>nav.close());
  nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>nav.close()));
  function motion(){
    document.documentElement.classList.toggle('motion-paused',state.paused);
    $('#motion').setAttribute('aria-pressed',String(state.paused));
    $('#motion').setAttribute('aria-label',state.paused?'Resume ambient motion':'Pause ambient motion');
    $('#motion span').textContent=state.paused?'off':'on';
  }
  $('#motion').addEventListener('click',()=>{state.paused=!state.paused;motion();});
  motion();
  let traceTimer;
  $('#send-fee').addEventListener('click',()=>{
    state.trace++;
    $('#fee-feedback').textContent='Asset A enters. Asset B leaves. A small fee remains with the pool. No transaction is sent.';
    $('.swap-receipt').classList.remove('tracing');void $('.swap-receipt').offsetWidth;$('.swap-receipt').classList.add('tracing');
    clearTimeout(traceTimer);
    traceTimer=setTimeout(()=>{$('#fee-feedback').textContent='The asset balance changed. A fee stayed in the pool. You can trace another swap.';$('.swap-receipt').classList.remove('tracing');},5000);
  });
  $('#market-toggle').addEventListener('click',()=>{
    state.slow=!state.slow;
    $('#market-toggle').setAttribute('aria-pressed',String(state.slow));
    $('#market-toggle span').textContent=state.slow?'Restore trading activity':'Slow the trading';
    $('#market-feedback').textContent=state.slow?'Fewer swaps pass through. Fewer fees return. The position remains owned.':'Activity drives fees. The pool is not a guaranteed return.';
  });
  // The loader reports real progress and always releases, even if the scene
  // never reports ready.
  const bootBar=$('#boot-bar');
  let bootStep=0;
  const boot=fraction=>{if(fraction>bootStep){bootStep=fraction;bootBar.style.transform='scaleX('+fraction.toFixed(3)+')';}};
  // The scene reports real asset progress through this.
  state.boot=boot;
  boot(.14);
  document.fonts?.ready.then(()=>boot(.42));
  addEventListener('load',()=>boot(.6));
  const bootTimeout=setTimeout(()=>{if(!state.ready)document.documentElement.classList.add('scene-ready');},9000);
  state.markReady=()=>{
    clearTimeout(bootTimeout);boot(1);
    state.ready=true;
    requestAnimationFrame(()=>document.documentElement.classList.add('scene-ready'));
    $('#scene-status').textContent='Illustrated flow';$('#send-fee').disabled=false;
  };
  state.markFailed=()=>{
    clearTimeout(bootTimeout);boot(1);
    state.ready=false;document.documentElement.classList.remove('scene-ready');document.documentElement.classList.add('scene-failed');
    $('#scene-status').textContent='3D unavailable';$('#send-fee').disabled=true;$('#market-toggle').disabled=true;
  };

  /* -------------------------------------------------------------------- audio */
  let audio,gain,soundOn=false;
  $('#sound').addEventListener('click',async()=>{
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)throw Error('Unsupported');
      if(!audio){
        audio=new Audio();gain=audio.createGain();gain.gain.value=0;gain.connect(audio.destination);
        [55,82.41,110,164.81].forEach((frequency,i)=>{
          const oscillator=audio.createOscillator(),volume=audio.createGain();oscillator.frequency.value=frequency;oscillator.detune.value=i%2?3:-3;
          volume.gain.value=i===0?.3:.10;oscillator.connect(volume);volume.connect(gain);oscillator.start();
        });
      }
      await audio.resume();soundOn=!soundOn;gain.gain.setTargetAtTime(soundOn?.10:0,audio.currentTime,.6);
      $('#sound').setAttribute('aria-pressed',String(soundOn));$('#sound').setAttribute('aria-label',soundOn?'Disable ambient sound':'Enable ambient sound');
      $('#sound span').textContent=soundOn?'on':'off';
    }catch{$('#sound').textContent='Sound unavailable';$('#sound').disabled=true;}
  });
  document.addEventListener('visibilitychange',()=>{if(audio&&gain)gain.gain.setTargetAtTime(soundOn&&!document.hidden?.10:0,audio.currentTime,.3);});

  /* ------------------------------------------------------------- follow scroll
     One loop owns the smoothed position, and the scene reads it, so the copy
     and the camera never disagree about where the journey is. */
  let previous=0;
  function follow(now){
    requestAnimationFrame(follow);
    const dt=Math.min((now-previous)/1000||.016,.05);previous=now;
    if(document.hidden)return;
    if(!scroller.active){state.scroll=scrollY;return;}
    if(scroller.travel){
      const t=scroller.travel;t.elapsed+=dt;
      const p=clamp(t.elapsed/t.duration),eased=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
      scroller.current=t.from+(t.to-t.from)*eased;
      if(p>=1)scroller.travel=null;
    }else{
      const gap=scroller.target-scroller.current;
      scroller.current=Math.abs(gap)<.12?scroller.target:scroller.current+gap*(1-Math.exp(-5.1*dt));
    }
    if(Math.abs(scroller.current-scroller.applied)>.05){
      scroller.applied=scroller.current;scrollTo(0,scroller.current);
    }
    state.scroll=scroller.current;
  }
  requestAnimationFrame(follow);
  dispatchEvent(new Event('dotpi-ui-ready'));
})();
