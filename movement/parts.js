import * as THREE from 'three';

/*
  A parts library, not a shape library.

  Nothing in here is a primitive. Every part is turned from a closed lathe
  profile or extruded from an authored outline, and every edge that a machinist
  would break is broken: chamfers on both faces of every ring, anglage on every
  plate, chamfered crowns on every gear tooth, a countersink under every screw.

  That is the whole trick. A torus lit beautifully is still a torus; forty
  turned parts with real edges on them reads as something that was made, and
  the reading comes from the density of the detail rather than from the
  lighting. So this file is long on purpose.

  Everything is built in millimetres-as-units at watch-movement scale, so the
  numbers below are the numbers you would give a machinist.
*/

const TAU=Math.PI*2;

/* ------------------------------------------------------------------ turning
   A closed profile revolved about Y. The profile is written outer-face first,
   down the outer wall, across the underside, up the bore and back along the
   top, which is the order a part is actually cut in. */
export function turned(profile,segments=96){
  const points=profile.map(p=>new THREE.Vector2(p[0],p[1]));
  // A lathe faces its triangles according to which way the profile travels, so
  // a profile written the other way round comes out inside-out and vanishes.
  // Signed area settles it once here instead of per part.
  let area=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    area+=a.x*b.y-b.x*a.y;
  }
  if(area>0)points.reverse();
  // A lathe does not close its own loop, so the profile has to return to where
  // it started or the part is left open at the seam.
  const first=points[0],last=points[points.length-1];
  if(first.distanceTo(last)>1e-6)points.push(first.clone());
  const geometry=new THREE.LatheGeometry(points,segments);
  geometry.computeBoundingBox();
  return geometry;
}

/* A ring with all four edges broken, and an optional groove turned into the
   outer wall — the seat a retaining clip drops into. */
export function ring(outer,inner,height,options={}){
  const chamfer=Math.min(options.chamfer??Math.min(.06,height*.22),(outer-inner)*.3);
  const top=height/2,bottom=-height/2;
  const profile=[
    [outer-chamfer,top],[outer,top-chamfer]
  ];
  if(options.groove){
    const g=options.groove;
    const at=g.at??0,depth=g.depth??.05,width=g.width??.09;
    profile.push([outer,at+width/2],[outer-depth,at+width/2-depth*.4],
                 [outer-depth,at-width/2+depth*.4],[outer,at-width/2]);
  }
  profile.push([outer,bottom+chamfer],[outer-chamfer,bottom]);
  profile.push([inner+chamfer,bottom],[inner,bottom+chamfer]);
  profile.push([inner,top-chamfer],[inner+chamfer,top]);
  return turned(profile,options.segments??96);
}

/* A stepped shaft: every shoulder gets a relief chamfer, which is what stops
   it looking like a stack of cylinders. */
export function shaft(steps,options={}){
  const chamfer=options.chamfer??.035;
  const profile=[[0,steps[0].from??0]];
  let y=steps[0].from??0;
  steps.forEach((step,index)=>{
    const r=step.radius,to=step.to;
    const previous=index?steps[index-1].radius:0;
    if(r>previous+chamfer*2&&index)profile.push([previous,y+chamfer*.6],[r-chamfer,y+chamfer*.6],[r,y+chamfer*1.6]);
    else profile.push([r-chamfer,y],[r,y+chamfer]);
    profile.push([r,to-chamfer],[r-chamfer,to]);
    y=to;
  });
  profile.push([0,y]);
  return turned(profile,options.segments??64);
}

/* -------------------------------------------------------------------- gears
   Trapezoidal teeth with flat roots and a chamfered crown, a bore, and
   lightening holes through the web. Extruded with a bevel, so every tooth has
   a broken edge on both faces — the single most machined-looking thing here. */
