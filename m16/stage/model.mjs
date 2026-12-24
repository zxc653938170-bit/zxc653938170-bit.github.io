import {T,group,disposeTree} from './geometry.mjs';
import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {clamp} from './fold-plan.mjs';

// The model directory is only consulted on explicit submission. The fallback has no network dependencies.
export async function loadModel(type,signal,shellColor='#7b5ba8'){
  if(!/^[IE][NS][FT][JP]$/.test(type))throw Error('未知类型');
  const wrap=group(null,type);
  const url=new URL('../models/'+type+'.glb',import.meta.url);
  let obj,source='glb',bounds;
  const abort=new AbortController(),stop=()=>abort.abort();
  const timer=setTimeout(stop,10000);
  signal.addEventListener('abort',stop,{once:true});
  try{
    const r=await fetch(url,{signal:abort.signal,cache:'no-cache'});
    if(!r.ok)throw Error('HTTP '+r.status);
    const bytes=await r.arrayBuffer();
    const head=new DataView(bytes);
    if(head.getUint32(0,true)!==0x46546c67||head.getUint32(4,true)!==2)throw Error('需要二进制 glTF 2.0');
    const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,head.getUint32(12,true))));
    if([...json.images||[],...json.buffers||[]].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('请内嵌贴图和缓冲区');
    if(json.asset.extras?.mbti&&json.asset.extras.mbti!==type)throw Error('模型类型与文件名不匹配');
    if(signal.aborted)throw signal.reason;
    obj=(await new GLTFLoader().parseAsync(bytes,'')).scene;
    bounds=new T.Box3().setFromObject(obj,true);
    const size=bounds.getSize(new T.Vector3());
    if(!Number.isFinite(size.length())||Math.min(size.x,size.y,size.z)<.001)throw Error('无效的立体模型');
    obj.traverse(o=>{if(o.isLight||o.isCamera)o.visible=false;});
  }catch(error){
    if(obj)disposeTree(obj);
    if(signal.aborted)throw signal.reason;
    console.warn('使用本地纸艺模型',type,error.message);
    source='procedural';
    const {makeRole}=await import('./roles.mjs');
    obj=makeRole(type);
    bounds=new T.Box3().setFromObject(obj,true);
  }finally{
    clearTimeout(timer);signal.removeEventListener('abort',stop);
  }
  if(signal.aborted){disposeTree(obj);throw signal.reason;}

  // Normalize height & ground alignment cleanly to match the blank origami doll footprint
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const scale=Math.min(3.55/size.y,3.88/Math.hypot(size.x,size.z));
  const stand=group(wrap,'alignment');
  stand.scale.setScalar(scale);
  stand.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  stand.add(obj);

  // Subtle archival matte cardstock calibration (keeps gold jackets luminous without envMap!)
  const realMats=[];
  let tris=0;
  obj.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    tris+=(o.geometry.index||o.geometry.attributes.position).count/3;
    for(const m of [o.material].flat().filter(Boolean)){
      if(source==='glb'){
        m.metalnessMap=null;
        m.roughnessMap=null;
        m.metalness=0.0;
        m.roughness=0.9;
        if(m.normalMap&&m.normalScale)m.normalScale.set(0.72,0.72);
        if(m.map){m.map.anisotropy=4;m.map.colorSpace=T.SRGBColorSpace;}
        m.needsUpdate=true;
      }
      realMats.push(m);
    }
  });

  // Build synchronized monochrome paper-shell peel clone + warm-gold scan ring for reveal transition
  const worldBaseY=0.262;
  const maxH=size.y*scale;
  const bottomClip=new T.Plane(new T.Vector3(0,-1,0),worldBaseY); // keeps y <= clipY
  const topClip=new T.Plane(new T.Vector3(0,1,0),-worldBaseY);   // keeps y >= clipY

  const shellMat=new T.MeshStandardMaterial({
    color:new T.Color(shellColor).lerp(new T.Color('#f4ede1'),0.32),
    roughness:0.94,
    metalness:0,
    flatShading:true,
    clippingPlanes:[topClip],
  });
  const shellStand=group(wrap,'paper-shell');
  shellStand.scale.copy(stand.scale);
  shellStand.position.copy(stand.position);
  const shellObj=obj.clone(true);
  shellObj.traverse(o=>{
    if(o.isMesh){
      o.material=shellMat;
      o.castShadow=true;
      o.receiveShadow=true;
    }
  });
  shellStand.add(shellObj);
  shellStand.visible=false;

  const ringMat=new T.MeshBasicMaterial({
    color:0xe8bc72,
    transparent:true,
    opacity:0,
    depthWrite:false,
  });
  const scanRing=new T.Mesh(new T.TorusGeometry(0.95,0.026,6,36),ringMat);
  scanRing.rotation.x=Math.PI/2;
  scanRing.visible=false;
  wrap.add(scanRing);

  function setRevealProgress(p){
    const t=clamp(p);
    if(t>=0.999){
      shellStand.visible=false;
      scanRing.visible=false;
      for(const m of realMats){
        if(m.clippingPlanes){m.clippingPlanes=null;m.needsUpdate=true;}
      }
      return;
    }
    const localY=-0.08+t*(maxH+0.26);
    const clipY=worldBaseY+localY;
    bottomClip.constant=clipY;
    topClip.constant=-clipY;
    for(const m of realMats){
      if(!m.clippingPlanes){m.clippingPlanes=[bottomClip];m.needsUpdate=true;}
    }
    shellStand.visible=true;
    scanRing.visible=true;
    scanRing.position.y=Math.max(0.02,localY);
    const pulse=Math.sin(Math.PI*t);
    scanRing.scale.setScalar(0.88+0.32*pulse);
    ringMat.opacity=0.85*pulse;
  }

  wrap.userData={
    type,
    source,
    triangles:Math.round(tris),
    size:size.clone().multiplyScalar(scale).toArray(),
    setRevealProgress,
  };
  return wrap;
}
