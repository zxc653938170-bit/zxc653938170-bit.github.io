import {T,group,mesh,facet,rod,pi,triangles} from './geometry.mjs';
import {ease} from './fold-plan.mjs';
const ivory='#f1e7da',sand='#dfc495',bisque='#f3ddbb',seaglass='#94b6b1';
export function makeLotus(root){
  const base=group(root,'lotus');
  const core=mesh(base,new T.BoxGeometry(1.66,.041,1.66),ivory,0,.082,0);
  const flaps=[],petals=[];
  for(let i=0;i<4;i++){
    const anchor=group(base,'edge');
    anchor.rotation.y=i*pi/2;
    const joint=group(anchor,'corner',0,.105,.83);
    // The four triangular flaps close over the square core.
    const flap=triangles(joint,i%2?ivory:'#e9dfd1',[[-.83,0,0],[.83,0,0],[0,0,.83],[0,-.018,.019],[-.83,-.018,0],[.83,-.018,0],[0,-.018,.83]],
      [[0,2,1],[4,5,6],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,0,4],[2,4,6]]);
    rod(anchor,'#c2a781',[-.823,.108, .83],[.823,.108,.83],.007);
    rod(joint,'#e4c9a4',[0,.003,.014],[0,.003,.81],.004);
    flaps.push({joint,flap,initial:flap.material.color.clone()});
  }
  const sun=group(base,'rosette');
  for(let i=0;i<16;i++){
    const inner=i>=8,j=i%8;
    const a=group(sun,'petal');
    a.rotation.y=pi/4*j+(inner?pi/8:0);
    const joint=group(a,'hinge',0,inner?.183:.125,inner?.49:.675);
    const w=inner?.326:.415,l=inner?.804:.955;
    const color=inner?(j%2?bisque:'#f3ebd9'):(j%2?'#efe5d2':ivory);
    const f=facet(joint,color,[[0,0,.014],[w*.89,l*.24,-.025],[w,l*.51,0],[0,l,.012],[-w,l*.5,0],[-w*.89,l*.24,-.025]],.158,.029);
    const tip=facet(joint,inner?'#edd3a8':'#d9d6bf',[[-w*.8,l*.31,.044],[0,l*.84,.076],[w*.8,l*.31,.044],[0,l*.477,.176]],.054,.014);
    const step=inner?13+(j%4):[5,7,9,11,6,8,10,12][j];
    petals.push({joint,step,inner,j,f,tip,initial:f.material.color.clone(),edge:tip.material.color.clone()});
  }
  const disk=group(base,'deck');
  mesh(disk,new T.CylinderGeometry(.805,.864,.103,12),'#c68045',0,.173,0);
  mesh(disk,new T.CylinderGeometry(.771,.792,.038,12),'#eedbbe',0,.241,0);
  const outColor=new T.Color('#b56535'),inColor=new T.Color(seaglass);
  function pose(n,marks,action,pulse,opening=0,theme=null){
    const spread=ease((n-11)/5);
    core.scale.setScalar(1-.18*spread);
    base.rotation.y=pi/4*(1-ease(n/5));
    disk.visible=n>4;
    disk.scale.setScalar(.005+.995*ease((n-4)/4));
    for(const [i,{joint,flap,initial}] of flaps.entries()){
      const t=ease(n-i);
      const mark=marks[i+1]||0;
      joint.rotation.x=-(pi-.027-.024*(mark+1))*t;
      joint.scale.z=1-.16*spread;
      joint.parent.scale.setScalar(1-.18*spread);
      flap.material.color.copy(initial).multiplyScalar(1+.123*mark*t);
    }
    for(const {joint,step,inner,j,f,tip,initial,edge} of petals){
      const t=ease(n-step+1),mark=marks[step]||0;
      joint.visible=t>.001;
      if(!joint.visible)continue;
      const paint=ease(n-(inner?81:80));
      const active=action?.step===step||action?.step===(inner?82:81);
      const lift=inner?1.04:.55;
      const spreadAngle=lift+.184*mark+.05*Math.sin(j*2.36)+.19*spread-.23*ease((n-16)/8)-opening*.36;
      joint.rotation.x=pi/2-spreadAngle*t+(1-t)*1.58+(active?.24:.063)*pulse;
      joint.scale.set(.12+.88*t,.06+t*(.94+mark*.083),-.15-.85*t);
      f.material.color.copy(initial).multiplyScalar(1+.12*mark).lerp(inner?inColor:outColor,paint*(.61+.17*(marks[inner?82:81]||0)));
      tip.material.color.copy(edge).lerp(inner?outColor:inColor,paint*.84);
      if(theme)f.material.color.lerp(theme,.5*opening);
      if(active)f.material.color.lerp(outColor,pulse*.32);
    }
  }
  return {base,pose};
}
