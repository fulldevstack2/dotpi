export const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
export function journeyAt(scroll,stops){
  if(stops.length<2)throw new Error('A journey needs at least two stops');
  for(let i=1;i<stops.length;i++)if(stops[i]<=stops[i-1])throw new Error('Stops must increase');
  if(scroll<=stops[0])return {index:0,local:0,phase:0};
  const last=stops.length-1;
  if(scroll>=stops[last])return {index:last-1,local:1,phase:last};
  const index=stops.findIndex((stop,i)=>i<last&&scroll>=stop&&scroll<stops[i+1]);
  const local=clamp((scroll-stops[index])/(stops[index+1]-stops[index]));
  return {index,local,phase:index+local};
}
export const blend=(a,b,t)=>a+(b-a)*t;
// Frame-rate independent exponential follow. The same lambda produces the same
// settling curve at 30, 60 or 144Hz, so smoothing never depends on frame timing.
export const damp=(current,target,lambda,dt)=>current+(target-current)*(1-Math.exp(-lambda*dt));
export const smoothstep=t=>{const x=clamp(t);return x*x*(3-2*x);};
export const easeOut=t=>1-Math.pow(1-clamp(t),3);
export function catmullScalar(a,b,c,d,t){
  const t2=t*t,t3=t2*t;
  return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
}
export function poseAt(poses,index,t){
  const a=poses[Math.max(0,index-1)],b=poses[index],c=poses[index+1],d=poses[Math.min(poses.length-1,index+2)];
  return b.map((_,axis)=>catmullScalar(a[axis],b[axis],c[axis],d[axis],t));
}
// Overscroll past the end fills a gate. Filling it wraps the journey to its
// origin, so the last chapter returns to the first instead of dead-ending.
export function loopGate(fill,push,capacity){
  if(capacity<=0)throw new Error('The loop gate needs a positive capacity');
  const next=clamp(fill+push/capacity);
  return {fill:next>=1?0:next,wrap:next>=1};
}
