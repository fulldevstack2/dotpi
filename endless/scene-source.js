import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

if(!window.dotpi)await new Promise(resolve=>addEventListener('dotpi-ui-ready',resolve,{once:true}));
const state=window.dotpi;
try{boot();}catch(error){console.error('Scene initialization failed',error);state.markFailed?.();}

/*
  One object, and it is the mechanism rather than a shape.

  dotpi keeps a share of every trading fee and spends it on liquidity it then
  owns. That is a loop, so the subject is a ring, and the page is one
  revolution around it — 360 degrees from the first screen to the footer, which
  is why the last thing the reader does is arrive back at the opening pose.

  Everything on screen is one of four things and nothing is decoration:

    the ring        the loop itself. Dark machined metal where nothing is
                    owned, lit where something is.
    the lit arc     the position the protocol owns. Its angular width is the
                    retained share, held at an illustrative value, and it never
                    closes the ring because the protocol does not own all of it.
    the lockup      dotpi is a dot and then a pi, so the mark is a dot and then
                    a pi, standing on the axis the loop turns around. It is the
                    same drawing as the tab icon and the header, and it turns
                    once as the page is scrolled, coming home front-on where
                    the loop closes.
    the stream      fees arriving. Gold on approach. At the gate each unit
                    either turns onto the ring — cooling to the accent, because
                    it has bought something — or carries straight on out and
                    fades to no colour at all. Rent buys nothing, and the
                    absence of an accent on the departing units is the whole
                    argument.
    the return      leg two. Fees the owned position earned, crossing back
                    through the middle of the ring to the gate to buy more.
                    Violet, and violet appears nowhere else, because the
                    compounding step is the only thing it means.

  Beat 00 is deliberately the one frame with no accent anywhere in it.
*/
function boot(){
  const canvas=document.getElementById('scene');
  const TAU=Math.PI*2;
  const RING=5.0;                      // major radius of the loop, in world units
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------ renderer
     Pixel ratio is capped, harder on small screens, because a phone filling a
     3x buffer with a bloom chain is the fastest way to lose the frame rate the
     whole design depends on. */
  const small=()=>innerWidth<820;
  // Declared up here on purpose: layout() reads it and layout() runs as soon as
  // it is defined, which is well before the frame loop further down. Left where
  // the render state is set up, this sat in the temporal dead zone and the
  // whole scene threw on the first call.
  let compact=small();
  const pixelRatio=()=>Math.min(devicePixelRatio||1,small()?1.5:2);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.0;
  renderer.outputColorSpace=THREE.SRGBColorSpace;

  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0x04050a,.014);
  const camera=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.1,220);
  camera.position.set(0,5.6,15.6);

  /* --------------------------------------------------------------- the palette
     Each beat has its own key, rim, sky and exposure, so the light travels
     with the argument instead of sitting still under it. `owned` gates the lit
     arc; `arrive` gates the stream; `iris` gates the compounding return, which
     is the only violet in the scene. */
  const KEYS=[
    // 00 rent - cold, dim, and the only beat with no accent lit anywhere.
    {key:0x36486c,keyI:1.6,rim:0x44557a,rimI:.65,sky:0x0a1020,glow:0x16233c,fog:.019,exp:.92,bloom:.22,owned:0,arrive:.6,iris:0},
    // 01 trade - the fee arrives, and value arriving is warm.
    {key:0xffb45c,keyI:2.7,rim:0x6f80a6,rimI:.9,sky:0x0d1018,glow:0x402c17,fog:.014,exp:1.0,bloom:.30,owned:0,arrive:1,iris:0},
    // 02 buy - gold cooling into the accent as the arc begins to light.
    {key:0xffc98a,keyI:2.3,rim:0x5ff0d4,rimI:1.35,sky:0x081016,glow:0x123028,fog:.012,exp:1.0,bloom:.34,owned:1,arrive:1,iris:0},
    // 03 own - teal, cold, and still. Stillness is what ownership looks like.
    {key:0xa8ecff,keyI:2.0,rim:0x5ff0d4,rimI:1.75,sky:0x050d14,glow:0x0e2a2a,fog:.011,exp:1.0,bloom:.32,owned:1,arrive:.8,iris:0},
    // 04 yield - the loop closes, and only the loop is ever violet.
    {key:0xc2eaff,keyI:2.1,rim:0x8b7cff,rimI:1.6,sky:0x070a18,glow:0x1c1c40,fog:.012,exp:1.02,bloom:.38,owned:1,arrive:1,iris:1},
    // 05 proof - a table has to be read, so the frame goes quiet.
    {key:0xdae5f6,keyI:1.7,rim:0x5ff0d4,rimI:.85,sky:0x060911,glow:0x101828,fog:.022,exp:.94,bloom:.20,owned:1,arrive:.45,iris:.5},
    // 06 ledger - dimmest of all. Nothing competes with the dashes.
    {key:0xc8d6ea,keyI:1.4,rim:0x5ff0d4,rimI:.7,sky:0x04060c,glow:0x0b1220,fog:.028,exp:.9,bloom:.16,owned:1,arrive:.32,iris:.35},
  ];
  const keyAt=(beat,field)=>{
    const i=clamp(beat,0,KEYS.length-1);
    const a=Math.floor(i),b=Math.min(KEYS.length-1,a+1);
    return lerp(KEYS[a][field],KEYS[b][field],i-a);
  };
  const cA=new THREE.Color(),cB=new THREE.Color();
  const colourAt=(beat,field,out)=>{
    const i=clamp(beat,0,KEYS.length-1);
    const a=Math.floor(i),b=Math.min(KEYS.length-1,a+1);
    cA.setHex(KEYS[a][field]);cB.setHex(KEYS[b][field]);
    return out.copy(cA).lerp(cB,i-a);
  };

  /* -------------------------------------------------------------------- light
     A key, a rim from behind to separate the ring from the void, and a dim
     ambient so the unlit metal never goes fully black. */
  const key=new THREE.DirectionalLight(0xffffff,2.2);
  key.position.set(7,9,6);
  const rim=new THREE.DirectionalLight(0x5ff0d4,1.2);
  rim.position.set(-8,2.5,-9);
  /* A third light that rides with the camera, aimed at the origin, which is
     where the lockup stands. The lockup turns to face the viewer, so a fixed
     key catches it edge-on for most of the orbit and it went black in the
     middle of the frame. This one is always on the side the mark is showing. */
  const markKey=new THREE.DirectionalLight(0xc4d8f2,2.2);
  scene.add(key,rim,markKey,new THREE.AmbientLight(0x223047,.34));

  /* ---------------------------------------------------------------------- sky
     The dome rides with the camera and carries a soft field of light directly
     behind whatever the camera is aimed at, so the subject always has
     something to sit in rather than a void. Its hue travels with the beat. */
  const sky=new THREE.Mesh(
    new THREE.SphereGeometry(96,32,24),
    new THREE.ShaderMaterial({
      side:THREE.BackSide,depthWrite:false,
      uniforms:{
        uTop:{value:new THREE.Color(0x04050a)},
        uBottom:{value:new THREE.Color(0x0a1020)},
        uGlow:{value:new THREE.Color(0x16233c)},
        uDir:{value:new THREE.Vector3(0,0,-1)},
      },
      vertexShader:`
        varying vec3 vDir;
        void main(){
          vDir=normalize(position);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform vec3 uTop,uBottom,uGlow;
        uniform vec3 uDir;
        varying vec3 vDir;
        void main(){
          float h=clamp(vDir.y*.5+.5,0.,1.);
          vec3 base=mix(uBottom,uTop,pow(max(0.,h),1.25));
          // The field of light sits behind the look direction and falls away
          // over a wide angle, so it reads as depth and never as a lamp.
          float behind=max(0.,dot(normalize(vDir),normalize(uDir)));
          base+=uGlow*pow(max(0.,behind),2.6)*1.5;
          gl_FragColor=vec4(base,1.);
        }`,
    })
  );
  sky.frustumCulled=false;
  scene.add(sky);

  /* --------------------------------------------------------- the environment
     One PMREM pass over a gradient dome, generated once. The metal needs
     something to reflect or it reads as matte plastic, but it does not need
     that reflection to change per beat — the lights do that. */
  const pmrem=new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene=new THREE.Scene();
  envScene.add(new THREE.Mesh(
    new THREE.SphereGeometry(40,24,16),
    new THREE.ShaderMaterial({
      side:THREE.BackSide,
      vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        varying vec3 vD;
        void main(){
          float h=clamp(vD.y*.5+.5,0.,1.);
          vec3 c=mix(vec3(.012,.02,.04),vec3(.06,.09,.15),pow(max(0.,h),.9));
          // One bright band low on the horizon gives the machined surface a
          // highlight to sweep as it turns.
          c+=vec3(.5,.62,.8)*pow(max(0.,1.-abs(vD.y-.06)*7.),9.)*.9;
          gl_FragColor=vec4(c,1.);
        }`,
    })
  ));
  const envMap=pmrem.fromScene(envScene,.03).texture;
  scene.environment=envMap;
  pmrem.dispose();

  /* --------------------------------------------------------------- the ring
     Dark machined steel. Metal wants roughness: a near-mirror at metalness 1
     and roughness .2 clips to white wherever the key hits it square, and ACES
     plus bloom turns every clipped highlight into glare. */
  const ringGroup=new THREE.Group();
  scene.add(ringGroup);

  const ringGeo=new THREE.TorusGeometry(RING,.30,28,340);
  const ringBase=new THREE.Mesh(ringGeo,new THREE.MeshStandardMaterial({
    color:0x1a2333,metalness:.92,roughness:.34,envMap,envMapIntensity:.95,
  }));
  ringBase.rotation.x=Math.PI/2;
  ringGroup.add(ringBase);

  /* The base ring is dark metal reflecting a dark environment, which is right
     for unlit steel and leaves its silhouette with nothing to read against a
     dark sky. A neutral fresnel rim gives the tube a defined edge at every
     angle, so the object is legible before any of it is owned. It carries more
     of the weight on a phone, where the shade behind the copy lowers the
     contrast of everything in the frame. */
  const edgeUniforms={uOn:{value:.5},uTint:{value:new THREE.Color(0x9dc0e4)}};
  const edge=new THREE.Mesh(
    new THREE.TorusGeometry(RING,.315,24,320),
    new THREE.ShaderMaterial({
      uniforms:edgeUniforms,transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`
        varying vec3 vN; varying vec3 vView;
        void main(){
          vN=normalize(normalMatrix*normal);
          vec4 mv=modelViewMatrix*vec4(position,1.);
          vView=normalize(-mv.xyz);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform float uOn; uniform vec3 uTint;
        varying vec3 vN; varying vec3 vView;
        void main(){
          float f=pow(max(0.,1.-abs(dot(vN,vView))),2.4);
          gl_FragColor=vec4(uTint*f*uOn,f*uOn*.9);
        }`,
    })
  );
  edge.rotation.x=Math.PI/2;
  ringGroup.add(edge);

  // A hairline outside the tube, so the whole loop is legible even where none
  // of it is owned. It is the shape of the thing before anything is bought.
  const guide=new THREE.Mesh(
    new THREE.TorusGeometry(RING+.42,.006,6,300),
    new THREE.MeshBasicMaterial({color:0x5ff0d4,transparent:true,opacity:.11})
  );
  guide.rotation.x=Math.PI/2;
  ringGroup.add(guide);

  /* The lit arc: the position the protocol owns. Its angular width is the
     retained share, so this is the slider made physical. */
  const arcUniforms={
    uOwned:{value:0},
    uTime:{value:0},
    uGlow:{value:0},
    uIris:{value:0},
    uTrade:{value:1},
    uLive:{value:new THREE.Color(0x5ff0d4)},
    uCompound:{value:new THREE.Color(0x8b7cff)},
  };
  const arc=new THREE.Mesh(
    new THREE.TorusGeometry(RING,.335,26,340),
    new THREE.ShaderMaterial({
      uniforms:arcUniforms,transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          vUv=uv;
          vN=normalize(normalMatrix*normal);
          vec4 mv=modelViewMatrix*vec4(position,1.);
          vView=normalize(-mv.xyz);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform float uOwned,uTime,uGlow,uIris,uTrade;
        uniform vec3 uLive,uCompound;
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          // uv.x runs once around the major circumference, so it is the
          // bearing around the loop and the lit window is a threshold on it.
          float a=vUv.x;
          float own=max(uOwned,1e-4);
          // A hard-ish leading edge: the boundary between owned and not owned
          // is a fact, so it gets an edge rather than a fade.
          float lit=smoothstep(own,own-.004,a);
          if(lit<=.001)discard;
          // Fresnel, so the tube reads as a round lit body and not a flat band.
          float fres=pow(max(0.,1.-abs(dot(vN,vView))),1.7);
          // A pulse runs the owned arc while the market trades, and stops dead
          // when it goes quiet. Ownership survives a quiet market; income does
          // not, and the arc says so by staying lit but going still.
          float run=.62+.38*sin(a*54.-uTime*2.4);
          float band=mix(1.,run,uTrade*.55);
          float along=clamp(a/own,0.,1.);
          vec3 c=mix(uLive,uCompound,smoothstep(.15,.95,along)*uIris);
          float body=(.28+fres*1.25)*band;
          gl_FragColor=vec4(c*body*uGlow,lit*uGlow*(.30+fres*.85));
        }`,
    })
  );
  arc.rotation.x=Math.PI/2;
  ringGroup.add(arc);

  /* ------------------------------------------------------------- the lockup
     dotpi is a dot and then a pi, so the mark is a dot and then a pi, and it
     stands on the axis the loop turns around.

     Its source of truth is the same 132x72 box the tab icon, the header
     wordmark and the social card are drawn from:

       bar        x  44-126   y  8-19    thin, with a generous overhang
       left leg   58,19 74,19 64,64 48,64  tapers outward, which is the one
                                           stroke that stops it reading as TT
       right leg  x  96-112   y 19-64
       dot        centre 18,51   r 13

     Those numbers map into world units by putting the pi's own centre (85,36)
     on the origin and scaling its 56-unit height to PI_H. Changing the mark
     means changing those numbers here and in favicon.svg, and nowhere else, so
     the brand cannot drift between the tab and the render. */
  const PI_H=2.0;
  const S=PI_H/56;
  const mx=x=>(x-85)*S;
  const my=y=>(36-y)*S;
  // Four corners, in the mark's own coordinates, wound the same way each time.
  function quad(...pts){
    const p=new THREE.Shape();
    p.moveTo(mx(pts[0]),my(pts[1]));
    for(let i=2;i<pts.length;i+=2)p.lineTo(mx(pts[i]),my(pts[i+1]));
    p.closePath();
    return p;
  }
  const plate=(x0,y0,x1,y1)=>quad(x0,y0,x1,y0,x1,y1,x0,y1);
  /* Three separate strokes rather than one welded plate, each set at its own
     depth. A single extrusion read as a flat cutout: turning it showed one
     silhouette and nothing else. Staggered, the bar sits proudly of the legs
     and the mark has an interior to look into as it rotates. */
  const PI_DEPTH=.30;
  const STROKES=[
    {shape:plate(44,8,126,19),z:.11},                   // bar, proud of the legs
    {shape:quad(58,19,74,19,64,64,48,64),z:-.05},       // left leg, tapered
    {shape:plate(96,19,112,64),z:.03},                  // right leg
  ];
  /* A thin-film coat over machined steel. The hue shifts through the accent
     pair with the viewing angle rather than on a colour cycle, so what
     animates the mark is the fact that it is turning. Flat grey steel was the
     honest choice and it was also inert. */
  const piMat=new THREE.MeshPhysicalMaterial({
    /* Light steel and only lightly metallic. Darkening the base and pushing
       metalness up is what sent the plate back to a silhouette at the opening,
       where the key is deliberately the dimmest on the page: metalness scales
       the diffuse term away, and diffuse is all the mark has to read by there. */
    color:0x8296bc,metalness:.44,roughness:.3,
    envMap,envMapIntensity:1.15,
    clearcoat:.85,clearcoatRoughness:.18,
    // Tempered. At full strength the film went flat mint across whole faces
    // and started competing with the accent word in the headline beside it.
    iridescence:.55,iridescenceIOR:1.4,iridescenceThicknessRange:[180,620],
    emissive:new THREE.Color(0x5ff0d4),emissiveIntensity:0,
  });

  const piStrokes=new THREE.Group();
  for(const s of STROKES){
    const g=new THREE.ExtrudeGeometry(s.shape,{
      depth:PI_DEPTH,bevelEnabled:true,bevelThickness:.04,bevelSize:.035,
      bevelSegments:2,curveSegments:4,
    });
    // Only the extrusion axis needs centring. The plates are already
    // symmetric about the origin in x and y by construction.
    g.translate(0,0,-PI_DEPTH/2);
    const m=new THREE.Mesh(g,piMat);
    m.position.z=s.z;
    piStrokes.add(m);
  }

  /* The dot is a light rather than a bead of paint. Its emissive runs past the
     bloom threshold so it actually throws a glow, and it breathes. */
  const dotMat=new THREE.MeshStandardMaterial({
    color:0x0b2a2a,metalness:.4,roughness:.2,envMap,envMapIntensity:1.2,
    emissive:new THREE.Color(0x7dfbe4),emissiveIntensity:2,
  });
  const DOT_R=13*S;
  const dotMesh=new THREE.Mesh(new THREE.SphereGeometry(DOT_R,32,24),dotMat);
  dotMesh.position.set(mx(18),my(51),0);

  /* The dot stays parked beside the pi. An earlier pass had it orbiting the
     mark once per page, which was a nice piece of motion and destroyed the
     thing it was decorating: for most of the page there was no lockup, just a
     pi with a light wandering around it. It is a wordmark first.

     What it does instead is throw light. A small accent lamp sits inside it,
     so the dot lights the near edge of the pi and the mark is lit by its own
     namesake rather than only by the room. */
  // Intensity is in candela and falls off with the square of the distance, so
  // the useful numbers here are an order of magnitude above the directional
  // lights above. A value in single digits does nothing at all.
  const dotLamp=new THREE.PointLight(0x5ff0d4,0,5.5,2);
  dotLamp.position.copy(dotMesh.position);

  const lockup=new THREE.Group();
  const lockInner=new THREE.Group();
  lockInner.add(piStrokes,dotMesh,dotLamp);
  // The dot sits well to the left of the pi, so the pair is not centred on the
  // pi. Shifting the inner group puts the whole lockup on the ring's axis.
  lockInner.position.x=-(mx(18)-DOT_R+mx(126))/2;
  lockup.add(lockInner);
  /* Sized to the same footprint the bare pi had. Adding the dot made the
     lockup a third wider, and at the near-edge-on beats it pushed out across
     the right-hand column and sat under the readouts. */
  lockup.scale.setScalar(.86);
  ringGroup.add(lockup);
  /* The gate: where a fee meets the loop. A small index mark so the arrival
     point is a place rather than an arbitrary spot on a circle. */
  const gateMark=new THREE.Mesh(
    new THREE.TorusGeometry(.62,.008,6,64),
    new THREE.MeshBasicMaterial({color:0xffb45c,transparent:true,opacity:.5})
  );
  gateMark.position.set(RING,0,0);
  ringGroup.add(gateMark);

  /* ------------------------------------------------------------- the stream
     Every unit is a fee. Position, colour and fade are all computed in the
     vertex shader from one seed, so two thousand of them cost one draw call
     and the CPU never touches a particle.

     Every pow() guards its base with max(0., ...): a negative base yields NaN,
     and one NaN fragment spreads through the bloom blur as a black band across
     the whole frame. */
  const streamCount=small()?1100:2400;
  const streamGeo=new THREE.BufferGeometry();
  {
    const seeds=new Float32Array(streamCount);
    for(let i=0;i<streamCount;i++)seeds[i]=Math.random();
    streamGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(streamCount*3),3));
    streamGeo.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
    streamGeo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),60);
  }
  const streamUniforms={
    uTime:{value:0},uKept:{value:0},uArrive:{value:.6},uOwned:{value:0},
    uSize:{value:1},uRing:{value:RING},uQuiet:{value:0},uPixel:{value:pixelRatio()},
  };
  const stream=new THREE.Points(streamGeo,new THREE.ShaderMaterial({
    uniforms:streamUniforms,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uKept,uArrive,uOwned,uSize,uRing,uQuiet,uPixel;
      attribute float aSeed;
      varying vec3 vTint; varying float vFade;
      const float TAU=6.28318530718;
      void main(){
        float speed=.13+.07*fract(aSeed*7.71);
        float t=fract(uTime*speed+aSeed);
        vec3 gate=vec3(uRing,0.,0.);
        float j1=fract(aSeed*131.71)-.5;
        float j2=fract(aSeed*57.33)-.5;
        float j3=fract(aSeed*23.19)-.5;
        // Whether this unit turns back into the ring. Stable per seed, so a
        // given unit always makes the same choice and the split reads as a
        // proportion of the stream rather than as flicker.
        float pick=fract(aSeed*313.77);
        float kept=step(pick,uKept);
        // A quiet market thins the flow rather than stopping it dead.
        float alive=step(fract(aSeed*811.3),1.-uQuiet*.82);

        vec3 pos; vec3 tint; float fade;
        if(t<.5){
          // Approach: a wide scatter far out, converging to a point at the gate.
          float k=t/.5;
          float ease=k*k*(3.-2.*k);
          vec3 start=gate+vec3(.74,.48,.54)*23.+vec3(j1,j2,j3)*10.;
          // Converge on a small disc at the gate rather than on a single
          // point: a couple of thousand additive sprites landing on the exact
          // same pixel is a flare, not an arrival.
          pos=mix(start,gate+vec3(j2,j1,j3)*.42,ease);
          pos+=vec3(j2,j3,j1)*(1.-ease)*1.6;
          tint=vec3(1.,.66,.30);
          fade=smoothstep(0.,.10,k);
        }else{
          float k=(t-.5)/.5;
          float own=max(uOwned,1e-4);
          // Kept: turn onto the ring and run the owned arc, cooling to the
          // accent as it goes, because it has bought something.
          float ang=k*own*TAU;
          float rr=uRing+j1*.11;
          vec3 onRing=vec3(cos(ang)*rr,j2*.13,-sin(ang)*rr);
          // Paid out: carry straight on, and fade to no colour at all.
          vec3 away=gate+normalize(vec3(.34,-.22,-.91))*(k*27.)+vec3(j1,j2,j3)*k*3.6;
          pos=mix(away,onRing,kept);
          vec3 warm=vec3(1.,.66,.30);
          vec3 held=mix(warm,vec3(.37,.94,.83),smoothstep(0.,.34,k));
          vec3 gone=vec3(.26,.30,.38);
          tint=mix(gone,held,kept);
          float fadeHeld=1.-smoothstep(.84,1.,k);
          float fadeGone=1.-smoothstep(.04,.70,k);
          fade=mix(fadeGone,fadeHeld,kept);
        }
        vTint=tint;
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*mv;
        float dist=max(.5,-mv.z);
        // A unit that drifts close to the lens is a blown-out disc over the
        // copy, not a fee. Fade the near field out and cap the sprite, or the
        // inverse-distance size term flares the whole frame the moment the
        // orbit brings the stream between the camera and the ring.
        vFade=fade*uArrive*alive*smoothstep(2.5,7.5,dist);
        gl_PointSize=min(uSize*uPixel*(150./dist)*(.7+.6*fract(aSeed*17.3)),20.*uPixel);
      }`,
    fragmentShader:`
      varying vec3 vTint; varying float vFade;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r2=dot(d,d);
        if(r2>.25)discard;
        float core=exp(-r2*13.5);
        gl_FragColor=vec4(vTint*(.26+core*1.25),core*vFade);
      }`,
  }));
  stream.frustumCulled=false;
  scene.add(stream);

  /* -------------------------------------------------------------- the return
     Leg two: what the owned position earned, crossing back through the middle
     of the ring to the gate to buy more position. This is the step that closes
     the loop, and it is the only violet thing in the scene. */
  const returnCount=small()?420:900;
  const returnGeo=new THREE.BufferGeometry();
  {
    const seeds=new Float32Array(returnCount);
    for(let i=0;i<returnCount;i++)seeds[i]=Math.random();
    returnGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(returnCount*3),3));
    returnGeo.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
    returnGeo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),40);
  }
  const returnUniforms={
    uTime:{value:0},uOwned:{value:0},uOn:{value:0},uRing:{value:RING},
    uSize:{value:1},uPixel:{value:pixelRatio()},
  };
  const back=new THREE.Points(returnGeo,new THREE.ShaderMaterial({
    uniforms:returnUniforms,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uOwned,uOn,uRing,uSize,uPixel;
      attribute float aSeed;
      varying vec3 vTint; varying float vFade;
      const float TAU=6.28318530718;
      void main(){
        float t=fract(uTime*(.19+.06*fract(aSeed*3.31))+aSeed);
        float own=max(uOwned,1e-4);
        // Leaves the owned arc somewhere along its length and returns to the
        // gate through the inside of the ring, lifted so the chord reads as a
        // path over the middle rather than a line across it.
        float a0=fract(aSeed*97.13)*own*TAU;
        float rr=uRing+(fract(aSeed*41.7)-.5)*.2;
        vec3 from=vec3(cos(a0)*rr,0.,-sin(a0)*rr);
        vec3 to=vec3(uRing,0.,0.);
        float ease=t*t*(3.-2.*t);
        vec3 pos=mix(from,to,ease);
        // Pulled toward the axis and lifted, so the return arcs through the
        // middle of the loop instead of skimming its rim.
        float bow=sin(t*3.14159265);
        pos.xz*=1.-bow*.34;
        pos.y+=bow*(1.5+fract(aSeed*7.7)*1.1);
        vTint=vec3(.58,.50,1.);
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*mv;
        float dist=max(.5,-mv.z);
        vFade=uOn*sin(t*3.14159265)*.9*smoothstep(2.5,7.5,dist);
        gl_PointSize=min(uSize*uPixel*(120./dist)*(.6+.5*fract(aSeed*29.7)),16.*uPixel);
      }`,
    fragmentShader:`
      varying vec3 vTint; varying float vFade;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r2=dot(d,d);
        if(r2>.25)discard;
        float core=exp(-r2*12.);
        gl_FragColor=vec4(vTint*(.3+core*1.7),core*vFade);
      }`,
  }));
  back.frustumCulled=false;
  scene.add(back);

  /* --------------------------------------------------------------- the field
     Ambient, spatial rather than wallpaper: a slow bioluminescent drift that
     gives the void a scale. Twinkles, so it never reads as dead pixels. */
  const moteCount=small()?700:1700;
  const moteGeo=new THREE.BufferGeometry();
  {
    const pos=new Float32Array(moteCount*3);
    const seeds=new Float32Array(moteCount);
    for(let i=0;i<moteCount;i++){
      // A shell rather than a box, so density does not pile up in the corners.
      const r=9+Math.pow(Math.random(),.6)*46;
      const th=Math.random()*TAU;
      const ph=Math.acos(2*Math.random()-1);
      pos[i*3]=r*Math.sin(ph)*Math.cos(th);
      pos[i*3+1]=r*Math.cos(ph)*.52;
      pos[i*3+2]=r*Math.sin(ph)*Math.sin(th);
      seeds[i]=Math.random();
    }
    moteGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    moteGeo.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
  }
  const moteUniforms={uTime:{value:0},uPixel:{value:pixelRatio()},uOn:{value:1}};
  const motes=new THREE.Points(moteGeo,new THREE.ShaderMaterial({
    uniforms:moteUniforms,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uPixel,uOn;
      attribute float aSeed;
      varying float vFade;
      void main(){
        vec3 p=position;
        float s=aSeed*6.283;
        p.y+=sin(uTime*.22+s)*.9;
        p.x+=cos(uTime*.16+s*1.7)*.7;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        // Twinkle, and fade the near ones out so nothing large drifts through
        // the copy.
        float tw=.35+.65*pow(max(0.,sin(uTime*.9+s*3.1)*.5+.5),2.2);
        vFade=tw*uOn*smoothstep(6.,16.,-mv.z)*.5;
        gl_PointSize=uPixel*(70./max(.5,-mv.z))*(.5+fract(aSeed*13.7));
      }`,
    fragmentShader:`
      varying float vFade;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r2=dot(d,d);
        if(r2>.25)discard;
        float core=exp(-r2*11.);
        gl_FragColor=vec4(vec3(.62,.82,.95)*core*1.5,core*vFade);
      }`,
  }));
  motes.frustumCulled=false;
  scene.add(motes);

  /* ---------------------------------------------------------------- the trail
     activetheory.net trails light off the cursor. This is the single-user
     version: a short ring buffer of recent pointer positions, unprojected onto
     a plane in front of the camera and shed as cooling motes. On a touch
     device there is no cursor, so it is simply never populated. */
  const TRAIL=52;
  const trailGeo=new THREE.BufferGeometry();
  const trailPos=new Float32Array(TRAIL*3);
  const trailAge=new Float32Array(TRAIL).fill(1);
  trailGeo.setAttribute('position',new THREE.BufferAttribute(trailPos,3));
  trailGeo.setAttribute('aAge',new THREE.BufferAttribute(trailAge,1));
  trailGeo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),200);
  const trailUniforms={uPixel:{value:pixelRatio()}};
  const trail=new THREE.Points(trailGeo,new THREE.ShaderMaterial({
    uniforms:trailUniforms,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uPixel;
      attribute float aAge;
      varying float vFade;
      void main(){
        vFade=1.-clamp(aAge,0.,1.);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=uPixel*(46./max(.5,-mv.z))*(.35+vFade*1.5);
      }`,
    fragmentShader:`
      varying float vFade;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r2=dot(d,d);
        if(r2>.25)discard;
        float core=exp(-r2*10.);
        // Cools from the accent toward violet as it ages, which is the same
        // pair the mark and the film pass use.
        vec3 c=mix(vec3(.55,.48,1.),vec3(.37,.94,.83),vFade);
        gl_FragColor=vec4(c*core*1.6,core*vFade*.5);
      }`,
  }));
  trail.frustumCulled=false;
  scene.add(trail);

  let trailAt=0;
  const trailPoint=new THREE.Vector3();
  function pushTrail(){
    if(!state.pointerLive)return;
    trailPoint.set(state.pointer.x,state.pointer.y,.5).unproject(camera);
    trailPos[trailAt*3]=trailPoint.x;
    trailPos[trailAt*3+1]=trailPoint.y;
    trailPos[trailAt*3+2]=trailPoint.z;
    trailAge[trailAt]=0;
    trailAt=(trailAt+1)%TRAIL;
  }

  /* ------------------------------------------------------------------ the post
     Render, sanitise, bloom, tone map, and then a film layer on top.

     A render that is uniformly sharp and evenly lit to the corners reads as a
     viewport. A photograph has a lens that separates colour toward the edges,
     grain that lives in the shadows, and light that falls away at the frame
     edge. The film pass supplies all three, and because it only touches the
     canvas the copy above it stays crisp. */
  const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,samples:small()?0:4,
  }));
  composer.addPass(new RenderPass(scene,camera));

  // One NaN fragment spreads through the bloom blur as a black band across the
  // frame. NaN fails every comparison, so a value that is neither >= 0 nor
  // <= 0 is not finite and is forced to black before anything blurs it.
  composer.addPass(new ShaderPass({
    uniforms:{tDiffuse:{value:null}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c=texture2D(tDiffuse,vUv);
        if(!(c.r>=0.)&&!(c.r<=0.))c.r=0.;
        if(!(c.g>=0.)&&!(c.g<=0.))c.g=0.;
        if(!(c.b>=0.)&&!(c.b<=0.))c.b=0.;
        if(!(c.a>=0.)&&!(c.a<=0.))c.a=1.;
        gl_FragColor=clamp(c,0.,64.);
      }`,
  }));

  // A high threshold on purpose: bloom is for the lit arc and the stream, not
  // for the mid-tones of the machined metal. Lower it and the whole frame
  // hazes over, which is what buries the copy.
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.32,.58,.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const filmUniforms={
    tDiffuse:{value:null},
    uTime:{value:0},
    uAspect:{value:innerWidth/innerHeight},
    uGrain:{value:.055},
    uAberration:{value:1},
  };
  const film=new ShaderPass({
    uniforms:filmUniforms,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform float uTime,uAspect,uGrain,uAberration;
      varying vec2 vUv;
      void main(){
        vec2 c=vUv-.5;
        float r=length(vec2(c.x*uAspect,c.y));
        // Radial chromatic aberration: the lens separates colour toward the
        // edges and not at all in the middle.
        vec2 dir=c*(r*r)*.0075*uAberration;
        vec3 col=vec3(
          texture2D(tDiffuse,vUv-dir).r,
          texture2D(tDiffuse,vUv).g,
          texture2D(tDiffuse,vUv+dir).b
        );
        // An indigo lift in the shadows and an ice roll in the highlights, so
        // the neutrals are never actually neutral.
        float lum=dot(col,vec3(.2126,.7152,.0722));
        col+=vec3(.012,.014,.030)*(1.-smoothstep(0.,.42,lum));
        col+=vec3(.010,.014,.018)*smoothstep(.62,1.,lum);
        // A gentle S-curve. pow() guards its base: a negative base is NaN.
        col=mix(col,col*col*(3.-2.*col),.16);
        // Natural corner falloff.
        col*=1.-smoothstep(.44,1.32,r)*.62;
        // Luminance-weighted grain: it lives in the shadows, the way film does,
        // and it freezes when motion is off rather than crawling under a
        // stationary frame.
        float n=fract(sin(dot(vUv*vec2(1024.,1024.)+uTime,vec2(12.9898,78.233)))*43758.5453);
        col+=(n-.5)*uGrain*(1.-smoothstep(0.,.75,lum));
        gl_FragColor=vec4(max(vec3(0.),col),1.);
      }`,
  });
  composer.addPass(film);

  /* ------------------------------------------------------------------- resize
     setViewOffset shifts the projection so the ring sits in the right of the
     frame with the copy in the left five columns, without moving the camera or
     changing what it is looking at. On a narrow screen the copy stacks over
     the render, so the offset goes back to zero and the subject re-centres. */
  /* A perspective camera fixes its VERTICAL field, so a portrait phone ends up
     with a horizontal field of about eighteen degrees. The ring is ten units
     across and simply fell outside that: the phone was showing a sliver of one
     edge and nothing else, which is most of why the mobile frame looked empty.
     Below square, the vertical field opens up to hold the horizontal one
     roughly constant, so the subject is framed the same way it is on a desktop
     and the lens gets wider rather than the ring getting smaller. */
  const BASE_FOV=38;
  const fitFov=aspect=>{
    if(aspect>=1)return BASE_FOV;
    const half=Math.tan(BASE_FOV/2*Math.PI/180);
    return 2*Math.atan(half/Math.max(.44,aspect))*180/Math.PI;
  };

  function layout(){
    const w=innerWidth,h=innerHeight;
    compact=small();
    camera.aspect=w/h;
    camera.fov=fitFov(camera.aspect);
    if(w>=1080){
      // Negative x renders a window left of centre, which pushes the subject
      // right. A quarter column of shift is enough to clear the copy.
      camera.setViewOffset(w,h,-w*.17,0,w,h);
    }else if(compact){
      /* Stacked, the copy owns the middle of the screen and there is no room
         beside it. Positive y renders a window below centre, which lifts the
         subject into the upper part of the frame — the band that was empty
         while the ring sat behind the paragraph text. The copy is pushed down
         to meet it in the stylesheet. */
      camera.setViewOffset(w,h,0,h*.21,w,h);
    }else{
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w,h,false);
    composer.setSize(w,h);
    bloom.setSize(w,h);
    filmUniforms.uAspect.value=w/h;
    const px=pixelRatio();
    streamUniforms.uPixel.value=px;
    returnUniforms.uPixel.value=px;
    moteUniforms.uPixel.value=px;
    trailUniforms.uPixel.value=px;
  }
  layout();
  addEventListener('resize',layout);

  /* -------------------------------------------------------------------- frame */
  const keyColour=new THREE.Color(),rimColour=new THREE.Color();
  const skyTop=new THREE.Color(),skyGlow=new THREE.Color(),fogColour=new THREE.Color();
  const look=new THREE.Vector3();
  let clock=0,last=performance.now(),ownedShown=0;

  function frame(now){
    const dt=Math.min(.05,(now-last)/1000||.016);
    last=now;
    if(document.hidden)return;

    const beat=state.beat??0;
    const turn=state.turn??0;
    const intro=state.intro??0;
    const moving=!state.paused;
    if(moving)clock+=dt;

    /* The camera makes exactly one revolution over the document and returns to
       its opening pose, so the footer sits in the same frame the hero did.
       Radius and height are cosines of the same turn, which is what guarantees
       the return is exact rather than approximately right. */
    const ring=.5+.5*Math.cos(turn*TAU);
    const bearing=turn*TAU-Math.PI*.30;
    /* The two table beats need the frame to themselves. Raising the look
       target pushes the subject down out of the grid and pulling the camera
       back shrinks it, so the ring sinks to the foot of the frame while the
       comparison and the ledger are being read, then rises again for the
       closing shot. */
    const sink=smoothstep(4.4,5.4,beat)*(1-smoothstep(.93,.99,turn));
    // The widened portrait lens does the framing; a little extra distance
    // keeps the near edge of the ring from bowing across the whole screen.
    const near=compact?1.12:1;
    const radius=(12.2+3.7*ring+intro*.5+sink*7.0)*near;
    const height=(1.35+4.25*ring+intro*.35)*near;
    // A little parallax off the pointer, kept small enough that it never reads
    // as the camera being dragged.
    const px=state.pointerLive?state.pointer.x:0;
    const py=state.pointerLive?state.pointer.y:0;
    camera.position.x+=(Math.sin(bearing)*radius+px*.5-camera.position.x)*(1-Math.exp(-4.5*dt));
    camera.position.z+=(Math.cos(bearing)*radius-camera.position.z)*(1-Math.exp(-4.5*dt));
    camera.position.y+=(height+py*.35-camera.position.y)*(1-Math.exp(-4.5*dt));
    look.set(0,lerp(.2,-.35,ring)+sink*5.6,0);
    camera.lookAt(look);

    // Rides with the camera, lifted and pushed a little to one side so the
    // plate gets a raking key rather than a flat frontal one. A directional
    // light aims at the origin by default, which is where the lockup is.
    markKey.position.copy(camera.position).multiplyScalar(.82);
    markKey.position.y+=5.5;

    // The sky rides with the camera, and its field of light sits behind
    // whatever the camera is aimed at.
    sky.position.copy(camera.position);
    sky.material.uniforms.uDir.value.copy(look).sub(camera.position).normalize();

    /* Light, air and exposure all travel with the beat. */
    colourAt(beat,'key',keyColour);
    colourAt(beat,'rim',rimColour);
    colourAt(beat,'sky',skyTop);
    colourAt(beat,'glow',skyGlow);
    /* The opening frame borrows the renting key, which is deliberately the
       dimmest one on the page, and the first thing a reader saw was therefore
       the least lit thing on it. While the hero is up the key and rim are
       lifted so the steel is properly modelled. Brightness only: no accent is
       added, because nothing is owned yet. */
    key.color.copy(keyColour);
    key.intensity=keyAt(beat,'keyI')*lerp(1,1.6,intro);
    rim.color.copy(rimColour);
    rim.intensity=keyAt(beat,'rimI')*lerp(1,2.4,intro);
    sky.material.uniforms.uBottom.value.copy(skyTop);
    sky.material.uniforms.uGlow.value.copy(skyGlow);
    fogColour.copy(skyTop).multiplyScalar(.5);
    scene.fog.color.copy(fogColour);
    // A phone is looked at in daylight, on a smaller and usually dimmer panel.
    // It gets more exposure, thinner air and a little more bloom, so the ring
    // is actually present rather than technically on screen.
    scene.fog.density=keyAt(beat,'fog')*(compact?.55:1);
    renderer.toneMappingExposure=keyAt(beat,'exp')*(compact?1.22:1);
    bloom.strength=keyAt(beat,'bloom')*(compact?1.3:1);

    /* How much of the loop is owned. The buying beat ramps it in, and it holds
       at an illustrative width from there. A slider used to set that width;
       with the slider gone the arc keeps the one property that carried meaning,
       which is that it never closes the ring, because the protocol does not own
       all of it. */
    const gate=smoothstep(1.35,2.6,beat);
    const ownedTarget=gate*.58;
    ownedShown+=(ownedTarget-ownedShown)*(1-Math.exp(-5*dt));
    const iris=keyAt(beat,'iris');
    const trading=1;

    arcUniforms.uOwned.value=ownedShown;
    arcUniforms.uTime.value=clock;
    arcUniforms.uGlow.value=gate*lerp(.55,1,keyAt(beat,'bloom'));
    arcUniforms.uIris.value=iris;
    arcUniforms.uTrade.value+=(trading-arcUniforms.uTrade.value)*(1-Math.exp(-4*dt));
    edgeUniforms.uOn.value=(compact?.95:.52)*lerp(.8,1.3,intro);
    guide.material.opacity=lerp(.11,.05,gate)*(compact?2.1:1);
    gateMark.material.opacity=(.22+.36*smoothstep(.4,1.6,beat))*(compact?1.5:1);

    streamUniforms.uTime.value=clock;
    streamUniforms.uOwned.value=Math.max(ownedShown,.02);
    streamUniforms.uKept.value=gate*.58;
    streamUniforms.uArrive.value=keyAt(beat,'arrive');
    streamUniforms.uQuiet.value=0;
    streamUniforms.uSize.value=1;

    // The pi turns to face wherever the orbit has reached, with a slow drift on
    // top of that, and lights up by however much of the loop is owned.
    /* The lockup is front-on at the opening and front-on again at the footer,
       and turns away and back in between, so it visibly rotates as the page is
       scrolled and still comes home where the loop closes. It never travels
       much past sixty degrees, which keeps the mark readable the whole way
       round instead of presenting its own mirrored back. */
    lockup.rotation.y=bearing+Math.sin(turn*Math.PI)*Math.PI*.34+Math.sin(clock*.18)*.06;
    lockup.rotation.x=Math.sin(clock*.14)*.05;
    // Low enough to read as metal taking the accent rather than as a lamp.
    piMat.emissiveIntensity=gate*.20;

    /* The dot breathes, and its lamp breathes with it, so the light it throws
       onto the pi rises and falls rather than sitting at one level. */
    const breath=.5+.5*Math.sin(clock*1.7);
    dotMat.emissiveIntensity=1.5+breath*.7+gate*.5;
    dotMesh.scale.setScalar(1+breath*.055);
    dotLamp.intensity=(22+breath*13)*lerp(.5,1,intro);
    /* On a phone the lockup has a band of its own at the top of the opening
       frame and nowhere to go after that, because the copy blocks on the beats
       start high. Past the hero it stops reflecting and drops back to a
       silhouette, which is invisible against the shade behind the text rather
       than a grey shape sitting under the headline. */
    const markLift=compact?lerp(.22,1,intro):1;
    piMat.envMapIntensity=markLift;
    dotMat.envMapIntensity=markLift*1.2;

    returnUniforms.uTime.value=clock;
    returnUniforms.uOwned.value=Math.max(ownedShown,.02);
    returnUniforms.uOn.value=iris*trading*.9;

    moteUniforms.uTime.value=clock;
    moteUniforms.uOn.value=lerp(1,.45,smoothstep(4.4,6,beat));

    // The trail ages off whether or not the pointer is moving, so it always
    // decays to nothing rather than hanging in the frame.
    if(moving){
      pushTrail();
      for(let i=0;i<TRAIL;i++)trailAge[i]=Math.min(1,trailAge[i]+dt*1.7);
      trailGeo.attributes.position.needsUpdate=true;
      trailGeo.attributes.aAge.needsUpdate=true;
    }

    filmUniforms.uTime.value=moving?clock:0;
    filmUniforms.uGrain.value=lerp(.05,.075,1-keyAt(beat,'exp'));

    composer.render();
  }

  /* Compile every program up front so no first-use material stalls a frame the
     first time the reader reaches the beat that needs it. */
  state.boot?.(.82);
  renderer.compile(scene,camera);
  composer.render();
  state.boot?.(.96);
  renderer.setAnimationLoop(frame);
  state.markReady?.();
}
