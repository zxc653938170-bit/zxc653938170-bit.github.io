import {T,group,mesh,shade,facet,rod,box,gem,loft,shoe,fringe,hairCap,triangles,pi} from './geometry.mjs';
import {ease,plan} from './fold-plan.mjs';

const ivory='#f5ebd9',milk='#fff7e6',taupe='#dbcfba';

function roleForPart(i){
  if(i<=18)return 'shoe';
  if(i<=22)return 'trouser';
  if(i<=24||i===26||i===27||i===28)return 'primary';
  if(i===25||i===29||i===30)return 'light';
  if(i>=33&&i<=36)return 'accent';
  if(i===31||i===32||i>=37&&i<=42)return 'skin';
  return 'hair';
}

export function makeBlank(parent){
  const root=group(parent,'anonymous');
  const parts=[];

  // ------------------------------------------------------------------
  // Q0–Q16: Crisp minimalist origami square sheet -> folded octagonal mat
  // (keeps Q1..Q16 visually rich with zero decorative lotus clutter)
  // ------------------------------------------------------------------
  const matGroup=group(root,'origami-mat',0,-.26,0);
  const coreSheet=mesh(matGroup,new T.BoxGeometry(1.68,.026,1.68),ivory,0,.013,0);
  const creaseColor='#b7a283';
  const creaseLines=[];
  for(const [a,b] of [
    [[-.82,.03,-.82],[.82,.03,.82]],
    [[-.82,.03,.82],[.82,.03,-.82]],
    [[-.82,.03,0],[.82,.03,0]],
    [[0,.03,-.82],[0,.03,.82]],
  ]){
    creaseLines.push(rod(matGroup,creaseColor,a,b,.006,.006,6));
  }

  const cornerFlaps=[];
  for(let i=0;i<4;i++){
    const anchor=group(matGroup,'mat-edge-'+i);
    anchor.rotation.y=i*pi/2;
    const joint=group(anchor,'corner-hinge',0,.028,.84);
    const flap=triangles(joint,i%2?ivory:'#ede1cc',[
      [-.84,0,0],[.84,0,0],[0,0,.84],
      [0,-.016,.02],[-.84,-.016,0],[.84,-.016,0],[0,-.016,.84]
    ],[[0,2,1],[4,5,6],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,0,4],[2,4,6]]);
    cornerFlaps.push({joint,flap,initial:flap.material.color.clone()});
  }

  const plinthDisc=mesh(matGroup,new T.CylinderGeometry(1.06,1.16,.21,12),'#e9decb',0,.115,0);
  const plinthRim=mesh(matGroup,new T.CylinderGeometry(1.0,1.06,.042,12),'#f5ebd9',0,.239,0);

  // Clean architectural sprout marker emerging Q9..Q16 before full figure rises at Q17
  const seedPair=group(matGroup,'foot-foundation',0,.26,0);
  const seedL=shoe(seedPair,ivory,taupe,-.213,.015,0,-1);
  const seedR=shoe(seedPair,ivory,taupe,.213,.015,0,1);
  const seedAnkleL=loft(seedPair,taupe,[[.16,.13,.14,-.208,-.02],[.44,.15,.16,-.198,-.01]],8);
  const seedAnkleR=loft(seedPair,taupe,[[.16,.13,.14,.208,-.02],[.44,.15,.16,.198,-.01]],8);
  seedPair.add(seedAnkleL,seedAnkleR);
  const seedMatList=[seedL,seedR,seedAnkleL,seedAnkleR];

  // ------------------------------------------------------------------
  // Q17–Q52: Articulated blank low-poly origami figurine
  // ------------------------------------------------------------------
  const bodyGroup=group(root,'blank-body');
  function part(i,x,y,z,build){
    const hinge=group(bodyGroup,'fold-'+i,x,y,z);
    const local=group(hinge,'sheet',-x,-y,-z);
    build(local);
    const materials=[];
    local.traverse(o=>{
      if(!o.isMesh)return;
      materials.push({m:o.material,paper:o.material.color.clone()});
    });
    parts.push({
      i,hinge,materials,
      role:roleForPart(i),
      dye:plan.find(a=>a.verb==='上色'&&a.target===i)?.step,
    });
  }

  const pair=fn=>{for(const s of [-1,1])fn(s);};
  part(17,0,0,.08,g=>pair(s=>loft(g,taupe,[[0,.155,.232,.213*s,.045],[.06,.16,.246,.213*s,.045]],10)));
  part(18,0,.044,.04,g=>pair(s=>{
    const f=shoe(g,ivory,taupe,s*.213,.015,0,s);
    f.remove(f.children[0]);
  }));
  part(19,0,.177,0,g=>pair(s=>loft(g,taupe,[[.17,.151,.157,s*.209,-.035],[.29,.149,.146,s*.206,-.025]],8)));
  part(20,0,.26,0,g=>pair(s=>loft(g,ivory,[[.268,.135,.138,s*.204,-.026],[.56,.16,.175,s*.192,0]],8)));
  part(21,0,.54,0,g=>pair(s=>loft(g,ivory,[[.535,.161,.174,s*.192,0],[.82,.183,.19,s*.177,-.021],[.865,.177,.182,s*.165,-.015]],8)));
  part(22,0,.81,0,g=>loft(g,taupe,[[.797,.342,.21],[.969,.369,.238],[1.08,.333,.218]]));
  part(23,0,.928,0,g=>loft(g,ivory,[[.92,.455,.282],[1.125,.423,.254]]));
  part(24,0,1.075,0,g=>loft(g,ivory,[[1.086,.429,.26],[1.53,.426,.274],[1.734,.459,.252]]));
  part(25,0,1.1,.235,g=>pair(s=>facet(g,milk,[[s*.025,.944,.288],[s*.318,1.03,.205],[s*.327,1.59,.2],[s*.139,1.738,.267],[s*.014,1.46,.31]],.045,.047)));
  part(26,0,1.68,0,g=>loft(g,ivory,[[1.658,.466,.26],[1.81,.407,.233],[1.902,.195,.182]]));
  pair(s=>{
    part(s<0?27:28,s*.36,1.71,0,g=>{
      rod(g,ivory,[s*.374,1.685,-.007],[s*.56,1.36,.029],.151,.137);
      rod(g,ivory,[s*.559,1.39,.024],[s*.565,1.146,.124],.143,.131);
      gem(g,ivory,s*.549,1.382,.036,.144,.148,.141);
    });
    part(s<0?29:30,s*.56,1.238,.07,g=>rod(g,milk,[s*.566,1.229,.09],[s*.566,1.107,.14],.151,.14));
    part(s<0?31:32,s*.56,1.134,.13,g=>{
      gem(g,ivory,s*.568,1.022,.17,.121,.16,.124,1);
      gem(g,taupe,s*.52,1.044,.266,.063,.095,.059);
    });
    part(s<0?33:34,s*.132,1.82,.18,g=>facet(g,ivory,[[s*.003,1.73,.318],[s*.143,1.91,.186],[s*.339,1.76,.209],[s*.178,1.514,.345]],.033,.04));
  });
  part(35,0,1.76,.313,g=>{
    gem(g,taupe,0,1.725,.353,.09,.089,.055);
    facet(g,taupe,[[0,1.71,.359],[.073,1.55,.374],[0,1.42,.383],[-.08,1.546,.371]],.014);
  });
  part(36,0,1.06,.293,g=>{
    box(g,taupe,0,1.193,.314,.038,.426,.027);
    for(let i=0;i<3;i++)gem(g,shade(taupe,.82),0,1.047+.136*i,.343,.029,.029,.016);
    pair(s=>facet(g,taupe,[[s*.146,1.139,.337],[s*.333,1.197,.237],[s*.344,1.137,.23],[s*.162,1.078,.309]],.022));
  });
  part(37,0,1.81,0,g=>loft(g,taupe,[[1.8,.186,.165],[2.146,.169,.163]]));
  part(38,0,1.974,0,g=>loft(g,ivory,[[1.975,.171,.199,0,.081],[2.084,.402,.382,0,.054],[2.3,.568,.51,0,.015]],12));
  part(39,0,2.3,0,g=>loft(g,ivory,[[2.3,.568,.51,0,.015],[2.641,.679,.588],[2.921,.653,.582]],12));
  part(40,0,2.921,0,g=>loft(g,ivory,[[2.921,.653,.582],[3.198,.547,.49],[3.37,.311,.302],[3.422,.144,.172]],12));
  pair(s=>part(s<0?41:42,s*.592,2.613,0,g=>gem(g,ivory,s*.658,2.564,-.006,.104,.181,.114)));
  part(43,0,3.008,0,g=>hairCap(g,taupe));
  part(44,0,3.075,-.48,g=>loft(g,taupe,[[2.24,.354,.216,0,-.312],[2.495,.614,.308,0,-.344],[2.95,.633,.367,0,-.336],[3.229,.523,.362,0,-.281]],11));
  pair(s=>{
    part(s<0?45:46,s*.572,3.04,.156,g=>facet(g,taupe,[[s*.636,2.493,.203],[s*.48,3.14,.486],[s*.664,3.108,.241],[s*.738,2.827,.064]],.078,.138));
    for(let j=0;j<3;j++)part(47+2*j+(s>0?1:0),s*(.54-.19*j),3.148+.081*j,.325+.098*j,g=>fringe(g,j===1?ivory:taupe,s,2-j));
  });

  const tmpColor=new T.Color();
  const baseIvory=new T.Color(ivory);
  const skinBase=new T.Color('#f2e1cc');

  function targetInk(role,style){
    if(!style)return new T.Color('#667875');
    switch(role){
      case 'shoe': return style.secondary.clone().multiplyScalar(0.84);
      case 'trouser': return style.secondary.clone();
      case 'primary': return style.primary.clone();
      case 'light': return style.light.clone();
      case 'accent': return style.accent.clone();
      case 'hair': return style.hair.clone();
      case 'skin': return skinBase.clone();
      default: return style.primary.clone();
    }
  }

  function pose(count,marks,action,pulse,style=null){
    // Q0..Q16 origami sheet folds into a sleek coaster plinth right on the turntable
    const foldDown=ease(count/5);
    const shrinkMat=ease((count-5)/10);
    const edgeTint=ease((count-80)/2);
    matGroup.rotation.y=pi/4*(1-foldDown);
    const sCore=1-.34*shrinkMat;
    coreSheet.scale.set(sCore,1,sCore);
    coreSheet.material.color.copy(style?style.paperBase:baseIvory);
    if(style&&edgeTint>0)coreSheet.material.color.lerp(style.light,edgeTint*0.65);

    for(const l of creaseLines)l.visible=count<5;

    for(const [idx,{joint,flap,initial}] of cornerFlaps.entries()){
      const t=ease(count-idx);
      const mk=marks[idx+1]||0;
      joint.rotation.x=-(pi-.03-.025*(mk+1))*t;
      joint.parent.scale.setScalar(sCore);
      flap.material.color.copy(style?style.paperBase:initial).multiplyScalar(1+.08*mk*t);
      if(style&&edgeTint>0)flap.material.color.lerp(style.primary,edgeTint*0.32);
    }

    const discT=ease((count-4)/4);
    plinthDisc.visible=discT>0.01;
    plinthRim.visible=discT>0.01;
    plinthDisc.scale.set(.05+.95*discT,.15+.85*discT,.05+.95*discT);
    plinthRim.scale.set(.05+.95*discT,.15+.85*discT,.05+.95*discT);
    if(style){
      plinthDisc.material.color.copy(style.paperBase).multiplyScalar(0.92);
      plinthRim.material.color.copy(style.paperBase);
      if(count>=53){
        const pMix=ease((count-53)/28);
        plinthDisc.material.color.lerp(style.secondary,pMix*0.52);
        plinthRim.material.color.lerp(style.accent,ease((count-80)/2)*0.55);
      }
    }

    // Emerge neat shoes + lower legs sprout during Q9..Q16 so stage is never blank!
    const seedT=ease((count-8)/6);
    seedPair.visible=seedT>0.01&&count<=16.4;
    if(seedPair.visible){
      seedPair.scale.set(.25+.75*seedT,Math.max(.02,seedT),.25+.75*seedT);
      seedPair.position.y=.26-.02*(1-seedT);
      if(style){
        for(const obj of seedMatList){
          obj.traverse(o=>{if(o.isMesh)o.material.color.copy(style.paperBase).multiplyScalar(0.95);});
        }
      }
    }

    // Main articulated blank figure Q17..Q82
    bodyGroup.visible=count>16;
    const armSpread=style?style.armSpread:0;
    const headTilt=style?style.headTilt:0;
    const sym=style?style.symmetry:1;
    bodyGroup.rotation.y=(marks[Math.ceil(count)]||0)*.058;
    bodyGroup.position.y=style?style.stanceLift:0;

    for(const {i,hinge,materials,role,dye} of parts){
      const t=ease(count-i+1),a=marks[i]||0;
      hinge.visible=t>0;
      if(!hinge.visible)continue;
      const active=action?.target===i?pulse:0;
      const sign=i%2?-1:1;
      const bend=(1-t)*(1.18+a*.22);

      // Subtle choice-driven posture differentiation (stays 100% anonymous!)
      let extraZ=0,extraX=0;
      if(i===27||i===28)extraZ=sign*armSpread;
      else if(i>=38&&i<=40)extraX=headTilt*0.55;
      else if(i>=47&&i<=52)extraZ=sign*(1-sym)*0.08;
      else if(i===33||i===34)extraZ=sign*(1-sym)*0.05;

      hinge.rotation.set(
        -bend+active*.17+extraX,
        sign*bend*.32,
        sign*(.021*a+active*.081)*(i>=41||i>=27&&i<=34?1:0)+extraZ
      );
      const grow=.02+.98*t;
      hinge.scale.set(grow*(1+active*.08),grow*(1+active*.06),grow*(1+active*.1));

      const tint=dye?ease(count-dye+1):0;
      const d=marks[dye]||0;
      const dyeCol=targetInk(role,style);

      for(const {m,paper} of materials){
        // Start from choice-tinted ivory cardstock (cool/warm shift for T/F)
        tmpColor.copy(paper);
        if(style&&role!=='skin'){
          tmpColor.lerp(style.paperBase,0.45);
        }
        m.color.copy(tmpColor).multiplyScalar(1+.08*a);
        if(tint>0){
          m.color.lerp(dyeCol,tint);
          if(role!=='skin'&&role!=='hair'){
            m.color.multiplyScalar(1+tint*.12*d);
          }
        }
        if(active)m.color.lerp(new T.Color('#ffd39f'),.32*active);
      }
    }
  }

  return {root,bodyGroup,matGroup,pose,parts};
}
