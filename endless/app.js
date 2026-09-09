'use strict';
(() => {
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
  const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;

  /*
    The scene reads this object and nothing else. `beat` and `turn` are both
    continuous, so every visual state is scrubbed by the scroll rather than
    triggered by it: dragging the scrollbar backwards un-runs the page exactly
    the way scrolling ran it.

    `turn` is the honest number on this page. It is the fraction of one
    revolution the camera has travelled around the ring, and the orbit readout
    in the corner prints it in degrees. Everything else that looks like a
    figure is a dash, because nothing is deployed.
  */
  const state=window.dotpi={
    ready:false,paused:reduced.matches,
    beat:0,turn:0,intro:1,cycle:1,
    pointer:{x:0,y:0},pointerLive:false,
  };

  /* ------------------------------------------------------------ kinetic type
     Each display line is masked and rises out of its own box. Splitting on the
     authored <br> keeps the inline <em> markup intact, so the accent word
     stays an accent word. */
  $$('[data-kinetic]').forEach(el=>{
    el.innerHTML=el.innerHTML
      .split(/<br\s*\/?>/i)
      .map(line=>`<span class="line"><span class="line-in">${line}</span></span>`)
      .join('');
  });

  /* ------------------------------------------------------------------- beats
     Native scroll, untouched: the scrollbar, keyboard paging, find-in-page and
     anchors all keep working. What is damped is the value the scene reads. */
  if('scrollRestoration'in history)history.scrollRestoration='manual';
  addEventListener('load',()=>{if(!location.hash)scrollTo(0,0);});

  const beats=$$('.beat');
  const links=$$('.rail [data-rail]');
  const last=beats.length-1;
  const names=['Renting','The fee','Buying','The deed','The return','Side by side','The ledger'];
  const headLabel=$('#head-label');
  const rail=$('.rail');
  const hero=$('.hero');
  const hudOrbit=$('#hud-orbit');
  let shown=0,mark=0,namedAt=-1,orbitShown=-1;

  /* Which beat is centred, as a continuous number. Measured between section
     centres rather than tops, so beat N is exactly when section N is in the
     middle of the viewport — the scene's weights and the rail both depend on
     that agreeing with what the reader sees. */
  let centres=[];
  const remeasure=()=>{centres=beats.map(el=>el.offsetTop+el.offsetHeight/2);};
  const limit=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight);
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
    // One revolution over the whole document, so the ring is back at its
    // opening bearing by the time the footer is on screen.
    state.turn=clamp(scrollY/limit());
    const active=Math.round(shown);
    state.intro=hero?clamp(1-scrollY/Math.max(1,hero.offsetHeight*.8)):0;
    const onHero=state.intro>.5;

    // How far each beat has arrived, as a number the stylesheet can use.
    beats.forEach((beat,i)=>{
      const raw=clamp(1-Math.abs(shown-i)/.85);
      const arrived=raw*raw*(3-2*raw);
      beat.style.setProperty('--in',arrived.toFixed(3));
    });

    // Only once the opening has gone: while it is up, no chapter is current,
    // because the reader is not in one yet.
    links.forEach((link,i)=>{
      if(!onHero&&i===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    if(rail)rail.classList.toggle('idle',onHero);

    if(onHero&&namedAt!==-2){
      namedAt=-2;
      headLabel.textContent='The thesis';
      root.classList.remove('hasKept');
    }
    if(!onHero&&active!==namedAt){
      namedAt=active;
      headLabel.textContent=names[active]??names[names.length-1];
      // Beat 00 is the only one with nothing owned, so it is the only one with
      // the accent unlit. The chrome carries the argument too.
      root.classList.toggle('hasKept',active>=2);
    }

    /* Beats 05 and 06 are a comparison grid and a ledger. Those have to be
       read, and a lit ring behind a table is noise on it — so the stage takes
       a flat dim for exactly those two, and it lifts again for the closing
       frame, where the whole point is watching the ring arrive back home. */
    const wide=smoothstep(4.5,5.3,shown)*(1-smoothstep(.93,.99,state.turn));
    root.style.setProperty('--veil',(wide*.78).toFixed(3));

    // Tabular mono, zero-padded, so the readout never changes width as it
    // counts up and nothing beside it shifts.
    const degrees=Math.round(state.turn*360);
    if(degrees!==orbitShown){
      orbitShown=degrees;
      hudOrbit.textContent=String(degrees).padStart(3,'0')+'°';
    }
  }

  function follow(now){
    requestAnimationFrame(follow);
    const dt=Math.min(.05,(now-mark)/1000||.016);mark=now;
    bootFrame(dt);
    glide(dt);
    const at=measure();
    shown=reduced.matches?at:shown+(at-shown)*(1-Math.exp(-8*dt));
    if(Math.abs(at-shown)<.0004)shown=at;
    paint();
  }
  requestAnimationFrame(follow);
  addEventListener('resize',()=>{remeasure();shown=measure();paint();});

  /* --------------------------------------------------------------- scrolling
     The wheel is intercepted and accumulated into a target; one damped
     follower eases the real scroll position toward it every frame. A notched
     wheel then reads as a glide rather than a stack of jumps, and because the
     page is genuinely scrolled the scrollbar, keyboard paging, find-in-page,
     anchors and the accessibility tree all keep working. Touch keeps its own
     momentum and is never intercepted; reduced motion hands scrolling back to
     the browser entirely. */
  const fine=matchMedia('(pointer: fine)');
  const smoothScroll=()=>!reduced.matches&&fine.matches;
  let want=scrollY,have=scrollY;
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
  // Anything else that scrolls the page wins immediately, and the follower
  // adopts wherever it left off.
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
  $$('.rail a, .hero-actions a, .skip').forEach(link=>{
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
  document.fonts?.ready.then(()=>{remeasure();shown=measure();paint();});

  /* ----------------------------------------------------------------- pointer
     activetheory.net trails light off the cursor. The scene reads this in
     normalised device coordinates and sheds motes along the path; on a touch
     device there is no cursor, so `pointerLive` stays false and the scene
     leaves the trail out rather than parking it in a corner. */
  addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    state.pointer.x=(event.clientX/innerWidth)*2-1;
    state.pointer.y=-(event.clientY/innerHeight)*2+1;
    state.pointerLive=true;
  },{passive:true});
  addEventListener('pointerleave',()=>{state.pointerLive=false;},{passive:true});

  /* -------------------------------------------------------------- the return
     Overscrolling past the foot fills a gate rather than doing nothing. When
     it fills, the page cuts back to the opening behind a short veil and the
     cycle count advances — so the last thing a reader does is the thing the
     mechanism is named after. Scrolling back up empties it. */
  const gateFill=$('#gate-fill'),cycleOut=$('#cycle');
  let charge=0,wrapping=false;
  const CHARGE=520;
  const showCharge=()=>{gateFill.style.transform='scale('+(charge/CHARGE).toFixed(3)+')';};
  const runAgain=()=>{
    if(wrapping)return;
    wrapping=true;charge=0;showCharge();
    state.cycle+=1;
    cycleOut.hidden=false;
    cycleOut.textContent=String(state.cycle).padStart(2,'0');
    root.classList.add('wrapping');
    setTimeout(()=>{
      want=have=0;scrollTo(0,0);shown=0;remeasure();paint();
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
    }else if(event.deltaY<0&&charge>0){
      charge=Math.max(0,charge-Math.abs(event.deltaY)*1.6);
      showCharge();
    }
  },{passive:true});
  addEventListener('scroll',()=>{
    if(!atFoot()&&charge>0){charge=0;showCharge();}
  },{passive:true});
  $('#restart').addEventListener('click',runAgain);

  /* ------------------------------------------------------------------ loader
     The count is the brand — dotpi is a number, and an endless one — and the
     digits underneath are pi's own, running past while the ring compiles. */
  const bootBar=$('#boot-bar'),bootCount=$('#boot-count');
  const bootDigits=[...$('#boot-pi').children];
  // Where each character of 3.142 arrives. The point and the first decimal
  // land close together, so "3." reads as one move rather than two.
  const DIGIT_AT=[0,.28,.40,.68,.92];
  let target=.05,progress=0,hold=0,revealed=false,failed=false,pctShown=-1;

  /* Progress is a target and a follower rather than a value.
     Loading reports arrive in four or five lumps, and writing them straight to
     the bar made it jump four times and stop, which is what made this feel
     cheap. The follower eases toward whatever has been reported, so the bar,
     the count and the digits are continuous however coarse the reports are.

     The reveal waits on the follower and not on the report, which also means
     an instant load still plays the sequence instead of flashing past it. */
  state.boot=fraction=>{target=Math.max(target,Math.min(1,fraction));};

  function bootFrame(dt){
    if(revealed)return;
    /* A steady climb toward whatever has been reported, rather than an
       exponential ease. Easing toward the target covered most of the distance
       in the first few frames and then crawled the last three percent for a
       second, so the digits all landed at the start and the bar looked like it
       had stalled. Linear also keeps the reveals evenly spaced, and it stops
       dead at the reported figure on a slow connection, which is honest. */
    progress=Math.min(target,progress+.58*dt);
    bootBar.style.transform='scaleX('+progress.toFixed(4)+')';
    const pct=Math.round(progress*100);
    if(pct!==pctShown){pctShown=pct;bootCount.textContent=String(pct);}
    for(let i=0;i<bootDigits.length;i++){
      if(progress>=DIGIT_AT[i])bootDigits[i].classList.add('on');
    }
    // A beat on the finished figure, so 3.142 is read rather than glimpsed on
    // its way off the screen.
    if(progress>=1&&(hold+=dt)>.42){
      revealed=true;
      root.classList.add('scene-ready');
      if(failed)root.classList.add('scene-failed');
    }
  }

  document.fonts?.ready.then(()=>state.boot(.42));
  addEventListener('load',()=>state.boot(.72));
  // If the ring never reports in, the page is handed over anyway.
  const release=setTimeout(()=>state.boot(1),9000);
  state.markReady=()=>{clearTimeout(release);state.ready=true;state.boot(1);};
  state.markFailed=()=>{clearTimeout(release);state.ready=false;failed=true;state.boot(1);};

  /* ---------------------------------------------------------------- controls
     One, and it is the motion switch. There were two others: a slider that set
     the retained share and a button that stopped the market. Both changed the
     scene rather than a caption, which is why they seemed worth having, and
     both still left a reader working out what they were being asked to decide
     on a page explaining a mechanism they had just met. The page reads better
     without a control surface, so the ring now runs the whole loop by itself. */
  const motion=$('#motion');
  const paintMotion=()=>{
    motion.querySelector('b').textContent=state.paused?'off':'on';
    motion.setAttribute('aria-pressed',String(state.paused));
  };
  motion.addEventListener('click',()=>{state.paused=!state.paused;paintMotion();});
  paintMotion();

  dispatchEvent(new Event('dotpi-ui-ready'));
})();