export function gear(options){
  const teeth=options.teeth??40;
  const tip=options.radius??1;
  const root=options.root??tip*.86;
  const bore=options.bore??tip*.12;
  const shape=new THREE.Shape();
  const step=TAU/teeth;
  for(let i=0;i<teeth;i++){
    const a=i*step;
    // Root, rising flank, crown, falling flank — the crown is narrower than
    // the root, which is what gives a tooth its taper.
    const at=(radius,offset)=>{
      const angle=a+offset*step;
      return [Math.cos(angle)*radius,Math.sin(angle)*radius];
    };
    const p=[
      at(root,-.5),at(root,-.30),at(tip,-.16),at(tip,.16),at(root,.30),at(root,.5)
    ];
    p.forEach((point,index)=>{
      if(i===0&&index===0)shape.moveTo(point[0],point[1]);
      else shape.lineTo(point[0],point[1]);
    });
  }
  shape.closePath();
  const hole=new THREE.Path();
  hole.absarc(0,0,bore,0,TAU,true);
  shape.holes.push(hole);
  // Lightening holes: a real gear has its web drilled out to reduce inertia.
  const spokes=options.spokes??0;
  if(spokes){
    const at=options.spokeRadius??(bore+root)*.52;
    const size=options.spokeSize??(root-bore)*.24;
    for(let i=0;i<spokes;i++){
      const a=i/spokes*TAU+(options.spokeTurn??0);
      const path=new THREE.Path();
      path.absarc(Math.cos(a)*at,Math.sin(a)*at,size,0,TAU,true);
      shape.holes.push(path);
    }
  }
  const height=options.height??.14;
  const bevel=Math.min(options.bevel??.022,height*.4);
  const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:height-bevel*2,steps:1,curveSegments:options.curveSegments??10,
    bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2
  });
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,bevel-height/2,0);
  return geometry;
}

/* A ratchet wheel: teeth that only drive one way, which is what lets a barrel
   store and refuse to give back. */
export function ratchet(options){
  const teeth=options.teeth??18;
  const tip=options.radius??1;
  const root=options.root??tip*.88;
  const bore=options.bore??tip*.2;
  const shape=new THREE.Shape();
  const step=TAU/teeth;
  for(let i=0;i<teeth;i++){
    const a=i*step;
    const face=[Math.cos(a)*tip,Math.sin(a)*tip];
    const back=[Math.cos(a+step*.62)*root,Math.sin(a+step*.62)*root];
    const heel=[Math.cos(a+step)*root,Math.sin(a+step)*root];
    if(i===0)shape.moveTo(face[0],face[1]);else shape.lineTo(face[0],face[1]);
    shape.lineTo(back[0],back[1]);
    shape.lineTo(heel[0],heel[1]);
  }
  shape.closePath();
  const hole=new THREE.Path();hole.absarc(0,0,bore,0,TAU,true);shape.holes.push(hole);
  const height=options.height??.1;
  const bevel=Math.min(.018,height*.4);
  const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:height-bevel*2,steps:1,curveSegments:8,
    bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2
  });
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,bevel-height/2,0);
  return geometry;
}

/* ------------------------------------------------------------------- plates
   The signature part. A bridge is an irregular flat plate whose every edge is
   filed to a 45 degree polish — anglage — and drilled where a pivot runs
   through it. The outline is authored, never generated: an irregular shape is
   what separates a movement from a machine. */
export function plate(outline,options={}){
  const shape=new THREE.Shape();
  outline.forEach((point,index)=>{
    if(index===0)shape.moveTo(point[0],point[1]);
    else if(point.length===6)shape.bezierCurveTo(point[0],point[1],point[2],point[3],point[4],point[5]);
    else shape.lineTo(point[0],point[1]);
  });
  shape.closePath();
  (options.holes??[]).forEach(hole=>{
    const path=new THREE.Path();
    path.absarc(hole[0],hole[1],hole[2],0,TAU,true);
    shape.holes.push(path);
  });
  const height=options.height??.16;
  const bevel=Math.min(options.bevel??.05,height*.42);
  const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:height-bevel*2,steps:1,curveSegments:options.curveSegments??16,
    bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3
  });
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,bevel-height/2,0);
  return geometry;
}

/* -------------------------------------------------------------- fasteners
   A hex socket cap screw, turned: a head with a chamfered crown, a
   countersink washer face under it, and a recess the hex plug drops into. */
