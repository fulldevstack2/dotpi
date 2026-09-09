'use strict';
(() => {
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;

  /* The scene reads this and nothing else. `beat` is continuous, so every
     visual state is scrubbed by the scroll rather than triggered by it. */
  const state=window.dotpi={
    ready:false,paused:reduced.matches,beat:0,kept:.5,trade:0,quiet:false,cycle:1
  };

  /* --------------------------------------------------------------------- beats
     Native scroll, untouched: the scrollbar, keyboard paging, find-in-page and
     anchors all keep working. What is damped is the value the scene reads, so a
     notched wheel arrives as a glide instead of six jumps. */
  // A scroll-driven story has to start at its start. With restoration left on,
  // every reload drops the reader wherever they were and the opening is never
  // seen — which is exactly what happened.
  if('scrollRestoration'in history)history.scrollRestoration='manual';
  addEventListener('load',()=>{if(!location.hash)scrollTo(0,0);});

  const beats=$$('.beat');
  // Scoped to the rail on purpose: the sections carry data-beat, the rail
  // carries data-rail, and nothing has to guess which it matched.
  const links=$$('.rail [data-rail]');
  const last=beats.length-1;
  const names=['The rent','The decision','The purchase','The deed','The yield','The ledger'];
  const headLabel=$('#head-label');
  const rail=$('.rail');
  const hero=$('.hero');
  let shown=0,mark=0,namedAt=-1;

  // Which beat is centred, as a continuous number. Measured between section
  // centres, not tops, so beat N is exactly when section N is in the middle of
  // the viewport — the scene's weights and the rail both depend on that.
  let centres=[];
  const remeasure=()=>{centres=beats.map(el=>el.offsetTop+el.offsetHeight/2);};
  function measure(){
    if(!centres.length)remeasure();
    const middle=scrollY+innerHeight/2;
    if(middle<=centres[0])return 0;
    if(middle>=centres[last])return last;
    for(let i=0;i<last;i++){
      if(middle<=centres[i+1]){
        const span=centres[i+1]-centres[i];
        return i+(span>0?clamp((middle-centres[i])/span):0);
      }
    }
    return last;
  }

  function paint(){
    state.beat=shown;
    const active=Math.round(shown);
    // How much of the opening is still on screen, and therefore whether the
    // reader is in a chapter at all. Both are computed first because
    // everything below reads them — referencing a const above its own
    // declaration throws once a frame and silently kills the whole function.
    state.intro=hero?clamp(1-scrollY/Math.max(1,hero.offsetHeight*.8)):0;
    const onHero=state.intro>.5;
    // How far each beat has arrived, as a number the stylesheet can use. The
    // headline wipe and the copy lift read this, so dragging the scrollbar
    // backwards un-reveals them exactly the way it revealed them.
    beats.forEach((beat,i)=>{
      const raw=clamp(1-Math.abs(shown-i)/.85);
      const arrived=raw*raw*(3-2*raw);
      beat.style.setProperty('--in',arrived.toFixed(3));
      // Rows and figures stagger, which needs a threshold rather than a ramp.
      const wasLive=beat.classList.contains('live');
      beat.classList.toggle('live',arrived>(wasLive?.3:.52));
    });
    // Only once the opening has gone: while it is up, no chapter is current,
    // because the reader is not in one yet.
    links.forEach((link,i)=>{
      if(!onHero&&i===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    // The rail marker slides to the active entry rather than jumping between
    // entries, measured off the real element so it cannot drift.
    const here=links[active];
    if(here&&rail)rail.style.setProperty('--at',here.offsetTop+here.offsetHeight/2+'px');
    if(rail)rail.classList.toggle('idle',onHero);
    if(onHero&&namedAt!==-2){
      namedAt=-2;
      headLabel.textContent='The thesis';
      root.classList.remove('hasKept');
    }
    if(!onHero&&active!==namedAt){
      namedAt=active;
      headLabel.textContent=names[active]??names[names.length-1];
      // Beat zero is the only one with nothing owned, so it is the only one
      // without the accent lit. The chrome carries the story too.
      root.classList.toggle('hasKept',active>=1);
    }
  }

  function follow(now){
    requestAnimationFrame(follow);
    const dt=Math.min(.05,(now-mark)/1000||.016);mark=now;
    glide(dt);
    const target=measure();
    shown=reduced.matches?target:shown+(target-shown)*(1-Math.exp(-8*dt));
    if(Math.abs(target-shown)<.0004)shown=target;
    paint();
  }
  requestAnimationFrame(follow);
  addEventListener('resize',()=>{remeasure();shown=measure();paint();});

  /* ------------------------------------------------------------------ scrolling
     The wheel is intercepted and accumulated into a target; one damped follower
     eases the real scroll position toward it every frame. A notched wheel then
     reads as a glide rather than as a stack of jumps, and because the page is
     genuinely scrolled, the scrollbar, keyboard paging, find-in-page, anchors
     and the accessibility tree all keep working exactly as they did.
     Touch keeps its own momentum and is never intercepted, and reduced motion
     hands scrolling back to the browser entirely. */
  const fine=matchMedia('(pointer: fine)');
  const smoothScroll=()=>!reduced.matches&&fine.matches;
  const limit=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight);
  let want=scrollY,have=scrollY;
  // Programmatic scrolling and CSS smooth scrolling fight each other, so the
  // stylesheet's own smoothing is off whenever this is running.
  const setBehaviour=()=>{root.style.scrollBehavior=smoothScroll()?'auto':'';};
  setBehaviour();
  fine.addEventListener?.('change',setBehaviour);
  addEventListener('wheel',event=>{
    if(!smoothScroll()||event.ctrlKey)return;
    event.preventDefault();
    // Lines and pages arrive in different units; normalise before accumulating.
    const scale=event.deltaMode===1?18:event.deltaMode===2?innerHeight:1;
    const notch=Math.max(-innerHeight*.55,Math.min(innerHeight*.55,event.deltaY*scale));
    want=clamp(want+notch*.72,0,limit());
  },{passive:false});
  // Anything else that scrolls the page — the scrollbar, a key, an anchor —
  // wins immediately, and the follower adopts wherever it left off.
  addEventListener('scroll',()=>{
    if(Math.abs(scrollY-have)>3)want=have=scrollY;
  },{passive:true});
  function glide(dt){
    if(!smoothScroll())return;
    const gap=want-have;
    if(Math.abs(gap)<.2){have=want;return;}
    have+=gap*(1-Math.exp(-9.5*dt));
    scrollTo(0,have);
  }
  // Rail and cue anchors ease to their target instead of teleporting.
  $$('.rail a, .hero-cue, .skip').forEach(link=>{
    link.addEventListener('click',event=>{
      const id=link.getAttribute('href');
      if(!id||!id.startsWith('#')||!smoothScroll())return;
      const target=document.querySelector(id);
      if(!target)return;
      event.preventDefault();
      want=clamp(target.offsetTop+target.offsetHeight/2-innerHeight/2,0,limit());
      if(link.classList.contains('skip'))target.focus?.({preventScroll:true});
    });
  });
  document.fonts?.ready.then(()=>{remeasure();});

  /* ------------------------------------------------------------------- the loop
     Overscrolling past the foot fills a gate rather than doing nothing. When it
     is full the page cuts back to the opening behind a short veil and the cycle
     count advances, so the last thing the reader does is the thing the
     mechanism is named after. Scrolling back up empties the gate. */
  const gateFill=$('#gate-fill'),cycleOut=$('#cycle'),veil=$('#veil');
  let charge=0,wrapping=false;
  const CHARGE=520;
  const showCharge=()=>{
    gateFill.style.transform='scale('+(charge/CHARGE).toFixed(3)+')';
  };
  const runAgain=()=>{
    if(wrapping)return;
    wrapping=true;charge=0;showCharge();
    state.cycle+=1;
    cycleOut.hidden=false;
    cycleOut.textContent=String(state.cycle).padStart(2,'0');
    root.classList.add('wrapping');
    // The veil covers the cut, so the return is a cut and not a lurch.
    setTimeout(()=>{
      want=have=0;scrollTo(0,0);shown=0;remeasure();
      setTimeout(()=>{root.classList.remove('wrapping');wrapping=false;},260);
    },reduced.matches?0:260);
  };
  const atFoot=()=>scrollY>=limit()-2;
  addEventListener('wheel',event=>{
    if(wrapping)return;
    if(event.deltaY>0&&atFoot()){
      charge=Math.min(CHARGE,charge+Math.abs(event.deltaY));
      showCharge();
      if(charge>=CHARGE)runAgain();
    }else if(event.deltaY<0){
      charge=Math.max(0,charge-Math.abs(event.deltaY)*1.6);
      showCharge();
    }
  },{passive:true});
  addEventListener('scroll',()=>{
    if(!atFoot()&&charge>0){charge=0;showCharge();}
  },{passive:true});
  $('#restart').addEventListener('click',runAgain);

  /* -------------------------------------------------------------------- loader
     The count is the brand — dotpi is a number, and an endless one — and the
     digits underneath are pi's own, running past while it loads. */
  const bootBar=$('#boot-bar'),bootCount=$('#boot-count'),bootNote=$('.boot-note');
  const digits=bootNote.textContent;
  let step=0,digitAt=0;
  const boot=fraction=>{
    if(fraction<=step)return;
    step=fraction;
    bootBar.style.transform='scaleX('+fraction.toFixed(3)+')';
    bootCount.textContent=String(Math.round(fraction*100));
  };
  state.boot=boot;
  boot(.08);
  const scroller=setInterval(()=>{
    digitAt=(digitAt+1)%digits.length;
    bootNote.textContent=digits.slice(digitAt)+digits.slice(0,digitAt);
  },90);
  document.fonts?.ready.then(()=>boot(.45));
  addEventListener('load',()=>boot(.7));
  const release=setTimeout(()=>{if(!state.ready)root.classList.add('scene-ready');},9000);
  const settle=()=>{clearInterval(scroller);bootNote.textContent=digits;};
  state.markReady=()=>{
    clearTimeout(release);boot(1);settle();
    state.ready=true;
    requestAnimationFrame(()=>root.classList.add('scene-ready'));
    $('#scene-status').textContent='Live';
    $('#trade').disabled=false;
  };
  state.markFailed=()=>{
    clearTimeout(release);boot(1);settle();
    state.ready=false;
    root.classList.remove('scene-ready');root.classList.add('scene-failed');
    $('#scene-status').textContent='Canvas unavailable';
    $('#trade').disabled=true;
  };

  /* ------------------------------------------------------------------ controls
     Three of them, one per beat that has a decision in it, and each changes
     what the scene does rather than what a caption says. */
  const split=$('#split'),keptOut=$('#split-kept'),paidOut=$('#split-out');
  const figure=$('.split-figure');
  let keptShown=Number(split.value);
  const setSplit=()=>{state.kept=Number(split.value)/100;};
  split.addEventListener('input',setSplit);
  setSplit();
  // The digits roll toward the handle. Tabular figures, so nothing shifts
  // sideways while they count.
  const rollSplit=()=>{
    requestAnimationFrame(rollSplit);
    const target=Number(split.value);
    keptShown+=(target-keptShown)*(reduced.matches?1:.18);
    if(Math.abs(target-keptShown)<.4)keptShown=target;
    const kept=Math.round(keptShown);
    if(keptOut.textContent!==String(kept)){
      keptOut.textContent=String(kept);
      paidOut.textContent=String(100-kept);
      figure.style.setProperty('--kept-width',String(kept));
    }
  };
  requestAnimationFrame(rollSplit);

  const tradeNote=$('#trade-note');
  $('#trade').addEventListener('click',()=>{
    state.trade+=1;
    tradeNote.textContent='A trade crossed the range. The fee went to the owner of the position, not to a liquidity provider being paid to stay. Illustration only.';
  });

  const quiet=$('#quiet'),quietNote=$('#quiet-note');
  quiet.addEventListener('click',()=>{
    state.quiet=!state.quiet;
    quiet.setAttribute('aria-pressed',String(state.quiet));
    quiet.querySelector('span').textContent=state.quiet?'Let it trade again':'Quiet the market';
    quietNote.textContent=state.quiet
      ? 'No trades crossing the range, so leg two earns nothing. The position is still owned — that part does not depend on volume.'
      : 'No trades, no fees. Ownership survives a quiet market; income does not.';
  });

  const motion=$('#motion');
  const paintMotion=()=>{
    motion.querySelector('b').textContent=state.paused?'off':'on';
    motion.setAttribute('aria-pressed',String(state.paused));
  };
  motion.addEventListener('click',()=>{state.paused=!state.paused;paintMotion();});
  paintMotion();

  dispatchEvent(new Event('dotpi-ui-ready'));
})();
