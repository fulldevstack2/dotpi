import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {journeyAt,poseAt,clamp,blend,smoothstep} from './journey.js';

if(!window.dotpi)await new Promise(resolve=>window.addEventListener('dotpi-ui-ready',resolve,{once:true}));
const state=window.dotpi;
try{boot();}catch(error){console.error('Scene initialization failed',error);state.markFailed();}

function boot(){
 const canvas=document.querySelector('#scene');
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const mobile=()=>innerWidth<700;
 // Render scale, not pixel ratio: on a 1x display the buffer is drawn at 1.5x
 // and downsampled, which cleans up shader-drawn edges that MSAA cannot touch.
 // On dense mobile displays it stays below the device ratio instead.
 const pixelRatio=()=>{
   const dpr=devicePixelRatio||1;
   return mobile()?Math.min(dpr,1.5):Math.max(1.5,Math.min(dpr,1.75));
 };
 renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
 renderer.setClearColor(0x05060c);
 const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x05070f,.028);
 const camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.1,320);
 const renderTarget=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:mobile()?0:2});
 const composer=new EffectComposer(renderer,renderTarget);
 composer.addPass(new RenderPass(scene,camera));
 // A single non-finite fragment used to spread through the bloom blur and black
 // out the whole frame. Anything that is not a real number stops here.
 composer.addPass(new ShaderPass({
   uniforms:{tDiffuse:{value:null}},
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 vUv;uniform sampler2D tDiffuse;void main(){vec4 c=texture2D(tDiffuse,vUv);vec3 v=c.rgb;if(v.r!=v.r)v.r=0.;if(v.g!=v.g)v.g=0.;if(v.b!=v.b)v.b=0.;gl_FragColor=vec4(clamp(v,0.,60.),1.);}'
 }));
 const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.42,.76,.62);
 composer.addPass(bloom);composer.addPass(new OutputPass());
 /* -------------------------------------------------------------------- lens
    The film layer, and the single biggest difference between a render and a
    photograph. A viewport is uniformly sharp, uniformly clean and evenly lit
    to the corners; a photograph has a focal plane, a lens that separates
    colour toward the edges, grain that lives in the shadows, and light that
    falls away at the frame edge. The focal point tracks the fee, so the frame
    is literally focused on the thing the reader is following.
    It runs after OutputPass, grading in display space where the curve behaves,
    and only ever touches the canvas: the copy above it stays crisp. */
 const lens=new ShaderPass({
   uniforms:{
     tDiffuse:{value:null},
     uTime:{value:0},
     uAspect:{value:innerWidth/innerHeight},
     uTexel:{value:new THREE.Vector2(1/innerWidth,1/innerHeight)},
     uFocus:{value:new THREE.Vector2(.5,.5)},
     uSoft:{value:1.15},
     uAberration:{value:1},
     uGrain:{value:1},
     uVignette:{value:1},
     uLift:{value:new THREE.Color(0x121734)},
     uGain:{value:new THREE.Color(0xe6ebff)}
   },
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:[
     'varying vec2 vUv;',
     'uniform sampler2D tDiffuse;',
     'uniform float uTime,uAspect,uSoft,uAberration,uGrain,uVignette;',
     'uniform vec2 uTexel,uFocus;',
     'uniform vec3 uLift,uGain;',
     'float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(443.897,441.423,437.195));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}',
     'void main(){',
     '  vec2 uv=vUv;',
     '  vec2 off=(uv-uFocus)*vec2(uAspect,1.);',
     '  float r=min(length(off),1.5);',
     '  float fall=r*r;',
     '  vec2 dir=r>1e-4?off/r:vec2(0.);',
     '  vec2 radial=vec2(dir.x/uAspect,dir.y);',
     // Colour separates along the radius the way a fast prime does, never sideways.
     '  vec2 ca=radial*uAberration*fall*.0034;',
     '  vec3 col=vec3(texture2D(tDiffuse,uv+ca).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-ca).b);',
     // The field falls out of focus away from the subject.
     '  float soft=uSoft*fall*1.9;',
     '  if(soft>.02){',
     '    vec2 span=uTexel*soft*2.6;',
     '    vec3 sum=col*2.;',
     '    for(int i=0;i<6;i++){',
     '      float a=float(i)*1.0472;',
     '      sum+=texture2D(tDiffuse,uv+vec2(cos(a),sin(a))*span).rgb;',
     '    }',
     '    col=sum/8.;',
     '  }',
     '  float lum=dot(col,vec3(.2126,.7152,.0722));',
     // Lift the shadows into indigo, roll the highlights toward ice.
     '  col+=uLift*(1.-smoothstep(0.,.42,lum))*.5;',
     '  col=mix(col,uGain*lum,smoothstep(.6,1.,lum)*.22);',
     '  col=clamp(col,0.,1.);',
     // A gentle S: the blacks sit down without crushing.
     '  col=mix(col,col*col*(3.-2.*col),.3);',
     '  vec2 frame=(vUv-.5)*vec2(uAspect,1.);',
     '  col*=1.-uVignette*.72*pow(clamp(length(frame)/1.16,0.,1.),2.4);',
     // Grain, heavier in the shadows the way film is. It freezes when motion is off.
     '  float g=grain(vUv*vec2(1180.,680.)+vec2(fract(uTime*.7)*13.7,fract(uTime*.53)*7.1))-.5;',
     '  col+=g*uGrain*.03*mix(1.,.22,smoothstep(0.,.55,lum));',
     '  gl_FragColor=vec4(clamp(col,0.,1.),1.);',
     '}'
   ].join('\n')
 });
 composer.addPass(lens);
 // ShaderPass clones the uniforms it is handed, so hold the material's own set.
 const lensUniforms=lens.uniforms;

 /* ------------------------------------------------------------------ studio
    Black, polished silver, and one violet-to-ice accent shared with the
    typography. Chrome is only ever as good as what it has to reflect, so the
    environment is a small procedural softbox studio rather than an ambient
    guess: that is what makes a render read as a product shot.  */
 const CYAN=0xdfe6ff,INDIGO=0x8f86ff,AMBER=0xd9d2ff,COLD=0x7f86ab,ACCENT_LIGHT=0xc9c6ff;
 function studio(){
   const room=new THREE.Scene();
   room.background=new THREE.Color(0x10131f);
   const softbox=(w,h,color,power,position,rotation)=>{
     const light=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
       new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}));
     light.position.set(...position);light.rotation.set(...rotation);room.add(light);
   };
   softbox(17,8,0xffffff,4.2,[0,8,-5],[-.72,0,0]);
   softbox(13,13,0xa9b8ff,1.7,[-11,3,4],[0,1.15,0]);
   softbox(11,11,0xd8c8ff,1.05,[11,2,4],[0,-1.15,0]);
   softbox(24,3,0xffffff,2.1,[0,-4,-9],[1.25,0,0]);
   softbox(8,8,0x8f86ff,1.3,[0,2,13],[0,Math.PI,0]);
   softbox(26,26,0x1a2340,.9,[0,-9,0],[-Math.PI/2,0,0]);
   return room;
 }
 const pmrem=new THREE.PMREMGenerator(renderer);
 const environment=pmrem.fromScene(studio(),.03);
 scene.environment=environment.texture;pmrem.dispose();
 const chrome=new THREE.MeshPhysicalMaterial({color:0xf6f7fb,metalness:1,roughness:.15,envMapIntensity:1.15,clearcoat:.45,clearcoatRoughness:.12});
 const iridescent=new THREE.MeshPhysicalMaterial({color:0xe6e8f6,metalness:.92,roughness:.17,envMapIntensity:1.2,iridescence:1,iridescenceIOR:1.34,iridescenceThicknessRange:[140,680]});
 const lacquer=new THREE.MeshPhysicalMaterial({color:0x0a0b12,metalness:.7,roughness:.18,envMapIntensity:.85,clearcoat:.8,clearcoatRoughness:.08});
 const structural=new THREE.MeshPhysicalMaterial({color:0x252836,metalness:.86,roughness:.28,envMapIntensity:.9});
 const plate=lacquer;
 const emissive=hex=>new THREE.MeshBasicMaterial({color:new THREE.Color(hex)});
 const additive=(hex,opacity)=>new THREE.MeshBasicMaterial({color:new THREE.Color(hex),transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false});
 const lineMat=(hex,opacity)=>new THREE.LineBasicMaterial({color:new THREE.Color(hex),transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false});
 scene.add(new THREE.HemisphereLight(0x9aa8d8,0x08080e,.28));
 const key=new THREE.DirectionalLight(0xeef2ff,.85);key.position.set(-9,14,8);scene.add(key);
 const rim=new THREE.DirectionalLight(0x8f86ff,.6);rim.position.set(9,5,-16);scene.add(rim);

 /* ------------------------------------------------------------- solid forms
    A primitive reads as a primitive. Everything structural in the journey is
    built from an extruded profile with a real chamfer instead of a six-sided
    cylinder, because the thin highlight running along an eased edge is most of
    what separates a modelled object from a box. Same reason the tokens are
    struck from a lathe profile with a raised rim and fluting rather than
    stamped on a disc. */
 const hexShape=(radius,turn=Math.PI/6)=>{
   const shape=new THREE.Shape();
   for(let i=0;i<6;i++){
     const a=i/6*Math.PI*2+turn,x=Math.cos(a)*radius,y=Math.sin(a)*radius;
     i?shape.lineTo(x,y):shape.moveTo(x,y);
   }
   shape.closePath();
   return shape;
 };
 // A chamfered slab lying in the XZ plane, centred on its own height.
 function hexSlab(radius,height,chamfer){
   const bevel=Math.min(chamfer??Math.min(.075,height*.3),height*.45,radius*.35);
   const geometry=new THREE.ExtrudeGeometry(hexShape(radius-bevel),{
     depth:Math.max(.002,height-bevel*2),steps:1,
     bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3
   });
   geometry.rotateX(-Math.PI/2);
   geometry.translate(0,bevel-height/2,0);
   return geometry;
 }
 // The same slab with a hexagonal void through it, so a vessel has wall
 // thickness and an inside edge that catches light.
 function hexWall(outer,inner,height,chamfer){
   const bevel=Math.min(chamfer??.045,height*.4,(outer-inner)*.35);
   const shape=hexShape(outer-bevel);
   shape.holes.push(hexShape(inner+bevel));
   const geometry=new THREE.ExtrudeGeometry(shape,{
     depth:Math.max(.002,height-bevel*2),steps:1,
     bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2
   });
   geometry.rotateX(-Math.PI/2);
   geometry.translate(0,bevel-height/2,0);
   return geometry;
 }
 // A struck coin, axis along Z: dished face, raised rim, chamfered edge.
 function coinGeometry(radius,half){
   const chamfer=Math.min(.05,half*.8),profile=[
     [0,half*.62],[radius*.56,half*.66],[radius*.68,half],[radius-chamfer,half],
     [radius,half-chamfer],[radius,-(half-chamfer)],[radius-chamfer,-half],
     [radius*.68,-half],[radius*.56,-half*.66],[0,-half*.62]
   ].map(point=>new THREE.Vector2(point[0],point[1]));
   const geometry=new THREE.LatheGeometry(profile,72);
   geometry.rotateX(Math.PI/2);
   return geometry;
 }
 // Fluting around a coin's edge. One instanced draw, and the reason the edge
 // does not read as a smooth extruded circle when it turns.
 function fluting(radius,half,count,material){
   const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.028,.02,half*1.45),material,count);
   const matrix=new THREE.Matrix4(),spin=new THREE.Quaternion(),at=new THREE.Vector3();
   const one=new THREE.Vector3(1,1,1),axis=new THREE.Vector3(0,0,1);
   for(let i=0;i<count;i++){
     const a=i/count*Math.PI*2;
     at.set(Math.cos(a)*radius,Math.sin(a)*radius,0);
     spin.setFromAxisAngle(axis,a);
     mesh.setMatrixAt(i,matrix.compose(at,spin,one));
   }
   mesh.instanceMatrix.needsUpdate=true;
   return mesh;
 }
 // A bevelled polygon, extruded: an emboss with an edge rather than a decal.
 function polyEmboss(sides,radius,turn){
   const shape=new THREE.Shape();
   for(let i=0;i<sides;i++){
     const a=i/sides*Math.PI*2+turn,x=Math.cos(a)*radius,y=Math.sin(a)*radius;
     i?shape.lineTo(x,y):shape.moveTo(x,y);
   }
   shape.closePath();
   return new THREE.ExtrudeGeometry(shape,{
     depth:.016,steps:1,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:2
   });
 }

 /* --------------------------------------------------------------- scene data
    Every number a person would want to change while looking at the result. It
    is overridden by assets/scene.json when that file exists, and edited live
    by the tweaker panel at ?tweak — which prints a new scene.json to paste
    back. Nothing here is read once: the render loop reads it every frame, so
    a change is visible in the same frame it is made. */
 const SCENE={
   cameraPose:[
     [8.6,4.9,10.5],[10,10.4,5],[-.5,7,-.5],[-4,5,-10],[7.5,6.8,-13.5],
     [9.3,6,-22],[14.6,6.6,-27.4],[10,10,-18],[-8,7.8,-11],[-4,10,1],[8.6,4.9,10.5]],
   cameraTarget:[
     [0,.6,0],[-3,0,-5],[-5,0,-10],[-1,0,-16],[0,.25,-22],
     [6,0,-29],[10,.6,-35],[7,.6,-29],[1.2,1.8,-22.7],[0,1,-12],[0,.6,0]],
   framing:[-.19,-.2,.20,.12,-.20,0,.16,0,-.20,-.12,-.1],
   lensSoft:1,lensAberration:1,lensGrain:1,lensVignette:1,
   backdropStrength:.62,backdropSize:3.4,
   fieldSpeed:.055,fieldSwirl:1.35,fieldDrift:.02,fieldReach:34,fieldSize:.085,
   fogDensity:.028,exposure:1,bloom:.42
 };
 // name, min, max, step — the tweaker builds itself from this.
 const TUNE=[
   ['lensSoft',0,2.5,.01],['lensAberration',0,4,.01],['lensGrain',0,2,.01],['lensVignette',0,1.6,.01],
   ['backdropStrength',0,2,.01],['backdropSize',.5,10,.05],
   ['fieldSpeed',0,.3,.001],['fieldSwirl',.2,4,.01],['fieldDrift',0,.15,.001],
   ['fieldReach',5,80,.5],['fieldSize',.01,.3,.002],
   ['fogDensity',0,.08,.0005],['exposure',.4,1.8,.01],['bloom',0,1.5,.01]
 ];
 state.scene=SCENE;

 /* --------------------------------------------------------- type as geometry
    A word in the world, not a decal on a plane and not DOM text floating over
    the canvas: real extruded geometry that takes the chapter's key light along
    its bevel, is occluded by anything that passes in front of it, and sits in
    the same fog as the rest of the scene.
    There is no font file to ship. The word is rasterised once with the page's
    own webfont, the alpha boundary is traced with marching squares —
    interpolated, so the contour is smooth rather than stepped — simplified,
    sorted into outlines and counters, and extruded. Cells are keyed by their
    shared edge rather than by a float coordinate, so the segments stitch into
    closed loops exactly instead of nearly. */
 function traceAlpha(data,width,height,level){
   const alphaAt=(x,y)=>(x<0||y<0||x>=width||y>=height)?0:data[(y*width+x)*4+3]/255;
   const points=new Map(),links=new Map();
   const cross=(a,b)=>(level-a)/(b-a);
   const put=(id,x,y)=>{if(!points.has(id))points.set(id,[x,y]);return id;};
   const join=(a,b)=>{
     if(!links.has(a))links.set(a,[]);
     if(!links.has(b))links.set(b,[]);
     links.get(a).push(b);links.get(b).push(a);
   };
   for(let y=0;y<height-1;y++){
     for(let x=0;x<width-1;x++){
       const a=alphaAt(x,y),b=alphaAt(x+1,y),c=alphaAt(x+1,y+1),d=alphaAt(x,y+1);
       const inA=a>level,inB=b>level,inC=c>level,inD=d>level;
       if(inA===inB&&inB===inC&&inC===inD)continue;
       const edges=[];
       if(inA!==inB)edges.push(put('h'+x+','+y,x+cross(a,b),y));
       if(inB!==inC)edges.push(put('v'+(x+1)+','+y,x+1,y+cross(b,c)));
       if(inD!==inC)edges.push(put('h'+x+','+(y+1),x+cross(d,c),y+1));
       if(inA!==inD)edges.push(put('v'+x+','+y,x,y+cross(a,d)));
       if(edges.length===2)join(edges[0],edges[1]);
       // A saddle can be split either way; one consistent choice still closes
       // every loop, and a glyph never depends on which.
       else if(edges.length===4){join(edges[0],edges[3]);join(edges[1],edges[2]);}
     }
   }
   const loops=[],seen=new Set();
   for(const start of links.keys()){
     if(seen.has(start))continue;
     const loop=[];
     let current=start;
     while(current&&!seen.has(current)){
       seen.add(current);loop.push(points.get(current));
       current=(links.get(current)||[]).find(id=>!seen.has(id));
     }
     if(loop.length>9)loops.push(loop);
   }
   return loops;
 }
 // Douglas-Peucker. A traced glyph carries a point per pixel of boundary; the
 // letterform survives losing nine in ten of them, and the extruder does not.
 function simplify(loop,tolerance){
   if(loop.length<4)return loop;
   const keep=new Uint8Array(loop.length);
   keep[0]=keep[loop.length-1]=1;
   const stack=[[0,loop.length-1]];
   while(stack.length){
     const [from,to]=stack.pop();
     if(to-from<2)continue;
     const ax=loop[from][0],ay=loop[from][1],bx=loop[to][0],by=loop[to][1];
     const dx=bx-ax,dy=by-ay,span=Math.hypot(dx,dy)||1e-6;
     let worst=0,at=-1;
     for(let i=from+1;i<to;i++){
       const distance=Math.abs((loop[i][0]-ax)*dy-(loop[i][1]-ay)*dx)/span;
       if(distance>worst){worst=distance;at=i;}
     }
     if(worst>tolerance&&at>0){keep[at]=1;stack.push([from,at],[at,to]);}
   }
   return loop.filter((_,i)=>keep[i]);
 }
 const loopArea=loop=>{
   let sum=0;
   for(let i=0;i<loop.length;i++){
     const a=loop[i],b=loop[(i+1)%loop.length];
     sum+=a[0]*b[1]-b[0]*a[1];
   }
   return sum/2;
 };
 const inLoop=(point,loop)=>{
   let inside=false;
   for(let i=0,j=loop.length-1;i<loop.length;j=i++){
     const a=loop[i],b=loop[j];
     if((a[1]>point[1])!==(b[1]>point[1])&&
        point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
   }
   return inside;
 };
 function wordGeometry(text,height,options={}){
   const raster=options.raster??1400;
   const measure=document.createElement('canvas').getContext('2d');
   const face=options.font??'600 200px "DM Sans",system-ui,sans-serif';
   measure.font=face;
   try{measure.letterSpacing=options.tracking??'0.05em';}catch{}
   const width=Math.ceil(measure.measureText(text).width);
   if(!width)return null;
   const scale=raster/width;
   const canvas=document.createElement('canvas');
   canvas.width=raster+80;
   canvas.height=Math.ceil(320*scale)+80;
   const context=canvas.getContext('2d',{willReadFrequently:true});
   context.font=face;
   try{context.letterSpacing=options.tracking??'0.05em';}catch{}
   context.scale(scale,scale);
   context.fillStyle='#fff';
   context.textBaseline='alphabetic';
   context.fillText(text,40/scale,240);
   const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
   const traced=traceAlpha(pixels,canvas.width,canvas.height,.5)
     .map(loop=>simplify(loop,options.tolerance??1.3))
     .filter(loop=>loop.length>5&&Math.abs(loopArea(loop))>18);
   if(!traced.length)return null;
   // Flip out of canvas space and normalise so the cap height sets the size.
   let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   const flipped=traced.map(loop=>loop.map(([x,y])=>{
     const point=[x,canvas.height-y];
     minX=Math.min(minX,point[0]);maxX=Math.max(maxX,point[0]);
     minY=Math.min(minY,point[1]);maxY=Math.max(maxY,point[1]);
     return point;
   }));
   const unit=height/Math.max(1e-6,maxY-minY);
   const centreX=(minX+maxX)/2,centreY=(minY+maxY)/2;
   const placed=flipped.map(loop=>loop.map(([x,y])=>[(x-centreX)*unit,(y-centreY)*unit]));
   const order=placed.map((loop,index)=>({loop,index,size:Math.abs(loopArea(loop))}))
     .sort((a,b)=>b.size-a.size);
   const shapes=[],holes=[];
   order.forEach(entry=>{
     const depth=order.filter(other=>other!==entry&&other.size>entry.size&&inLoop(entry.loop[0],other.loop)).length;
     (depth%2?holes:shapes).push(entry);
   });
   const built=shapes.map(entry=>{
     const shape=new THREE.Shape(entry.loop.map(([x,y])=>new THREE.Vector2(x,y)));
     holes.forEach(hole=>{
       if(inLoop(hole.loop[0],entry.loop)&&hole.size<entry.size){
         shape.holes.push(new THREE.Path(hole.loop.map(([x,y])=>new THREE.Vector2(x,y))));
       }
     });
     return shape;
   });
   if(!built.length)return null;
   const bevel=Math.min(height*.022,.05);
   const geometry=new THREE.ExtrudeGeometry(built,{
     depth:options.depth??height*.16,steps:1,
     bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:1
   });
   geometry.computeBoundingBox();
   return geometry;
 }

 /* ---------------------------------------------------------------- hologram
    Dark bodies with a bright fresnel edge: the cheapest honest way to make a
    volume read as projected light rather than as a metal object. */
 function hologram(hex,options={}){
   const uniforms={
     uColor:{value:new THREE.Color(hex)},
     uRim:{value:new THREE.Color(options.rim??hex)},
     uCore:{value:options.core??.1},
     uEdge:{value:options.edge??1},
     uFocus:{value:1},
     uTime:{value:0},
     uScan:{value:options.scan??0}
   };
   const material=new THREE.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:options.side??THREE.FrontSide,
     vertexShader:'varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);vP=position;gl_Position=projectionMatrix*mv;}',
     fragmentShader:'varying vec3 vN;varying vec3 vV;varying vec3 vP;uniform vec3 uColor,uRim;uniform float uCore,uEdge,uFocus,uTime,uScan;void main(){float facing=abs(dot(vN,vV));float edge=pow(max(0.,1.-facing),2.6)*uEdge;float scan=uScan*(.5+.5*sin(vP.y*7.-uTime*1.8));vec3 col=uColor*(uCore+scan*.35)+uRim*edge*1.35;float a=(uCore*.7+edge*.85+scan*.12)*uFocus;gl_FragColor=vec4(min(col*uFocus,vec3(1.35)),clamp(a,0.,.9));}'
   });
   return {material,uniforms};
 }

 /* -------------------------------------------------------------- data floor
    A lit grid instead of a landscape. It gives scale and speed, and says
    "system" rather than "terrain". */
 const floorUniforms={uTime:{value:0},uColor:{value:new THREE.Color(0x2b4a86)},uAccent:{value:new THREE.Color(CYAN)},
   uPulse:{value:new THREE.Vector3(0,0,0)},uPool:{value:new THREE.Vector3(0,0,0)},uPoolColor:{value:new THREE.Color(0x2b3070)}};
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(900,900,1,1),new THREE.ShaderMaterial({
   uniforms:floorUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
   fragmentShader:'varying vec3 vW;uniform float uTime;uniform vec3 uColor,uAccent,uPulse,uPool,uPoolColor;float grid(vec2 p,float s){vec2 c=p*s;vec2 g=abs(fract(c-.5)-.5)/max(fwidth(c),vec2(1e-5));return 1.-min(min(g.x,g.y),1.);}void main(){vec2 p=vW.xz;float fine=grid(p,.5);float coarse=grid(p,.1);float ring=exp(-abs(length(p-uPulse.xz)-uPulse.y)*.5)*uPulse.z;float fade=exp(-length(p-vec2(0.,-16.))*.021);float travel=.6+.4*sin((p.x+p.y)*.05-uTime*.32);vec3 col=uColor*(fine*.42+coarse*1.05)*fade*travel+uAccent*(ring*1.5+coarse*.2*fade);float pool=exp(-length(p-uPool.xy)*.042)*uPool.z;col+=uPoolColor*pool*1.6;float a=(fine*.12+coarse*.26)*fade+ring*.42+pool*.5;gl_FragColor=vec4(col,clamp(a,0.,.86));}'
 }));
 floor.rotation.x=-Math.PI/2;floor.position.set(0,-2.201,-16);floor.renderOrder=-5;scene.add(floor);
 const mirror=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),new THREE.MeshPhysicalMaterial({
   color:0x05050a,metalness:.92,roughness:.24,envMapIntensity:.7,clearcoat:.6,clearcoatRoughness:.18
 }));
 mirror.rotation.x=-Math.PI/2;mirror.position.set(0,-2.22,-16);scene.add(mirror);

 /* --------------------------------------------------------------------- sky */
 const skyUniforms={uTime:{value:0},uLow:{value:new THREE.Color(0x05060c)},uHigh:{value:new THREE.Color(0x1a2148)},
   uGlow:{value:new THREE.Color(0x2b3070)},uGlowAt:{value:new THREE.Vector3(0,0,-1)},uGlowSize:{value:3.4},uGlowStrength:{value:.62}};
 const sky=new THREE.Mesh(new THREE.SphereGeometry(230,40,26),new THREE.ShaderMaterial({
   uniforms:skyUniforms,side:THREE.BackSide,depthWrite:false,
   vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 vP;uniform float uTime,uGlowSize,uGlowStrength;uniform vec3 uLow,uHigh,uGlow,uGlowAt;void main(){vec3 d=normalize(vP);float h=clamp(d.y*.5+.5,0.,1.);float band=pow(max(0.,1.-abs(d.y+.04)*1.5),2.2);float drift=.5+.5*sin(d.x*1.7+uTime*.02)*sin(d.z*1.3-uTime*.015);vec3 col=mix(uLow,uHigh,smoothstep(0.,1.,h)*.7);col+=uHigh*band*drift*.2;float aim=max(0.,dot(d,normalize(uGlowAt)));col+=uGlow*(pow(aim,uGlowSize)+pow(aim,1.1)*.24)*uGlowStrength;gl_FragColor=vec4(col,1.);}'
 }));
 sky.renderOrder=-20;scene.add(sky);
 // One backdrop hue per chapter, so the light behind the subject travels with the story.
 const backdrops=[0x2b3070,0x3a2d78,0x24405f,0x1e2452,0x312b78,0x2b3070].map(hex=>new THREE.Color(hex));

 /* ------------------------------------------------------------------ routes
    A route is light, not plumbing: one hair-thin bright core, one soft halo,
    and packets that run along it. */
 const V=point=>new THREE.Vector3(...point);
 const routeUniforms=[];
 const ROUTE_VERT='varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}';
 const ROUTE_CORE='varying vec2 vUv;varying vec3 vN;varying vec3 vV;uniform float uTime,uDensity,uSpeed,uBase,uOn,uTail,uFocus;uniform vec3 uColor;void main(){float flow=vUv.x*uDensity-uTime*uSpeed;float packet=pow(max(0.,1.-fract(flow)),22.);float facing=abs(dot(vN,vV));float core=pow(facing,1.6);float fade=mix(1.,pow(max(0.,1.-vUv.x),2.2),uTail);float e=(uBase*.5+packet*1.5)*uOn*fade*uFocus;vec3 col=mix(uColor,vec3(1.1,1.25,1.35),core*.4)*e*(.35+.75*core);gl_FragColor=vec4(min(col,vec3(1.4)),min(.95,e*(.3+.6*core)));}';
 const ROUTE_HALO='varying vec2 vUv;varying vec3 vN;varying vec3 vV;uniform float uTime,uDensity,uSpeed,uBase,uOn,uTail,uFocus;uniform vec3 uColor;void main(){float flow=vUv.x*uDensity-uTime*uSpeed;float packet=pow(max(0.,1.-fract(flow)),8.);float facing=abs(dot(vN,vV));float halo=pow(max(0.,1.-facing),2.8);float fade=mix(1.,pow(max(0.,1.-vUv.x),2.2),uTail);float e=(uBase*.07+packet*.5)*uOn*fade*uFocus;gl_FragColor=vec4(min(uColor*halo*e*.7,vec3(.5)),min(.55,halo*e*.3));}';
 function route(points,color,options={}){
   const curve=new THREE.CatmullRomCurve3(points.map(V),false,'catmullrom',.4);
   const uniforms={uTime:{value:0},uColor:{value:new THREE.Color(color)},uDensity:{value:options.density??3},uSpeed:{value:options.speed??.36},uBase:{value:options.base??1},uOn:{value:1},uTail:{value:options.tail??0},uFocus:{value:1}};
   const radius=options.radius??.014;
   const core=new THREE.Mesh(new THREE.TubeGeometry(curve,220,radius,7,false),new THREE.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:ROUTE_VERT,fragmentShader:ROUTE_CORE
   }));
   scene.add(core);
   const halo=new THREE.Mesh(new THREE.TubeGeometry(curve,140,radius*7,9,false),new THREE.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,vertexShader:ROUTE_VERT,fragmentShader:ROUTE_HALO
   }));
   scene.add(halo);
   routeUniforms.push(uniforms);
   return {curve,samples:curve.getSpacedPoints(700),uniforms,core,halo};
 }
 const inlet=route([[-.3,-.9,13],[-1.2,-.85,4.5],[-3.4,-.8,-2],[-5,-.78,-6.2],[-5,-.76,-10]],CYAN,{density:5,speed:.46});
 const retained=route([[-5,-.76,-10],[-2.9,-.7,-12.9],[-1.4,-.62,-17],[-.5,-.7,-20],[0,-.9,-21.6]],CYAN,{density:4,speed:.48,radius:.018});
 // The share that leaves is not a footnote. It is a wide, cold beam that veers
 // away and stays on screen for the whole chapter before it fades to nothing.
 const leaving=route([[-5,-.76,-10],[-9.4,-.9,-13.4],[-14.5,-1.1,-18],[-21,-1.5,-24],[-29,-2,-31]],COLD,{density:2,speed:.2,base:1.5,tail:1,radius:.03});
 const paired=route([[11,-.9,-9],[8.4,-.8,-15],[5,-.76,-20],[1.2,-.95,-21.7]],INDIGO,{density:4,speed:.34});
 const ownership=route([[0,-.9,-21.6],[.9,-.86,-25.4],[5.4,-.95,-30.2],[8.1,-1.15,-35.4]],CYAN,{density:4,speed:.4,radius:.018});
 const returning=route([[8.1,-1.15,-35.4],[7,2.4,-38],[1,2.6,-35],[-3,1.6,-28],[0,-.9,-21.6]],CYAN,{density:3,speed:.34,radius:.018});