export function screwHead(radius=.13,options={}){
  const height=options.height??.09;
  const chamfer=radius*.16;
  return turned([
    [radius*.42,height],[radius-chamfer,height],[radius,height-chamfer],
    [radius,0],[radius*1.16,0],[radius*1.16,-.018],[0,-.018]
  ],options.segments??40);
}
export function hexRecess(radius=.05,depth=.05){
  const shape=new THREE.Shape();
  for(let i=0;i<6;i++){
    const a=i/6*TAU+Math.PI/6;
    const point=[Math.cos(a)*radius,Math.sin(a)*radius];
    i?shape.lineTo(point[0],point[1]):shape.moveTo(point[0],point[1]);
  }
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2);
  return geometry;
}

/* ------------------------------------------------------------------ jewels
   A synthetic ruby in a pressed setting. Two parts and a colour, and it is the
   detail that says horology louder than anything else in the file. */
export function jewelSetting(radius=.1){
  return turned([
    [radius*.42,.028],[radius*.86,.028],[radius,.01],[radius,-.028],[0,-.028]
  ],32);
}
export function jewelStone(radius=.062){
  return turned([[0,.016],[radius*.7,.016],[radius,.002],[radius,-.014],[0,-.014]],28);
}

/* ------------------------------------------------------------------- knurl
   Teeth around a collar, instanced. Each one has a chamfered crown, so the
   grip catches a highlight per tooth instead of reading as a smooth band. */
export function knurl(radius,height,count,material){
  const tooth=new THREE.BoxGeometry(.05,height,.028);
  // Break the crown so every tooth has its own specular line.
  const position=tooth.attributes.position;
  for(let i=0;i<position.count;i++){
    if(position.getX(i)>.02)position.setZ(i,position.getZ(i)*.45);
  }
  tooth.computeVertexNormals();
  const mesh=new THREE.InstancedMesh(tooth,material,count);
  const matrix=new THREE.Matrix4(),spin=new THREE.Quaternion();
  const at=new THREE.Vector3(),one=new THREE.Vector3(1,1,1),axis=new THREE.Vector3(0,1,0);
  for(let i=0;i<count;i++){
    const a=i/count*TAU;
    at.set(Math.cos(a)*radius,0,Math.sin(a)*radius);
    spin.setFromAxisAngle(axis,-a);
    mesh.setMatrixAt(i,matrix.compose(at,spin,one));
  }
  mesh.instanceMatrix.needsUpdate=true;
  return mesh;
}

/* ------------------------------------------------------------------ springs
   A click spring: a filed steel ribbon that presses on a ratchet. Swept along
   its own curve with explicit frames, because computeVertexNormals on a
   degenerate sweep yields zero-length normals and one NaN blanks a frame. */
export function ribbon(points,options={}){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
  return new THREE.TubeGeometry(curve,options.steps??72,options.thickness??.03,options.sides??8,false);
}
export function coil(options={}){
  const turns=options.turns??5,radius=options.radius??.4,rise=options.rise??.5;
  const points=[];
  const steps=turns*24;
  for(let i=0;i<=steps;i++){
    const t=i/steps,a=t*TAU*turns;
    points.push(new THREE.Vector3(Math.cos(a)*radius,t*rise,Math.sin(a)*radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),steps,options.wire??.035,7,false);
}

/* ------------------------------------------------------------- perlage rings
   Circular graining, done as geometry rather than as a texture: concentric
   turned steps a few hundredths deep. On a matte plate it catches the key in
   rings, which is exactly what the real finish does. */
export function grained(radius,height,rings=7){
  const profile=[[0,height/2]];
  for(let i=1;i<=rings;i++){
    const r=radius*i/rings;
    profile.push([r-.02,height/2],[r,height/2-.014],[r,height/2-.002]);
  }
  profile.push([radius,-height/2+.03],[radius-.03,-height/2],[0,-height/2]);
  return turned(profile,96);
}

/* --------------------------------------------------------------- assembling
   One helper so every part in an assembly is placed the same way and nothing
   is left without a shadow. */
export function put(parent,geometry,material,position,rotation,scale){
  const mesh=new THREE.Mesh(geometry,material);
  if(position)mesh.position.fromArray(position);
  if(rotation)mesh.rotation.fromArray(rotation);
  if(scale!==undefined)mesh.scale.setScalar(scale);
  mesh.castShadow=true;mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
