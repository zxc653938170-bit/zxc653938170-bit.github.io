import {T,group,loft,gem,mesh,facet,torus,rod,box,shade,pi} from './geometry.mjs';
const paper='#fff1d3',coal='#302b35',honey='#e1a94c',wood='#8e5333';
function mic(p,x,y,z,a){
  const g=group(p,'microphone',x,y,z);g.rotation.z=a;
  rod(g,coal,[0,-.225,0],[0,.206,0],.043,.059,9);
  rod(g,honey,[0,.133,0],[0,.162,0],.061);
  gem(g,'#776f6d',0,.249,0,.099,.117,.099,1);
  rod(g,'#413e42',[0,.235,0],[0,.258,0],.102,.102,12);
}
function writing(p,type){
  const pad=type==='INFP',g=group(p,pad?'sketchpad':'book',.205,1.266,.558);
  g.rotation.x=pad?-.693:-1.03;g.rotation.z=.14;
  if(pad){
    box(g,'#775743',0,0,0,.561,.463,.047);
    box(g,'#faeacc',0,0,.027,.539,.442,.056);
    for(let k=-3;k<=3;k++)torus(g,coal,k*.073,.209,.016,.044,.01,10).rotation.y=pi/2;
    for(let i=0;i<2;i++)facet(g,'#7d9184',[[.027-i*.088,-.092,.059],[.091-i*.074,.021,.059],[.187-i*.076,-.054,.059]],.003,.002);
  }else{
    for(const s of [-1,1]){
      const leaf=group(g,'page');leaf.rotation.y=-s*.35;
      box(leaf,'#78402e',s*.192,0,0,.384,.469,.046);
      box(leaf,paper,s*.184,.004,.042,.361,.441,.069);
      for(let j=-2;j<3;j++)box(leaf,'#ceab77',s*.181,j*.061,.079,.243,.009,.002);
    }
    box(g,'#aa473b',.055,-.142,.103,.033,.318,.01);
  }
  const pen=group(p,'pen',-.205,1.566,.602);pen.rotation.z=.846;
  rod(pen,pad?'#daa23e':'#203934',[0,-.209,0],[0,.273,0],.024);
  rod(pen,honey,[0,-.289,0],[0,-.204,0],.002,.027);
  rod(pen,pad?'#bd5755':honey,[0,.264,0],[0,.324,0],.027);
  rod(pen,coal,[0,.235,0],[0,.256,0],.027);
}
function instrument(p,keytar){
  const g=group(p,keytar?'keytar':'guitar',-.219,1.214,.499);
  g.rotation.z=.47;
  box(g,coal,.702,0,.002,.834,.139,.104);
  box(g,wood,1.135,0,0,.237,.197,.11);
  for(const s of [-1,1])for(let i=0;i<3;i++)gem(g,'#e2dcc3',1.06+.071*i,s*.119,.007,.024,.037,.022);
  if(keytar){
    box(g,coal,-.087,0,0,1.078,.438,.177);
    for(let j=0;j<14;j++){
      box(g,paper,-.538+.065*j,.031,.097,.059,.265,.026);
      if(j%7!==2&&j%7!==6)box(g,'#282632',-.504+.065*j,.089,.122,.031,.155,.025);
    }
    for(let j=0;j<4;j++)box(g,j===1?'#ea8853':'#857c76',-.51+j*.112,-.15,.103,.078,.047,.023);
  }else{
    for(const [x,r] of [[-.203,.33],[.129,.26]]){
      const body=rod(g,wood,[x,0,-.132],[x,0,.104],r,r,16);
      body.name='resonator';
      rod(g,'#e1a557',[x,0,.102],[x,0,.125],r*.986,r*.986,16);
    }
    rod(g,'#3b261c',[.045,0,.124],[.045,0,.133],.118,.118,14);
    torus(g,'#f6cd7a',.045,0,.137,.126,.008);
    box(g,'#523326',-.244,0,.138,.061,.188,.017);
    for(let j=-2;j<=2;j++)rod(g,paper,[-.249,j*.021,.15],[1.105,j*.014,.073],.003,.003,4);
  }
  rod(p,'#543932',[.292,1.819,.167],[.222,1.438,.413],.039);
  rod(p,'#543932',[.291,1.84,.16],[.291,1.78,-.18],.045);
  rod(p,'#543932',[.291,1.78,-.19],[-.406,1.032,-.25],.053);
}
function basket(p){
  const g=group(p,'harvest',.117,1.014,.544);
  loft(g,'#c4884c',[[-.203,.329,.23],[.109,.472,.305]],16);
  for(let i=0;i<5;i++)rod(g,i%2?'#976130':'#d59f5e',[0,-.189+i*.064,0],[0,-.161+i*.064,0],.353+i*.027,.367+i*.027,16).scale.z=.695;
  for(let i=0;i<14;i++){
    const a=i*pi/7;
    rod(g,'#e1ac6e',[.337*Math.cos(a),-.182,.244*Math.sin(a)],[.462*Math.cos(a),.112,.33*Math.sin(a)],.012);
  }
  mesh(g,new T.TorusGeometry(.385,.027,6,16,pi),'#ae7538',0,.081,0);
  for(let j=0;j<7;j++){
    const x=(j-3)*.111,h=.327+.097*Math.cos(j*3);
    const leaf=gem(g,j%2?'#65904a':'#426e47',x,.149,.131*Math.sin(j*4),.092,h*.58,.102,1);
    leaf.rotation.z=-x*1.94;
  }
}
export function prop(p,type){
  switch(type){
    case 'INTJ':{
      const g=group(p,'slate',.114,1.28,.567);g.rotation.z=.111;
      box(g,coal,0,0,0,.86,.517,.069);
      for(let j=-1;j<=1;j++)box(g,paper,0,-.061+j*.101,.04,.72,.012,.011);
      for(let j=-1;j<=1;j++)box(g,paper,j*.21,-.109,.043,.011,.117,.011);
      for(let j=0;j<2;j++){
        const strip=group(g,'clapper',-.43,.213+j*.099,.01);
        strip.rotation.z=.39*j;
        box(strip,coal,.43,0,0,.86,.094,.07);
        for(let i=0;i<6;i++)box(strip,paper,.085+i*.138,0,.042,.067,.08,.01,-.48);
      }
      break;
    }
    case 'INTP':{
      const ring=group(p,'saturn',.724,1.891,.286);
      ring.rotation.z=.243;ring.rotation.x=.2;
      gem(ring,'#d29b5b',0,0,0,.216,.211,.216,1);
      for(let i=0;i<3;i++)torus(ring,i===1?'#d39753':paper,0,0,0,.314+.036*i,.018).rotation.x=pi/2;
      rod(ring,'#f5d7a7',[0,.029,0],[0,.071,0],.213,.202,14);break;
    }
    case 'ENTJ':{
      const phone=group(p,'phone',.684,1.669,.357);phone.rotation.z=-.074;
      box(phone,coal,0,0,0,.259,.476,.057);
      box(phone,'#50737f',0,.004,.031,.214,.353,.011);
      box(phone,'#ded1ba',0,.208,.033,.066,.011,.011);
      gem(phone,'#ddd4bf',0,-.203,.033,.018,.018,.005);
      break;
    }
    case 'ENTP':mic(p,-.611,1.536,.445,-.447);break;
    case 'INFP':case 'INFJ':writing(p,type);break;
    case 'ENFJ':mic(p,-.274,1.375,.487,-.189);box(p,paper,-.126,1.413,.542,.421,.224,.034,-.077);break;
    case 'ENFP':mic(p,-.672,2.004,.548,-.951);break;
    case 'ISTJ':{
      const paddle=group(p,'paddle',-.826,1.258,.432);
      paddle.rotation.z=.784;
      rod(paddle,wood,[0,-.184,0],[0,.184,0],.046);
      rod(paddle,'#e8b269',[0,.279,-.038],[0,.279,.019],.209,.209,13);
      rod(paddle,'#be3938',[0,.279,.018],[0,.279,.041],.201,.201,13);
      gem(p,paper,.399,1.451,.503,.083,.083,.083,1);break;
    }
    case 'ISFJ':basket(p);break;
    case 'ESTJ':{
      const ball=group(p,'basketball',-.607,.973,.371);
      gem(ball,'#df6a2a',0,0,0,.313,.313,.313,2);
      for(let i=0;i<3;i++)torus(ball,'#58332a',0,0,0,.312,.011,24).rotation.y=(i+1)*pi/4;
      torus(ball,'#58332a',0,0,0,.312,.011,24).rotation.x=pi/2;
      ball.rotation.z=.295;break;
    }
    case 'ESFJ':case 'ISFP':instrument(p,type==='ISFP');break;
    case 'ISTP':break;
    case 'ESTP':{
      const ball=group(p,'football',-.443,.269,.287);
      gem(ball,'#fffbea',0,0,0,.277,.277,.277,2);
      const ico=new T.IcosahedronGeometry(1,0).attributes.position,seen=new Set();
      for(let i=0;i<ico.count;i++){
        const v=new T.Vector3().fromBufferAttribute(ico,i),k=v.toArray().join(',');
        if(seen.has(k))continue;seen.add(k);
        rod(ball,coal,v.clone().multiplyScalar(.241).toArray(),v.clone().multiplyScalar(.279).toArray(),.113,.089,5);
      }break;
    }
    case 'ESFP':break;
  }
}
