if(!window.dotpi)await new Promise(resolve=>window.addEventListener('dotpi-ui-ready',resolve,{once:true}));
const state=window.dotpi;
try{boot();}catch(error){console.error('Scene initialization failed',error);state.markFailed?.();}

/*
  One object, six states, and it is a real thing rather than a shape.

  A concentrated liquidity position is a range: liquidity placed between two
  ticks on a price axis, where the trading actually happens. Every DeFi user
  already reads that graphic, so it is the only honest hero for this story —
  and it carries the whole arc without ever becoming a different object:

    00  no range at all. Units of value stream out of frame and never return.
        This is the only state with nothing owned and no accent on screen.
    01  the stream divides. The share that turns back is the retained share,
        counted in units, so the slider changes how many actually turn.
    02  the turned units assemble into a range between two ticks.
    03  the range stops. Everything else keeps drifting; it does not. Stillness
        is what ownership looks like.
    04  trades sweep across the axis. Each one that crosses the range lights it
        and sheds a fee unit that flows back toward the start.
    05  the range recedes and resolves into rows, which is where the page ends.

  Drawn in 2D on purpose. This is a graphic made of ticks, hairlines and
  figures; a canvas gives exact axes and real tabular type, which is what makes
  it read as an instrument rather than as decoration.
*/
function boot(){
 const canvas=document.querySelector('#scene');
 const context=canvas.getContext('2d');
 if(!context){state.markFailed?.();return;}

 const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
 const mix=(a,b,t)=>a+(b-a)*t;
 const smooth=t=>{const x=clamp(t);return x*x*(3-2*x);};
 // Weight of a beat: one at its own position, nothing a beat away.
 // Smoothed, not linear: a straight ramp has a corner at every beat and the
 // corner is visible as a kink in the motion. This hands over seamlessly.
 const at=index=>smooth(Math.max(0,1-Math.abs((state.beat??0)-index)));
 const small=()=>innerWidth<900;

 const INK='#e9ebef',DIM='#6b7280',FAINT='#ffffff12',KEPT='#6fe3ff',FLAG='#ffb45c';
 const UNITS=1200;
 const PRICE_TICKS=13;

 let width=0,height=0,ratio=1;
 function resize(){
   ratio=Math.min(devicePixelRatio||1,2);
   width=canvas.clientWidth||innerWidth;
   height=canvas.clientHeight||innerHeight;
   canvas.width=Math.round(width*ratio);
   canvas.height=Math.round(height*ratio);
   context.setTransform(ratio,0,0,ratio,0,0);
 }
 addEventListener('resize',resize);resize();

 /* ------------------------------------------------------------------- layout
    The copy occupies the left column, so the axis lives in the right of the
    frame and never runs under the text. */
 function frame(){
   const left=small()?width*.1:Math.max(width*.46,width-Math.min(760,width*.52));
   const right=width-(small()?width*.1:Math.max(56,width*.06));
   const top=small()?height*.16:height*.24;
   const bottom=small()?height*.58:height*.78;
   return {left,right,top,bottom,span:right-left,rise:bottom-top};
 }

 /* -------------------------------------------------------------------- units
    Each unit is one piece of value. Where it goes is the story: out of frame
    while liquidity is rented, or back into the range once a share is kept. */
 const units=[];
 {
   let seed=20260909;
   const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
   for(let i=0;i<UNITS;i++){
     units.push({
       // A stable share for each unit: it is kept when its share falls under
       // the retained fraction, so moving the slider moves real units.
       share:random(),
       lane:random(),
       phase:random(),
       speed:.34+random()*.62,
       seed:random(),
       size:random()<.14?1.7:1.05
     });
   }
 }

 /* -------------------------------------------------------------------- trades
    A trade is a sweep across the price axis. One that crosses the range pays
    the owner of the range; one that misses pays nobody. */
 const trades=[];
 let lastTrade=0,tradeClock=0;
 function fireTrade(atPrice){
   trades.push({price:atPrice,age:0,crossed:false,fee:null});
   if(trades.length>26)trades.shift();
 }

 // The axis is price, expressed as a multiple of the price the position was
 // placed at — which is the only frame of reference a concentrated position
 // has. Ticks are the real on-chain unit, but a signed tick index means nothing
 // to a reader, and a number that means nothing has no business on a chart.
 // Log spacing, because that is how price moves and how ticks are defined.
 const PRICE_LOW=.6,PRICE_HIGH=1.7;
 const multipleAt=t=>PRICE_LOW*Math.pow(PRICE_HIGH/PRICE_LOW,clamp(t));
 const asMultiple=t=>{
   const m=multipleAt(t);
   return (m<1?m.toFixed(2):m.toFixed(2))+'\u00d7';
 };
 const RANGE_LOW=.34,RANGE_HIGH=.66;
 let time=0,previous=0,marketPrice=.5,priceDrift=.31;
 // In range or out of it is the thing an owner actually watches: a position
 // only earns while the price sits between its two ticks. So that state drives
 // the graphic — the fill, the shoulder, the label and the tick flares.
 let inRange=true,lit=1,flareLow=0,flareHigh=0,pulse=0,swell=0;
 const fees=[];
 // A fee that has been earned travels back the way the value came in, which is
 // what closes the loop this whole story is about.
 function shedFee(x,y){
   fees.push({x,y,age:0});
   if(fees.length>90)fees.shift();
 }

 /* ------------------------------------------------------------- the opening
    A full screen of its own, and it is not the first chapter with a headline
    over it — it is a different image entirely, so scrolling down is a real
    handover rather than a caption change.

    What it draws is the two things this project actually is. dotpi is a number:
    endless, never repeating. And the mechanism it follows is named after a
    snake eating its own tail. So the opening is pi's decimals running around a
    closed ring that never comes back to the same digit — a bright head laying
    them down, a tail dimming behind it, forever. */
 const PI_DIGITS=('14159265358979323846264338327950288419716939937510582097494459230781640628620899'
   +'86280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385'
   +'21105559644622948954930381964428810975665933446128475648233786783165271201909145648566923460'
   +'34861045432664821339360726024914127372458700660631558817488152092096282925409171536436789259');
 function drawOpening(box,strength){
   if(strength<.01)return;
   const centre={x:box.left+box.span*.5,y:box.top+box.rise*.52};
   const radius=Math.min(box.span,box.rise)*.38;
   const count=Math.min(150,Math.floor(radius*.62));
   const turn=time*.09;
   context.save();
   // The ring itself, faint: the loop the digits are running around.
   context.globalAlpha=strength*.16;
   context.strokeStyle=KEPT;
   context.lineWidth=1;
   context.beginPath();
   context.arc(centre.x,centre.y,radius,0,Math.PI*2);
   context.stroke();
   context.restore();
   // The head is where new digits arrive, and everything behind it dims — so
   // the ring is always being written and never finished.
   const head=(time*.28)%1;
   for(let i=0;i<count;i++){
     const along=i/count;
     const angle=along*Math.PI*2+turn;
     // How far behind the head this position sits, wrapped.
     let behind=head-along;
     if(behind<0)behind+=1;
     const fade=Math.pow(1-behind,2.4);
     const alpha=strength*(.08+fade*.92);
     if(alpha<.015)continue;
     // A digit of pi, advanced with the head so the sequence never repeats.
     const digit=PI_DIGITS[(i+Math.floor(time*3.4))%PI_DIGITS.length];
     const x=centre.x+Math.cos(angle)*radius;
     const y=centre.y+Math.sin(angle)*radius;
     context.save();
     context.globalAlpha=alpha;
     context.translate(x,y);
     context.rotate(angle+Math.PI/2);
     context.fillStyle=behind<.06?INK:KEPT;
     context.textAlign='center';
     context.textBaseline='middle';
     context.font=(behind<.06?12:10.5)+'px "JetBrains Mono",ui-monospace,monospace';
     context.fillText(digit,0,0);
     context.restore();
   }
   // The tail: a short arc closing on the head, which is the whole idea.
   context.save();
   context.globalAlpha=strength*.5;
   context.strokeStyle=KEPT;
   context.lineWidth=1;
   context.beginPath();
   context.arc(centre.x,centre.y,radius,(head-.14)*Math.PI*2+turn,head*Math.PI*2+turn);
   context.stroke();
   context.restore();
   label('\u03c0',centre.x,centre.y-9,KEPT,strength*.5,'center',26);
   label('ENDLESS, AND IT COMES BACK',centre.x,centre.y+16,DIM,strength*.55,'center',9);
 }

 /* ------------------------------------------------------------------ drawing */
 const line=(x1,y1,x2,y2,colour,alpha,dash)=>{
   context.save();
   context.globalAlpha=alpha;
   context.strokeStyle=colour;
   context.lineWidth=1;
   if(dash)context.setLineDash(dash);
   context.beginPath();
   context.moveTo(Math.round(x1)+.5,Math.round(y1)+.5);
   context.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);
   context.stroke();
   context.restore();
 };
 const label=(text,x,y,colour,alpha,align,size,mono)=>{
   context.save();
   context.globalAlpha=alpha;
   context.fillStyle=colour;
   context.textAlign=align??'left';
   context.textBaseline='middle';
   context.font=(size??10)+'px '+(mono===false
     ?'"DM Sans",system-ui,sans-serif'
     :'"JetBrains Mono",ui-monospace,monospace');
   context.fillText(text,x,y);
   context.restore();
 };

 // The price axis. It is present from the first beat, because the price exists
 // whether or not anybody owns a position on it.
 function drawAxis(box,strength,reach){
   if(strength<.01)return;
   const drawn=reach===undefined?1:clamp(reach);
   const end=box.left+box.span*drawn;
   line(box.left,box.bottom,end,box.bottom,'#ffffff2e',strength,null);
   if(drawn>.5){
     label('PRICE, RELATIVE TO WHERE THE POSITION WAS PLACED',box.left,box.bottom+40,
           DIM,strength*.5,'left',9);
     // The vertical extent is depth: how much liquidity sits at that price.
     context.save();
     context.globalAlpha=strength*.5;
     context.translate(box.left-14,box.bottom-box.rise*.3);
     context.rotate(-Math.PI/2);
     label('LIQUIDITY',0,0,DIM,1,'left',9);
     context.restore();
   }
   // The read sweep. A ledger that is read from a chain is never finished
   // being read, and this is what that looks like.
   const sweep=(time*.34)%1.35;
   if(sweep<1){
     const x=box.left+box.span*sweep;
     const wash=context.createLinearGradient(x-54,0,x+8,0);
     wash.addColorStop(0,'rgba(111,227,255,0)');
     wash.addColorStop(.86,'rgba(111,227,255,0.34)');
     wash.addColorStop(1,'rgba(111,227,255,0)');
     context.save();
     context.globalAlpha=strength*.42;
     context.fillStyle=wash;
     context.fillRect(x-54,box.top,62,box.rise+9);
     context.restore();
     line(x,box.top,x,box.bottom+9,KEPT,strength*.28,null);
   }
   for(let i=0;i<PRICE_TICKS;i++){
     const t=i/(PRICE_TICKS-1);
     if(drawn<=0||t>drawn)break;
     const x=box.left+box.span*t;
     const major=i%4===0;
     line(x,box.bottom,x,box.bottom+(major?9:5),FAINT,strength*(major?1:.6),null);
     if(major&&drawn>.08){
       // A multiple of the placement price. No currency is named because none
       // has been chosen, and no negative numbers because a price has none.
       label(asMultiple(t),x,box.bottom+22,DIM,strength*.75*clamp(drawn*3),'center',9.5);
     }
   }
 }

 // Beat 02 onward: the range itself, a band of liquidity between two ticks.
 function drawRange(box,strength,earning,frozen){
   if(strength<.01)return;
   // The band never moves. Its two ticks are where they are, to the pixel,
   // because a range that wobbles is not a measurement. Everything alive about
   // it happens in the light: the fill answers to whether it is earning, and
   // the ticks flare when the price crosses them.
   const x1=Math.round(box.left+box.span*RANGE_LOW);
   const x2=Math.round(box.left+box.span*RANGE_HIGH);
   const depth=Math.round(box.rise*mix(.12,.62,strength));
   const top=box.bottom-depth;
   // Published so the browser check can assert the band never moves. Geometry
   // that drifts a pixel a frame is exactly the shake that reads as a bug.
   state.band={x1,x2,top:Math.round(top)};
   context.save();
   context.globalAlpha=strength*(.05+lit*.13)+earning*.04+swell*.05;
   const wash=context.createLinearGradient(0,top,0,box.bottom);
   wash.addColorStop(0,KEPT);
   wash.addColorStop(1,'rgba(111,227,255,0)');
   context.fillStyle=wash;
   context.fillRect(x1,top,x2-x1,depth);
   context.restore();
   // The two ticks, and the shoulder across the top. A tick flares when the
   // price crosses it, because that is the moment a position starts or stops
   // earning anything at all.
   line(x1,box.bottom,x1,top,KEPT,strength*(.66+flareLow*.34),null);
   line(x2,box.bottom,x2,top,KEPT,strength*(.66+flareHigh*.34),null);
   if(flareLow>.01)line(x1,box.bottom+13,x1,top-22,KEPT,flareLow*strength*.7,null);
   if(flareHigh>.01)line(x2,box.bottom+13,x2,top-22,KEPT,flareHigh*strength*.7,null);
   line(x1,top,x2,top,KEPT,strength*(.36+lit*.64),null);
   const held=frozen>.5?'HELD':'RANGE';
   label(held,x1,top-14,KEPT,strength*.9,'left',9.5);
   label('LOWER '+asMultiple(RANGE_LOW),x1,box.bottom+38,KEPT,strength*(.38+flareLow*.62),'center',9);
   label('UPPER '+asMultiple(RANGE_HIGH),x2,box.bottom+38,KEPT,strength*(.38+flareHigh*.62),'center',9);
   // The state an owner watches for, said plainly rather than implied.
   if(earning>.15){
     label(inRange?'IN RANGE':'OUT OF RANGE',(x1+x2)/2,top-34,
           inRange?KEPT:DIM,earning*(inRange?.9:.75),'center',9.5);
   }
   // Once it is owned it carries an identifier, and the identifier is a dash
   // because nothing has been minted.
   if(frozen>.02){
     label('POSITION  #—',x2,top-14,KEPT,frozen*.8,'right',9.5);
   }
 }

 // Where the flow divides. It is a fixed station on the path, the same in
 // every beat, because a decision that happens somewhere else each frame is
 // exactly what reads as jank. The two outcomes are two fixed paths, and the
 // scroll only chooses which of them is visible.
 const TURN=.46;
 function drawUnits(box,leaveWeight,keepWeight){
   const kept=state.kept??.5;
   const x1=box.left+box.span*RANGE_LOW;
   const x2=box.left+box.span*RANGE_HIGH;
   const flow=state.quiet?.45:1;
   const turnX=box.left+box.span*TURN;
   state.turnAt=Math.round(turnX);
   for(let i=0;i<UNITS;i++){
     const unit=units[i];
     const keeper=unit.share<kept;
     const march=(unit.phase+time*unit.speed*flow*.62)%1;
     const lane=box.top+box.rise*(.06+unit.lane*.42);
     const after=smooth(clamp((march-TURN)/(1-TURN)));
     const base=(.3+.7*unit.seed)*1;

     // The share that leaves: on past the station, up and out, gone by the end.
     if(leaveWeight>.004){
       const alpha=base*leaveWeight*(1-after*.94);
       if(alpha>.012){
         const x=box.left+box.span*march+after*box.span*.44;
         const y=lane-after*box.rise*.12;
         context.globalAlpha=alpha;
         context.fillStyle=DIM;
         context.fillRect(x,y,unit.size+unit.speed*(9+after*12),unit.size);
       }
     }
     // The share that is kept: down from the station into its own place in the
     // range, and it stays there.
     if(keeper&&keepWeight>.004){
       const alpha=base*keepWeight*(.35+.65*after);
       if(alpha>.012){
         const land=mix(x1,x2,unit.lane);
         const rest=box.bottom-box.rise*.06-unit.phase*box.rise*.12;
         const x=mix(turnX,land,after);
         const y=mix(lane,rest,after);
         context.globalAlpha=alpha;
         context.fillStyle=KEPT;
         context.fillRect(x,y,after>.9?unit.size:unit.size+unit.speed*5,unit.size);
       }
     }
   }
   context.globalAlpha=1;
 }

 // Beat 04 — trades crossing the axis, and the fee each one sheds.
 function drawTrades(box,strength){
   if(strength<.01)return;
   for(const trade of trades){
     const x=box.left+box.span*trade.price;
     const life=clamp(1-trade.age/1.9);
     if(life<=0)continue;
     const inside=trade.price>RANGE_LOW&&trade.price<RANGE_HIGH;
     // A trade lands fast and then decays. It is an event, not a drift.
     const land=smooth(clamp(trade.age/.13));
     const rise=box.rise*(.12+life*.46)*land;
     line(x,box.bottom,x,box.bottom-rise,inside?KEPT:DIM,life*strength*(inside?.95:.26),inside?null:[2,4]);
     if(inside){
       context.globalAlpha=life*strength;
       context.fillStyle=KEPT;
       context.fillRect(x-1.4,box.bottom-rise-3,2.8,2.8);
       context.globalAlpha=1;
     }
   }
   // Fees earned, travelling back the way the value came in.
   for(const fee of fees){
     const life=clamp(1-fee.age/2.6);
     if(life<=0)continue;
     const travel=(1-life)*(fee.x-box.left+box.span*.08);
     context.globalAlpha=life*strength*.85;
     context.fillStyle=KEPT;
     context.fillRect(fee.x-travel,fee.y-(1-life)*box.rise*.12,3.2+life*3.4,2);
     context.globalAlpha=1;
   }
   // The price is the heartbeat of the graphic, so it carries a marker and a
   // reading rather than being one more hairline.
   const x=box.left+box.span*marketPrice;
   const top=box.top+box.rise*.02;
   line(x,top,x,box.bottom,inRange?INK:DIM,strength*(.32+pulse*.38),[1,5]);
   context.globalAlpha=strength*(.7+pulse*.3);
   context.fillStyle=inRange?KEPT:DIM;
   context.fillRect(x-2.5,box.bottom-2.5,5,5);
   context.globalAlpha=1;
   label('PRICE '+asMultiple(marketPrice),x,top-11,inRange?INK:DIM,strength*.72,'center',9);
 }

 /* --------------------------------------------------------------------- loop */
 function render(now){
   requestAnimationFrame(render);
   if(document.hidden)return;
   const dt=Math.min(.05,(now-previous)/1000||.016);previous=now;
   if(!state.paused)time+=dt;

   const rent=at(0),divide=at(1),gather=at(2),owned=at(3),yielding=at(4),ledger=at(5);
   const box=frame();

   // The market wanders, and a trade fires now and then unless the market has
   // been quieted. A trade the reader asks for fires immediately.
   const box0=frame();
   if(!state.paused){
     priceDrift+=dt*.14;
     marketPrice=clamp(.5+Math.sin(priceDrift)*.3+Math.sin(priceDrift*2.7)*.08,.06,.94);
     const nowInside=marketPrice>RANGE_LOW&&marketPrice<RANGE_HIGH;
     if(nowInside!==inRange){
       // Crossing a tick is an event: flare the tick that was crossed and give
       // the range a knock, so entering and leaving are felt, not inferred.
       inRange=nowInside;
       if(Math.abs(marketPrice-RANGE_LOW)<Math.abs(marketPrice-RANGE_HIGH))flareLow=1;else flareHigh=1;
     }
     tradeClock+=dt;
     const cadence=state.quiet?2.2:.16;
     if(tradeClock>cadence&&(yielding+gather+owned)>.12){
       tradeClock=0;
       const price=clamp(marketPrice+(Math.random()-.5)*.14,.03,.97);
       fireTrade(price);
       // Only a trade that crosses the range pays the owner of it.
       if(price>RANGE_LOW&&price<RANGE_HIGH){
         shedFee(box0.left+box0.span*price,box0.bottom-box0.rise*.42);
         pulse=1;swell=1;
       }
     }
     for(const trade of trades)trade.age+=dt;
     for(const fee of fees)fee.age+=dt;
     flareLow=Math.max(0,flareLow-dt*1.6);
     flareHigh=Math.max(0,flareHigh-dt*1.6);
     pulse=Math.max(0,pulse-dt*2.4);
     swell=Math.max(0,swell-dt*2.6);
   }
   lit+=((inRange?1:.16)-lit)*(1-Math.exp(-dt*4));
   if(state.trade!==lastTrade){
     lastTrade=state.trade;
     // A trade the reader asked for always crosses. That is the point of it.
     const price=clamp(.5+(Math.random()-.5)*.2,RANGE_LOW+.03,RANGE_HIGH-.03);
     fireTrade(price);
     shedFee(box0.left+box0.span*price,box0.bottom-box0.rise*.42);
     pulse=1;swell=1;
   }

   context.clearRect(0,0,width,height);
   // The graphic withdraws through the last beat and hands the frame to the
   // real ledger, which is the thing being argued for.
   const presence=1-smooth(clamp(((state.beat??0)-4.1)/.8));
   if(presence<.01)return;
   context.globalAlpha=presence;

   // The opening is a different image, not the first chapter dressed up. It
   // holds the frame alone, and the instrument draws itself on as the opening
   // withdraws — so scrolling down hands over rather than relabels.
   const intro=clamp(state.intro??0);
   const opening=smooth(clamp((intro-.28)/.52));
   drawOpening(box,opening);
   drawAxis(box,clamp(rent*.5+divide+gather+owned+yielding+ledger*.4)*(1-opening),
            intro>.01?smooth(1-intro):1);
   // Leaving is what the opening and the rent are; keeping is everything from
   // the decision onward. Nothing else touches the geometry.
   // The paid-out share never stops leaving — that is leg one, and it is still
   // true at the yield. So the flow out is present in every beat after the
   // decision, not only in the rent.
   drawUnits(box,clamp(rent+divide*.55+gather*.34+owned*.34+yielding*.5)*(1-opening),
             clamp(divide+gather+owned+yielding*.72)*(1-opening));
   drawRange(box,clamp(gather+owned+yielding+ledger*.3),
             clamp(yielding+owned*.6),clamp(owned+yielding));
   drawTrades(box,clamp(yielding+owned*.4));

   // One caption under the axis, naming what is on screen. It is the only text
   // the canvas draws that is not a figure, and it changes with the beat.
   const quiet=state.quiet;
   const captions=[
     ['NOTHING OWNED','every unit leaves'],
     ['DIVIDING','the share that turns is retained'],
     ['ASSEMBLING','the retained share becomes a range'],
     ['OWNED','the range stops moving'],
     quiet
       ? ['NO TRADES','owned either way, earning nothing']
       : inRange
         ? ['EARNING','trades crossing the range pay the owner']
         : ['EARNING NOTHING','the price has left the range'],
     ['PUBLISHED','read from the chain, not reported by hand']
   ];
   const which=Math.min(5,Math.max(0,Math.round(state.beat??0)));
   const strength=smooth(clamp(1-Math.abs((state.beat??0)-which)*2.02))*presence*(1-intro);
   if(strength>.02){
     const y=box.bottom+(small()?56:64);
     label(captions[which][0],box.left,y,which===0?DIM:KEPT,strength*.85,'left',10);
     label(captions[which][1],box.left,y+16,DIM,strength*.7,'left',11,false);
   }
 }

 state.boot?.(.9);
 state.markReady?.();
 requestAnimationFrame(render);
}
