import {T,V,group,mesh,disposeTree,pi} from './geometry.mjs';
import {getPaperTextures} from './PaperMaterial.js';
import {makeBlank} from './blank.mjs';
import {loadModel} from './model.mjs';
import {plan,imprint,ease,clamp} from './fold-plan.mjs';
import {computeChoiceStyle} from './choice-style.mjs';

function floorLight(scene){
  scene.add(new T.HemisphereLight(0xfffcf6,0xe0d3c2,1.52));
  const key=new T.DirectionalLight(0xfff4e4,1.9);
  key.position.set(4.6,7.6,4.15);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{near:.5,far:20,left:-4,right:4,top:5,bottom:-4});
  key.shadow.bias=-.00032;key.shadow.normalBias=.018;key.shadow.radius=3;
  key.target.position.y=1.25;
  scene.add(key,key.target);
  const rim=new T.DirectionalLight(0xf4f7ff,1.28);
  rim.position.set(-2.5,4,-6);
  scene.add(rim);
  const fill=new T.DirectionalLight(0xf1f7ff,.86);
  fill.position.set(-4,1.25,4);scene.add(fill);
  const ground=group(scene,'workbench');
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({color:0x3e342c,opacity:.21}));
  floor.rotation.x=-pi/2;floor.receiveShadow=true;floor.position.y=-.079;
  ground.add(floor);
  const mat=mesh(ground,new T.CylinderGeometry(2.14,2.185,.072,24),'#444f50',0,-.037,0);
  mat.castShadow=true;
  for(const [r,w,y,c] of [[2.025,.008,.001,'#758582'],[1.985,.004,.001,'#85918a'],[1.825,.005,.001,'#676f6b'],[2.286,.005,-.077,'#bcb4a7']]){
    const ring=mesh(ground,new T.RingGeometry(r,r+w,96),c,0,y,0);
    ring.rotation.x=-pi/2;ring.castShadow=false;
  }
  const shadow=new T.Mesh(new T.CircleGeometry(1,48),new T.ShaderMaterial({
    uniforms:{strength:{value:.48}},transparent:true,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 vUv;uniform float strength;void main(){float d=2.*length(vUv-.5);gl_FragColor=vec4(.06,.04,.02,(1.-smoothstep(.14,1.,d))*strength);}'
  }));
  shadow.position.y=.007;shadow.rotation.x=-pi/2;shadow.scale.set(1.75,1.75,1);ground.add(shadow);
  const sole=shadow.clone();sole.position.y=.265;sole.scale.set(.78,.54,1);ground.add(sole);
  return sole;
}

function makeConfettiPool(scene){
  const grp=group(scene,'confetti');
  const tri=new T.ConeGeometry(0.11,0.16,3);
  tri.scale(1,0.18,1);
  const items=[];
  for(let i=0;i<44;i++){
    const ang=i/44*pi*2*3.1;
    const mat=new T.MeshStandardMaterial({color:'#e8bc72',roughness:.92,metalness:0,side:T.DoubleSide});
    const m=new T.Mesh(tri,mat);
    m.visible=false;
    grp.add(m);
    items.push({
      m,
      angle:ang,
      speed:1.2+(i%7)*0.28,
      lift:1.8+(i%5)*0.55,
      y0:0.45+(i%9)*0.32,
      spin:[(i%3+1)*2.4,(i%4+1)*2.1,(i%2+1)*3.0],
    });
  }
  return {
    grp,
    update(t,primaryHex,accentHex){
      const active=t>0.01&&t<0.99;
      if(!active){for(const it of items)it.m.visible=false;return;}
      const cA=new T.Color(primaryHex),cB=new T.Color(accentHex),cC=new T.Color('#f7ecda');
      for(let i=0;i<items.length;i++){
        const it=items[i];
        it.m.visible=true;
        const r=0.25+it.speed*t*1.15;
        const y=it.y0+it.lift*t-2.4*t*t;
        it.m.position.set(Math.cos(it.angle+t*1.4)*r,Math.max(0.06,y),Math.sin(it.angle+t*1.4)*r);
        it.m.rotation.set(t*it.spin[0],t*it.spin[1],t*it.spin[2]);
        const s=Math.sin(pi*t)*1.15;
        it.m.scale.setScalar(Math.max(0.01,s));
        it.m.material.color.copy(i%3===0?cA:i%3===1?cB:cC);
      }
    },
  };
}

