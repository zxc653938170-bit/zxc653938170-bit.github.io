import {group,loft,gem,facet,torus,rod,box,shade,pi,hairCap,fringe} from './geometry.mjs';
const white='#fff9e8',ink='#322432',gold='#dc9843';
function eyes(g,d,s){
  const {type,hair,femme,eyes,skin}=d;
  const wink=['INFP','ENFP','ISTP','ESFP'].includes(type);
  const b=group(g,'eye',s*.243,2.637,.555);
  b.rotation.y=s*.35;
  const browColor=type==='INFP'?'#777371':shade(hair,.58);
  const kind=['ENTJ','ESTJ','ESTP','ISTJ','INTJ'].includes(type)?1:-1;
  if(!wink){
    const size=femme?1.08:.9;
    gem(b,white,0,.002,0,.131*size,.086*size,.034,1);
    gem(b,eyes||'#513b2a',-.008*s,0,.026,.061*size,.078*size,.02,1);
    gem(b,'#2a2126',-.006*s,-.003,.043,.039*size,.056*size,.011,1);
    gem(b,white,-.022,.029,.057,.017,.019,.009);
    facet(b,ink,[[-s*.135*size,.019,.016],[-s*.065*size,.081,.026],[s*.055*size,.092,.035],[s*.155*size,.046,.016],[s*.07*size,.062,.047],[-s*.056*size,.061,.047]],.009,.012);
  }else{
    for(const k of [-1,1])rod(b,ink,[k*.104,0,.015],[0,.045,.034],.014,.02,6);
  }
  facet(b,browColor,[[-s*.137,.157-.035*kind,.009],[-s*.08,.194-.028*kind,.018],[s*.076,.201+.016*kind,.004],[s*.148,.156+.018*kind,-.012],[s*.048,.162+.013*kind,.013],[-s*.123,.125-.035*kind,.019]],.024,.02);
  if(femme||wink)gem(b,shade('#e08c77',type==='ESFP'?.63:1.12),s*.109,-.137,-.024,.08,.036,.018,1);
  if(['INFP','INTP','ENTJ','ISFP'].includes(type)){
    const frame=type==='ENTJ'?'#8f8373':'#2f2728';
    const t=type==='ENTJ'?.011:.024;
    if(type==='INTP'||type==='ISFP'){
      if(type==='ISFP')box(b,'#332d36',0,0,.067,.351,.225,.041);
      for(const k of [-1,1]){
        box(b,frame,0,k*.116,.093,.366,.039,.026);
        box(b,frame,k*.173,0,.093,.031,.237,.034);
      }
      if(type==='ISFP')facet(b,'#575059',[[-.14,.09,.097],[-.03,.09,.097],[-.129,-.067,.097]],.002,.005);
    }else{
      const lens=torus(b,frame,0,.003,.078,.181,t,16);lens.scale.y=.89;
    }
    rod(g,frame,[.446*s,2.67,.533],[.69*s,2.65,.026],t*.8);
    if(s===1)rod(g,frame,[-.117,2.659,.67],[.117,2.659,.67],t);
  }
}
function smile(g,d){
  const {type,femme,skin}=d;
  const happy=['ESFP','ENFP','ENFJ','ENTP','ISTP'].includes(type);
  const w=happy?.192:.144,z=.522;
  const hue=femme?'#ab3a3b':'#783c30';
  const y=2.336;
  facet(g,happy?'#6a302c':hue,[[-w,y+.027,z-.034],[0,y+.003,z+.019],[w,y+.027,z-.034],[w*.63,y-(happy?.091:.028),z-.022],[0,y-(happy?.12:.04),z-.006],[-w*.63,y-(happy?.091:.028),z-.022]],.019,.02);
  if(happy)facet(g,white,[[-w*.87,y+.01,z-.01],[0,y-.002,z+.033],[w*.87,y+.01,z-.01],[w*.57,y-.04,z+.006],[0,y-.05,z+.033],[-w*.57,y-.04,z+.006]],.011,.009);
  if(['INFP','ENTJ','ESTJ','ISFP'].includes(type)){
    const c=type==='INFP'?'#f5f1e7':type==='ENTJ'?'#a99e92':'#392825';
    const fw=type==='INFP'?.344:.231;
    facet(g,c,[[-fw,2.258,.409],[-fw*.55,2.222,.456],[0,2.212,.478],[fw*.55,2.222,.456],[fw,2.258,.409],[fw*.68,2.079,.396],[0,2.017,.371],[-fw*.64,2.079,.396]],.073,.127);
    for(const s of [-1,1]){
      facet(g,shade(c,.93),[[0,2.432,.585],[s*.172,2.408,.525],[s*fw*.827,2.322,.464],[s*.166,2.349,.527],[0,2.377,.579]],.03,.045);
      if(type==='INFP'||type==='ENTJ')facet(g,c,[[s*.623,2.553,.109],[s*.497,2.267,.292],[s*.239,2.103,.411],[s*.133,2.157,.471],[s*.382,2.32,.405]],.079,.081);
    }
  }
}
function braid(g,c,x,y,z,s,n=7){
  for(let i=0;i<n;i++){
    const a=i/n,xx=x+s*(.11*Math.sin(a*pi)+.031*(i%2)),yy=y-i*.136;
    const link=gem(g,shade(c,i%2?1:.79),xx,yy,z,.107-a*.04,.16,.099-a*.04);
    link.rotation.z=(i%2?1:-1)*.35;
  }
  const end=y-(n-1)*.136;
  rod(g,'#366560',[x+s*.048,end-.047,z],[x+s*.04,end-.105,z],.067);
  gem(g,c,x+s*.051,end-.17,z,.074,.134,.064);
}
function coiffure(g,d){
  const {type,hair:c}=d;
  const long=['INFJ','ESFJ'].includes(type),parted=['INFP','ISFJ','INFJ','ENFP'].includes(type);
  if(type==='ESTJ')return;
  if(type==='ENTJ'){
    loft(g,c,[[2.48,.604,.388,0,-.211],[2.975,.641,.434,0,-.204],[3.25,.526,.366,0,-.182],[3.397,.307,.253,0,-.138]],12);
    return;
  }
  hairCap(g,c);
  if(type==='ESFP'){
    // Shoulder-length curls sit behind the fedora and frame the face.
    loft(g,c,[[2.02,.39,.225,0,-.258],[2.25,.51,.272,0,-.267],[2.61,.555,.304,0,-.259],[2.96,.553,.276,0,-.246],[3.2,.43,.21,0,-.205]],12);
  }
  for(const s of [-1,1]){
    facet(g,shade(c,.85),[[s*.62,2.581,.219],[s*.49,3.167,.446],[s*.703,3.132,.223],[s*.73,2.908,.063]],.094,.15);
    if(type==='ESFP'){
      for(let j=0;j<4;j++){
        const y=2.92-j*.215,x=s*(.59+(j%2)*.035),z=.05-(j%2)*.052;
        const curl=gem(g,shade(c,j%2?1:.79),x,y,z,.128,.177,.119,1);
        curl.rotation.z=s*(j%2?-.24:.31);
      }
      facet(g,c,[[s*.47,3.24,.436],[s*.61,3.31,.344],[s*.71,2.99,.274],[s*.61,2.78,.345],[s*.49,2.96,.431]],.078,.083);
    }else if(parted){
      const h=type==='ISFJ'?.04:0;
      facet(g,c,[[-.071*s,3.426,.24],[s*.346,3.399,.342],[s*.65,3.126,.394],[s*.655,2.827,.324],[s*.439,2.976+h,.527],[s*.069,3.206,.539]],.158,.11);
      facet(g,shade(c,1.15),[[s*.072,3.186,.534],[s*.16,3.404,.31],[s*.523,3.224,.476],[s*.391,3.087,.586]],.071,.035);
    }else{
      for(let j=0;j<3;j++){
        const f=fringe(g,shade(c,[1,1.18,.87][j]),s,j);
        f.position.y+=type==='ESFJ'?-.047:.049;
        f.rotation.z=.012*s;
        if(['INTJ','ENTP','ISFP'].includes(type))f.position.x-=.06;
      }
    }
    if(long){
      const w=type==='INFJ'?.196:.239;
      loft(g,shade(c,s>0?.96:1.09),[[1.812,.076,.133,s*.595,-.04],[1.996,w,.274,s*.562,-.039],[2.212,w*.72,.288,s*.624,-.037],[2.55,w,.392,s*.611,-.053],[2.921,w*.84,.407,s*.569,-.063],[3.193,w*.73,.318,s*.5,-.047]],8);
      facet(g,c,[[s*.589,2.897,.318],[s*.753,2.641,.216],[s*.698,2.253,.304],[s*.567,2.093,.26],[s*.522,2.321,.302]],.094,.155);
      facet(g,shade(c,1.05),[[s*.681,2.328,.219],[s*.732,2.062,.145],[s*.6,1.792,.284],[s*.493,2.001,.317]],.078,.127);
    }
    if(type==='ENFP'){
      gem(g,c,s*.714,3.13,-.218,.231,.184,.201);
      gem(g,'#286050',s*.654,3.178,-.151,.119,.132,.179);
      braid(g,c,.834*s,3.052,-.24,s,9);
    }
  }
  if(long||type==='ISFJ'){
    loft(g,shade(c,.89),[[type==='ISFJ'?2.27:1.877,.545,.273,0,-.338,a=>.049*Math.cos(a*4)],[2.24,.68,.337,0,-.32],[2.838,.669,.373,0,-.313],[3.235,.529,.315,0,-.262]],13);
  }
  if(type==='ISFJ'){
    gem(g,c,-.527,2.171,.077,.176,.248,.188);
    braid(g,c,-.431,2.082,.232,-1,6);
  }
  if(['INTJ','ISFP','ENTP','ISTJ','ENFJ','ESTP'].includes(type)){
    const high=type==='ISFP'?.119:0;
    for(let i=0;i<3;i++){
      const x=-.196+i*.21;
      facet(g,shade(c,1+i*.09),[[x-.304,3.513+high-.086*i,.265],[x+.071,3.534+high-.054*i,.126],[x+.172,3.374,.454],[x-.104,3.176,.57]],.11,.163);
    }
  }
  if(type==='ESFP'){
    for(const s of [-1,1]){
      const curl=[[s*.35,3.14,.49],[s*.37,2.95,.56],[s*.42,2.81,.59],[s*.4,2.68,.61],[s*.37,2.57,.59],[s*.39,2.47,.56]];
      for(let i=0;i<curl.length-1;i++)rod(g,c,curl[i],curl[i+1],.026-i*.001,.023-i*.001,6);
    }
    const hat=group(g,'black-fedora',-.035,3.22,.006);
    hat.rotation.z=-.105;
    hat.scale.y=.78;
    loft(hat,'#17191d',[[.085,.53,.39],[.105,.64,.47],[.145,.65,.48],[.175,.53,.40],[.195,.46,.35]],20);
    loft(hat,'#24262b',[[.155,.425,.325],[.205,.445,.342],[.32,.438,.337],[.58,.35,.281],[.735,.13,.13]],20);
    loft(hat,'#34353a',[[.285,.446,.344],[.325,.439,.338]],20);
  }
}
export function head(root,d){
  const {skin,femme,type}=d;
  const g=group(root,'head');
  loft(g,skin,[[2.013,.139,.174,0,.065],[2.096,.339,.319,0,.06],[2.296,.535,.474,0,.031],[2.535,.64,.564,0,.017],[2.799,.654,.59],[3.039,.605,.555],[3.238,.48,.445],[3.37,.289,.295],[3.406,.077,.121]],16);
  for(const s of [-1,1]){
    gem(g,shade(skin,.89),s*.648,2.56,.013,.112,.164,.127,1);
    gem(g,shade(skin,.68),s*.684,2.55,.097,.058,.093,.045);
    if(femme&&type!=='ISFJ'){
      const e=torus(g,gold,s*.677,2.377,.12,.054,.015,7);e.scale.y=1.36;
    }
    eyes(g,d,s);
  }
  facet(g,skin,[[0,2.732,.607],[-.087,2.486,.586],[0,2.449,.613],[.085,2.489,.588]],femme?.072:.105,.074);
  smile(g,d);coiffure(g,d);
  g.rotation.y={INTJ:-.086,ENFP:.098,INFP:.047,ESFJ:-.049,ENTP:-.072,ISFP:.072}[type]||0;
  return g;
}
