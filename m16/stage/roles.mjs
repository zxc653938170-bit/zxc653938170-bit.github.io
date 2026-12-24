import {T,V,pi,group,rod,box,loft,gem,facet,shade,shoe} from './geometry.mjs';
import {head} from './heads.mjs';
import {prop} from './props.mjs';
const ivory='#fff8ea',ink='#2a2832',brown='#533a30',gold='#e8b560',navy='#223e59';
const types={
 // Jacket, trousers, hair, shoes, skin, eye colour. Coordinates are relative to the common standing blank.
 INTJ:['#733651','#42273e','#be874f','#362232','#e9b48f','#2b5871'],
 INTP:['#765883','#393548','#272831',brown,'#e5ac83'],
 ENTJ:['#382335','#304769','#b7b2a7',ivory,'#d8a17a'],
 ENTP:['#77498e','#533861','#252334',ink,'#e5ac85'],
 INFJ:['#217558','#273e39','#e2ae52','#264339','#f5c5a1','#386b7a'],
 INFP:['#a7a88e','#3b3e45','#f3eee0',brown,'#edb28c'],
 ENFJ:['#87c8ae','#7eb59e','#272433',ivory,'#e8b692'],
 ENFP:['#16815c','#147252','#50342c','#183e3d','#edb48d'],
 ISTJ:['#1c78aa','#224a77','#211f2a','#20689c','#e8b088'],
 ISFJ:['#74acd0','#a9d5ec','#292837','#305b76','#efbc98'],
 ESTJ:['#146f86','#13627b','#432d22','#185f73','#925a3e'],
 ESFJ:['#5eafc4','#7fc6d1','#d9aa62','#5492a8','#f6c6a8','#406680'],
 ISTP:['#ebab43','#d79739','#2c2832',brown,'#da996e'],
 ISFP:['#edaa2d','#302d36','#282931','#312f39','#df9e73'],
 ESTP:['#edbb31','#e8ad2b','#312526',ink,'#c6815b'],
 ESFP:['#c9963d','#24252a','#17181d','#17181d','#dcae8b','#26232a']
};
const arms={
 // Each arm is shaped individually: elbow and palm. Negative x is the character's right.
 INTJ:[[-.598,1.303,.182],[-.322,1.58,.579],[.563,1.201,.063],[.38,1.117,.503]],
 INTP:[[-.552,1.307,.012],[-.549,.974,.138],[.591,1.343,.042],[.713,1.584,.29]],
 ENTJ:[[-.55,1.332,0],[-.555,.97,.1],[.665,1.291,.084],[.745,1.556,.336]],
 ENTP:[[-.659,1.204,.146],[-.611,1.536,.445],[.67,1.282,.051],[.711,1.627,.308]],
 INFJ:[[-.521,1.274,.121],[-.204,1.545,.564],[.557,1.277,.129],[.463,1.241,.516]],
 INFP:[[-.536,1.294,.174],[-.213,1.561,.587],[.56,1.312,.16],[.474,1.305,.564]],
 ENFJ:[[-.544,1.201,.171],[-.264,1.38,.475],[.675,1.435,.085],[1.02,1.622,.162]],
 ENFP:[[-.74,1.619,.126],[-.688,1.974,.525],[.651,1.317,.09],[.918,1.098,.28]],
 ISTJ:[[-.605,1.322,.166],[-.811,1.248,.41],[.679,1.307,.16],[.397,1.344,.494]],
 ISFJ:[[-.527,1.264,.12],[-.206,1.214,.473],[.594,1.356,.207],[.313,1.39,.554]],
 ESTJ:[[-.801,1.357,.143],[-.847,.963,.50],[.582,1.233,.071],[.611,.943,.139]],
 ESFJ:[[-.617,1.344,.138],[-.299,1.245,.674],[.671,1.336,.099],[.412,1.534,.511]],
 ISTP:[[-.757,1.458,.037],[-1.021,1.734,.226],[.759,1.456,.024],[1.017,1.741,.237]],
 ISFP:[[-.619,1.305,.151],[-.31,1.201,.645],[.686,1.322,.179],[.419,1.538,.505]],
 ESTP:[[-.727,1.347,.016],[-.406,1.128,.182],[.732,1.341,.007],[.407,1.13,.193]],
 ESFP:[[-.68,2.38,.26],[-.61,3.34,.49],[.57,1.38,.11],[.32,1.17,.39]]
};
const mid=(a,b,t)=>V(...a).lerp(V(...b),t).toArray();
const pair=fn=>{for(const s of [-1,1])fn(s);};
function limbs(p,d){
 const {type,coat,skin}=d;
 const bare=['ESFJ','ESTJ'].includes(type),sport=['ISTJ','ESTP'].includes(type);
 pair(s=>{
   const [b,c]=arms[type].slice(s===-1?0:2);
   const a=[s*(d.femme?.36:.397),1.69,0];
   const open=(s===1&&['ENFP','INTP','ENFJ'].includes(type))||type==='ISTP'||(type==='ESFP'&&s<0);
   const w=bare?.104:d.femme?.121:.137;
   const g=group(p,(s===1?'left':'right')+'-arm');
   rod(g,bare?skin:coat,a,b,w*1.19,w);
   gem(g,bare?skin:coat,...a,w*1.14,w*1.16,w*1.2,1);
   if(sport){
     rod(g,skin,mid(a,b,.46),b,.107,.094);
     rod(g,coat,a,mid(a,b,.56),.153,.148);
     rod(g,type==='ESTP'?'#216154':navy,mid(a,b,.52),mid(a,b,.61),.153,.152);
   }
   const sleeved=!bare&&!sport;
   gem(g,sleeved?coat:skin,...b,w*1.01,w*1.01,w*1.01,1);
   rod(g,sleeved?coat:skin,b,mid(b,c,.94),w,type==='ISFJ'?.2:w*.83);
   if(sleeved)rod(g,['ISTP','ENFJ','ENTP','INTJ','INFJ'].includes(type)?ivory:shade(coat,.8),mid(b,c,.641),mid(b,c,.83),type==='ISFJ'?.205:w*1.05,type==='ISFJ'?.213:w*1.02);
   if(type==='ISFJ')facet(g,coat,[b,mid(b,c,.76),[s*.425,.921,.287],[s*.563,.997,.189]],.058,.069);
   const hand=group(g,'hand',...c);
   const glove=type==='ESFP'&&s<0;
   const handColor=glove?ivory:skin;
   gem(hand,handColor,0,0,0,.106,open?.075:.107,.093,1);
   if(open)hand.rotation.z=type==='ESFP'&&s<0?.72:s*.336;
   const fingers=type==='ENTP'&&s===1;
   for(let i=0;i<4;i++){
     if(open)rod(hand,handColor,[s*.056,.003,.062-i*.039],[s*(.155+Math.sin(i)*.032),.04,.068-.044*i],.024,.016,6);
     else if(fingers&&i===0)rod(hand,handColor,[0,.046,.016],[.033,.246,.026],.039,.023);
     else if(!['INFJ','INFP'].includes(type)||s>0)rod(hand,handColor,[-.064,.062-i*.04,.061],[.049,.059-i*.04,.077],.022,.023,6);
   }
   gem(hand,glove?'#e6dece':shade(skin,1.06),-s*.067,.047,.053,.049,.076,.059,1);
   if(type==='ESFP'&&s<0){
     const bandA=mid(b,c,.16),bandB=mid(b,c,.23);
     rod(g,ivory,bandA,bandB,.144,.142,8);
   }
 });
}
function clothes(g,d){
 const {type,coat,pants,skin,femme}=d;
 const sport=['ESTP','ESTJ','ISTJ'].includes(type),shirt=['INTJ','ENTP','INFJ','ENFJ','ESFP'].includes(type);
 const w=femme?.357:.415;
 const waist=femme?.299:.395;
 const hem=type==='ENFP'?1.236:type==='ESFP'?1.238:.945;
 loft(g,skin,[[1.79,.169,.157],[2.173,.164,.163]]);
 if(type==='ESFP'){
   loft(g,coat,[[1.205,.317,.228],[1.28,.365,.273],[1.52,.433,.302],[1.756,.388,.251],[1.874,.203,.154]],12);
 }else{
   loft(g,coat,[[hem,w+.039,.269],[1.237,waist,.236],[1.542,w+.02,.283],[1.768,w+.014,.232],[1.881,.166,.133]]);
 }
 if(type==='ENFP'){
   loft(g,skin,[[1.02,.309,.23],[1.417,.319,.215]]);
   box(g,shade(ink,.93),0,1.418,.259,.25,.322,.054);
   loft(g,'#152b29',[[1.873,.174,.164],[1.927,.174,.164]]);
 }
 if(shirt){
   facet(g,ivory,[[-.167,1.88,.166],[0,1.80,.252],[.167,1.88,.166],[0,1.31,.319]],.05,.049);
   if(type==='INTJ'){
     facet(g,'#b281a2',[[0,1.795,.323],[.059,1.663,.33],[0,1.307,.356],[-.068,1.667,.33]],.018);
   }
   pair(s=>{
     if(type==='ESFP'){
       facet(g,ivory,[[-.105,1.79,.293],[0,1.868,.278],[.105,1.79,.293],[0,1.283,.304]],.022,.027);
       const x=s*.183;
       facet(g,'#d8ad60',[[x,1.865,.249],[s*.394,1.744,.228],[s*.281,1.302,.286],[s*.065,1.291,.327]],.032,.035);
       facet(g,'#b78638',[[s*.379,1.733,.185],[s*.433,1.676,.199],[s*.318,1.287,.275],[s*.279,1.301,.286]],.019,.024);
       for(let j=0;j<4;j++){
         const y=1.755-j*.108;
         gem(g,'#e9c77e',s*.245,y,.323,.033,.033,.025,1);
         rod(g,'#e9c77e',[s*.282,y-.012,.315],[s*.34,y+.015,.29],.012,.012,5);
       }
       rod(g,'#f0d99e',[s*.341,1.8,.238],[s*.379,1.69,.219],.024,.024,6);
       return;
     }
     facet(g,shade(coat,.96),[[s*.018,hem,.297],[s*(w-.08),hem+.056,.204],[s*(w-.054),1.648,.156],[s*.243,1.79,.192],[s*.004,1.305,.338]],.04,.051);
     facet(g,type==='ESFP'?ink:shade(coat,1.33),[[s*.151,1.894,.179],[s*.308,1.776,.212],[s*.238,1.714,.273],[s*.321,1.679,.239],[s*.047,1.383,.366]],.04,.045);
     facet(g,shade(coat,.77),[[s*.128,1.146,.331],[s*.34,1.202,.238],[s*.34,1.139,.238],[s*.153,1.106,.331]],.018);
   });
   for(let j=0;j<2;j++)gem(g,type==='ESFP'?gold:shade(coat,.52),.028,1.14+.132*j,.35,.03,.03,.024,1);
 }
 if(type==='INFP'){
   loft(g,'#6d875a',[[.688,.452,.322],[1.07,.451,.288],[1.264,.406,.253],[1.612,.371,.29]]);
   box(g,'#7c9563',0,1.028,.295,.407,.257,.041);
   for(const s of [-1,1]){
     rod(g,'#627954',[s*.266,1.557,.207],[s*.236,1.853,.122],.04);
     rod(g,'#627954',[s*.236,1.853,.122],[s*.247,1.851,-.14],.04);
     rod(g,'#627954',[s*.247,1.851,-.14],[-s*.283,1.262,-.28],.042);
     gem(g,gold,s*.26,1.576,.249,.044,.044,.036);
   }
 }
 if(type==='ISFJ'){
   pair(s=>facet(g,s>0?'#d3e5ed':'#a6d2e7',[[s*.16,1.91,.128],[s*.254,1.813,.202],[-s*.113,1.339,.324],[0,1.353,.331]],.061));
   loft(g,'#3e7599',[[1.144,.381,.275],[1.272,.378,.269]]);
 }
 if(type==='INTP'||type==='ISFP'){
   const hood=type==='ISFP';
   gem(g,shade(coat,.88),0,1.654,-.266,.426,.316,.203,1);
   if(hood)box(g,ink,0,1.343,.236,.278,.797,.103);
   for(const s of [-1,1]){
     facet(g,shade(coat,1.16),[[s*.051,1.622,.343],[s*.152,1.925,.224],[s*.381,1.756,.184],[s*.157,1.496,.326]],.048);
     if(hood)rod(g,ivory,[s*.204,1.703,.333],[s*.227,1.46,.338],.011);
   }
   if(!hood)box(g,'#b6a0be',0,1.342,.277,.031,.772,.026);
 }
 if(type==='ENTJ')loft(g,coat,[[1.786,.224,.167],[1.979,.208,.185]]);
 if(type==='ISTP'){
   loft(g,'#c88930',[[1.803,.218,.167],[1.953,.215,.187]]);
   for(let i=0;i<4;i++){
     const y=1.193+i*.163;
     box(g,'#81462c',0,y,.292,.219,.026,.027);
     for(const s of [-1,1])gem(g,'#f2c876',s*.115,y,.292,.034,.034,.025);
   }
 }
 if(type==='ESFP'){
   for(let j=0;j<4;j++){
     const y=1.345+j*.125;
     rod(g,'#b88638',[-.36,y,.105],[-.25,y,.224],.014,.014,6);
     rod(g,'#b88638',[.36,y,.105],[.25,y,.224],.014,.014,6);
   }
   for(const s of [-1,1]){
     gem(g,'#d8b773',s*.39,1.835,.168,.058,.037,.037);
     rod(g,'#d8b773',[s*.28,1.84,.242],[s*.39,1.79,.199],.018,.012,6);
   }
   rod(g,'#dfc98e',[-.21,1.886,.185],[.21,1.886,.185],.018,.018,6);
 }
 if(sport||type==='ESFJ'){
   const trim=type==='ESTP'?'#195645':type==='ESTJ'?gold:type==='ISTJ'?navy:'#aedce0';
   pair(s=>{
     rod(g,trim,[s*.182,1.864,.136],[0,1.707,.277],.026);
     if(type==='ESTJ')rod(g,trim,[s*.354,1.796,.14],[s*.421,1.351,.068],.027);
   });
 }
}
function legs(g,d){
 const {type,pants,boots,skin}=d;
 const skirt=['INFJ','ESFJ','ISFJ'].includes(type),short=['ENFP','ESTJ','ESTP','ISTJ'].includes(type),wide=['ISTP','ISTJ'].includes(type);
 const bare=short||skirt,heel=['ENFP','ESFJ'].includes(type);
 const span=wide?.699:type==='ENFP'?.433:type==='INFJ'?.177:['ISFP','ESTJ','ESFP','ESFJ'].includes(type)?.332:.245;
 loft(g,pants,[[.824,.341,.211],[.982,.369,.254],[1.105,.316,.241]]);
 if(skirt){
   if(type==='INFJ')loft(g,pants,[[.609,.359,.232],[.964,.387,.244],[1.097,.326,.223]]);
   if(type==='ISFJ'){
     loft(g,pants,[[.067,.648,.474],[.828,.453,.344],[1.095,.389,.268]],16);
     loft(g,d.coat,[[.443,.597,.45,0,0,a=>.074*Math.cos(a*2)],[1.185,.379,.264]],16);
   }
   if(type==='ESFJ')loft(g,d.coat,[[.737,.497,.371,0,0,a=>.049*Math.sin(a*6)],[1.092,.301,.228]],18);
 }
 pair(s=>{
   const raised=type==='ESTP'&&s<0;
   const x=raised?-.443:s*span,y=raised?.531:0,z=raised?.278:0;
   const a=[s*.177,.968,0],b=type==='ESFP'?(s<0?[-.33,.611,.063]:[.3,.57,-.061]):raised?[-.425,.941,.497]:[wide?s*.542:s*span*.873,wide?.491:.558,wide?.213:.036],c=type==='ESFP'?(s<0?[-.435,.142,.013]:[.467,.142,.058]):[x,y+.142,z-.027];
   const w=bare?.104:.152;
   rod(g,skirt?skin:pants,a,b,skirt?.132:.185,short?.153:w);
   rod(g,bare?skin:pants,b,c,w+.011,w*.85);
   if(wide||raised||bare)gem(g,bare?skin:pants,...b,w*1.05,w*1.04,w*1.072,1);
   if(type==='ESFP'){
     const stripeTop=s<0?[-.474,.61,.188]:[.447,.57,.064];
     const stripeBottom=s<0?[-.549,.245,.13]:[.583,.245,.178];
     rod(g,gold,stripeTop,stripeBottom,.015,.013,5);
   }
   if(short){
     rod(g,pants,a,mid(a,b,.874),.184,.171);
     if(type!=='ENFP')rod(g,type==='ESTJ'?gold:type==='ESTP'?'#18705b':navy,mid(a,b,.799),mid(a,b,.875),.174,.175);
   }
   if(heel||!bare||short){
     const hem=heel?.057:!bare?.732:.52;
     rod(g,heel?boots:!bare?shade(pants,.86):type==='ESTP'?d.coat:ivory,c,mid(b,c,hem),w*.93+.021,w+.02);
   }
   const f=shoe(g,boots,shade(boots,.71),x,y,z,s);
   if(skirt||heel)f.scale.set(.86,.92,.91);
   if(type==='ISFP'||short&&!heel)for(let i=0;i<2;i++)box(f,ivory,0,.161+i*.013,.192-.047*i,.151,.012,.021);
 });
}
export function makeRole(type){
  if(!Object.hasOwn(types,type))throw Error('No such character');
  const [coat,pants,hair,boots,skin,eyes]=types[type];
  const d={type,coat,pants,hair,boots,skin,eyes,femme:['ISFJ','INFJ','ENFP','ESFJ'].includes(type)};
  const g=group(null,type);
  legs(group(g,'legs'),d);clothes(group(g,'outfit'),d);limbs(g,d);head(g,d);prop(group(g,'accessories'),type);
  g.updateMatrixWorld(true);
  return g;
}