export class Stage{
  constructor(canvas,seed){
    this.canvas=canvas;this.seed=seed;this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(28,1,.1,50);
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'});
    if(gl){
      this.renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
      this.renderer.shadowMap.enabled=true;
      this.renderer.shadowMap.type=T.PCFSoftShadowMap;
      this.renderer.outputColorSpace=T.SRGBColorSpace;
      this.renderer.localClippingEnabled=true;
      this.renderer.setClearColor(0,0);
      this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
      this.mode='webgl';
    }else{
      this.mode='software';
      this.renderer=new SoftwareRenderer(canvas);
    }
    this.sole=floorLight(this.scene);
    this.turntable=group(this.scene,'turntable');
    this.body=group(this.turntable,'figure',0,.262,0);
    this.blank=makeBlank(this.body);
    this.confetti=makeConfettiPool(this.turntable);
    if(gl){
      const {bumpMap}=getPaperTextures();
      this.turntable.traverse(o=>{
        if(!o.isMesh||o.parent?.name==='confetti')return;
        const g=o.geometry,pos=g.attributes.position;
        if(!g.attributes.uv){
          const uv=[];
          for(let i=0;i<pos.count;i++)uv.push(pos.getX(i)*.61+pos.getZ(i)*.24,pos.getY(i)*.54+pos.getZ(i)*.35);
          g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        }
        o.material.bumpMap=bumpMap;o.material.bumpScale=.033;
      });
    }
    this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
    this.n=0;this.marks=[0];this.style=computeChoiceStyle([]);
    this.yaw=0;this.opening=0;this.pulse=0;this.serial=0;this.frames=0;
    this.observe=new ResizeObserver(()=>this.resize());this.observe.observe(canvas);
    this.pointer();this.resize();
    canvas.addEventListener('webglcontextrestored',()=>{this.resize();this.draw();});
  }
  pointer(){
    const c=this.canvas;
    let drag=null;
    c.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,yaw:this.yaw};c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove',e=>{
      if(drag?.id!==e.pointerId)return;
      this.yaw=drag.yaw+(e.clientX-drag.x)*2*pi/Math.max(250,c.clientWidth*.85);this.draw();
    });
    for(const t of ['lostpointercapture','pointerup','pointercancel'])c.addEventListener(t,()=>drag=null);
    c.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
      e.preventDefault();this.yaw=e.key==='Home'?0:this.yaw+(e.key==='ArrowLeft'?-1:1)*pi/12;this.draw();
    });
    c.addEventListener('dblclick',()=>{this.yaw=0;this.draw();});
  }
  resize(){
    const w=Math.max(this.canvas.clientWidth,1),h=Math.max(this.canvas.clientHeight,1);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    this.renderer.setSize(w,h,false);this.draw();
  }
  draw(){
    const {n,pulse,action,marks,opening,avatar,style}=this;
    const first=ease(n/16),pose=ease((n-16)/25);
    const lift=ease((n-17)/10)*.64+ease((n-27)/10)*.46+ease((n-37)/6)*.72;
    const aspect=this.camera.aspect;
    const short=this.canvas.clientHeight<480;
    const elevation=1.035-.4*first-.476*pose;
    const height=.09+first*.235+lift*.816+(short?.12:0);
    const span=Math.max(4.72/aspect,(4.32+pose*1.04)*(short?1.105:1));
    const distance=span/(2*Math.tan(this.camera.fov*pi/360));
    this.camera.position.set(0,height+Math.sin(elevation)*distance,Math.cos(elevation)*distance);
    this.camera.lookAt(0,height,0);

    this.turntable.rotation.y=this.yaw+.069*pose+.059*pulse*(action?.step%2?1:-1);
    const showAvatar=!!avatar&&opening>0.12;
    this.blank.pose(n,marks,action,pulse,style);
    // Keep the user-folded origami mat/plinth grounded under the feet while swapping the figure body!
    this.blank.root.visible=true;
    this.blank.bodyGroup.visible=n>16&&!showAvatar;

    if(avatar){
      avatar.visible=showAvatar;
      if(showAvatar&&avatar.userData.setRevealProgress){
        const peelT=clamp((opening-0.12)/0.88);
        avatar.userData.setRevealProgress(peelT);
      }
    }

    this.sole.visible=n>8;
    // In-place gentle pop & spin during paper-shell peel (never shrinks down to a dot!)
    if(avatar&&opening>0&&opening<1){
      const turn=(1-ease(opening))*pi*0.42;
      this.body.rotation.y=turn;
      this.body.scale.setScalar(0.96+0.04*ease(opening));
      this.confetti.update(opening,'#'+(this.theme?.getHexString()||'d4a152'),'#e8bc72');
    }else{
      this.body.rotation.y=0;
      this.body.scale.setScalar(1);
      this.confetti.update(0,'#d4a152','#e8bc72');
    }

    this.body.position.y=.262+(n>16&&!avatar?.024*pulse*pose:0);
    if(n>16&&pulse>0&&!avatar)this.body.scale.y*=1+.022*pulse;
    this.renderer.render(this.scene,this.camera);
    this.frames++;
  }
  stop(){
    cancelAnimationFrame(this.raf);this.raf=0;
    this.controller?.abort();this.controller=null;
    this.serial++;this.pulse=0;
  }
  removeModel(){
    if(this.avatar)disposeTree(this.avatar);
    this.avatar=null;this.theme=null;this.opening=0;
    this.confetti.update(0,'#d4a152','#e8bc72');
  }
  animate(ms,update,done){
    const start=performance.now(),serial=this.serial;
    const frame=now=>{
      if(serial!==this.serial)return;
      const t=this.reduce.matches||!ms?1:clamp((now-start)/ms);
      update(t);this.draw();
      if(t<1)this.raf=requestAnimationFrame(frame);
      else{this.raf=0;done?.();}
    };
    frame(start);
  }
  fold(values,{instant=false,step,done}={}){
    this.stop();this.removeModel();
    const n=values.length,from=this.n;
    const before=this.marks,after=imprint(values,this.seed);
    this.style=computeChoiceStyle(values);
    const action=plan[(step||Math.max(n,Math.ceil(from)))-1];
    this.action=action;
    if(instant){this.n=n;this.marks=after;this.draw();done?.();return;}
    const length=Math.max(before.length,after.length);
    this.animate(Math.abs(n-from)>1.1?640:490,t=>{
      const k=ease(t);
      this.n=from+(n-from)*k;
      this.pulse=t===1?0:Math.sin(pi*t);
      this.marks=t===1?after:Array.from({length},(_,i)=>{
        const a=before[i]??after[i]??0,b=after[i]??a;
        return a+(b-a)*k;
      });
    },done);
  }
  async reveal(type,color,onReady){
    this.stop();
    const epoch=this.serial;
    this.controller=new AbortController();
    const previous=this.avatar;
    const signal=this.controller.signal;
    let avatar;
    try{avatar=await loadModel(type,signal,color);}catch(e){if(signal.aborted)return;throw e;}
    if(epoch!==this.serial){disposeTree(avatar);return;}
    if(previous)disposeTree(previous);
    this.body.add(avatar);
    this.avatar=avatar;this.theme=new T.Color(color);
    this.yaw=0;this.n=82;
    this.animate(previous?520:1150,t=>{
      this.opening=previous?0.18+0.82*ease(t):ease(t);
    },()=>onReady(avatar.userData));
  }
  summary(){
    const ids=[];
    this.scene.traverseVisible(o=>{if(o.isMesh)ids.push(o.uuid);});
    return {mode:this.mode,step:this.n,frames:this.frames,animating:!!this.raf,turn:this.yaw,
      anonymous:this.blank.bodyGroup.visible,meshes:ids.length,opening:this.opening,pulse:this.pulse,
      role:this.avatar?.visible?this.avatar.userData:null,hasModel:!!this.avatar,lotusVisible:false};
  }
}

