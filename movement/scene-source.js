import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {ring,shaft,gear,ratchet,plate,screwHead,hexRecess,jewelSetting,jewelStone,knurl,ribbon,coil,grained,put} from './parts.js';

if(!window.dotpi)await new Promise(resolve=>window.addEventListener('dotpi-ui-ready',resolve,{once:true}));
const state=window.dotpi;
try{boot();}catch(error){console.error('Scene initialization failed',error);state.markFailed();}

/*
  A movement, not a diagram.

  The protocol is shown as the thing it behaves like: a mechanical movement.
  Five assemblies, each built from forty-odd turned and filed parts — bridges
  with anglage, gears with chamfered crowns, ruby jewels in pressed settings,
  hex-socket screws countersunk into their seats. Complexity is the point. A
  torus lit beautifully is still a torus; this many broken edges reads as
  something that was made.

  The camera descends through the stack rather than orbiting it, and the ground
  inverts as it goes: the odd assemblies stand on white under a bright studio,
  the even ones on black under a hard raking key. The contrast is the design.
*/
function boot(){
 const canvas=document.querySelector('#scene');
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
 const mix=(a,b,t)=>a+(b-a)*t;
 const smoothstep=t=>{const x=clamp(t);return x*x*(3-2*x);};
 const size=()=>({width:canvas.clientWidth||innerWidth,height:canvas.clientHeight||innerHeight});
 const small=()=>matchMedia('(max-width: 900px)').matches;
 const pixelRatio=()=>Math.min(devicePixelRatio||1,small()?2:1.8);
 const first=size();
 renderer.setPixelRatio(pixelRatio());
 renderer.setSize(first.width,first.height,false);
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;

 const scene=new THREE.Scene();
 // A long lens. A machined part photographed wide looks like a toy; at 34mm
 // equivalent the parallax across a bridge is what shows its thickness.
 const camera=new THREE.PerspectiveCamera(26,first.width/first.height,.1,80);
 const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(first.width,first.height,{
   type:THREE.HalfFloatType,samples:small()?0:4
 }));
 composer.addPass(new RenderPass(scene,camera));
 composer.addPass(new OutputPass());
 const filmUniforms={tDiffuse:{value:null},uTime:{value:0},uGrain:{value:1}};
 composer.addPass(new ShaderPass({
   uniforms:filmUniforms,
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:[
     'varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uGrain;',
     'float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(443.897,441.423,437.195));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}',
     'void main(){',
     '  vec3 col=texture2D(tDiffuse,vUv).rgb;',
     '  float lum=dot(col,vec3(.2126,.7152,.0722));',
     '  float g=grain(vUv*vec2(1240.,720.)+vec2(fract(uTime*.7)*13.7,fract(uTime*.53)*7.1))-.5;',
     '  col+=g*uGrain*.014*(1.-abs(lum-.5)*1.2);',
     '  gl_FragColor=vec4(clamp(col,0.,1.),1.);',
     '}'
   ].join('\n')
 }));
 const film=composer.passes[composer.passes.length-1].uniforms;

 /* ------------------------------------------------------------------ studios
    Two rooms, and the scene crossfades its environment between them: a white
    cyclorama for the assemblies that stand on white, and a black room with two
    hard rakes for the ones that stand on black. Polished steel is only ever as
    good as what it has to reflect, so the room is the material. */
 function room(background,panels){
   const box=new THREE.Scene();
   box.background=new THREE.Color(background);
   panels.forEach(([w,h,power,position,rotation,colour])=>{
     const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({
       color:new THREE.Color(colour??0xffffff).multiplyScalar(power),side:THREE.DoubleSide
     }));
     panel.position.fromArray(position);panel.rotation.fromArray(rotation);
     box.add(panel);
   });
   return box;
 }
 const pmrem=new THREE.PMREMGenerator(renderer);
 const brightRoom=pmrem.fromScene(room(0xf3f4f7,[
   [9,5,4.6,[0,4.4,-1.2],[-.95,0,0]],
   [6,7,2.8,[-4.2,1.5,2.2],[0,1.05,0]],
   [5,6,2,[4.4,1.4,1.4],[0,-1.15,0]],
   [9,4,1.3,[0,.2,-5],[0,0,0]],
   [10,10,.8,[0,-3,0],[-1.5708,0,0]]
 ]),.02).texture;
 const darkRoom=pmrem.fromScene(room(0x05060a,[
   [7,2.4,7.5,[-2.6,3.4,2.4],[-.7,-.5,0]],
   [5,1.6,4.2,[3.4,2,-1.6],[-.5,2.3,0],0xd8e2ff],
   [8,3,.5,[0,3,-5],[0,0,0],0x8fa0d8]
 ]),.02).texture;
 pmrem.dispose();
 scene.environment=brightRoom;

 /* --------------------------------------------------------------- the metals
    A movement palette: polished steel, gilt brass, blued steel, frosted
    nickel, and one synthetic ruby. Warm against cool, and no violet anywhere,
    because the accent here is the gold. */
 const steel=new THREE.MeshPhysicalMaterial({color:0xeef0f4,metalness:1,roughness:.11,envMapIntensity:1.2,clearcoat:.35,clearcoatRoughness:.06});
 const gilt=new THREE.MeshPhysicalMaterial({color:0xc9a44c,metalness:1,roughness:.17,envMapIntensity:1.15});
 const blued=new THREE.MeshPhysicalMaterial({color:0x232a44,metalness:1,roughness:.2,envMapIntensity:1.1,clearcoat:.5,clearcoatRoughness:.08});
 const frosted=new THREE.MeshPhysicalMaterial({color:0x8f959f,metalness:1,roughness:.5,envMapIntensity:.85});
 const nickel=new THREE.MeshPhysicalMaterial({color:0xb9bec7,metalness:1,roughness:.3,envMapIntensity:1});
 const mainplate=new THREE.MeshPhysicalMaterial({color:0x3d4351,metalness:.92,roughness:.52,envMapIntensity:.7});
 const ruby=new THREE.MeshPhysicalMaterial({color:0x8e1220,metalness:.08,roughness:.1,envMapIntensity:1,clearcoat:1,clearcoatRoughness:.03});
 const dark=new THREE.MeshPhysicalMaterial({color:0x0d1018,metalness:.6,roughness:.42,envMapIntensity:.6});

 /* ------------------------------------------------------------------ lights */
 const key=new THREE.DirectionalLight(0xffffff,2.4);
 key.position.set(-2.6,5.4,3.4);
 key.castShadow=true;
 key.shadow.mapSize.set(2048,2048);
 key.shadow.camera.left=-2.6;key.shadow.camera.right=2.6;
 key.shadow.camera.top=2.6;key.shadow.camera.bottom=-2.6;
 key.shadow.camera.near=.5;key.shadow.camera.far=14;
 key.shadow.bias=-.0005;key.shadow.radius=3;
 scene.add(key);
 const rake=new THREE.DirectionalLight(0xdbe4ff,.6);rake.position.set(3.6,1.6,-2.4);scene.add(rake);
 const ambient=new THREE.HemisphereLight(0xffffff,0xbcc2cd,.5);scene.add(ambient);

 /* -------------------------------------------------------------------- bench
    The surface the assembly is bolted to, and a sweep behind it. Both invert
    with the chapter, so there is never a horizon and never an edge in frame. */
 const benchMaterial=new THREE.MeshStandardMaterial({color:0xd6d9df,roughness:.8,metalness:0});
 const bench=new THREE.Mesh(new THREE.CircleGeometry(13,96),benchMaterial);
 bench.rotation.x=-Math.PI/2;bench.position.y=-.18;bench.receiveShadow=true;scene.add(bench);
 const fadeMaterial=new THREE.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{uColor:{value:new THREE.Color(0xdfe1e7)}},
   vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 vP;uniform vec3 uColor;void main(){float a=smoothstep(2.6,7.5,length(vP.xy));gl_FragColor=vec4(uColor,a);}'
 });
 const fade=new THREE.Mesh(new THREE.RingGeometry(2.6,13,96),fadeMaterial);
 fade.rotation.x=-Math.PI/2;fade.position.y=-.176;scene.add(fade);
 const sweepMaterial=new THREE.ShaderMaterial({
   depthWrite:false,
   uniforms:{uTop:{value:new THREE.Color(0xf2f3f6)},uBottom:{value:new THREE.Color(0xdfe1e7)}},
   vertexShader:'varying float vH;void main(){vec4 world=modelMatrix*vec4(position,1.);vH=clamp((world.y+4.)/16.,0.,1.);gl_Position=projectionMatrix*viewMatrix*world;}',
   fragmentShader:'varying float vH;uniform vec3 uTop,uBottom;void main(){gl_FragColor=vec4(mix(uBottom,uTop,pow(max(0.,vH),.85)),1.);}'
 });
 const sweep=new THREE.Mesh(new THREE.PlaneGeometry(60,34),sweepMaterial);
 sweep.position.set(0,4,-12);sweep.renderOrder=-10;scene.add(sweep);

 /* ------------------------------------------------------- shared sub-assemblies
    A base plate with circular graining, and a set of countersunk screws. Every
    assembly is bolted to one of these, which is what makes five different
    mechanisms read as five parts of one instrument. */
 function baseplate(parent,radius){
   put(parent,grained(radius,.16,9),mainplate,[0,-.08,0]);
   // A polished band turned around the rim, which is the one bright edge the
   // plate gets and what stops it reading as a slab.
   put(parent,ring(radius+.03,radius-.06,.22,{chamfer:.03}),steel,[0,-.06,0]);
   return parent;
 }
 function screwAt(parent,x,z,turn,y){
   const at=y??.92;
   put(parent,ring(.16,.128,.028,{chamfer:.008}),blued,[x,at,z]);
   put(parent,screwHead(.125),steel,[x,at+.01,z],[0,turn??0,0]);
   put(parent,hexRecess(.046,.05),dark,[x,at+.06,z],[0,turn??0,0]);
 }
 function jewelAt(parent,x,y,z){
   put(parent,jewelSetting(.1),steel,[x,y,z]);
   put(parent,jewelStone(.062),ruby,[x,y+.026,z]);
 }

 /* --------------------------------------------------------------- gearing
    One module for the whole movement. A wheel's pitch radius is teeth times
    module over two, and two wheels mesh when their centres sit exactly that
    far apart — so placement is computed from the tooth count rather than eyed
    in, and every engagement in the scene is a real one. */
 const MODULE=.052;
 function wheel(teeth,options={}){
   const pitch=teeth*MODULE/2;
   const geometry=gear({
     teeth,radius:pitch+MODULE*.62,root:pitch-MODULE*.78,
     bore:options.bore??Math.max(.05,pitch*.14),
     height:options.height??.11,bevel:options.bevel??.02,
     spokes:options.spokes??0,spokeSize:options.spokeSize,
     curveSegments:6
   });
   return {geometry,pitch,teeth};
 }
 // Place a wheel so it engages the one before it, at a chosen bearing.
 const meshAt=(from,fromPitch,pitch,bearing)=>[
   from[0]+Math.cos(bearing)*(fromPitch+pitch),
   from[1]+Math.sin(bearing)*(fromPitch+pitch)
 ];

 /* ------------------------------------------------------------- 01 · intake
    The barrel. A fee arrives, and the first thing a movement does with energy
    is store it: a gilt drum with a knurled band, a blued ratchet on its
    crown, a click that lets it wind one way only, and a bridge over the top
    with a jewel where the arbor runs through. */
 const assemblies=[];
 function intake(){
   const group=new THREE.Group();
   baseplate(group,1.94);
   // The barrel: a toothed drum. A barrel is not a knurled can — it drives the
   // train off teeth cut into its own wall, and that is what makes it mesh.
   const barrelWheel=wheel(34,{bore:.3,height:.34});
   const barrelAt=[-.52,.06];
   const drum=new THREE.Group();drum.position.set(barrelAt[0],0,barrelAt[1]);group.add(drum);
   put(drum,barrelWheel.geometry,gilt,[0,.3,0]);
   put(drum,ring(barrelWheel.pitch-.02,.3,.36,{chamfer:.04}),gilt,[0,.29,0]);
   put(drum,ring(barrelWheel.pitch-.04,.34,.06,{chamfer:.02}),nickel,[0,.5,0]);
   // The ratchet on the barrel crown, and the click that lets it wind one way.
   const ratchetWheel=new THREE.Group();ratchetWheel.position.y=.57;drum.add(ratchetWheel);
   put(ratchetWheel,ratchet({radius:.5,teeth:16,root:.4,bore:.16,height:.09}),blued);
   put(ratchetWheel,ring(.21,.11,.13,{chamfer:.018}),steel,[0,.06,0]);
   put(group,plate([
     [-.34,-.06],[-.1,-.3,.3,-.28,.42,-.06],[.5,.12,.24,.24,-.02,.18],[-.34,-.06]
   ],{height:.08,bevel:.026,holes:[[.3,-.04,.07]]}),blued,[barrelAt[0]+.62,.66,barrelAt[1]+.28]);
   put(group,ribbon([
     [barrelAt[0]+1.02,.68,barrelAt[1]+.5],[barrelAt[0]+.72,.68,barrelAt[1]+.82],
     [barrelAt[0]+.26,.69,barrelAt[1]+.92],[barrelAt[0]-.16,.69,barrelAt[1]+.82]
   ],{thickness:.026,sides:7}),steel);
   jewelAt(group,barrelAt[0]+.92,.7,barrelAt[1]+.32);
   put(group,shaft([
     {from:-.1,radius:.1,to:.14},{radius:.16,to:.52},{radius:.11,to:.78},{radius:.065,to:.9}
   ]),steel,[barrelAt[0],0,barrelAt[1]]);
   jewelAt(group,barrelAt[0],.84,barrelAt[1]);
   jewelAt(group,barrelAt[0],-.09,barrelAt[1]);
   // Centre wheel and third wheel, each placed where it engages the last.
   const centreWheel=wheel(22,{bore:.1,height:.1,spokes:4,spokeSize:.11});
   const centreAt=meshAt(barrelAt,barrelWheel.pitch,centreWheel.pitch,-.12);
   const centre=new THREE.Group();centre.position.set(centreAt[0],.16,centreAt[1]);group.add(centre);
   put(centre,centreWheel.geometry,gilt);
   put(centre,ring(.17,.07,.3,{chamfer:.02}),steel,[0,.14,0]);
   const thirdWheel=wheel(11,{bore:.05,height:.14,bevel:.014});
   const thirdAt=meshAt(centreAt,centreWheel.pitch,thirdWheel.pitch,1.72);
   const third=new THREE.Group();third.position.set(thirdAt[0],.16,thirdAt[1]);group.add(third);
   put(third,thirdWheel.geometry,steel);
   put(third,shaft([{from:-.09,radius:.048,to:.52}]),steel);
   jewelAt(group,thirdAt[0],.54,thirdAt[1]);
   // The bridge over the train, seated on three turned pillars.
   const pillars=[[-1.3,.62],[1.16,.66],[.62,-.86]];
   pillars.forEach(at=>{
     put(group,shaft([{from:.06,radius:.11,to:.6},{radius:.145,to:.78}]),nickel,[at[0],0,at[1]]);
   });
   put(group,plate([
     [-1.46,.5],[-1.6,-.16,-1.0,-.72,-.24,-.6],[.42,-.5,1.24,-1.02,1.34,-.4],
     [1.44,.28,.86,.9,.2,.72],[-.5,.58,-1.28,.94,-1.46,.5]
   ],{height:.14,bevel:.044,holes:[
     [thirdAt[0],thirdAt[1],.12],[centreAt[0],centreAt[1],.1],[-1.3,.62,.1],[1.16,.66,.1],[.62,-.86,.1]
   ]}),frosted,[0,.85,0]);
   jewelAt(group,centreAt[0],.93,centreAt[1]);
   pillars.forEach((at,i)=>screwAt(group,at[0],at[1],i*.7));
   // Into the mainplate, not the bridge, so these sit at plate height.
   screwAt(group,-1.62,-.72,.4,.09);
   screwAt(group,.28,1.46,1.1,.09);
   screwAt(group,1.72,-.2,-.5,.09);
   return {group,turn:[{node:drum,rate:-.16},{node:centre,rate:.16*34/22},{node:third,rate:-.16*34/11}]};
 }
 assemblies.push(intake());
 assemblies.forEach((entry,index)=>{
   entry.group.visible=index===0;
   scene.add(entry.group);
 });

 /* ------------------------------------------------------------------ palette
    Two grounds, crossfaded. Odd assemblies stand on white, even ones on black,
    and the bench, the sweep, the lights and the environment all change
    together — otherwise it is a filter rather than a room. */
 const GROUNDS=[
   {bench:0xd6d9df,fade:0xd2d5dc,sweepTop:0xeff0f4,sweepBottom:0xd8dbe1,clear:0xd8dbe1,
    key:2.4,rake:.6,ambient:.5,room:brightRoom,exposure:1},
   {bench:0x0b0d13,fade:0x080a10,sweepTop:0x121620,sweepBottom:0x05060a,clear:0x05060a,
    key:3.1,rake:1.1,ambient:.16,room:darkRoom,exposure:1.06}
 ];
 const ground={
   bench:new THREE.Color(GROUNDS[0].bench),fade:new THREE.Color(GROUNDS[0].fade),
   sweepTop:new THREE.Color(GROUNDS[0].sweepTop),sweepBottom:new THREE.Color(GROUNDS[0].sweepBottom),
   clear:new THREE.Color(GROUNDS[0].clear)
 };
 let roomIsDark=false;

 let last=0,time=0,activity=1,phase=0;
 function resize(){
   const box=size();
   renderer.setPixelRatio(pixelRatio());
   renderer.setSize(box.width,box.height,false);
   composer.setSize(box.width,box.height);
   camera.aspect=box.width/box.height;
   camera.updateProjectionMatrix();
 }
 addEventListener('resize',resize);resize();
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();state.markFailed();});
 let pointerX=0,pointerY=0;
 addEventListener('pointermove',event=>{
   const box=canvas.getBoundingClientRect();
   pointerX=((event.clientX-box.left)/Math.max(1,box.width))*2-1;
   pointerY=((event.clientY-box.top)/Math.max(1,box.height))*2-1;
 },{passive:true});

 function render(now){
   if(!state.ready)return;requestAnimationFrame(render);
   if(document.hidden)return;
   const dt=Math.min(.05,(now-last)/1000||.016);last=now;
   const ease=state.paused?1:1-Math.exp(-dt*6);
   if(!state.paused)time+=dt;
   activity+=((state.slow?.2:1)-activity)*ease;
   phase=clamp(state.phase??0,0,assemblies.length-1);

   // Every wheel in the visible assembly turns, at its own ratio.
   assemblies.forEach((entry,index)=>{
     const near=Math.max(0,1-Math.abs(phase-index));
     entry.group.visible=near>.004;
     if(!entry.group.visible)return;
     entry.group.scale.setScalar(mix(.86,1,smoothstep(near)));
     entry.group.position.y=mix(-.5,0,smoothstep(near));
     entry.turn.forEach(part=>{
       if(!state.paused)part.node.rotation.y+=dt*part.rate*activity;
     });
   });

   // The ground inverts with the chapter, and everything that makes the room
   // moves with it.
   const target=GROUNDS[Math.round(phase)%2===1?1:0];
   ground.bench.lerp(new THREE.Color(target.bench),ease*.4);
   ground.fade.lerp(new THREE.Color(target.fade),ease*.4);
   ground.sweepTop.lerp(new THREE.Color(target.sweepTop),ease*.4);
   ground.sweepBottom.lerp(new THREE.Color(target.sweepBottom),ease*.4);
   ground.clear.lerp(new THREE.Color(target.clear),ease*.4);
   benchMaterial.color.copy(ground.bench);
   fadeMaterial.uniforms.uColor.value.copy(ground.fade);
   sweepMaterial.uniforms.uTop.value.copy(ground.sweepTop);
   sweepMaterial.uniforms.uBottom.value.copy(ground.sweepBottom);
   renderer.setClearColor(ground.clear);
   key.intensity+=(target.key-key.intensity)*ease*.4;
   rake.intensity+=(target.rake-rake.intensity)*ease*.4;
   ambient.intensity+=(target.ambient-ambient.intensity)*ease*.4;
   renderer.toneMappingExposure+=(target.exposure-renderer.toneMappingExposure)*ease*.4;
   const wantsDark=target===GROUNDS[1];
   if(wantsDark!==roomIsDark){roomIsDark=wantsDark;scene.environment=wantsDark?darkRoom:brightRoom;}

   // A macro lens on a stand: it breathes, and it leans toward the pointer.
   const drift=state.paused?0:Math.sin(time*.2)*.04;
   camera.position.set(.9+pointerX*.36,2.55+drift+pointerY*-.26,8.1);
   camera.lookAt(-.04,.36,0);

   film.uTime.value=time;
   film.uGrain.value=state.paused?0:1;
   composer.render();
 }

 renderer.compile(scene,camera);
 renderer.render(scene,camera);
 state.boot?.(.92);
 state.markReady();
 requestAnimationFrame(render);
}
