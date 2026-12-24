/* One orthographic relief. Coordinates double as UVs in the 512px atlas cell.
   z points towards the viewer. All animation is evaluated from the answered prefix. */
(()=>{
'use strict';
const T=window.THREE, stops=[0,10,20,30,38,46,55,65,75,82,87,90,100], pi=Math.PI;
const sat=x=>Math.min(1,Math.max(0,x)), ease=t=>(t=sat(t),t*t*(3-2*t)),mix=(a,b,t)=>a+(b-a)*t;
const rgb=s=>typeof s==='string'?s.match(/[a-f\d]{2}/ig).map(n=>parseInt(n,16)/255):s;
const blend=(a,b,t)=>rgb(a).map((v,i)=>mix(v,rgb(b)[i],t)), tint=(c,l)=>rgb(c).map(v=>v*l);
function random(str){let n=2166136261;for(let c of String(str))n=Math.imul(n^c.charCodeAt(0),16777619);n=Math.imul(n^n>>>15,2246822519);n=Math.imul(n^n>>>13,3266489917);return ((n^n>>>16)>>>0)/4294967296}
const split=s=>typeof s==='string'?s.split(' ').map(p=>p.split(',').map(Number)):s;
const mid=(p,q,t=.5)=>p.map((v,i)=>mix(v,q[i],t));
const cache=new Map();
function triangles(p){
 if(p.length===3)return [[0,1,2]];
 const key=p.map(q=>q[0]+':'+q[1]).join('|');
 if(!cache.has(key)){
   if(cache.size>400)cache.clear();
   cache.set(key,T.ShapeUtils.triangulateShape(p.map(q=>new T.Vector2(q[0],q[1])),[]))
 }
 return cache.get(key)
}
// Rotate about a line through the two specified anchors, leaving the hinge fixed.
function hinge(a,b,r){
 const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,x=dx/len,y=dy/len,c=Math.cos(r),s=Math.sin(r);
 return ([X,Y,Z=0])=>{let d=(X-a[0])*x+(Y-a[1])*y,w=(Y-a[1])*x-(X-a[0])*y,h=w*c-Z*s;
   return [a[0]+x*d-y*h,a[1]+y*d+x*h,w*s+Z*c]}
}
function fiber(){
 const size=512,data=new Uint8Array(size*size*4);let state=1267321;
 function rnd(){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
 for(let i=0;i<size*size;i++){let n=Math.round(126+(rnd()+rnd()+rnd()-1.5)*74);data.set([n,n,n,255],4*i)}
 for(let i=0;i<7800;i++){let x=rnd()*size,y=rnd()*size,a=rnd()*pi,d=rnd()*9,c=rnd()<.5?38:-42;
 for(let j=0;j<d;j++){let k=4*((Math.round(y+j*Math.sin(a))&511)*size+(Math.round(x+j*Math.cos(a))&511));data[k]=Math.max(0,Math.min(255,data[k]+c))}}
 const tex=new T.DataTexture(data,size,size);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex
}
class FoldArt{
 constructor(canvas){
   this.canvas=canvas;
   this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
   this.renderer.setSize(1024,1024,false);this.renderer.setClearColor(0,0);
   this.scene=new T.Scene();this.camera=new T.OrthographicCamera(0,512,512,0,1,2300);this.camera.position.z=1200;
   let geometry=this.geometry=new T.BufferGeometry(),count=24576;
   for(let [k,n] of Object.entries({position:3,coord:2,dye:3,kind:1})){
     geometry.setAttribute(k,new T.BufferAttribute(new Float32Array(count*n),n).setUsage(T.DynamicDrawUsage))
   }
   let image=new Image(),portrait=new T.Texture(image);portrait.flipY=false;portrait.minFilter=T.LinearFilter;portrait.generateMipmaps=false;
   let mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{atlas:{value:portrait},paper:{value:fiber()}},
    vertexShader:`attribute vec3 dye; attribute vec2 coord; attribute float kind;
      varying vec3 ink; varying vec2 uv0; varying float mode;
      void main(){ink=dye;uv0=coord;mode=kind;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D atlas;uniform sampler2D paper;
     varying vec3 ink; varying vec2 uv0; varying float mode;
     void main(){
       vec3 c=ink;
       float grain=texture2D(paper,uv0*2.55).r-.49;
       if(mode>.5){
         vec3 tex=texture2D(atlas,uv0).rgb;
         float y=dot(tex,vec3(.25,.62,.13));
         if(mode>1.5){ c=ink*(.14+2.25*y)+.28*(tex-vec3(y)); }
         else c=tex*ink;
       }
       c+=grain*(mode>.5?.077:.135)+(texture2D(paper,uv0*.59).r-.49)*.024;
       gl_FragColor=vec4(c,1.);
     }`});
   let model=new T.Mesh(geometry,mat);model.frustumCulled=false;this.scene.add(model);
   const pad=document.createElement('canvas');pad.width=pad.height=256;const ctx=pad.getContext('2d');
   const shadow=ctx.createRadialGradient(128,128,0,128,128,128);
   for(let [s,a] of [[0,.95],[.24,.81],[.6,.27],[.85,.044],[1,0]])shadow.addColorStop(s,'rgba(55,38,23,'+a+')');
   ctx.fillStyle=shadow;ctx.fillRect(0,0,256,256);
   const sm=new T.CanvasTexture(pad);
   this.shadows=Array.from({length:6},()=>{const o=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:sm,transparent:true,depthWrite:false}));this.scene.add(o);return o});
   this.ready=new Promise((resolve,reject)=>{image.onload=()=>{portrait.needsUpdate=true;this.loaded=true;resolve(this)};image.onerror=()=>reject(Error('纸面纹理读取失败'));image.src=window.FOLD_TEXTURE});
   canvas.addEventListener('webglcontextrestored',()=>{if(this.last)this.render(...this.last)})
 }
 render(percent,answers=[],seed='4271'){
   if(Array.isArray(percent)){[percent,answers]=[answers,percent]}
   this.last=[percent,answers.slice(),seed];
   let p=Math.min(stops[Math.min(12,answers.length)],Math.max(0,percent)),P=(a,b)=>ease((p-a)/(b-a));
   answers=answers.slice(0,stops.filter(s=>s<p).length);
   // Each new answer enters continuously at its own boundary; parameters for
   // completed paper faces use fixed prefixes, never unsubmitted choices.
   const q=Array.from({length:12},(_,i)=>P(stops[i],stops[i+1]));
   const v=i=>[-1,.38,1,-.34][answers[i]??0], h=i=>random(seed+'|'+answers.slice(0,i).join(''));
   let flow=0,lean=0,shade=0;
   for(let i=0;i<12;i++){flow+=q[i]*v(i);lean+=q[i]*(h(i+1)-.5);shade+=q[i]*([-.85,.94,.35,-.42][answers[i]??0])}
   const bias=i=>v(i)*.63+(h(i+1)-.5)*.58;
   const phase=(a,b,i,side=0)=>{a=Math.max(a,stops[i]);let t=sat((p-a)/(b-a));return ease(t+(bias(i)*side*.28)*Math.sin(pi*t))};
   const A=this.geometry.attributes;let k=0;
   let lift=P(20,54),az=(-.185+.14*q[0]*v(0)+.09*q[1]*v(1))*(1-lift),theta=az+.009*lean+.0018*flow;
   let scale=mix(1.05,.977,lift),offset=-12*lift+lean*4+flow*.8;
   const cs=Math.cos(theta),sn=Math.sin(theta);
   function vertex(xyz,uv,col,mode){
     let x=xyz[0]-256,y=xyz[1]-256;
     A.position.setXYZ(k,256+offset+scale*(x*cs-y*sn),256-(scale*(x*sn+y*cs)-7*lift),xyz[2]||0);
     A.coord.setXY(k,uv[0]/512,uv[1]/512);A.dye.setXYZ(k,col[0],col[1],col[2]);A.kind.setX(k,mode);k++
   }
   function panel(points,col,z,xf=null,mode=0){
     const poly=split(points),color=rgb(col),to=poly.map(a=>xf?xf(a):a);
     for(let tri of triangles(poly))for(let i of tri){let pt=to[i];vertex([pt[0],pt[1],z+(pt[2]||0)],poly[i],color,mode)}
   }
   function line(a,b,w,col,z,xf){
     let dx=b[0]-a[0],dy=b[1]-a[1],f=.5*w/(Math.hypot(dx,dy)||1),x=-dy*f,y=dx*f;
     panel([[a[0]+x,a[1]+y],[b[0]+x,b[1]+y],[b[0]-x,b[1]-y],[a[0]-x,a[1]-y]],col,z,xf)
   }
   function fan(rim,center,c,z,xf,contrast=.16){
     let pts=split(rim);
     pts.forEach((a,i)=>{
       let b=pts[(i+1)%pts.length],m=mid(a,b),dx=m[0]-center[0],dy=m[1]-center[1],d=Math.max(.1,Math.hypot(dx,dy));
       let l=.98+contrast*((dx*.84-dy*.68)/d+.28*Math.sin(i*3.75+1));
       panel([a,b,center],tint(c,l),z,xf);
       if(i%2===0)line(a,center,.38,tint(c,l+.12),z+.12,xf)
     })
   }
   const tc=(c,b=.38)=>blend('#f3e4c9',c,b);
   const dyes=['#317776','#b35940','#895474','#486895'],accent=blend(dyes[answers[0]??0],dyes[answers[1]??0],q[1]*.34);
   const metal=blend('#c9914d',['#d6a648','#dc8250','#98b5ae','#aac2ca'][answers[2]??0],q[2]*.8);
   const accent2=blend(accent,dyes[answers[4]??0],q[4]*.45);
   // Cast/contact pools stay under the sheet, then concentrate beneath each shoe.
   const pool=(i,x,y,w,ht,opacity,r=0)=>{
     let o=this.shadows[i];o.position.set(x+offset-(y-256)*sn,512-y,-480-i);o.scale.set(w,ht,1);o.rotation.z=r;o.material.opacity=opacity;o.visible=opacity>.0001
   }
   const close=P(22,50);
   pool(0,239,301+close*64,453-120*close,380-135*close,.28*(1-close),.28);
   pool(1,239,343+close*66,376,197,.28*(1-close),.26);
   pool(2,203,449+6*lift,316,49,.19*P(35,46),-.09);
   pool(3,215,470-41*sn,75,13,.59*P(38,46),.025);pool(4,292,456+36*sn,99,15,.51*P(39,46),-.125);
   pool(5,237,458,211,25,.17*P(38,46));
   // A scored square: four corners fold into the central diamond. The
   // compressed diamond remains between the jacket lining and the shirt.
   const pack=P(23,51),sheetScale=1-.742*pack,grade=.82+.18*P(5,32);
   const sheet=([x,y,z=0])=>[256+sheetScale*(x-256)-4*pack,256+sheetScale*(grade*(y-256)-z*.32)+28*pack,z*.64*sheetScale];
   const corners=[[105,105],[407,105],[407,407],[105,407]],center=[256,256],
     edges=corners.map((a,i)=>mid(a,corners[(i+1)%4]));
   const cream=blend('#f7eacf',tc(accent,.39),q[0]*.38);
   const baseZ=-86;
   fan(edges,center,cream,baseZ,sheet,.077);
   // hairline scoring and a small letterpress maker's compass
   for(let i=0;i<4;i++){
     const a=edges[i],b=edges[(i+1)%4],u=corners[(i+1)%4];
     let r=phase([0,10,15,4][i],[8.5,18,26,10][i],[0,1,1,0][i],i%2?-1:1);
     let angle=(166+8*q[2]+(i%2?1:-1)*q[0]*bias(0)*4)*r*pi/180;
     const rot=hinge(a,b,-angle),xf=t=>sheet(rot(t));
     const back=blend(accent,tc(accent,.54),i%2?.18:.56);
     // Switch stock sides at the projected edge-on point (slanted table).
     const rp=xf(u),ra=sheet(a),rb=sheet(b);
     const reverse=(rp[0]-ra[0])*(rb[1]-ra[1])-(rp[1]-ra[1])*(rb[0]-ra[0])<0;
     const alt=reverse?back:cream;
     const midpt=mid(a,b),m=mid(u,midpt,.6);
     const l=(.99-.32*Math.sin(angle)+.055*Math.cos(i*1.8+.3));
     const z=baseZ+1+i*.27;
     panel([a,u,midpt],tint(alt,l-.038),z,xf);panel([midpt,u,b],tint(alt,l+.034),z,xf);
     line(a,b,.78,'#b6a282',z+.17,sheet);line(midpt,u,.62,tint(alt,l-.117),z+.17,xf);
     for(let e of [a,b]){
       const inside=mid(e,midpt,.083),tip=mid(u,midpt,.085);
       line(e,u,.82,tint(alt,l+.16),z+.2,xf);
       line(inside,tip,.72,reverse?'#e3bc78':'#c19c66',z+.34,xf)
     }
     if(i===2){
       for(let j=0;j<7;j++)line(mid(u,a,.19+j*.022),mid(u,b,.19+j*.022),.54,'#b99360',z+.38,xf)
     }
     line(center,a,.53,'#cbb997',baseZ+.22,sheet)
   }
   for(let i=0;i<12;i++){
     let a=i*pi/6,pt=(r,da=0)=>[256+r*Math.cos(a+da),256+r*Math.sin(a+da)];
     panel([pt(3),pt(i%3?18:32),pt(9,.25)],i%3?'#b78a51':'#866541',baseZ+.29,sheet);
     line(pt(33),pt(33,.524),.45,'#b28651',baseZ+.31,sheet)
   }
   // Lining, articulated limb blanks and a folded neutral head support.
   // The dye bath remembers the sequence. A small amount of pigment from
   // each new choice changes later folds without recolouring an earlier frame.
   let bath=blend('#965776',dyes[Math.floor(h(0)*4)],.27);
   for(let i=0;i<12;i++){
     const pigment=blend(dyes[answers[i]??0],dyes[Math.floor(h(i+1)*4)],.37);
     bath=blend(bath,pigment,q[i]*(.105+.075*h(i+1)))
   }
   const coatMix=P(52,75);
   const base=blend(accent2,dyes[answers[7]??0],q[7]*.43);
   const jacket=blend(bath,base,.38+.29*sat(.54-shade*.095));
   const suit=tint(blend(jacket,dyes[answers[9]??0],.22*q[9]),1.015+.12*(h(0)-.5));
   const trouser=tint(blend(suit,'#3e384b',.43),.78);
   const ivory=tc(accent2,.09);
   function wing(points,a,b,t,c,z,sign=1,mode=0,arc=pi/2,under=null){
     if(t<=0)return;
     const angle=sign*(1-t)*arc,rotate=hinge(a,b,angle);
     let xf=s=>{let [x,y,d]=rotate(s);return[x,y,d*.32]};
     let brightness=1-.38*Math.abs(Math.sin(angle))+.12*Math.sin(2*angle);
     panel(points,tint(c,brightness),z,xf,mode);
     if(under)line(a,b,.7,under,z+.6)
   }
   // Edge folds leave the back of the centre diamond and pull out two
   // accordion pleats. The shoulders and hem grow along those creases.
   const unfold=P(20,35),tuck=P(33,53);
   if(unfold>0)for(let side of [-1,1]){
     const f=phase(20,34,2,side),a=[253,238],b=[253,320];
     const rootX=253+side*9,hinged=hinge(a,b,side*(1-f)*pi/2);
     const accordion=([x,y])=>{
       const [u,v,z]=hinged([x,y]);
       return [253+(u-253)*(1-.49*tuck),269+(v-269)*(.29+f*.71),z*.31]
     };
     const col=blend(tc(accent,.66),ivory,f*.48);
     const U=[rootX,229],V=[rootX,332],corner=[253+side*(64+7*bias(2)),239],lower=[253+side*54,337];
     fan([U,corner,lower,V],[253+side*35,286],col,-65,accordion,.28);
     line(U,lower,.82,tint(col,.8),-64,accordion);
     line(V,corner,.78,tint(col,1.17),-64,accordion)
   }
   const torso='225,213 277,216 308,236 311,277 306,319 310,359 286,365 274,359 256,369 228,365 198,357 206,311 190,269 192,235';
   const core=phase(26,38,2,1),body=([x,y,z=0])=>[253+(x-253)*core,278+(y-278)*core,z+22*Math.sin(core*pi)*(x-253)/60];
   if(core>0){
     const underCoat=blend('#e5c99b',tc(accent2,.86),.46*q[3]);
     fan(torso,[253,284,8],blend(underCoat,suit,coatMix),-43,body,.20);
     panel('222,212 276,226 288,242 269,304 234,264',ivory,-31,body)
   }
   // Creased linen inset remains just under the neckline, independent
   // of the moving head panels.
   if(core>0)panel('221,196 261,204 281,221 280,247 230,236 222,216',blend('#ddc39e','#79503b',coatMix),-24,body);
   const legs=['209,348 266,352 255,378 244,412 236,458 202,455 206,398','255,352 302,346 298,404 295,439 297,449 260,455 259,407'];
   const shoes=['207,450 234,452 232,477 224,481 213,483 203,481 198,476 200,469','262,448 294,445 302,453 320,462 324,470 321,473 298,472 275,467 262,466'];
   for(let i=0;i<2;i++){
     let t=phase(30+i*1.3,41+i*2,3,i?1:-1),r=(1-t)*pi/2;
     let tilt=hinge([246,351],[306,351],r);
     const limb=a=>{let [x,y,d]=tilt(a);return[x+(i?1:-1)*(a[1]-350)*.14*Math.sin(t*pi),y-26*(1-t),d*.23]};
     if(t>0)fan(legs[i],i?[280,417,5]:[225,412,5],blend('#ccae84',trouser,coatMix*.94),-18,limb,.25);
     let foot=phase(38+i,46,4,i?1:-1);
     let fk=hinge([220,451],[277,451],(1-foot)*pi/2);
     if(foot>0)fan(shoes[i],i?[289,460,3]:[216,469,3],blend('#766454','#432f36',coatMix),-9,a=>limb(fk(a)),.28);
     const color=phase(55+i*1.2,63+i,6,i?1:-1);
     wing(legs[i],i?[259,416]:[256,363],i?[257,362]:[234,455],color,trouser,8,i?1:-1,2);
     wing(shoes[i],[210,450],[287,450],phase(59,65,6,i?-1:1),[1.07,1.04,1],12,1,1);
   }
   // Short compact accordion ribs cover the side of the folded bundle.
   for(let s of [-1,1]){
     let t=phase(38,53,4,s),b=phase(48,65,5,s),a=[252+s*38,236],u=[252+s*(57-8*b),245],
        tip=[252+s*(64+7*t+4*q[5]*v(5)-24*b),289+15*t],w=[252+s*40,310];
     const rx=hinge(a,w,s*(1-t)*pi/2),inner=mid(u,w,.55);
     if(t>0)fan([a,u,tip,w],inner,blend('#dfc9a4',tint(suit,.88),b),-23,rx,.23)
   }
   // A pair of paper lapels carry the corner lining up from the first sheet.
   const waist=phase(38,51,4,1),taper=P(57,75);
   if(waist>0)for(let s of [-1,1]){
     const join=[258,294],peak=s<0?[223,221]:[280,222],outer=s<0?[207,239]:[300,237];
     const rise=hinge(join,peak,s*(1-waist)*pi/2);
     const fx=a=>rise(mid(a,join,taper*.57));
     const edge=mid(outer,join,.41),hi=mid(peak,join,.40);
     const dye=blend(tc(accent2,.53),suit,taper);
     panel([peak,outer,edge,join],tint(dye,s<0?.96:.82),-11,fx);
     panel([hi,edge,join],tint(dye,s<0?.80:1.05),-10,fx);
     line(peak,join,1.1,tint(dye,1.21),-9,fx);
     line(mid(outer,peak,.86),mid(edge,join,.77),.72,metal,-8,fx)
   }
   const hood=phase(36,55,4,-1),raise=phase(39,57,5,1);
   let neck=hinge([234,228],[277,228],(1-hood)*-pi/2);
   const headBase=a=>{let [x,y,d]=neck(a);return [253+(x-253)*(.45+.55*hood),y,d*.28]};
   if(hood>0){
     let neutral=blend('#f0d5b0',tc(accent2,.27),.51*q[8]);
     const skull='191,114 203,83 240,57 283,55 319,79 331,108 320,168 310,192 294,221 269,225 224,203 202,166';
     fan(skull,[264,144,12],neutral,25,headBase,.22);
     // sculpted cheek and temple planes share their boundaries
     let a=[221,99],b=[275,87],c=[321,118],d=[310,185],e=[287,221],f=[267,222],g=[229,198],j=[211,145],n=[278,158,14];
     fan([a,b,c,d,e,f,g,j],n,blend(neutral,'#f2ceb0',.37*raise),41,headBase,.141);
     panel([n,[288,181],[274,185]],'#e2bfa0',57,headBase);
     panel([n,[274,185],[266,182]],'#b79778',57,headBase);
     // Angular side planes and blind embossed creases of the paper mask.
     for(let side of [-1,1]){
       const corner=side<0?[207,124]:[319,120],chin=side<0?[232,198]:[302,203];
       const temple=side<0?[221,169]:[316,158];
       const ridge=side<0?[244,171]:[304,168];
       const sideFold=hinge(corner,chin,side*(1-raise)*pi/2);
       const cheek=a=>headBase(sideFold(a));
       const sideCol=tint(neutral,side<0?.77:.985);
       panel([corner,temple,chin,ridge],sideCol,58,cheek);
       panel([corner,temple,ridge],tint(sideCol,1.083),59,cheek);
       line(corner,ridge,.58,tint(sideCol,1.14),60,cheek)
     }
     // Creased paper hood, with interleaving scallops prior to reveal.
     const turn=P(90,95.8);
     const foldBack=([x,y,z=0])=>[257+(x-257)*(1-.71*turn),124+(y-124)*(1-.75*turn),z];
     for(let side of [-1,1]){
       const u=phase(46,64,5,side);
       if(!u)continue;
       const rot=hinge([264,73],[266,149],side*(1-u)*pi/2);
       const xf=a=>foldBack(rot(a));
       const tone=blend(tc(accent2,.34),tc(accent2,.59),.78*q[8]);
       const points=side<0?'265,65 238,57 201,74 187,109 195,135 214,116 242,108 265,94':'264,65 283,56 310,74 329,103 319,119 287,109 265,94';
       fan(points,side<0?[221,94]:[291,91],tone,64,xf,.22);
       const rim=split(points);for(let j=3;j<rim.length-1;j++)line(rim[j],rim[j+1],1,tint(metal,1.05),66,xf)
     }
     for(let i=0;i<5;i++){
       const u=phase(73+i*2,81+i*2,[7,8,8,8,9][i],i%2?-1:1);
       if(!u)continue;
       const x=196+23*i,y=96-19*Math.sin(i*.72)+bias(7)*3;
       const a=[x,y],b=[x+24,y-5+3*i],tip=[x+7+5*bias(8)*q[8],y+26+6*v(8)*q[8]];
       const flip=hinge(a,b,(1-u)*pi/2);
       let xf=a=>foldBack(flip(a));
       const c=tc(blend(accent2,suit,.5),.22+.30*q[9]);
       panel([a,b,tip],tint(c,.7),69+i*3,xf);
       const t=mid(tip,[x+17,y-6],.14);
       panel([a,b,t],tint(c,.92),70+i*3,xf);
       panel([a,mid(a,b),t],tint(c,1.13),71+i*3,xf);
       line(mid(a,b),t,.62,tint(c,1.25),72+i*3,xf)
     }
   }
   const shirt='228,212 253,218 281,222 284,242 264,263 272,301 248,259';
   wing(shirt,[250,221],[267,301],phase(54,64,6,-1),[1,1,1],58,-1,1);
   // Jacket front, lapels and two independently hinged sleeves.
   const left='192,235 222,222 230,213 250,244 269,293 274,332 267,356 260,365 252,369 229,366 198,358 206,311 201,296';
   const right='273,222 305,234 306,239 293,237 279,244 261,264 265,282 278,282 286,271 294,308 300,334 309,333 310,359 296,364 289,364 283,362 275,348 271,318 268,295';
   const leftSleeve='192,235 204,242 214,265 224,282 222,304 207,312 199,307 186,260';
   const forearm='199,287 216,274 257,262 264,296 207,312 199,309';
   const cuff='255,264 264,261 272,287 262,292';
   const colors=[blend(suit,accent,.16),tint(suit,.94)];
   // Keep the slate completely out of the jacket's UV islands. A folded
   // inner sleeve supports the two hands until the last hinged part opens.
   const arm=phase(55,74,6,1);
   if(arm>0){
     const elbow=hinge([302,236],[307,305],-(1-arm)*pi/2);
     fan('280,225 305,234 318,254 324,282 344,317 335,337 316,323 290,283 270,281',[303,275,3],tint(suit,.91),76,elbow,.21);
     line([306,247],[320,284],1.1,tint(suit,1.18),78,elbow)
   }
   const grip=phase(61,81,6,1);
   if(grip>0){
     const roll=hinge([263,263],[267,286],-(1-grip)*pi/2);
     const cradle=hinge([324,313],[329,328],-(1-grip)*pi/2);
     fan('262,264 278,247 294,239 307,243 311,249 302,256 302,268 291,274 282,271 276,283 265,282',[285,258,4],blend('#dcb693',ivory,.38),115,roll,.19);
     fan('319,315 327,306 341,303 355,307 355,322 340,331 329,328',[339,315,4],blend('#deb591',ivory,.36),82,cradle,.24)
   }
   for(let i=0;i<2;i++){
     let u=phase(60+i*2,74+i,7,i?1:-1);
     wing(i?right:left,[269,290],[272,341],u,colors[i],73+i*2,i?1:-1,2);
   }
   const sleeveOpen=phase(46,55,5,-1);
   wing(leftSleeve,[195,235],[214,264],sleeveOpen,blend(tc(accent2,.58),suit,coatMix),79,1);
   wing('302,239 320,266 336,312 325,332 309,320 300,292',[303,244],[304,311],phase(46,55,5,1),tint(blend(tc(accent2,.49),suit,coatMix),.81),76,-1);
   const elbow=phase(47,56,5,1);
   if(elbow>0){
     const paperArm=hinge([204,282],[210,311],-(1-elbow)*pi/2);
     const stock=blend(tc(accent2,.38),suit,coatMix);
     fan(forearm,[226,294,2],stock,82,a=>{const [x,y,z]=paperArm(a);return [x,y,z*.20]},.19);
     line([207,310],[259,294],.95,tint(stock,.77),84,paperArm)
   }
   wing(leftSleeve,[197,236],[207,311],phase(68,78,7,-1),suit,87,1,2);
   wing(forearm,[203,286],[209,310],phase(73,82,8,1),suit,94,1,2);
   wing(cuff,[255,264],[262,292],phase(76,82,8,-1),[1,1,1],98,1,1);
   const foil=['#e9be76','#ffa077','#b7e1dc','#c6bedf'];
   const edgeColor=blend(blend(metal,foil[answers[8]??0],q[8]*.66),foil[answers[11]??0],q[11]*.43);
   const lapel=phase(74,82,8,-1);
   wing('221,221 229,212 257,262 244,267 228,250 234,242 222,240',[229,213],[253,265],lapel,tint(suit,1.13),89,-1,2);
   // Personal foil lines travel with the parts and stay visible in the final print.
   if(lapel>0){
     const end=mid([228,250],[244,267],lapel);
     line([228,250],end,.9,edgeColor,96);
     line([222,240],mid([222,240],[234,242],lapel),.95,edgeColor,96)
   }
   const pockets=phase(82,87,9,-1);
   if(pockets>0){
     let po=[213,321],pb=[244+v(9)*2*pockets,325],X=mid(po,pb,pockets);
     // Three layers of folded pocket silk, tucked behind the welt.
     const silk=blend(accent,foil[answers[1]??0],.67);
     for(let n=0;n<3;n++){
       const x=216+n*6, y=320.5+.125*(x-213), height=5+(n===1?4:0)+4*h(n+2);
       const a=[x,y],b=[x+9,y+1.12],point=[x+5+3*v(1),y-height];
       const pleat=hinge(a,b,-(1-pockets)*pi/2);
       panel([a,b,point],tint(silk,1-.12*n),90+n*2,pleat);
       panel([a,mid(a,b),point],tint(silk,1.17-.11*n),91+n*2,pleat);
     }
     line(po,X,2,'#442f38',97);line([213,320],[X[0],X[1]-1],1.06,edgeColor,98);
     for(let i=0;i<3;i++){
       let b=[231+i*8,287-i*2.6],r=pockets*(1.45+h(8)*.8);
       fan([[b[0]-r,b[1]],[b[0],b[1]-r],[b[0]+r,b[1]],[b[0],b[1]+r]],b,edgeColor,99,null,.25)
     }
   }
   let corsage=P(87,90);
   if(corsage>0){
     const c=[216,247],num=4+(answers[10]??0);
     for(let i=0;i<num;i++){
       const rad=pi*2*i/num+h(11)*1.1,ray=(ang,r)=>[c[0]+r*Math.cos(ang)*corsage,c[1]+r*Math.sin(ang)*corsage];
       const end=ray(rad,9.8+(h(0)-.5)*3), ridge=ray(rad+.24,5.5);
       panel([c,end,ray(rad+.7,4.2)],tint(suit,.43),101);
       panel([c,end,ridge],tint(edgeColor,1.17),102);
       panel([c,ridge,ray(rad+.7,4.2)],tint(edgeColor,.79),103)
     }
   }
   // Closing signature: two cheeks, two forehead wings, then individual locks.
   // Unknown features have no front-facing primitives until answer 12.
   if(p>90){
     const brow=[278,85],bridge=[282,146],lip=[282,192],chin=[282,226];
     const cheekL=[[189,131],[194,109],[222,95],[250,76],brow,bridge,[285,184],lip,chin,[268,226],[222,202],[214,181],[200,176],[189,157]];
     const cheekR=[brow,[308,77],[325,97],[331,123],[325,154],[316,192],[305,211],[296,224],chin,lip,[285,184],bridge];
     const white=[1,1,1];
     for(let i=0;i<2;i++){
       let u=phase(90+i*.66,95.7+i*.61,11,i?1:-1);
       wing(i?cheekR:cheekL,brow,chin,u,white,149+i,i?-1:1,1)
     }
     wing('189,135 186,113 203,79 224,88 227,125 219,141 216,160 210,158 202,142',[223,91],[219,143],phase(91,96,11,-1),white,166,1,1);
     wing('207,177 214,178 216,191 211,190',[213,177],[215,189],P(92,96),white,169,1,1);
     wing('307,82 317,67 327,75 336,107 331,117 332,124 325,139 324,105',[313,77],[325,133],phase(92,96.6,11,1),white,163,-1,1);
     const hair=[
       '183,111 194,82 200,69 240,47 286,47 309,66 296,79 276,62 214,76 253,74 224,99',
       '212,76 275,59 294,75 309,66 326,75 309,83 303,94 290,101 256,91 235,89',
       '216,76 248,71 278,80 290,101 274,88 247,115 261,87 252,82 224,100 187,110'
     ];
     for(let i=0;i<hair.length;i++){
       const axes=[[[210,103],[295,75]],[[218,76],[315,83]],[[210,88],[282,79]]][i];
       wing(hair[i],...axes,phase(92+i*.64,96.7+i*.74,11,i%2?-1:1),white,179+i*7,-1,1)
     }
     // Palm, slate, then the narrow hinged clapstick.
     const board=phase(93.4,98.8,11,1);
     const slate='286,267 380,243 383,255 381,257 392,311 368,317 340,329 301,334';
     const hand='329,324 340,322 341,315 344,313 347,313 349,311 354,309 357,306 360,309 363,308 366,310 369,322 360,331 346,334 338,333';
     wing(slate,[288,268],[302,335],board,white,157,-1,1);
     wing(hand,[335,326],[355,321],phase(94,99,11,-1),white,197,1,1);
     let clap=P(95.1,100);
     if(clap>0){
       let a=[294,258],turn=(1-clap)*(.56+v(11)*.075),f=hinge(a,[321,242],(1-clap)*pi/2);
       const rotate=b=>{let [x,y,z]=f(b);return [a[0]+(x-a[0])*Math.cos(turn)-(y-a[1])*Math.sin(turn),a[1]+(x-a[0])*Math.sin(turn)+(y-a[1])*Math.cos(turn),z*.3]};
       panel('292,251 365,205 371,215 301,258',[1,1,1],191,rotate,1)
     }
     wing('261,264 276,247 279,244 294,238 309,242 311,245 307,249 296,247 307,260 300,274 295,275 286,270 278,281 266,281',[263,263],[268,282],phase(93.5,98.6,11,-1),white,208,1,1);
     // Small embossed foil detail on the slate, determined by the last choice.
     const end=P(97,100);
     if(end>0){
       const mark=[316,319],angle=v(11)*.71+h(12)*.65;
       const rays=4+answers[11];for(let i=0;i<rays;i++){const t=i*pi*2/rays+angle;
         const tip=(r,a)=>[mark[0]+r*end*Math.cos(a),mark[1]+r*end*Math.sin(a)];
         panel([mark,tip(i%2?4.1:6.1,t),tip(2.3,t+.86)],edgeColor,219)
       }
     }
   }
   this.geometry.setDrawRange(0,k);
   for(let b of Object.values(A))b.needsUpdate=true;
   this.renderer.render(this.scene,this.camera);
   this.stats={percent:p,triangles:k/3,flow,lean,shade,active:q.filter(v=>v>0).length,ink:suit,signature:p>90};
 }
 draw(...args){return this.render(...args)}
}
window.FoldSculpture=FoldArt;
window.createFoldEngine=async c=>new FoldArt(c).ready;
})();