// Project the same three-dimensional faces when WebGL2 is unavailable. No second canvas in the DOM.
class SoftwareRenderer{
  constructor(canvas){this.c=canvas;this.ctx=canvas.getContext('2d');this.maps=new WeakMap();}
  setSize(w,h){this.c.width=w;this.c.height=h;}
  texel(m,uv,i){
    if(!m.map||!uv)return m.color;
    const img=m.map.image;
    if(!this.maps.has(img)){
      const buf=document.createElement('canvas');buf.width=img.width;buf.height=img.height;
      const ctx=buf.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(img,0,0);this.maps.set(img,ctx.getImageData(0,0,img.width,img.height).data);
    }
    const u=Math.min(img.width-1,Math.floor((uv.getX(i)%1+1)%1*img.width));
    const v=Math.min(img.height-1,Math.floor((uv.getY(i)%1+1)%1*img.height));
    const px=this.maps.get(img),j=(v*img.width+u)*4;
    return new T.Color().setRGB(px[j]/255,px[j+1]/255,px[j+2]/255,T.SRGBColorSpace).multiply(m.color);
  }
  render(scene,camera){
    const w=this.c.width,h=this.c.height,ctx=this.ctx;
    ctx.clearRect(0,0,w,h);
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const view=camera.matrixWorldInverse,proj=camera.projectionMatrix;
    const list=[],light=V(.45,.75,.52).normalize();
    scene.traverseVisible(o=>{
      if(!o.isMesh||!o.material.color||o.material.isShadowMaterial)return;
      const geo=o.geometry,idx=geo.index,attr=geo.attributes;
      const mv=new T.Matrix4().multiplyMatrices(view,o.matrixWorld);
      const vertices=Array.from({length:attr.position.count},(_,i)=>V().fromBufferAttribute(attr.position,i).applyMatrix4(mv));
      const projected=vertices.map(v=>v.clone().applyMatrix4(proj)).map(v=>[(v.x+1)*w*.5,(1-v.y)*h*.5]);
      const color=new T.Color();
      for(let k=0;k<(idx||attr.position).count;k+=3){
        const i=idx?idx.getX(k):k,j=idx?idx.getX(k+1):k+1,l=idx?idx.getX(k+2):k+2;
        const a=vertices[i],b=vertices[j],c=vertices[l];
        const normal=V().crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize();
        if(normal.z<0&&o.material.side!==T.DoubleSide)continue;
        if(normal.z<0)normal.negate();
        color.copy(this.texel(o.material,attr.uv,i)).multiplyScalar(.57+.51*Math.max(0,normal.dot(light)));
        list.push([(a.z+b.z+c.z)/3,projected[i],projected[j],projected[l],color.getStyle()]);
      }
    });
    list.sort((a,b)=>a[0]-b[0]);ctx.lineWidth=.75;ctx.lineJoin='round';
    for(const [,a,b,c,ink] of list){
      ctx.fillStyle=ctx.strokeStyle=ink;
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath();ctx.fill();ctx.stroke();
    }
  }
}
