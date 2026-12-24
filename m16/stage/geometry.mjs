import * as T from '../vendor/three.module.min.js';
export {T};
export const pi=Math.PI, V=(...a)=>new T.Vector3(...a);
export const shade=(c,k)=>'#'+new T.Color(c).multiplyScalar(k).getHexString();
export function group(parent,name,x=0,y=0,z=0){
  const g=new T.Group();
  g.name=name;g.position.set(x,y,z);
  parent?.add(g);
  return g;
}
export function mesh(parent,geo,color,x=0,y=0,z=0){
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.93,metalness:0,flatShading:true,side:T.DoubleSide}));
  m.position.set(x,y,z);
  m.castShadow=m.receiveShadow=true;
  parent.add(m);
  return m;
}
export function triangles(parent,color,points,faces){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(faces.flatMap(f=>f.flatMap(i=>points[i])),3));
  geo.computeVertexNormals();
  return mesh(parent,geo,color);
}
// Connected rings, ordered from sole to crown. An optional slope can vary the hem or hairline.
export function loft(p,c,rings,n=10,phase=0){
  const pts=[],faces=[];
  for (const [j,[y,w,d,x=0,z=0,dy]] of rings.entries()){
    for(let i=0;i<n;i++){
      const a=2*pi*i/n+phase;
      pts.push([x+w*Math.sin(a),y+(dy?dy(a):0),z+d*Math.cos(a)]);
      if(!j)continue;
      const l=(j-1)*n+i,r=(j-1)*n+(i+1)%n;
      if((j+i)%2) faces.push([l,r,r+n],[l,r+n,l+n]);
      else faces.push([l,r,l+n],[l+n,r,r+n]);
    }
  }
  const k=pts.length-n;
  for(let i=1;i<n-1;i++)faces.push([0,i+1,i],[k,k+i,k+i+1]);
  return triangles(p,c,pts,faces);
}
export function gem(p,c,x,y,z,w,h,d,detail=0){
  const g=new T.IcosahedronGeometry(1,detail);
  g.scale(w,h,d);
  return mesh(p,g,c,x,y,z);
}
export function box(p,c,x,y,z,w,h,d,rot=0){
  const b=mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z);
  b.rotation.z=rot;
  return b;
}
export function rod(p,c,a,b,r,s=r,n=8){
  const start=V(...a),end=V(...b),axis=end.clone().sub(start),center=start.lerp(end,.5);
  const o=mesh(p,new T.CylinderGeometry(s,r,axis.length(),n),c,...center.toArray());
  o.quaternion.setFromUnitVectors(V(0,1,0),axis.normalize());
  return o;
}
export function torus(p,c,x,y,z,r,t,sz=24){
  return mesh(p,new T.TorusGeometry(r,t,5,sz),c,x,y,z);
}
// Folded polygon with a raised ridge, sealed sides and a recessed back.
export function facet(p,c,outline,h=.04,thick=.023){
  const v=outline.map(([x,y,z=0])=>[x,y,z]);
  const n=v.length;
  if(T.ShapeUtils.isClockWise(v.map(([x,y])=>new T.Vector2(x,y))))v.reverse();
  const center=[0,1,2].map(i=>v.reduce((s,a)=>s+a[i],0)/n);
  const points=[...v,...v.map(([x,y,z])=>[x,y,z-thick]),[center[0],center[1],center[2]+h],[center[0],center[1],center[2]-thick]];
  const f=[];
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    f.push([i,j,2*n],[j+n,i+n,2*n+1],[j,i,i+n],[j,i+n,j+n]);
  }
  return triangles(p,c,points,f);
}
export function disposeTree(g){
  const owned=new Set();
  g?.traverse(o=>{
    if(o.geometry)owned.add(o.geometry);
    for(const m of [o.material].flat().filter(Boolean)){
      owned.add(m);
      for(const val of Object.values(m))if(val?.isTexture)owned.add(val);
    }
  });
  for(const x of owned){if(x.isTexture)x.image?.close?.();x.dispose();}
  g?.removeFromParent();
}
export function shoe(g,color,sole,x,y,z=0,dir=1){
  const f=group(g,'shoe',x,y,z);
  f.rotation.y=dir*.14;
  loft(f,sole,[[0,.146,.23,0,.043],[.05,.155,.245,0,.043]],10,pi/10);
  loft(f,color,[[.043,.155,.245,0,.043],[.129,.145,.237,0,.04],[.186,.128,.18,0,-.012],[.226,.121,.118,0,-.052]],10,pi/10);
  facet(f,shade(color,1.17),[[-.103,.15,.213],[.103,.15,.213],[.105,.193,.115],[0,.205,.088],[-.105,.193,.115]],.009);
  return f;
}
export function hairCap(g,c,style=0){
  const line=a=>-.35+.64*Math.max(0,Math.cos(a))+.05*Math.sin(2*a+style);
  loft(g,c,[[2.77,.691,.636,0,-.044,line],[3.145,.688,.613,0,-.05,a=>.34*line(a)],[3.414,.475,.435,-.022,-.043],[3.534,.177,.177,.036,-.045]],14);
}
export function fringe(g,c,s,idx){
  const x=s*(idx===0?.14:idx===1?.36:.565),w=idx===0?.25:idx===1?.21:.13;
  const y=idx===0?3.405:idx===1?3.32:3.17,z=idx===0?.621:idx===1?.536:.396;
  const fly=idx===0?.09:idx===1?.15:.035;
  return facet(g,c,[[x-s*w,y-.09,z-.12],[x+s*.01,y+.022,z-.12],[x+s*w,y-.175,z-.053],[x+s*fly,y-.445,z+.044],[x-s*w*.73,y-.28,z+.015]],.108,.093);
}