const homeward=route([[0,-.9,-21.6],[-1.6,3.6,-18],[1.4,5.8,-8],[2.2,3.8,2],[.5,-.4,8],[-.3,-.9,11.8]],AMBER,{density:2.6,speed:.32,radius:.016});
 homeward.uniforms.uOn.value=0;

 /* -------------------------------------------------------------- 0 · origin
    A projected π standing in a hex frame. Trades arrive as packets and sink
    into the base; each one leaves a fee behind. */
 const piShape=new THREE.Shape();
 piShape.moveTo(-2.2,1.25);piShape.bezierCurveTo(-2,2.2,-1.45,2.25,-.7,2.15);piShape.lineTo(2.2,2.15);
 piShape.bezierCurveTo(2.06,1.55,1.65,1.4,1.35,1.44);piShape.lineTo(1.15,1.44);
 piShape.bezierCurveTo(1.1,.5,1,-.2,1.05,-1.25);piShape.bezierCurveTo(1.12,-1.65,1.47,-1.73,1.85,-1.28);
 piShape.lineTo(1.65,-2);piShape.bezierCurveTo(.9,-2.62,.3,-2.13,.29,-1.4);piShape.lineTo(.29,1.42);piShape.lineTo(-.65,1.42);
 piShape.bezierCurveTo(-.65,-.3,-.76,-1.65,-1.4,-2.23);piShape.lineTo(-2.22,-2.23);
 piShape.bezierCurveTo(-1.45,-1.35,-1.45,.25,-1.45,1.45);piShape.bezierCurveTo(-1.76,1.47,-1.96,1.38,-2.2,1.25);
 const gate=new THREE.Group();gate.position.set(0,1.15,0);scene.add(gate);
 const gateShell=new THREE.Group();gate.add(gateShell);

 const piGeometry=new THREE.ExtrudeGeometry(piShape,{depth:.78,bevelEnabled:true,bevelThickness:.11,bevelSize:.085,bevelSegments:8,curveSegments:72});
 piGeometry.translate(0,0,-.3);
 const piMesh=new THREE.Mesh(piGeometry,iridescent);gateShell.add(piMesh);
 const piEdge=lineMat(CYAN,.55);
 const piOutline=piShape.getPoints(200);
 [-.31,.31].forEach(z=>{
   const pts=piOutline.map(pt=>new THREE.Vector3(pt.x,pt.y,z));pts.push(pts[0].clone());
   gateShell.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),piEdge));
 });
 const hexRing=(radius,mat,y=0)=>{
   const pts=[];for(let i=0;i<=6;i++){const a=i/6*Math.PI*2+Math.PI/6;pts.push(new THREE.Vector3(Math.cos(a)*radius,y,Math.sin(a)*radius));}
   return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat);
 };
 const plinth=new THREE.Group();plinth.position.y=-1.98;scene.add(plinth);
 const plinthTop=new THREE.Mesh(hexSlab(3.5,.2),lacquer);plinth.add(plinthTop);
 const plinthBody=new THREE.Mesh(hexSlab(3.22,.58),structural);plinthBody.position.y=-.38;plinth.add(plinthBody);
 // A machined shoulder between the two, so the plinth is stacked rather than sliced.
 const plinthStep=new THREE.Mesh(hexWall(3.4,3.18,.07),chrome);plinthStep.position.y=-.12;plinth.add(plinthStep);
 const plinthSeamMat=additive(ACCENT_LIGHT,.55);
 const plinthSeam=new THREE.Mesh(new THREE.TorusGeometry(3.52,.012,6,120),plinthSeamMat);
 plinthSeam.rotation.x=Math.PI/2;plinthSeam.position.y=.08;plinth.add(plinthSeam);
 const plinthChamfer=new THREE.Mesh(new THREE.TorusGeometry(3.5,.05,12,120),chrome);
 plinthChamfer.rotation.x=Math.PI/2;plinthChamfer.position.y=.07;plinth.add(plinthChamfer);
 const packetGeometry=new THREE.CapsuleGeometry(.045,.16,6,14);
 const tradeMat=chrome;
 const TRADES=10,trades=[];
 for(let i=0;i<TRADES;i++){
   const disc=new THREE.Group();
   disc.add(new THREE.Mesh(coinGeometry(.17,.03),chrome));
   const bezel=new THREE.Mesh(new THREE.TorusGeometry(.168,.014,8,32),iridescent);disc.add(bezel);
   scene.add(disc);trades.push(disc);
 }

 /* --------------------------------------------------------------- 1 · split
    A prism. One beam enters, two leave: the kept share carries on bright, the
    rest refracts away cold and wide. The proportion is the geometry. */
 const split=new THREE.Group();split.position.set(-5,-.76,-10);scene.add(split);
 const splitShell=new THREE.Group();split.add(splitShell);
 // A biconvex lens on a polished collar: the one optical object everybody
 // already knows splits light.
 const lensProfile=[];
 for(let i=0;i<=26;i++){const t=i/26,x=t*1.15;lensProfile.push(new THREE.Vector2(x,Math.cos(t*Math.PI/2)*.34));}
 for(let i=26;i>=0;i--){const t=i/26,x=t*1.15;lensProfile.push(new THREE.Vector2(x,-Math.cos(t*Math.PI/2)*.34));}
 const prism=new THREE.Mesh(new THREE.LatheGeometry(lensProfile,72),iridescent);
 prism.rotation.set(Math.PI/2,0,.32);splitShell.add(prism);
 const collar=new THREE.Mesh(new THREE.TorusGeometry(1.2,.05,14,90),chrome);
 collar.rotation.copy(prism.rotation);splitShell.add(collar);
 const prismEdges=new THREE.Mesh(new THREE.TorusGeometry(1.29,.008,6,110),additive(CYAN,.6));
 prismEdges.rotation.copy(prism.rotation);splitShell.add(prismEdges);
 const prismCoreMat=emissive(0xbff4ff);
 const prismCore=new THREE.Mesh(new THREE.OctahedronGeometry(.2,0),prismCoreMat);split.add(prismCore);
 // Two proportion bars: length is the split, read at a glance without a number.
 const barGroup=new THREE.Group();barGroup.position.set(0,1.95,0);split.add(barGroup);
 const keptBarMat=emissive(CYAN),goneBarMat=emissive(COLD);
 const keptBar=new THREE.Mesh(new THREE.BoxGeometry(1,.05,.05),keptBarMat);
 const goneBar=new THREE.Mesh(new THREE.BoxGeometry(1,.05,.05),goneBarMat);
 keptBar.position.y=.09;goneBar.position.y=-.09;barGroup.add(keptBar,goneBar);
 const barTrackMat=additive(0x54689a,.5);
 barGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.4,.004,.004),barTrackMat));

 /* ---------------------------------------------------------------- 2 · cell
    A liquidity cell: one hexagonal volume holding two counter-rotating asset
    rings that lock into a single lit plane. */
 const cell=new THREE.Group();cell.position.set(0,-.55,-22);scene.add(cell);
 const cellShell=new THREE.Group();cell.add(cellShell);
 // A vessel with wall thickness: an outer body, a machined lip, a foot.
 const cellWall=new THREE.Mesh(hexWall(2.5,2.3,.92),structural);cellShell.add(cellWall);
 const cellLip=new THREE.Mesh(hexWall(2.64,2.38,.12),chrome);cellLip.position.y=.44;cellShell.add(cellLip);
 const cellBase=new THREE.Mesh(hexSlab(2.44,.16),lacquer);cellBase.position.y=-.48;cellShell.add(cellBase);
 const cellFoot=new THREE.Mesh(hexWall(2.16,1.86,.24),chrome);cellFoot.position.y=-.64;cellShell.add(cellFoot);
 const cellEdge=lineMat(CYAN,.8);
 cellShell.add(hexRing(2.5,cellEdge,.45),hexRing(2.5,cellEdge,-.45));
 for(let i=0;i<6;i++){
   const a=i/6*Math.PI*2+Math.PI/6;
   cell.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
     new THREE.Vector3(Math.cos(a)*2.5,-.45,Math.sin(a)*2.5),new THREE.Vector3(Math.cos(a)*2.5,.45,Math.sin(a)*2.5)]),cellEdge));
 }
 const surfaceUniforms={uTime:{value:0},uPair:{value:0},uPulse:{value:0},uActivity:{value:1},uShift:{value:0},uFocus:{value:1}};
 const cellSurface=new THREE.Mesh(new THREE.CircleGeometry(2.42,96),new THREE.ShaderMaterial({
   uniforms:surfaceUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
   vertexShader:'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 vP;uniform float uTime,uPair,uPulse,uActivity,uShift,uFocus;void main(){float d=length(vP)/2.42;float a=atan(vP.y,vP.x+1e-4);float sweep=.5+.5*sin(a*3.+uTime*.5);float split=smoothstep(-.5,.5,vP.x*.42+uShift);vec3 assetA=vec3(.18,.72,.95),assetB=vec3(.45,.36,1.);vec3 col=mix(assetA,assetB,split)*(.24+.5*uPair);float rings=pow(max(0.,sin(d*26.-uTime*1.1)),12.)*.22*uPair;float ripple=exp(-abs(d-fract(uPulse*.55))*16.)*step(.001,uPulse)*max(0.,1.-uPulse*.2);float seam=exp(-abs(vP.x*.42+uShift)*7.)*.3*uPair;col+=mix(assetA,assetB,split)*(rings*sweep)*uActivity+vec3(.7,.95,1.)*ripple*1.2+vec3(.5,.8,1.)*seam;float edge=pow(d,7.)*.5;float alpha=(.26+.5*uPair+rings+ripple*.7+edge)*uFocus;gl_FragColor=vec4(min(col*uFocus,vec3(2.4)),clamp(alpha,0.,.9));}'
 }));
 cellSurface.rotation.x=-Math.PI/2;cell.add(cellSurface);
 // Basic materials cannot show a chamfer, which is exactly why the old flat
 // discs read as stickers. These shade, and carry their asset colour as
 // emission instead of as flat fill.
 const assetMatA=new THREE.MeshPhysicalMaterial({color:0x0b2b39,metalness:.92,roughness:.21,envMapIntensity:1.15,clearcoat:.6,clearcoatRoughness:.09,emissive:new THREE.Color(0x39d7f2),emissiveIntensity:.34});
 const assetMatB=new THREE.MeshPhysicalMaterial({color:0x1b1542,metalness:.92,roughness:.23,envMapIntensity:1.15,clearcoat:.6,clearcoatRoughness:.09,emissive:new THREE.Color(0x8f76ff),emissiveIntensity:.34});
 function token(sides,turn,faceMaterial){
   const group=new THREE.Group();
   group.add(new THREE.Mesh(coinGeometry(.36,.062),faceMaterial));
   const rim=new THREE.Mesh(new THREE.TorusGeometry(.354,.014,10,64),chrome);group.add(rim);
   group.add(fluting(.344,.062,48,structural));
   [1,-1].forEach(side=>{
     const emboss=new THREE.Mesh(polyEmboss(sides,.125,turn),chrome);
     emboss.position.z=side*.036;
     if(side<0)emboss.rotation.y=Math.PI;
     group.add(emboss);
     const groove=new THREE.Mesh(new THREE.TorusGeometry(.245,.005,6,64),additive(ACCENT_LIGHT,.42));
     groove.position.z=side*.042;group.add(groove);
   });
   return group;
 }
 const assetA=token(3,Math.PI/2,assetMatA),assetB=token(4,Math.PI/4,assetMatB);
 cell.add(assetA,assetB);
 const swapCurve=new THREE.CatmullRomCurve3([[-2.4,.05,-.4],[0,.1,0],[2.4,.05,-.4]].map(V));
 const swapSamples=swapCurve.getSpacedPoints(360);
 const swapTrackMat=additive(0x7fa8ff,0);
 cell.add(new THREE.Mesh(new THREE.TubeGeometry(swapCurve,90,.008,5,false),swapTrackMat));
 const swap=new THREE.Mesh(packetGeometry,assetMatB);swap.visible=false;cell.add(swap);
 const earned=new THREE.Mesh(new THREE.OctahedronGeometry(.1),emissive(AMBER));earned.visible=false;cell.add(earned);
 const shocks=[0,1].map(()=>{
   const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.014,5,72),additive(0x9fd8ff,0));
   ring.rotation.x=Math.PI/2;ring.visible=false;cell.add(ring);return ring;
 });

 /* ------------------------------------------------------------- 3 · reserve
    A hex-cell vault. Each held position is a lit core in its own cell, and an
    iris of blades closes over it as it is sealed. */
 const vault=new THREE.Group();vault.position.set(10,-1.4,-35);scene.add(vault);
 const vaultShell=new THREE.Group();vault.add(vaultShell);
 // A stacked, chamfered plate: body, machined lip, raised inner deck, and a
 // lit channel between them. It reads as a held object rather than an outline.
 vaultShell.add(new THREE.Mesh(hexSlab(4.6,.46),plate));
 const vaultLip=new THREE.Mesh(hexWall(4.62,4.32,.08),chrome);vaultLip.position.y=.2;vaultShell.add(vaultLip);
 const vaultDeck=new THREE.Mesh(hexSlab(3.68,.1),structural);vaultDeck.position.y=.26;vaultShell.add(vaultDeck);
 const vaultChannel=new THREE.Mesh(hexWall(4.04,3.88,.032),additive(ACCENT_LIGHT,.3));vaultChannel.position.y=.24;vaultShell.add(vaultChannel);
 const vaultEdge=lineMat(CYAN,.6),vaultInner=lineMat(0x40609e,.45);
 vaultShell.add(hexRing(4.6,vaultEdge,.24),hexRing(4.6,vaultEdge,-.24),hexRing(3.68,vaultInner,.32));
 const cellSpots=[[-1.9,-1.1],[1.9,-1.1],[0,2.2]];
 const positions=cellSpots.map((spot,index)=>{
   const group=new THREE.Group();group.position.set(spot[0],.31,spot[1]);vault.add(group);
   const well=new THREE.Mesh(hexWall(1.05,.87,.52),structural);well.position.y=.26;group.add(well);
   const wellLip=new THREE.Mesh(hexWall(1.1,.92,.055),chrome);wellLip.position.y=.5;group.add(wellLip);
   group.add(hexRing(1.05,cellEdge,.52),hexRing(1.05,cellEdge,.02));
   const core=new THREE.Mesh(new THREE.CapsuleGeometry(.3,.42,12,24),iridescent);
   core.position.y=.34;core.rotation.z=.32;group.add(core);
   const coreGlow=new THREE.Mesh(new THREE.SphereGeometry(.52,18,12),additive(CYAN,.2));
   coreGlow.position.y=.34;group.add(coreGlow);
   const iris=new THREE.Group();iris.position.y=.56;group.add(iris);
   const blades=[];
   for(let i=0;i<6;i++){
     const blade=new THREE.Mesh(new THREE.BoxGeometry(.95,.035,.34),structural);
     const a=i/6*Math.PI*2;
     blade.position.set(Math.cos(a)*.62,0,Math.sin(a)*.62);blade.rotation.y=-a;
     iris.add(blade);blades.push({blade,a});
   }
   const plate=new THREE.Mesh(new THREE.BoxGeometry(.86,.5,.035),lacquer);
   plate.position.set(0,.05,.72);plate.rotation.x=-.42;group.add(plate);
   const plateEdge=new THREE.Mesh(new THREE.TorusGeometry(.5,.006,4,4),additive(ACCENT_LIGHT,.55));
   plateEdge.rotation.set(-.42,0,Math.PI/4);plateEdge.scale.set(1.22,.72,1);plateEdge.position.copy(plate.position);group.add(plateEdge);
   const plateMark=new THREE.Mesh(piGeometry,chrome);
   plateMark.scale.setScalar(.055);plateMark.position.set(-.26,.05,.75);plateMark.rotation.x=-.42;group.add(plateMark);
   const pick=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,.9,6),new THREE.MeshBasicMaterial({visible:false}));
   pick.position.y=.3;pick.userData.reserveIndex=index;group.add(pick);
   return {group,core,coreGlow,iris,blades,pick};
 });
 const vaultMarkGlass=hologram(0x24405f,{rim:CYAN,core:.1,edge:1.1});
 const vaultMark=new THREE.Mesh(piGeometry,vaultMarkGlass.material);
 vaultMark.scale.setScalar(.4);vaultMark.position.set(0,3.5,-2.2);vault.add(vaultMark);
 // Answer 1: what is owned — value columns rise in each cell.
 const columns=positions.map((position,index)=>{
   const stack=new THREE.Group();
   stack.position.set(position.group.position.x,.34,position.group.position.z);vault.add(stack);
   const segments=[];
   for(let i=0;i<5;i++){
     const segment=new THREE.Mesh(new THREE.BoxGeometry(.44,.07,.44),additive(CYAN,.5));
     segment.position.y=.12+i*.13;stack.add(segment);segments.push(segment);
   }
   return {stack,segments,index};
 });
 // Answer 2: where it can go — candidate venues, reached by beams.
 const venues=new THREE.Group();vault.add(venues);
 const venueBeams=[[-9,2.2,7],[7,3,9],[11,2.4,-6],[-11,2.6,-6]].map(target=>{
   const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,.4,0),new THREE.Vector3(target[0]*.45,target[1]+2.6,target[2]*.45),new THREE.Vector3(...target)]);
   const beam=new THREE.Mesh(new THREE.TubeGeometry(curve,60,.014,5,false),additive(0x6f8dff,.6));venues.add(beam);
   const node=new THREE.Mesh(new THREE.OctahedronGeometry(.22),emissive(0x8aa0ff));node.position.set(...target);venues.add(node);
   return {beam,node};
 });
 // Answer 3: can it be checked — a scan plane sweeps the slab.
 const scanUniforms={uSweep:{value:-1},uFocus:{value:1}};
 const scan=new THREE.Mesh(new THREE.PlaneGeometry(11,4.4),new THREE.ShaderMaterial({
   uniforms:scanUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
   vertexShader:'varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 vP;uniform float uSweep,uFocus;void main(){float band=exp(-abs(vP.x-uSweep)*24.);float lines=.55+.45*sin(vP.y*140.);float a=band*lines*(1.-pow(abs(vP.y*2.-1.),3.))*uFocus;gl_FragColor=vec4(vec3(.45,.85,1.)*a*1.5,a*.8);}'
 }));
 scan.rotation.y=-.3;scan.position.set(0,1.5,0);vault.add(scan);

 /* ---------------------------------------------------------------- 4 · loop
    A closed circuit standing over the cell. Packets run it, and one more arc
    segment stays lit for every completed cycle. */
 const CIRCUIT_R=3.5,CIRCUIT_TURNS=4;
 const circuit=new THREE.Group();circuit.position.set(1.2,2.6,-23.2);circuit.rotation.set(-.5,-.72,.08);scene.add(circuit);
 const circuitTrackMat=additive(0x3f5c96,.5);
 circuit.add(new THREE.Mesh(new THREE.TorusGeometry(CIRCUIT_R,.008,4,220),circuitTrackMat));
 const arcUniforms={uTime:{value:0},uColor:{value:new THREE.Color(CYAN)},uDensity:{value:6},uSpeed:{value:.34},uBase:{value:1},uOn:{value:1},uTail:{value:0},uFocus:{value:1}};
 const circuitArc=new THREE.Mesh(new THREE.TorusGeometry(CIRCUIT_R,.022,7,260),new THREE.ShaderMaterial({
   uniforms:arcUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:ROUTE_VERT,fragmentShader:ROUTE_CORE
 }));
 circuit.add(circuitArc);routeUniforms.push(arcUniforms);
 const circuitShell=new THREE.Group();circuit.add(circuitShell);
 const circuitRing=new THREE.Mesh(new THREE.TorusGeometry(CIRCUIT_R,.045,16,180),chrome);circuitShell.add(circuitRing);
 const knot=new THREE.Mesh(new THREE.TorusKnotGeometry(1.15,.13,180,24,2,3),iridescent);circuitShell.add(knot);
 const circuitNodes=[];
 for(let i=0;i<CIRCUIT_TURNS;i++){
   const node=new THREE.Mesh(new THREE.CapsuleGeometry(.05,.16,6,14),chrome);circuit.add(node);circuitNodes.push(node);
 }
 const spokeMat=lineMat(0x486ba8,.45);
 for(let i=0;i<12;i++){
   const a=i/12*Math.PI*2;
   circuit.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
     new THREE.Vector3(Math.cos(a)*(CIRCUIT_R-.42),Math.sin(a)*(CIRCUIT_R-.42),0),
     new THREE.Vector3(Math.cos(a)*CIRCUIT_R,Math.sin(a)*CIRCUIT_R,0)]),spokeMat));
 }

 /* ------------------------------------------------------------- flow points */
 const scaleUniform={value:innerHeight*1.27};
 const flowShader=uniforms=>new THREE.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:'attribute vec3 aColor;attribute float aAlpha,aSize;varying vec3 vColor;varying float vAlpha;uniform float uScale;void main(){vColor=aColor;vAlpha=aAlpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(38.,aSize*uScale/max(.6,-mv.z));gl_Position=projectionMatrix*mv;}',
   fragmentShader:'varying vec3 vColor;varying float vAlpha;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;float a=pow(1.-d*2.,1.7)*vAlpha;gl_FragColor=vec4(vColor*a*1.6,a);}'
 });
 function points(count,pos,col,alpha,size){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('aColor',new THREE.BufferAttribute(col,3).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('aAlpha',new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('aSize',new THREE.BufferAttribute(size,1));
   const mesh=new THREE.Points(geometry,flowShader({uScale:scaleUniform}));mesh.frustumCulled=false;scene.add(mesh);
   return {geometry,mesh};
 }
 const channels=[
   {ch:inlet,on:p=>p<1.9,speed:.085,color:CYAN,size:.04},
   {ch:retained,on:p=>p>.5&&p<2.95,speed:.085,color:0x9ff0ff,size:.045},
   {ch:leaving,on:p=>p>.35&&p<2.8,speed:.05,color:0xa8b8dc,size:.055,fade:true},
   {ch:paired,on:p=>p>1.3&&p<3,speed:.075,color:INDIGO,size:.04},
   {ch:ownership,on:p=>p>1.95&&p<4.3,speed:.07,color:CYAN,size:.04},
   {ch:returning,on:p=>p>2.85,speed:.055,color:0x8fe8ff,size:.045},
   {ch:homeward,on:p=>p>3.9,speed:.055,color:AMBER,size:.04}
 ];
 const FLOW=mobile()?196:392;
 const flowPos=new Float32Array(FLOW*3),flowCol=new Float32Array(FLOW*3),flowAlpha=new Float32Array(FLOW),flowSize=new Float32Array(FLOW);
 for(let i=0;i<FLOW;i++){
   const spec=channels[i%channels.length],c=new THREE.Color(spec.color);
   flowCol.set([c.r,c.g,c.b],i*3);flowSize[i]=spec.size;
 }
 const flow=points(FLOW,flowPos,flowCol,flowAlpha,flowSize);
 const PAIR=mobile()?110:200;
 const pairPos=new Float32Array(PAIR*3),pairCol=new Float32Array(PAIR*3),pairAlpha=new Float32Array(PAIR),pairSize=new Float32Array(PAIR);
 for(let i=0;i<PAIR;i++){
   const c=new THREE.Color(i%2?CYAN:INDIGO);
   pairCol.set([c.r,c.g,c.b],i*3);pairSize[i]=.03+((i*37)%11)/420;
 }
 const pair=points(PAIR,pairPos,pairCol,pairAlpha,pairSize);

 /* ----------------------------------------------------------------- ambience
    Fine, cool motes. No embers: firelight is the wrong century. */
 function drifters(count,spread,color,size,rise){
   const positions=new Float32Array(count*3),seeds=new Float32Array(count),sizes=new Float32Array(count);
   let seed=1931;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
   for(let i=0;i<count;i++){
     positions[i*3]=(random()-.5)*spread[0];positions[i*3+1]=-2+random()*spread[1];positions[i*3+2]=spread[3]-random()*spread[2];
     seeds[i]=random();sizes[i]=size*(.5+random());
   }
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
   geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
   geometry.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));
   const uniforms={uTime:{value:0},uColor:{value:new THREE.Color(color)},uScale:scaleUniform,uRise:{value:rise},uOpacity:{value:1}};
   const mesh=new THREE.Points(geometry,new THREE.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
     vertexShader:'attribute float aSeed,aSize;varying float vFade;uniform float uTime,uScale,uRise;void main(){vec3 p=position;float t=fract(uTime*.04+aSeed);p.y+=t*uRise;p.x+=sin(uTime*.24+aSeed*41.)*.8;p.z+=cos(uTime*.2+aSeed*23.)*.8;vFade=sin(t*3.14159)*(.3+.7*aSeed);vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=min(30.,aSize*uScale/max(.6,-mv.z));gl_Position=projectionMatrix*mv;}',
     fragmentShader:'varying float vFade;uniform vec3 uColor;uniform float uOpacity;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;float a=pow(1.-d*2.,2.1)*vFade*uOpacity;gl_FragColor=vec4(uColor*a*1.5,a);}'
   }));
   mesh.frustumCulled=false;scene.add(mesh);return uniforms;
 }
 const motes=drifters(mobile()?260:560,[60,10,72,14],0x6fd6ff,.03,7);
 const starGeo=new THREE.BufferGeometry();
 {
   const count=mobile()?240:480,pos=new Float32Array(count*3),seeds=new Float32Array(count),sizes=new Float32Array(count);
   let seed=7717;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
   for(let i=0;i<count;i++){
     const a=random()*Math.PI*2,r=80+random()*110;
     pos[i*3]=Math.cos(a)*r;pos[i*3+1]=6+random()*54;pos[i*3+2]=-40+Math.sin(a)*r;
     seeds[i]=random();sizes[i]=.2+random()*.5;
   }
   starGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
   starGeo.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
   starGeo.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));
 }
 const starUniforms={uTime:{value:0},uScale:scaleUniform};
 const stars=new THREE.Points(starGeo,new THREE.ShaderMaterial({
   uniforms:starUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:'attribute float aSeed,aSize;varying float vTwinkle;uniform float uTime,uScale;void main(){vTwinkle=.3+.7*pow(max(0.,sin(uTime*.5+aSeed*63.)),3.);vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(13.,aSize*uScale/max(.6,-mv.z)*5.);gl_Position=projectionMatrix*mv;}',
   fragmentShader:'varying float vTwinkle;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;float a=pow(1.-d*2.,2.3)*vTwinkle*.7;gl_FragColor=vec4(vec3(.72,.86,1.)*a,a);}'
 }));
 stars.frustumCulled=false;scene.add(stars);

 /* ------------------------------------------------------------- drift field
    One GPU-simulated field in place of a scattering of CPU sprite systems.
    Every particle's position lives in one texel of a floating-point texture,
    and the whole field is advected each frame by the curl of a noise field.
    Curl is divergence-free, so nothing bunches up or thins out: the motion
    reads as pollen drifting through a volume rather than points sliding along
    a grid, which is the difference between atmosphere and wallpaper.
    Positions are held in a normalised box and expanded to world space in the
    vertex shader, so half-float precision stays far finer than the eye. */
 const SIM=mobile()?128:256;
 const DRIFTERS=SIM*SIM;
 const simTargets=[0,1].map(()=>new THREE.WebGLRenderTarget(SIM,SIM,{
   type:THREE.HalfFloatType,format:THREE.RGBAFormat,
   minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
   depthBuffer:false,stencilBuffer:false,generateMipmaps:false
 }));
 // Ashima's simplex noise, unchanged. Every pow-free line of it earns its keep
 // six times per particle per frame.
 const SNOISE=[
   'vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}',
   'vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}',
   'vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}',
   'vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}',
   'float snoise(vec3 v){',
   '  const vec2 C=vec2(1./6.,1./3.);',
   '  const vec4 D=vec4(0.,.5,1.,2.);',
   '  vec3 i=floor(v+dot(v,C.yyy));',
   '  vec3 x0=v-i+dot(i,C.xxx);',
   '  vec3 g=step(x0.yzx,x0.xyz);',
   '  vec3 l=1.-g;',
   '  vec3 i1=min(g.xyz,l.zxy);',
   '  vec3 i2=max(g.xyz,l.zxy);',
   '  vec3 x1=x0-i1+C.xxx;',
   '  vec3 x2=x0-i2+C.yyy;',
   '  vec3 x3=x0-D.yyy;',
   '  i=mod289(i);',
   '  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));',
   '  float n_=.142857142857;',
   '  vec3 ns=n_*D.wyz-D.xzx;',
   '  vec4 j=p-49.*floor(p*ns.z*ns.z);',
   '  vec4 x_=floor(j*ns.z);',
   '  vec4 y_=floor(j-7.*x_);',
   '  vec4 x=x_*ns.x+ns.yyyy;',
   '  vec4 y=y_*ns.x+ns.yyyy;',
   '  vec4 h=1.-abs(x)-abs(y);',
   '  vec4 b0=vec4(x.xy,y.xy);',
   '  vec4 b1=vec4(x.zw,y.zw);',
   '  vec4 s0=floor(b0)*2.+1.;',
   '  vec4 s1=floor(b1)*2.+1.;',
   '  vec4 sh=-step(h,vec4(0.));',
   '  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;',
   '  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;',
   '  vec3 p0=vec3(a0.xy,h.x);',
   '  vec3 p1=vec3(a0.zw,h.y);',
   '  vec3 p2=vec3(a1.xy,h.z);',
   '  vec3 p3=vec3(a1.zw,h.w);',
   '  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));',
   '  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;',
   '  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);',
   '  m=m*m;',
   '  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));',
   '}'
 ].join('\n');
 const simMaterial=new THREE.ShaderMaterial({
   uniforms:{
     tPosition:{value:null},uDelta:{value:0},uTime:{value:0},
     uReset:{value:1},uSpeed:{value:.055},uSwirl:{value:1.35},uDrift:{value:.02}
   },
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:[
     'varying vec2 vUv;',
     'uniform sampler2D tPosition;',
     'uniform float uDelta,uTime,uReset,uSpeed,uSwirl,uDrift;',
     SNOISE,
     'float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,289.1)))*43758.5453);}',
     'vec3 potential(vec3 p){return vec3(snoise(p),snoise(p+vec3(31.4,7.1,13.7)),snoise(p+vec3(-17.3,23.9,5.5)));}',
     // Central differences of a vector potential: the curl of it cannot have
     // divergence, which is exactly why the field never clumps.
     'vec3 curl(vec3 p){',
     '  float e=.42;',
     '  vec3 px0=potential(p-vec3(e,0.,0.)),px1=potential(p+vec3(e,0.,0.));',
     '  vec3 py0=potential(p-vec3(0.,e,0.)),py1=potential(p+vec3(0.,e,0.));',
     '  vec3 pz0=potential(p-vec3(0.,0.,e)),pz1=potential(p+vec3(0.,0.,e));',
     '  return vec3((py1.z-py0.z)-(pz1.y-pz0.y),(pz1.x-pz0.x)-(px1.z-px0.z),(px1.y-px0.y)-(py1.x-py0.x))/(2.*e);',
     '}',
     'vec3 spawn(vec2 uv,float salt){',
     '  return vec3(hash(uv*13.1+salt)*2.-1.,hash(uv*7.7+salt+3.3)*2.-1.,hash(uv*19.3+salt+9.1)*2.-1.);',
     '}',
     'void main(){',
     '  if(uReset>.5){gl_FragColor=vec4(spawn(vUv,0.),hash(vUv*3.7+1.9));return;}',
     '  vec4 state=texture2D(tPosition,vUv);',
     '  vec3 p=state.xyz;',
     '  float life=state.w-uDelta*.05;',
     '  p+=curl(p*uSwirl+vec3(0.,0.,uTime*.03))*uDelta*uSpeed;',
     '  p.z-=uDelta*uDrift;',
     '  if(life<=0.||any(greaterThan(abs(p),vec3(1.16)))){',
     '    p=spawn(vUv,floor(uTime*.41)+1.);',
     '    life=1.;',
     '  }',
     '  gl_FragColor=vec4(p,life);',
     '}'
   ].join('\n')
 });
 const simScene=new THREE.Scene();
 const simCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 simScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),simMaterial));
 let simIndex=0;
 function simulate(reset,delta,now){
   simMaterial.uniforms.uReset.value=reset?1:0;
   simMaterial.uniforms.uDelta.value=delta;
   simMaterial.uniforms.uTime.value=now;
   simMaterial.uniforms.tPosition.value=simTargets[simIndex].texture;
   simIndex^=1;
   renderer.setRenderTarget(simTargets[simIndex]);
   renderer.render(simScene,simCamera);
   renderer.setRenderTarget(null);
   driftUniforms.tPosition.value=simTargets[simIndex].texture;
 }
 const driftGeometry=new THREE.BufferGeometry();
 {
   const refs=new Float32Array(DRIFTERS*2),seeds=new Float32Array(DRIFTERS);
   const places=new Float32Array(DRIFTERS*3);
   let seed=4703;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
   for(let i=0;i<DRIFTERS;i++){
     refs[i*2]=((i%SIM)+.5)/SIM;refs[i*2+1]=(Math.floor(i/SIM)+.5)/SIM;
     seeds[i]=random();
   }
   // position is unused by the vertex shader but three needs it to size the draw.
   driftGeometry.setAttribute('position',new THREE.BufferAttribute(places,3));
   driftGeometry.setAttribute('aRef',new THREE.BufferAttribute(refs,2));
   driftGeometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
   driftGeometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),400);
 }
 const driftUniforms={
   tPosition:{value:simTargets[0].texture},
   uCentre:{value:new THREE.Vector3(-4,3.4,-14)},
   uSpan:{value:new THREE.Vector3(27,9.5,29)},
   uColor:{value:new THREE.Color(0x9fc6ff)},
   uFocus:{value:new THREE.Vector3()},
   uReach:{value:34},
   uSize:{value:.085},
   uScale:scaleUniform,
   uOpacity:{value:1}
 };
 const drift=new THREE.Points(driftGeometry,new THREE.ShaderMaterial({
   uniforms:driftUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:[
     'attribute vec2 aRef;attribute float aSeed;',
     'uniform sampler2D tPosition;uniform vec3 uCentre,uSpan,uFocus;',
     'uniform float uScale,uOpacity,uReach,uSize;',
     'varying float vFade;',
     'void main(){',
     '  vec4 state=texture2D(tPosition,aRef);',
     '  vec3 world=uCentre+state.xyz*uSpan;',
     // Born and died at zero, brightest mid-life: nothing ever pops.
     '  float breath=sin(clamp(1.-state.w,0.,1.)*3.14159);',
     // The field gathers on the checkpoint the camera is holding, so it is
     // art direction rather than an even dusting.
     '  float near=1.-smoothstep(uReach*.28,uReach,distance(world,uFocus));',
     '  vFade=breath*(.34+.66*near)*(.32+.68*aSeed)*uOpacity;',
     '  vec4 mv=modelViewMatrix*vec4(world,1.);',
     '  gl_PointSize=min(26.,(uSize*.55+aSeed*uSize)*uScale/max(.6,-mv.z));',
     '  gl_Position=projectionMatrix*mv;',
     '}'
   ].join('\n'),
   fragmentShader:[
     'varying float vFade;uniform vec3 uColor;',
     'void main(){',
     '  vec2 c=gl_PointCoord-.5;',
     '  float d=length(c);',
     '  if(d>.5)discard;',
     '  float a=pow(max(0.,1.-d*2.),2.2)*vFade*.7;',
     '  gl_FragColor=vec4(uColor*a*1.35,a);',
     '}'
   ].join('\n')
 }));
 drift.frustumCulled=false;drift.renderOrder=-2;scene.add(drift);
 const DRIFT_ICE=new THREE.Color(0x9fc6ff);

 /* ------------------------------------------------------------------ bursts */
 function burstSystem(count,color){
   const dirs=new Float32Array(count*3),seeds=new Float32Array(count);
   let seed=333;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
   for(let i=0;i<count;i++){
     const u=random()*2-1,a=random()*Math.PI*2,s=Math.sqrt(Math.max(0,1-u*u));
     dirs.set([Math.cos(a)*s,Math.abs(u)*.9+.2,Math.sin(a)*s],i*3);seeds[i]=random();
   }
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
   geometry.setAttribute('aDir',new THREE.BufferAttribute(dirs,3));
   geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
   const uniforms={uOrigin:{value:new THREE.Vector3()},uAge:{value:9},uColor:{value:new THREE.Color(color)},uScale:scaleUniform,uSpread:{value:5}};
   const mesh=new THREE.Points(geometry,new THREE.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
     vertexShader:'attribute vec3 aDir;attribute float aSeed;varying float vFade;uniform vec3 uOrigin;uniform float uAge,uScale,uSpread;void main(){float t=uAge;vec3 p=uOrigin+aDir*t*uSpread*(.35+aSeed);p.y-=1.6*t*t*(.4+aSeed*.6);vFade=max(0.,1.-t/1.4)*(.4+.6*aSeed);vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=min(34.,(.04+aSeed*.05)*uScale/max(.6,-mv.z));gl_Position=projectionMatrix*mv;}',
     fragmentShader:'varying float vFade;uniform vec3 uColor;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;float a=pow(1.-d*2.,1.7)*vFade;gl_FragColor=vec4(uColor*a*2.,a);}'
   }));
   mesh.frustumCulled=false;scene.add(mesh);
   return {uniforms,fire(position,spread){uniforms.uOrigin.value.copy(position);uniforms.uSpread.value=spread??4.5;uniforms.uAge.value=0;}};
 }
 const arrivalBurst=burstSystem(mobile()?90:180,0x8fe8ff);
 const swapBurst=burstSystem(mobile()?70:140,0x9d86ff);
 const loopBurst=burstSystem(mobile()?110:220,0xbff4ff);

 /* -------------------------------------------------------------- the packet
    The fee is one bright faceted packet. It is always the brightest small
    thing on screen, and it changes state at every checkpoint. */
 const fee=new THREE.Group();scene.add(fee);
 const feeSkin=new THREE.MeshBasicMaterial({color:new THREE.Color(1.35,.95,.52)});
 const feeCore=new THREE.Mesh(new THREE.OctahedronGeometry(.17,0),feeSkin);fee.add(feeCore);
 const feeShellUniforms={uColor:{value:new THREE.Color(AMBER)},uStrength:{value:.55}};
 fee.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.42,1),new THREE.ShaderMaterial({
   uniforms:feeShellUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.BackSide,
   vertexShader:'varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
   fragmentShader:'varying vec3 vN;varying vec3 vV;uniform vec3 uColor;uniform float uStrength;void main(){float f=abs(dot(vN,vV));float a=pow(f,2.4)*uStrength;gl_FragColor=vec4(uColor*a*1.4,a*.8);}'
 })));
 const feeRing=new THREE.Mesh(new THREE.TorusGeometry(.3,.008,4,40),feeSkin);fee.add(feeRing);
 const feeLamp=new THREE.PointLight(0xffc48a,3.4,6,2);fee.add(feeLamp);
 // Whole, lighter after the split, paired, sealed cool, then carrying earnings.
 const feeStates=[[1.35,.95,.52],[1.35,.95,.52],[1.05,.74,.4],[.5,.95,1.15],[.58,1.05,1.2],[1.4,1,.56]].map(c=>new THREE.Color(...c));
 const TRAIL=64;
 const trailPos=new Float32Array(TRAIL*3),trailCol=new Float32Array(TRAIL*3),trailAlpha=new Float32Array(TRAIL),trailSize=new Float32Array(TRAIL);
 for(let i=0;i<TRAIL;i++){const t=1-i/TRAIL;trailAlpha[i]=t*t*.85;trailSize[i]=.014+t*.075;}
 const feeTrailGeo=new THREE.BufferGeometry().setFromPoints(Array.from({length:TRAIL},()=>new THREE.Vector3()));
 feeTrailGeo.setAttribute('color',new THREE.BufferAttribute(trailCol,3));
 const feeTrail=new THREE.Line(feeTrailGeo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
 feeTrail.frustumCulled=false;scene.add(feeTrail);
 const feeBlur=points(TRAIL,trailPos,trailCol,trailAlpha,trailSize);

 /* ------------------------------------------------------------- word markers
    One verb per station, standing in the space behind its checkpoint at a
    scale nothing on the page can match. It is environment, not a caption: the
    checkpoint object crosses in front of it as the camera moves, which is the
    whole reason it is geometry and not a label. Each one is present only while
    its chapter is, so the space is never crowded. */
 const WORDS=[
   {text:'FOLLOW',at:[-5.5,2.3,-6.71],turn:.686,height:3.1},
   {text:'RETAIN',at:[-8.26,1.55,-16.89],turn:.442,height:3.2},
   {text:'PAIR',at:[-5.05,.85,-27.72],turn:.723,height:3.4},
   {text:'OWN',at:[6.38,.55,-40.98],turn:.544,height:3.4},
   {text:'RETURN',at:[6.33,3.75,-30],turn:-.646,height:3}
 ];
 const wordMaterial=new THREE.MeshPhysicalMaterial({
   color:0x1b2137,metalness:.8,roughness:.3,envMapIntensity:1.3,
   clearcoat:.5,clearcoatRoughness:.12,transparent:true,opacity:0
 });
 const words=WORDS.map((spec,index)=>{
   const group=new THREE.Group();
   group.position.fromArray(spec.at);
   // Authored to face its own station, once. Billboarding a word this size
   // reads as a sprite the moment the camera moves.
   group.rotation.y=spec.turn;
   scene.add(group);
   return {group,spec,material:wordMaterial.clone(),mesh:null};
 });
 async function buildWords(){
   await document.fonts?.ready;
   words.forEach(word=>{
     const geometry=wordGeometry(word.spec.text,word.spec.height);
     if(!geometry)return;
     const mesh=new THREE.Mesh(geometry,word.material);
     word.group.add(mesh);
     word.mesh=mesh;
   });
 }

 /* ------------------------------------------------------------ choreography */
 const ids=['home','philosophy','mechanism','reserve','reinvest','horizon'];
 const elements=ids.map(id=>document.getElementById(id));
 const copies=elements.map(el=>el.querySelector('.chapter-copy'));
 const asides=elements.map(el=>[...el.querySelectorAll('.ground-note,.pool-key,.return-legend')]);
 const navDots=[...document.querySelectorAll('[data-chapter]')];
 const shade=document.querySelector('.copy-shade');
 const transits=[...document.querySelectorAll('[data-transit]')];
 const labels=Object.fromEntries([...document.querySelectorAll('[data-anchor]')].map(el=>[el.dataset.anchor,el]));
 const frameEl=document.querySelector('#focus-frame');
 const anchors={
   split:V([-5,1.1,-10]),leaves:V([-15.5,-1.2,-19]),pair:V([-1.9,.2,-21.4]),
   curve:V([1.2,.4,-22]),owned:V([11.6,-1.5,-31.8]),earned:V([1.2,2.6,-23.2])
 };
 // One subject per checkpoint. The focus frame reads from this, so the reader
 // is always told which object the chapter is about.
 const subjects=[
   {at:V([0,1.15,0]),radius:3.2},
   {at:V([-5,.4,-10]),radius:2.6},
   {at:V([0,-.3,-22]),radius:3.1},
   {at:V([10,-.6,-35]),radius:5},
   {at:V([1.2,2.6,-23.2]),radius:4}
 ];
 const cameraPoses=SCENE.cameraPose,targetPoses=SCENE.cameraTarget;
 const centers=targetPoses,framing=SCENE.framing;
 // Reading plateaus are part of a continuous scroll curve, never timed triggers.
 const dwell=v=>{const i=Math.floor(v),f=v-i;return i+smoothstep((f-.18)/.64);};
 const feeRoute=[inlet,retained,ownership,returning,homeward];
 let stops=[],last=0,time=0,activityTime=0,activity=1,phase=0,lastTrace=0,traceAge=99;
 const answerWeight=[1,0,0];
 let KEPT=.5;
 const frameBox={x:0,y:0,w:0,h:0,on:0};
 let drag=false,lastX=0,lastY=0,dragDistance=0,turnX=0,turnY=0,hoverX=0,hoverY=0,arrived=-1,loopAge=99,roll=0;
 let aimX=0,aimY=0,spinX=0,spinY=0;
 const pointer=new THREE.Vector2(),raycaster=new THREE.Raycaster();
 const tmp=new THREE.Vector3(),cam=new THREE.Vector3(),look=new THREE.Vector3(),projected=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
 const focal=new THREE.Vector3(),backdrop=new THREE.Color();
 function measure(){stops=elements.map(el=>el.offsetTop);}
 function resize(){
   renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);
   camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();scaleUniform.value=innerHeight*1.27;
   lensUniforms.uAspect.value=innerWidth/innerHeight;lensUniforms.uTexel.value.set(1/innerWidth,1/innerHeight);
   measure();
 }
 addEventListener('resize',resize);document.fonts?.ready.then(measure);measure();
 addEventListener('pointermove',event=>{pointer.set(event.clientX/innerWidth*2-1,1-event.clientY/innerHeight*2);},{passive:true});
 canvas.addEventListener('pointerdown',event=>{drag=true;lastX=event.clientX;lastY=event.clientY;dragDistance=0;canvas.setPointerCapture(event.pointerId);});
 canvas.addEventListener('pointermove',event=>{if(!drag)return;const dx=event.clientX-lastX,dy=event.clientY-lastY;dragDistance+=Math.abs(dx)+Math.abs(dy);aimX=clamp(aimX+dx*.0034,-.42,.42);aimY=clamp(aimY+dy*.0026,-.24,.24);spinX=dx*.0009;spinY=dy*.0007;lastX=event.clientX;lastY=event.clientY;});
 canvas.addEventListener('pointerup',()=>{
   drag=false;
   if(dragDistance<6&&phase>2.65&&phase<3.65){
     raycaster.setFromCamera(pointer,camera);
     const hit=raycaster.intersectObjects(positions.map(p=>p.pick));
     if(hit[0])state.selectReserve(hit[0].object.userData.reserveIndex);
   }
 });
 ['pointercancel','lostpointercapture','blur'].forEach(name=>canvas.addEventListener(name,()=>drag=false));
 canvas.addEventListener('keydown',event=>{
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
     event.preventDefault();
     aimX=clamp(aimX+(event.key==='ArrowLeft'?-.07:event.key==='ArrowRight'?.07:0),-.42,.42);
     aimY=clamp(aimY+(event.key==='ArrowUp'?-.055:event.key==='ArrowDown'?.055:0),-.24,.24);
   }
 });
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();state.markFailed();});
 state.onLoop=()=>{loopAge=0;arrived=-1;loopBurst.fire(V([0,1.15,0]),6.5);};
 function sample(channel,t,out){
   const n=channel.samples.length-1,x=clamp(t)*n,a=Math.floor(x),b=Math.min(n,a+1);
   return out.lerpVectors(channel.samples[a],channel.samples[b],x-a);
 }
 function feePoint(value,out){
   const segment=Math.min(4,Math.max(0,Math.floor(value)));
   let t=value>=5?1:value-segment;
   if(segment===0)t=.28+t*.72;
   return sample(feeRoute[segment],t,out);
 }
 // Labels follow their anchor on a damped spring and only ever change side
 // while they are invisible, so one never appears at a new place mid-flight.
 const labelState={};
 function label(name,point,visible,ease){
   const el=labels[name];if(!el)return;
   const memory=labelState[name]||(labelState[name]={x:0,y:0,on:0,flip:false,seen:false});
   projected.copy(point).project(camera);
   const reading=Math.abs(phase-Math.round(phase))<.24;
   const collides=reading&&phase>.7&&phase<4.4&&(Math.round(phase)%2===1?projected.x>.08:projected.x<-.08);
   const x=(projected.x*.5+.5)*innerWidth,y=(-projected.y*.5+.5)*innerHeight-16;
   const offscreen=projected.z>=1||projected.z<=-1||Math.abs(projected.x)>.78||Math.abs(projected.y)>.74;
   const tooLow=mobile()&&y>innerHeight*.34;
   const wanted=visible&&!collides&&!offscreen&&!tooLow?1:0;
   memory.on=blend(memory.on,wanted,ease*.6);
   if(memory.on<.02){
     // Hidden is the only safe moment to re-anchor or change side.
     memory.x=x;memory.y=y;memory.flip=projected.x>.18;memory.seen=true;
   }else if(memory.seen){
     memory.x=blend(memory.x,x,ease*.55);memory.y=blend(memory.y,y,ease*.55);
   }
   el.style.opacity=memory.on.toFixed(3);
   if(memory.on<.004)return;
   el.classList.toggle('flip',memory.flip);
   el.style.transform='translate3d('+(memory.x+(memory.flip?-14:14)).toFixed(1)+'px,'+memory.y.toFixed(1)+'px,0)'+(memory.flip?' translateX(-100%)':'');
 }
 // Everything that is not the current subject falls back to a dim outline, so
 // the eye is never asked to choose where to look.
 const attention=index=>.1+.9*(1-smoothstep((Math.abs(phase-index)-.18)/.62));
 // A subject that the current chapter still talks about keeps a share of the light.
 const attentionWith=(index,...also)=>Math.max(attention(index),...also.map(([i,share])=>attention(i)*share));

 function render(now){
   if(!state.ready)return;requestAnimationFrame(render);
   const dt=Math.min((now-last)/1000||.016,.05);last=now;if(document.hidden)return;
   if(!state.paused)time+=dt;
   const ease=state.paused?1:1-Math.exp(-dt*5);
   activity=blend(activity,state.slow?.16:1,ease);
   if(!state.paused)activityTime+=dt*activity;
   if(state.trace!==lastTrace){lastTrace=state.trace;traceAge=0;swapBurst.fire(V([0,-.2,-21.6]),3.2);}
   if(traceAge<8)traceAge+=dt;
   if(loopAge<3)loopAge+=dt;

   const journey=journeyAt(state.scroll??scrollY,stops);phase=journey.phase;canvas.dataset.phase=phase.toFixed(4);
   const small=mobile();
   const eased=dwell(phase);
   const travel=eased*2,leg=Math.min(cameraPoses.length-2,Math.floor(travel)),step=clamp(travel-leg);
   const frameX=small?0:poseAt(framing.map(x=>[x]),leg,step)[0];
   camera.setViewOffset(innerWidth,innerHeight,innerWidth*frameX,0,innerWidth,innerHeight);
   cam.fromArray(poseAt(cameraPoses,leg,step));
   look.fromArray(poseAt(targetPoses,leg,step));
   if(small){
     tmp.fromArray(poseAt(centers,leg,step));
     cam.sub(look).multiplyScalar(1.62).add(tmp);look.copy(tmp);look.y-=3.6;
   }
   // The drag coasts, then eases back toward centre when it is let go.
   if(!drag){
     aimX=clamp(aimX+spinX,-.42,.42);aimY=clamp(aimY+spinY,-.24,.24);
     spinX*=Math.pow(.02,dt);spinY*=Math.pow(.02,dt);
     aimX=blend(aimX,0,ease*.08);aimY=blend(aimY,0,ease*.08);
   }
   turnX=blend(turnX,aimX,ease*.42);turnY=blend(turnY,aimY,ease*.42);
   hoverX=blend(hoverX,state.paused?0:pointer.x,ease*.4);hoverY=blend(hoverY,state.paused?0:pointer.y,ease*.4);
   tmp.copy(cam).sub(look).applyAxisAngle(up,turnX+hoverX*.027);
   cam.copy(look).add(tmp);
   cam.y+=turnY+hoverY*.09;
   if(!state.paused)cam.y+=Math.sin(time*.35)*.04;
   camera.position.copy(cam);camera.lookAt(look);
   roll=blend(roll,state.paused?0:hoverX*.003,ease*.3);
   camera.rotation.z+=roll;

   /* the packet ------------------------------------------------------------ */
   feePoint(eased,fee.position);
   state.feeAt=[fee.position.x,fee.position.y,fee.position.z];
   const leg0=Math.min(4,Math.floor(phase)),mix=clamp(phase-leg0);
   feeSkin.color.copy(feeStates[leg0]).lerp(feeStates[leg0+1],smoothstep(mix));
   feeShellUniforms.uColor.value.copy(feeSkin.color).multiplyScalar(.55);
   feeLamp.color.copy(feeSkin.color);
   feeCore.rotation.set(time*.7,time*.9,0);
   feeCore.scale.setScalar((leg0===1?.84:1)*(1+Math.sin(time*3.4)*.05));
   feeRing.rotation.set(time*1.1,time*1.6,0);
   for(let i=0;i<TRAIL;i++){
     feePoint(Math.max(0,eased-i*.0042),tmp);
     feeTrailGeo.attributes.position.setXYZ(i,tmp.x,tmp.y,tmp.z);
     trailPos[i*3]=tmp.x;trailPos[i*3+1]=tmp.y;trailPos[i*3+2]=tmp.z;
     const fall=trailAlpha[i];
     trailCol[i*3]=feeSkin.color.r*fall;trailCol[i*3+1]=feeSkin.color.g*fall;trailCol[i*3+2]=feeSkin.color.b*fall;
   }
   feeTrailGeo.attributes.position.needsUpdate=true;feeTrailGeo.attributes.color.needsUpdate=true;
   feeBlur.geometry.attributes.position.needsUpdate=true;feeBlur.geometry.attributes.aColor.needsUpdate=true;
   const checkpoint=Math.round(phase);
   if(checkpoint!==arrived&&Math.abs(phase-checkpoint)<.06&&checkpoint>0&&checkpoint<=5){
     arrived=checkpoint;arrivalBurst.fire(fee.position,4);
     floorUniforms.uPulse.value.set(fee.position.x,0,1);
   }else if(Math.abs(phase-checkpoint)>.16&&arrived===checkpoint)arrived=-1;
   arrivalBurst.uniforms.uAge.value+=dt;swapBurst.uniforms.uAge.value+=dt;loopBurst.uniforms.uAge.value+=dt;
   floorUniforms.uPulse.value.y+=dt*9;
   floorUniforms.uPulse.value.z=Math.max(0,floorUniforms.uPulse.value.z-dt*.6);

   /* copy, chrome and the focus frame ------------------------------------- */
   navDots.forEach((el,i)=>i===Math.min(5,Math.floor(phase+.33))?el.setAttribute('aria-current','location'):el.removeAttribute('aria-current'));
   let shadeAmount=clamp(1.25-phase*1.7),shadeSide='left';
   copies.forEach((copy,i)=>{
     if(!copy)return;
     const near=phase-i;
     const arrive=smoothstep((near+.20)/.15),depart=1-smoothstep((near-.20)/.15);
     const shown=arrive*depart;
     copy.style.opacity=shown.toFixed(3);
     copy.style.visibility=shown<.004?'hidden':'visible';
     copy.inert=shown<.97;
     copy.style.transform='translate3d(0,'+((1-arrive)*16-(1-depart)*16).toFixed(1)+'px,0)';
     if(shown>shadeAmount){shadeAmount=shown;shadeSide=copy.classList.contains('right')?'right':'left';}
     asides[i].forEach(el=>{el.style.opacity=shown.toFixed(3);el.style.visibility=shown<.004?'hidden':'visible';});
   });
   transits.forEach((el,i)=>{el.style.opacity=(1-smoothstep(Math.abs(phase-i-.55)/.19)).toFixed(3);});
   shade.style.opacity=(shadeAmount*.95).toFixed(3);
   if(shade.dataset.side!==shadeSide)shade.dataset.side=shadeSide;
   if(frameEl){
     const index=Math.min(4,Math.max(0,Math.round(phase)));
     const subject=subjects[index];
     const strength=(1-smoothstep((Math.abs(phase-index)-.1)/.3))*(small?0:1);
     projected.copy(subject.at).project(camera);
     const distance=Math.max(1,camera.position.distanceTo(subject.at));
     const span=subject.radius*(innerHeight*.5/Math.tan(camera.fov*Math.PI/360))/distance;
     const cx=(projected.x*.5+.5)*innerWidth,cy=(-projected.y*.5+.5)*innerHeight;
     frameBox.x=blend(frameBox.x,cx,ease*.5);frameBox.y=blend(frameBox.y,cy,ease*.5);
     frameBox.w=blend(frameBox.w,span*1.5,ease*.5);frameBox.h=blend(frameBox.h,span*1.5,ease*.5);
     frameBox.on=blend(frameBox.on,projected.z<1?strength:0,ease*.6);
     frameEl.style.opacity=frameBox.on.toFixed(3);
     frameEl.style.transform='translate3d('+(frameBox.x-frameBox.w/2).toFixed(1)+'px,'+(frameBox.y-frameBox.h/2).toFixed(1)+'px,0)';
     frameEl.style.width=Math.max(0,frameBox.w).toFixed(1)+'px';
     frameEl.style.height=Math.max(0,frameBox.h).toFixed(1)+'px';
   }

   /* 0 · origin ----------------------------------------------------------- */
   const originFocus=attentionWith(0,[1,.4],[5,.8]);

   piEdge.opacity=.14+.4*originFocus;
   plinthSeamMat.opacity=.2+.5*originFocus;
   gate.rotation.y=Math.sin(time*.12)*.05+hoverX*.03;
   trades.forEach((token,i)=>{
     const t=(activityTime*.08+i/TRADES)%1;
     const swirl=t*3.2+i*.63;
     const radius=blend(5.6,.7,smoothstep(t));
     token.position.set(Math.cos(swirl)*radius,-1.7+Math.sin(t*Math.PI)*.5-t*.35,Math.sin(swirl)*radius);
     token.rotation.set(.4+t*3,swirl*1.4,.2);
     const life=Math.sin(clamp(t)*Math.PI)*originFocus;
     token.scale.setScalar(Math.max(.001,life));
     token.visible=life>.03;
   });

   /* 1 · split ------------------------------------------------------------ */
   const splitFocus=attentionWith(1,[0,.4],[2,.3]),splitReveal=clamp((phase-.42)/.5);
   KEPT=blend(KEPT,state.allocation,ease);
   prismEdges.material.opacity=.12+.5*splitFocus;
   prism.rotation.z=collar.rotation.z=prismEdges.rotation.z=.32+time*.16;
   prismCore.scale.setScalar(.7+.5*(.5+.5*Math.sin(time*2.6)));
   prismCoreMat.color.setRGB(.4*splitFocus,.78*splitFocus,.92*splitFocus);
   barGroup.visible=splitReveal>.02&&splitFocus>.14;
   barGroup.scale.setScalar(.6+splitReveal*.4);
   barGroup.rotation.y=Math.atan2(camera.position.x-split.position.x,camera.position.z-split.position.z);
   keptBar.scale.x=Math.max(.001,2.4*KEPT*splitReveal);keptBar.position.x=-1.2+keptBar.scale.x/2;
   goneBar.scale.x=Math.max(.001,2.4*(1-KEPT)*splitReveal);goneBar.position.x=-1.2+goneBar.scale.x/2;
   keptBarMat.color.setRGB(.16*splitFocus,.74*splitFocus,.88*splitFocus);
   goneBarMat.color.setRGB(.4*splitFocus,.46*splitFocus,.62*splitFocus);
   barTrackMat.opacity=.34*splitFocus;
   retained.uniforms.uBase.value=(.4+KEPT*1.2)*Math.max(.4,splitFocus);
   // The cold branch stays lit across the whole chapter and well past it, so it
   // is impossible to scroll by without seeing where the rest of the fee goes.
   const leavingShow=clamp((phase-.3)/.36)*clamp(2.9-phase);
   leaving.uniforms.uOn.value=blend(leaving.uniforms.uOn.value,leavingShow,ease*.5);
   leaving.uniforms.uBase.value=1.15+(1-KEPT)*1.7;

   /* 2 · cell ------------------------------------------------------------- */
   const cellFocus=attentionWith(2,[1,.45],[4,.62]),paired01=smoothstep((phase-1.3)/.85);

   cellEdge.opacity=.18+.62*cellFocus;
   surfaceUniforms.uTime.value=time;surfaceUniforms.uPair.value=paired01;
   surfaceUniforms.uPulse.value=traceAge<5?traceAge:0;
   surfaceUniforms.uActivity.value=activity;surfaceUniforms.uFocus.value=cellFocus;
   cell.rotation.y=time*.045;
   const tokenShow=smoothstep((phase-1.35)/.5)*clamp(3.2-phase)*cellFocus;
   [assetA,assetB].forEach((token,i)=>{
     const side=i?1:-1,spin=time*.5*side;
     const spread=blend(2,.85,paired01);
     token.position.set(Math.cos(spin)*spread*side,.86+Math.sin(time*.8+i)*.09,Math.sin(spin)*spread*side*.9);
     token.rotation.set(Math.sin(time*.34+i)*.15,time*.46*side+i*Math.PI*.5,Math.sin(time*.29+i)*.09);
     token.scale.setScalar(Math.max(.001,tokenShow*1.25));
     token.visible=tokenShow>.03;
   });
   const tokenLit=Math.max(.25,cellFocus);
   assetMatA.emissiveIntensity=.14+.44*tokenLit;
   assetMatB.emissiveIntensity=.14+.44*tokenLit;
   for(let i=0;i<PAIR;i++){
     const side=i%2?1:-1,ring=Math.floor(i/2)/(PAIR/2);
     const a=activityTime*.5*side+ring*Math.PI*2;
     const r=2.2-ring*1.4*paired01;
     pairPos[i*3]=Math.cos(a)*r;
     pairPos[i*3+1]=-.4+Math.sin(a*3+time)*.05+(1-paired01)*.4;
     pairPos[i*3+2]=-22+Math.sin(a)*r;
     pairAlpha[i]=paired01*cellFocus*(phase<3.1?1:clamp(4-phase))*.85;
   }
   pair.geometry.attributes.position.needsUpdate=true;pair.geometry.attributes.aAlpha.needsUpdate=true;
   const swapBump=traceAge<4.4?Math.sin(clamp(traceAge/2.6)*Math.PI)*.62:0;
   swapTrackMat.opacity=clamp((phase-1.7)/.35)*clamp(3.05-phase)*.5*cellFocus;
   surfaceUniforms.uShift.value=blend(surfaceUniforms.uShift.value,swapBump*.5,ease*.5);
   swap.visible=traceAge<2.8;earned.visible=traceAge>=1.3&&traceAge<4.4;
   if(swap.visible){
     const t=clamp(traceAge/2.8)*(swapSamples.length-1),a=Math.floor(t);
     swap.position.lerpVectors(swapSamples[a],swapSamples[Math.min(swapSamples.length-1,a+1)],t-a);
     swap.rotation.set(traceAge*2,traceAge*3,0);
     swap.scale.setScalar(1+Math.sin(traceAge*6)*.12);
   }
   if(earned.visible){
     const t=clamp((traceAge-1.3)/3);
     earned.position.set(blend(0,1.7,t),.2+Math.sin(t*Math.PI)*.9,0);
     earned.rotation.set(t*6,t*8,0);
     earned.scale.setScalar(.8+Math.sin(t*Math.PI)*.4);
   }
   shocks.forEach((ring,i)=>{
     const age=traceAge-i*.4,live=age>0&&age<2.2;
     ring.visible=live;
     if(live){const r=.3+age*1.2;ring.scale.set(r,r,1);ring.material.opacity=Math.max(0,.45-age*.2)*cellFocus;}
   });

   /* 3 · reserve ---------------------------------------------------------- */
   const vaultFocus=attentionWith(3,[4,.55],[2,.3]);
   vaultEdge.opacity=.14+.52*vaultFocus;vaultInner.opacity=.12+.34*vaultFocus;
   vaultMarkGlass.uniforms.uFocus.value=vaultFocus;vaultMarkGlass.uniforms.uTime.value=time;
   vaultMark.rotation.y=Math.atan2(camera.position.x-vault.position.x,camera.position.z-vault.position.z);
   answerWeight.forEach((_,i)=>{answerWeight[i]=blend(answerWeight[i],i===state.reserve?1:0,ease*.42);});
   let sealed=0;
   positions.forEach((position,i)=>{
     const lock=smoothstep((phase-2.22-i*.14)/.5);
     if(lock>.97)sealed++;

     const selected=i===state.reserve;
     const glow=(.35+.65*lock)*Math.max(.2,vaultFocus)*(selected?1.4:.85);
     position.coreGlow.material.opacity=(.06+.16*lock)*glow;
     position.core.rotation.set(time*.25+i,time*.35,.32);
     position.core.scale.setScalar(.62+lock*.38+(selected?.05*Math.sin(time*3):0));
     position.iris.rotation.y=(1-lock)*.9;
     position.blades.forEach(({blade,a})=>{
       const r=blend(1.15,.42,lock);
       blade.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
       blade.scale.setScalar(.7+lock*.3);
     });
   });
   const inReserve=smoothstep((phase-2.55)/.45)*clamp(4.15-phase)*vaultFocus;
   const owned=answerWeight[0]*inReserve;
   columns.forEach(({segments,index})=>{
     const filled=owned*(3+index);
     segments.forEach((segment,i)=>{
       const on=smoothstep((filled-i)/1.35);
       segment.material.opacity=on*.62;
       segment.scale.set(.72+on*.28,Math.max(.06,on),.72+on*.28);
       segment.position.y=.12+i*.13;
       segment.visible=on>.004;
     });
   });
   const venueShow=answerWeight[1]*inReserve;
   venues.visible=venueShow>.02;
   venueBeams.forEach(({beam,node},i)=>{
     const draw=clamp(smoothstep(venueShow*1.25-i*.05));
     beam.geometry.setDrawRange(0,Math.floor(beam.geometry.index.count*draw/3)*3);
     beam.material.opacity=venueShow*.55;
     node.scale.setScalar(Math.max(.001,draw*(1+Math.sin(time*2.2+i)*.12)));
   });
   const scanShow=answerWeight[2]*inReserve;
   scan.visible=scanShow>.02;scanUniforms.uFocus.value=scanShow;
   scanUniforms.uSweep.value=(time*.3)%1.3-.15;

   /* 4 · loop ------------------------------------------------------------- */
   const loopFocus=attentionWith(4,[3,.4]),loopShow=smoothstep((phase-3.25)/.55);
   circuit.visible=loopShow>.02;
   circuit.rotation.z=time*.06;
   arcUniforms.uOn.value=loopShow*Math.max(.3,loopFocus);
   arcUniforms.uTime.value=activityTime;
   const earnedTurns=clamp(Math.min(CIRCUIT_TURNS,state.cycle)/CIRCUIT_TURNS);
   circuitArc.geometry.setDrawRange(0,Math.floor(circuitArc.geometry.index.count*clamp(loopShow*earnedTurns)/3)*3);
   circuitTrackMat.opacity=.3*loopShow;
   spokeMat.opacity=.3*loopShow*loopFocus;
   circuitNodes.forEach((node,i)=>{
     const lit=i<Math.min(CIRCUIT_TURNS,state.cycle);
     const a=activityTime*.3+i/CIRCUIT_TURNS*Math.PI*2;
     node.position.set(Math.cos(a)*CIRCUIT_R,Math.sin(a)*CIRCUIT_R,0);
     node.rotation.set(time*.8+i,time,a+Math.PI/2);
     const on=lit?loopShow*Math.max(.3,loopFocus):0;
     node.scale.setScalar(Math.max(.001,on));
     node.visible=on>.03;
   });
   homeward.uniforms.uOn.value=blend(homeward.uniforms.uOn.value,clamp((phase-3.85)/.5)*clamp((5.02-phase)/.3),ease);

   /* routes and flow ------------------------------------------------------ */
   inlet.uniforms.uFocus.value=Math.max(.3,attention(0));
   retained.uniforms.uFocus.value=Math.max(.35,Math.max(attention(1),attention(2)));
   leaving.uniforms.uFocus.value=Math.max(.6,attention(1));
   paired.uniforms.uFocus.value=Math.max(.3,attention(2));
   ownership.uniforms.uFocus.value=Math.max(.3,Math.max(attention(2),attention(3)));
   returning.uniforms.uFocus.value=Math.max(.3,Math.max(attention(3),attention(4)));
   for(let i=0;i<FLOW;i++){
     const spec=channels[i%channels.length],offset=Math.floor(i/channels.length)/(FLOW/channels.length);
     const t=(offset+activityTime*spec.speed)%1;
     sample(spec.ch,t,tmp);
     flowPos[i*3]=tmp.x;flowPos[i*3+1]=tmp.y+.03;flowPos[i*3+2]=tmp.z;
     const density=i%20<Math.max(3,Math.floor(activity*20))?1:0;
     const share=spec.ch===retained?KEPT:spec.ch===leaving?1-KEPT:1;
     flowAlpha[i]=spec.on(phase)?density*share*(spec.fade?Math.pow(Math.max(0,1-t),1.1)*.9:1):0;
   }
   flow.geometry.attributes.position.needsUpdate=true;flow.geometry.attributes.aAlpha.needsUpdate=true;

   /* ambience ------------------------------------------------------------- */
   floorUniforms.uTime.value=time;
   skyUniforms.uTime.value=time;
   motes.uTime.value=activityTime;starUniforms.uTime.value=time;
   motes.uOpacity.value=blend(motes.uOpacity.value,.3+activity*.7,ease);
   routeUniforms.forEach(uniforms=>{uniforms.uTime.value=activityTime;});
   const reach=camera.position.distanceTo(look);
   scene.fog.density=SCENE.fogDensity*clamp(17/reach,.35,1);
   renderer.toneMappingExposure=SCENE.exposure*clamp(21/reach,.78,1.05);
   const flash=Math.max(traceAge<1.6?.1*(1-traceAge/1.6):0,loopAge<1.4?.24*(1-loopAge/1.4):0);
   bloom.strength=(SCENE.bloom+flash)*clamp(19/reach,.5,1.1);

   /* the backdrop --------------------------------------------------------- */
   // The dome rides with the camera and carries a soft field of light directly
   // behind whatever the camera is aimed at, so every subject has something to
   // be a silhouette against instead of a void.
   sky.position.copy(camera.position);
   skyUniforms.uGlowAt.value.copy(look).sub(camera.position);
   skyUniforms.uGlowAt.value.y=0;
   if(skyUniforms.uGlowAt.value.lengthSq()<1e-6)skyUniforms.uGlowAt.value.set(0,0,-1);
   skyUniforms.uGlowAt.value.normalize().setY(.13).normalize();
   backdrop.copy(backdrops[leg0]).lerp(backdrops[leg0+1],smoothstep(mix));
   skyUniforms.uGlow.value.lerp(backdrop,ease*.5);
   floorUniforms.uPoolColor.value.lerp(backdrop,ease*.5);

   /* the words ------------------------------------------------------------ */
   words.forEach((word,index)=>{
     const show=attention(index)*(small?.5:1);
     const wanted=show>.28?(show-.28)/.72*.9:0;
     word.material.opacity=blend(word.material.opacity,wanted,ease*.5);
     word.group.visible=word.material.opacity>.012;
   });

   /* the drift field ------------------------------------------------------ */
   // Half the chapter's hue, half the constant ice: the field belongs to the
   // chapter without ever going fully saturated.
   driftUniforms.uColor.value.lerp(backdrop,ease*.3).lerp(DRIFT_ICE,ease*.14);
   driftUniforms.uOpacity.value=blend(driftUniforms.uOpacity.value,.35+activity*.65,ease);
   driftUniforms.uReach.value=SCENE.fieldReach;
   driftUniforms.uSize.value=SCENE.fieldSize;
   skyUniforms.uGlowStrength.value=SCENE.backdropStrength;
   skyUniforms.uGlowSize.value=SCENE.backdropSize;
   simMaterial.uniforms.uSpeed.value=SCENE.fieldSpeed;
   simMaterial.uniforms.uSwirl.value=SCENE.fieldSwirl;
   simMaterial.uniforms.uDrift.value=SCENE.fieldDrift;
   if(!state.paused)simulate(false,Math.min(.05,dt),time);

   /* the lens ------------------------------------------------------------- */
   lensUniforms.uTime.value=time;
   const focusSubject=subjects[Math.min(4,Math.max(0,Math.round(phase)))];
   const settled=1-smoothstep((Math.abs(phase-Math.round(phase))-.05)/.27);
   driftUniforms.uFocus.value.lerp(focusSubject.at,ease*.4);
   floorUniforms.uPool.value.set(
     blend(floorUniforms.uPool.value.x,focusSubject.at.x,ease*.4),
     blend(floorUniforms.uPool.value.y,focusSubject.at.z,ease*.4),
     blend(floorUniforms.uPool.value.z,.55+settled*.45,ease*.5));
   focal.copy(fee.position).lerp(focusSubject.at,settled*.8).project(camera);
   const focusX=clamp(focal.x*.5+.5,.06,.94),focusY=clamp(focal.y*.5+.5,.06,.94);
   // Behind the camera the projection is meaningless, so the focus drifts
   // instead of snapping to a nonsense point.
   const held=Math.abs(focal.z)<1?ease*.5:ease*.12;
   lensUniforms.uFocus.value.set(
     blend(lensUniforms.uFocus.value.x,focusX,held),
     blend(lensUniforms.uFocus.value.y,focusY,held));
   lensUniforms.uSoft.value=SCENE.lensSoft*(small?.45:1);
   lensUniforms.uAberration.value=blend(lensUniforms.uAberration.value,SCENE.lensAberration+flash*7,ease*.7);
   lensUniforms.uGrain.value=SCENE.lensGrain*(small?.7:1);
   lensUniforms.uVignette.value=SCENE.lensVignette;

   label('fee',fee.position,phase>.2&&phase<4.7&&Math.abs(phase-Math.round(phase))>.22,ease);
   label('split',anchors.split,phase>.6&&phase<1.3,ease);
   label('leaves',anchors.leaves,phase>1.02&&phase<2.35,ease);
   label('pair',anchors.pair,phase>1.8&&phase<2.4,ease);
   label('curve',anchors.curve,phase>1.9&&phase<2.32&&traceAge<4.4,ease);
   label('owned',anchors.owned,phase>2.82&&phase<3.6,ease);
   label('earned',anchors.earned,phase>3.72&&phase<4.55,ease);
   tweakLeg=leg;
   if(tweakUpdate)tweakUpdate();
   state.report({
     phase,progress:clamp(phase/4),
     kept:clamp((phase-.42)/.5)*KEPT,
     depth:paired01,sealed,loop:loopShow
   });
   composer.render();
 }
 /* ----------------------------------------------------------------- tweaker
    Only ever built when the URL asks for it, and never shipped in the page.
    Fly the camera with a drag, capture the view into the nearest station,
    push the sliders, then copy the JSON out. Tuning a camera path by editing
    numbers and reloading is how a project like this dies. */
 function buildTweaker(){
   const panel=document.createElement('div');
   panel.style.cssText='position:fixed;z-index:99;top:0;right:0;width:274px;max-height:100vh;overflow:auto;'
     +'background:#07070cf2;color:#e9e7f5;font:11px/1.5 ui-monospace,monospace;padding:10px 12px 18px;'
     +'border-left:1px solid #ffffff1f';
   const line=html=>{const el=document.createElement('div');el.innerHTML=html;panel.appendChild(el);return el;};
   const readout=line('<b>scene tweaker</b><br>phase <span id=tw-phase>0</span> · station <span id=tw-leg>0</span>');
   readout.style.marginBottom='10px';
   const slider=(name,min,max,step)=>{
     const row=document.createElement('label');
     row.style.cssText='display:grid;grid-template-columns:1fr 52px;gap:6px;align-items:center;margin:3px 0';
     const label=document.createElement('span');label.textContent=name;
     const input=document.createElement('input');
     Object.assign(input,{type:'range',min,max,step,value:SCENE[name]});
     input.style.width='100%';
     const show=document.createElement('output');show.textContent=(+SCENE[name]).toFixed(3);
     show.style.textAlign='right';
     input.addEventListener('input',()=>{
       SCENE[name]=parseFloat(input.value);show.textContent=parseFloat(input.value).toFixed(3);
     });
     row.append(label,input,show);panel.appendChild(row);
   };
   TUNE.forEach(entry=>slider(entry[0],entry[1],entry[2],entry[3]));
   const vectorRows=document.createElement('div');vectorRows.style.marginTop='10px';panel.appendChild(vectorRows);
   let shownLeg=-1;
   const number=(list,index,axis)=>{
     const input=document.createElement('input');
     Object.assign(input,{type:'number',step:.1,value:list[index][axis]});
     input.style.cssText='width:100%;background:#12121c;color:inherit;border:1px solid #ffffff26;font:inherit;padding:2px 3px';
     input.addEventListener('input',()=>{
       const value=parseFloat(input.value);
       if(Number.isFinite(value))list[index][axis]=value;
     });
     return input;
   };
   const vectorRow=(title,list,index)=>{
     const row=document.createElement('div');
     row.style.cssText='display:grid;grid-template-columns:58px 1fr 1fr 1fr;gap:4px;align-items:center;margin:3px 0';
     const label=document.createElement('span');label.textContent=title;
     row.append(label,number(list,index,0),number(list,index,1),number(list,index,2));
     vectorRows.appendChild(row);
   };
   const framingRow=(title,index)=>{
     const row=document.createElement('label');
     row.style.cssText='display:grid;grid-template-columns:58px 1fr 52px;gap:6px;align-items:center;margin:3px 0';
     const label=document.createElement('span');label.textContent=title;
     const input=document.createElement('input');
     Object.assign(input,{type:'range',min:-.5,max:.5,step:.005,value:SCENE.framing[index]});
     const show=document.createElement('output');show.textContent=SCENE.framing[index].toFixed(3);
     show.style.textAlign='right';
     input.addEventListener('input',()=>{
       SCENE.framing[index]=parseFloat(input.value);show.textContent=parseFloat(input.value).toFixed(3);
     });
     row.append(label,input,show);vectorRows.appendChild(row);
   };
   const buttons=document.createElement('div');
   buttons.style.cssText='display:flex;gap:6px;margin-top:12px';
   const button=(text,onClick)=>{
     const el=document.createElement('button');
     el.textContent=text;
     el.style.cssText='flex:1;background:#1b1b2a;color:inherit;border:1px solid #ffffff2e;font:inherit;padding:5px 4px;cursor:pointer';
     el.addEventListener('click',onClick);
     buttons.appendChild(el);
   };
   button('capture view',()=>{
     const index=tweakLeg;
     SCENE.cameraPose[index]=[+camera.position.x.toFixed(2),+camera.position.y.toFixed(2),+camera.position.z.toFixed(2)];
     SCENE.cameraTarget[index]=[+look.x.toFixed(2),+look.y.toFixed(2),+look.z.toFixed(2)];
     shownLeg=-1;
   });
   button('copy json',()=>{
     const text=JSON.stringify(SCENE,null,1);
     navigator.clipboard?.writeText(text).catch(()=>{});
     const area=document.createElement('textarea');
     area.value=text;
     area.style.cssText='width:100%;height:180px;margin-top:8px;background:#12121c;color:inherit;border:1px solid #ffffff26;font:inherit';
     panel.appendChild(area);area.select();
   });
   panel.appendChild(buttons);
   document.body.appendChild(panel);
   const phaseOut=panel.querySelector('#tw-phase'),legOut=panel.querySelector('#tw-leg');
   tweakUpdate=()=>{
     phaseOut.textContent=phase.toFixed(2);
     legOut.textContent=String(tweakLeg);
     if(shownLeg===tweakLeg)return;
     shownLeg=tweakLeg;
     vectorRows.textContent='';
     vectorRow('pose',SCENE.cameraPose,tweakLeg);
     vectorRow('target',SCENE.cameraTarget,tweakLeg);
     framingRow('framing',tweakLeg);
   };
 }
 let tweakUpdate=null,tweakLeg=0;

 /* ------------------------------------------------------------------ assets
    assets/manifest.json names an HDRI and one authored model per checkpoint.
    Whatever is missing keeps its procedural stand-in, so a partial drop is
    always an improvement rather than a broken page. */
 const shells={origin:gateShell,split:splitShell,pool:cellShell,reserve:vaultShell,loop:circuitShell};
 const hosts={origin:gate,split,pool:cell,reserve:vault,loop:circuit};
 state.authored=[];
 const manager=new THREE.LoadingManager();
 manager.onProgress=(url,loaded,total)=>{if(total)state.boot?.(.25+.7*loaded/total);};
 const gltf=new GLTFLoader(manager);
 if(typeof MeshoptDecoder!=='undefined')gltf.setMeshoptDecoder(MeshoptDecoder);
 function place(model,config){
   model.position.fromArray(config.position||[0,0,0]);
   if(config.rotation)model.rotation.fromArray(config.rotation);
   model.scale.setScalar(config.scale??1);
   model.traverse(node=>{
     if(!node.isMesh)return;
     node.castShadow=node.receiveShadow=false;
     const material=node.material;
     if(material&&material.map)material.map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
   });
   return model;
 }
 async function loadAuthored(){
   let manifest;
   try{
     const response=await fetch('assets/manifest.json',{cache:'no-store'});
     if(!response.ok)return;
     manifest=await response.json();
   }catch{return;}
   state.boot?.(.3);
   const jobs=[buildWords().catch(error=>console.warn('Word markers skipped:',error.message))];
   // Art direction saved out of the tweaker, if it has been.
   jobs.push(fetch('assets/scene.json',{cache:'no-store'}).then(response=>{
     if(!response.ok)return;
     return response.json().then(saved=>{
       Object.keys(saved).forEach(key=>{
         if(!(key in SCENE))return;
         const current=SCENE[key];
         // Arrays are edited in place: the camera path holds a reference to
         // this exact array, so replacing it would leave the old one running.
         if(Array.isArray(current)&&Array.isArray(saved[key]))current.splice(0,current.length,...saved[key]);
         else SCENE[key]=saved[key];
       });
       state.authored.push('scene');
     });
   }).catch(()=>{}));
   if(manifest.environment){
     jobs.push(new RGBELoader(manager).loadAsync('assets/'+manifest.environment).then(texture=>{
       texture.mapping=THREE.EquirectangularReflectionMapping;
       const generator=new THREE.PMREMGenerator(renderer);
       scene.environment=generator.fromEquirectangular(texture).texture;
       if(manifest.environmentIntensity!==undefined)scene.environmentIntensity=manifest.environmentIntensity;
       generator.dispose();texture.dispose();state.authored.push('environment');
     }).catch(error=>console.warn('Environment skipped:',error.message)));
   }
   const models=manifest.models||{};
   for(const slot of Object.keys(models)){
     const config=models[slot];
     if(!config||!config.file||!hosts[slot])continue;
     if(config.desktopOnly&&mobile())continue;
     jobs.push(gltf.loadAsync('assets/'+config.file).then(result=>{
       hosts[slot].add(place(result.scene,config));
       if(config.replaceShell!==false)shells[slot].visible=false;
       state.authored.push(slot);
     }).catch(error=>console.warn('Model skipped for '+slot+':',error.message)));
   }
   await Promise.allSettled(jobs);
 }
 loadAuthored().catch(error=>console.warn('Authored assets skipped:',error)).finally(()=>{
   renderer.compile(scene,camera);
   simulate(true,0,0);simulate(true,0,0);
   if(location.search.includes('tweak'))buildTweaker();
   state.markReady();requestAnimationFrame(render);
 });
}
