import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

if(!window.dotpi)await new Promise(resolve=>window.addEventListener('dotpi-ui-ready',resolve,{once:true}));
const state=window.dotpi;
try{boot();}catch(error){console.error('Scene initialization failed',error);state.markFailed();}

/*
  A product shot, not a light show.

  Everything here is the opposite of a dark 3D scene: a bright studio, a real
  shadow on a real floor, polished metal that has something to reflect, a long
  lens, and no glow of any kind. There is one object at a time, it sits on the
  ground, and the camera never moves.

  Five states, and the transition between them is mechanical: the outgoing
  form collapses and spins out while the next one grows in, the way a turret
  indexes. Nothing drifts, nothing floats, nothing pulses.

    01 whole      a bearing ball
    02 divided    the same ball cut by a plane, and the plane is the split
    03 paired     two links, interlocked
    04 held       a sealed capsule with the pair inside it
    05 returned   one closed ring
*/
function boot(){
 const canvas=document.querySelector('#scene');
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
 const size=()=>({width:canvas.clientWidth||innerWidth,height:canvas.clientHeight||innerHeight});
 const stacked=()=>matchMedia('(max-width: 900px)').matches;
 const pixelRatio=()=>Math.min(devicePixelRatio||1,stacked()?2:1.75);
 const first=size();
 renderer.setPixelRatio(pixelRatio());
 renderer.setSize(first.width,first.height,false);
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.06;
 renderer.setClearColor(0xdfe1e7);
 // A real shadow is what puts an object on a floor. It is the single most
 // valuable thing in a bright scene and it costs one map.
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;

 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(28,first.width/first.height,.1,60);
 camera.position.set(.5,2.05,9.9);
 const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(first.width,first.height,{
   type:THREE.HalfFloatType,samples:stacked()?0:4
 }));
 composer.addPass(new RenderPass(scene,camera));
 composer.addPass(new OutputPass());
 // No bloom, no vignette, no chromatic anything. Just the grain a camera has,
 // which is the difference between a render and a photograph of a render.
 const filmUniforms={tDiffuse:{value:null},uTime:{value:0},uGrain:{value:1},uTexel:{value:new THREE.Vector2()}};
 const film=new ShaderPass({
   uniforms:filmUniforms,
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:[
     'varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uGrain;',
     'float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(443.897,441.423,437.195));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}',
     'void main(){',
     '  vec3 col=texture2D(tDiffuse,vUv).rgb;',
     '  float lum=dot(col,vec3(.2126,.7152,.0722));',
     // Grain sits in the midtones on a bright frame, not in the shadows.
     '  float g=grain(vUv*vec2(1220.,700.)+vec2(fract(uTime*.7)*13.7,fract(uTime*.53)*7.1))-.5;',
     '  col+=g*uGrain*.016*(1.-abs(lum-.5)*1.4);',
     '  gl_FragColor=vec4(clamp(col,0.,1.),1.);',
     '}'
   ].join('\n')
 });
 composer.addPass(film);
 const filmPass=film.uniforms;

 /* ------------------------------------------------------------------ studio
    Big white sources, close in. Polished metal is only ever as good as what it
    has to reflect, and a bright room full of soft boxes is what makes chrome
    read as chrome rather than as grey plastic. */
 function studioRoom(){
   const room=new THREE.Scene();
   room.background=new THREE.Color(0xf4f5f8);
   const box=(w,h,power,position,rotation)=>{
     const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({
       color:new THREE.Color(0xffffff).multiplyScalar(power),side:THREE.DoubleSide
     }));
     panel.position.fromArray(position);panel.rotation.fromArray(rotation);
     room.add(panel);
   };
   box(9,5,5.2,[0,4.6,-1.4],[-.95,0,0]);
   box(6,7,3.1,[-4.4,1.6,2.2],[0,1.05,0]);
   box(5,6,2.2,[4.6,1.4,1.4],[0,-1.15,0]);
   box(9,4,1.5,[0,.2,-5],[0,0,0]);
   box(10,10,.85,[0,-3,0],[-1.5708,0,0]);
   return room;
 }
 const pmrem=new THREE.PMREMGenerator(renderer);
 const environment=pmrem.fromScene(studioRoom(),.02);
 scene.environment=environment.texture;pmrem.dispose();

 const key=new THREE.DirectionalLight(0xffffff,2.1);
 key.position.set(-3.4,6.4,4.2);
 key.castShadow=true;
 key.shadow.mapSize.set(2048,2048);
 key.shadow.camera.left=-3.4;key.shadow.camera.right=3.4;
 key.shadow.camera.top=3.4;key.shadow.camera.bottom=-3.4;
 key.shadow.camera.near=.5;key.shadow.camera.far=18;
 key.shadow.bias=-.0006;
 key.shadow.radius=3;
 scene.add(key);
 const fill=new THREE.DirectionalLight(0xdfe6ff,.5);fill.position.set(4,2,-3);scene.add(fill);
 scene.add(new THREE.HemisphereLight(0xffffff,0xc6cad4,.55));

 /* -------------------------------------------------------------- the studio
    A seamless floor: the ground fades out before it ends, so there is no edge
    anywhere in frame, and a graduated wall behind it. This is a cyclorama, and
    it is why product photographs have no horizon. */
 const floorMaterial=new THREE.MeshStandardMaterial({color:0xe4e6ea,roughness:.86,metalness:0});
 const floor=new THREE.Mesh(new THREE.CircleGeometry(15,96),floorMaterial);
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 // A flat sweep, not a dome. A lit floor and an unlit dome can never match
 // exactly where they meet, and that mismatch is a horizon — which a product
 // shot must not have. So the backdrop is one card behind everything, the
 // floor dissolves into precisely its base tone, and there is no join at all.
 const sweep=new THREE.Mesh(new THREE.PlaneGeometry(80,46),new THREE.ShaderMaterial({
   depthWrite:false,
   uniforms:{uTop:{value:new THREE.Color(0xf2f3f6)},uBottom:{value:new THREE.Color(0xdfe1e7)}},
   vertexShader:'varying float vH;void main(){vec4 world=modelMatrix*vec4(position,1.);vH=clamp((world.y+6.)/22.,0.,1.);gl_Position=projectionMatrix*viewMatrix*world;}',
   fragmentShader:'varying float vH;uniform vec3 uTop,uBottom;void main(){gl_FragColor=vec4(mix(uBottom,uTop,pow(max(0.,vH),.85)),1.);}'
 }));
 sweep.position.set(0,6,-16);sweep.renderOrder=-10;scene.add(sweep);
 // The floor's own falloff, so its far edge never shows against the wall.
 const fade=new THREE.Mesh(new THREE.RingGeometry(3.4,15,96),new THREE.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{uColor:{value:new THREE.Color(0xdfe1e7)}},
   vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 vP;uniform vec3 uColor;void main(){float a=smoothstep(3.4,9.5,length(vP.xy));gl_FragColor=vec4(uColor,a);}'
 }));
 fade.rotation.x=-Math.PI/2;fade.position.y=.002;scene.add(fade);

 /* --------------------------------------------------------------- materials */
 const chrome=new THREE.MeshPhysicalMaterial({
   color:0xf2f4f8,metalness:1,roughness:.08,envMapIntensity:1.25,
   clearcoat:.4,clearcoatRoughness:.06
 });
 const brushed=new THREE.MeshPhysicalMaterial({
   color:0xc7cbd4,metalness:1,roughness:.32,envMapIntensity:1.1
 });
 const anodised=new THREE.MeshPhysicalMaterial({
   color:0x4b3bff,metalness:.72,roughness:.2,envMapIntensity:1.05,clearcoat:.5
 });
 const grey=new THREE.MeshPhysicalMaterial({
   color:0x9ba0ad,metalness:.25,roughness:.62,envMapIntensity:.6
 });
 const dressed=object=>{
   object.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=false;}});
   return object;
 };

 /* -------------------------------------------------------------- 01 · whole
    A bearing ball. Nothing has happened to it yet, and a perfect sphere is the
    only shape that says that. */
 const whole=new THREE.Group();scene.add(whole);
 whole.add(new THREE.Mesh(new THREE.SphereGeometry(1,96,64),chrome));
 whole.position.y=1;
 dressed(whole);

 /* ------------------------------------------------------------ 02 · divided
    The same ball, cut by one plane, and the height of the cut is the split.
    The kept side stays polished and moves in; the side that leaves goes matte
    and moves out. A cap plus its own disc, so the cut face is a real surface
    that catches the key. */
 const divided=new THREE.Group();scene.add(divided);
 divided.position.y=1;
 function cap(theta,material,flip){
   const group=new THREE.Group();
   const shell=new THREE.Mesh(new THREE.SphereGeometry(1,96,48,0,Math.PI*2,0,theta),material);
   group.add(shell);
   const face=new THREE.Mesh(new THREE.CircleGeometry(Math.sin(theta),96),material);
   face.rotation.x=-Math.PI/2;
   face.position.y=Math.cos(theta);
   group.add(face);
   if(flip)group.rotation.x=Math.PI;
   return group;
 }
 let keptCap=null,goneCap=null;
 function rebuildDivided(kept){
   if(keptCap){divided.remove(keptCap);keptCap.traverse(n=>n.geometry?.dispose());}
   if(goneCap){divided.remove(goneCap);goneCap.traverse(n=>n.geometry?.dispose());}
   // The cut sits so that the kept cap's height is the retained share.
   const theta=Math.acos(clamp(1-2*kept,-.94,.94));
   keptCap=dressed(cap(theta,chrome,false));
   goneCap=dressed(cap(Math.PI-theta,grey,true));
   divided.add(keptCap,goneCap);
 }
 rebuildDivided(.5);
 let builtKept=.5;

 /* ------------------------------------------------------------- 03 · paired
    Two links, interlocked. Neither one is a pool on its own, and they cannot
    be separated without undoing the pair — which is the whole idea. */
 const paired=new THREE.Group();scene.add(paired);
 paired.position.y=.88;
 const linkA=new THREE.Mesh(new THREE.TorusGeometry(.66,.2,48,140),chrome);
 const linkB=new THREE.Mesh(new THREE.TorusGeometry(.66,.2,48,140),anodised);
 linkB.rotation.y=Math.PI/2;
 linkB.position.x=.66;
 paired.position.x=-.33;
 paired.add(linkA,linkB);
 dressed(paired);

 /* ---------------------------------------------------------------- 04 · held
    A sealed capsule with the pair inside it. You cannot see the position from
    outside, which is exactly what holding one looks like — so the lid opens
    when the reader asks what is in there. */
 const held=new THREE.Group();scene.add(held);
 held.position.y=.02;
 const shell=new THREE.Mesh(new THREE.CylinderGeometry(1.02,1.02,1.5,96,1,false),brushed);
 shell.position.y=.75;held.add(shell);
 const lid=new THREE.Group();lid.position.y=1.5;held.add(lid);
 lid.add(new THREE.Mesh(new THREE.CylinderGeometry(1.08,1.02,.16,96),chrome));
 const boltRing=new THREE.InstancedMesh(new THREE.CylinderGeometry(.062,.062,.09,18),chrome,8);
 {
   const matrix=new THREE.Matrix4(),spin=new THREE.Quaternion(),at=new THREE.Vector3();
   const one=new THREE.Vector3(1,1,1);
   for(let i=0;i<8;i++){
     const a=i/8*Math.PI*2;
     at.set(Math.cos(a)*.84,.1,Math.sin(a)*.84);
     boltRing.setMatrixAt(i,matrix.compose(at,spin,one));
   }
   boltRing.instanceMatrix.needsUpdate=true;
 }
 lid.add(boltRing);
 const heldMark=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,20,80),anodised);
 heldMark.rotation.x=Math.PI/2;heldMark.position.y=.13;lid.add(heldMark);
 const base=new THREE.Mesh(new THREE.CylinderGeometry(1.14,1.14,.1,96),chrome);
 base.position.y=.05;held.add(base);
 // The pair, inside. It is only ever seen when the lid is off its seat.
 const inner=new THREE.Group();inner.position.y=.78;inner.scale.setScalar(.62);held.add(inner);
 const innerA=new THREE.Mesh(new THREE.TorusGeometry(.66,.2,36,110),chrome);
 const innerB=new THREE.Mesh(new THREE.TorusGeometry(.66,.2,36,110),anodised);
 innerB.rotation.y=Math.PI/2;innerB.position.x=.66;inner.position.x=-.2;
 inner.add(innerA,innerB);
 dressed(held);
 // A ring of light that runs up the capsule when the reader asks whether it can
 // be checked. It is the one emissive thing in the scene, and it is a readout.
 const auditMaterial=new THREE.MeshBasicMaterial({color:0x4b3bff,transparent:true,opacity:0});
 const audit=new THREE.Mesh(new THREE.TorusGeometry(1.06,.012,10,110),auditMaterial);
 audit.rotation.x=Math.PI/2;held.add(audit);

 /* ------------------------------------------------------------ 05 · returned
    One ring, closed, with no seam anywhere on it. */
 const returned=new THREE.Group();scene.add(returned);
 returned.position.y=1.06;
 returned.add(new THREE.Mesh(new THREE.TorusGeometry(.86,.18,56,180),chrome));
 dressed(returned);

 /* ---------------------------------------------------------------- indexing
    Five forms, one at a time. The weight collapses fast, so what the eye sees
    is a mechanical exchange rather than two objects dissolving through each
    other. */
 const forms=[whole,divided,paired,held,returned];
 const rest=[1,1,.88,.02,1.06];
 const weightOf=(phase,index)=>{
   const gap=Math.abs(phase-index);
   if(gap>=1)return 0;
   const linear=1-gap;
   return linear*linear*linear;
 };

 let last=0,time=0,spin=0,traceAge=99,seen=0,activity=1;
 function resize(){
   const box=size();
   renderer.setPixelRatio(pixelRatio());
   renderer.setSize(box.width,box.height,false);
   composer.setSize(box.width,box.height);
   camera.aspect=box.width/box.height;
   camera.updateProjectionMatrix();
   filmPass.uTexel.value.set(1/box.width,1/box.height);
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
   activity=activity+((state.slow?.22:1)-activity)*ease;
   if(!state.paused)spin+=dt*.24*activity;
   if(state.trace!==seen){seen=state.trace;traceAge=0;}
   if(traceAge<6)traceAge+=dt;

   const phase=clamp(state.phase??0,0,4);

   // Only the divided ball has to be rebuilt, and only when the slider has
   // actually moved enough to see.
   if(Math.abs(state.allocation-builtKept)>.02&&weightOf(phase,1)>.001){
     builtKept=state.allocation;rebuildDivided(builtKept);
   }

   forms.forEach((form,index)=>{
     const weight=weightOf(phase,index);
     form.visible=weight>.004;
     if(!form.visible)return;
     form.scale.setScalar(weight);
     form.position.y=rest[index]*weight;
     // The outgoing form turns out of frame as it collapses, the incoming turns
     // into it: one indexing movement, not a fade.
     const lead=phase-index;
     form.rotation.y=spin+lead*1.15;
     form.rotation.x=lead*.12;
   });

   // 02 — the two halves stand apart by the share that leaves.
   if(divided.visible){
     const apart=.3+(1-builtKept)*.5;
     keptCap.position.y+=(apart-keptCap.position.y)*ease*.5;
     goneCap.position.y=0;
   }
   // 03 — a swap runs one link right around and settles it back.
   if(paired.visible){
     const pulse=traceAge<2.4?Math.sin(clamp(traceAge/2.4)*Math.PI):0;
     linkA.rotation.z=Math.sin(time*.5)*.06+pulse*Math.PI*2;
     linkB.rotation.z=-Math.sin(time*.5)*.06;
   }
   // 04 — the lid answers the question. Closed and marked; lifted and turned so
   // the pair inside shows; or sealed with a ring of light running up it.
   if(held.visible){
     const open=state.reserve===1?1:0;
     const check=state.reserve===2?1:0;
     lid.position.y+=((1.5+open*1.15)-lid.position.y)*ease*.6;
     lid.rotation.y+=(open*.5-lid.rotation.y)*ease*.6;
     inner.rotation.y=spin*1.6;
     auditMaterial.opacity+=(check*.85-auditMaterial.opacity)*ease*.5;
     audit.position.y=check?.12+((time*.55)%1)*1.5:.12;
     heldMark.rotation.z+=dt*.3*activity;
   }

   // The camera does not move. It breathes, and it leans a little toward the
   // pointer, and that is all.
   const drift=state.paused?0:Math.sin(time*.22)*.045;
   camera.position.set(.5+pointerX*.24,2.05+drift+pointerY*-.16,9.9);
   camera.lookAt(0,.98,0);

   filmPass.uTime.value=time;
   filmPass.uGrain.value=state.paused?0:1;
   composer.render();
 }

 renderer.compile(scene,camera);
 // Warm every program before the first frame so nothing stalls on first sight.
 forms.forEach(form=>{form.visible=true;});
 renderer.render(scene,camera);
 forms.forEach((form,index)=>{form.visible=index===0;});
 state.boot?.(.9);
 state.markReady();
 requestAnimationFrame(render);
}
