import {T} from './geometry.mjs';
import {clamp} from './fold-plan.mjs';

// Four matte cardstock pigment families (used anonymously while answering; never exposes type letters).
const FAMILIES = {
  NT: {primary:'#7b5ba8', secondary:'#4e396d', accent:'#d4a152', light:'#cfc2e3', hair:'#362f3a'},
  NF: {primary:'#3f8e6b', secondary:'#2b5b47', accent:'#de9a58', light:'#b8ddcc', hair:'#3b3530'},
  SJ: {primary:'#3d7fb0', secondary:'#2b4e6e', accent:'#d67157', light:'#b8d4ec', hair:'#30343a'},
  SP: {primary:'#dba73d', secondary:'#8f6824', accent:'#c95d48', light:'#f2dca6', hair:'#3d332a'},
};

function mixHex(weights, key){
  let r=0,g=0,b=0;
  const c=new T.Color();
  for(const [k,w] of Object.entries(weights)){
    c.set(FAMILIES[k][key]);
    r+=c.r*w;g+=c.g*w;b+=c.b*w;
  }
  return new T.Color(r,g,b);
}

/**
 * Computes strictly prefix-only, anonymous posture & color-bath hints from current answers.
 * Never returns letters, candidate lists, or scores; recomputes deterministically on edit/undo.
 */
export function computeChoiceStyle(values=[]){
  const api=globalThis.PortraitScales;
  const axes=[0,0,0,0], counts=[0,0,0,0];
  let ipipSum=0, ipipCount=0, ipipWarm=0, ipipWarmCount=0;

  if(api&&Array.isArray(api.items)){
    for(let i=0;i<values.length&&i<api.items.length;i++){
      const v=values[i];
      if(!api.valid(v))continue;
      const item=api.items[i];
      const delta=item.key*(v-3); // -2..+2
      if(item.scale==='OEJTS'){
        axes[item.axis]+=delta;
        counts[item.axis]++;
      }else{
        ipipSum+=delta;
        ipipCount++;
        if(item.axis===1||item.axis===0){ipipWarm+=delta;ipipWarmCount++;}
      }
    }
  }else{
    for(let i=0;i<values.length;i++){
      const v=values[i];
      if(Number.isInteger(v)&&v>=1&&v<=5){
        axes[i%4]+=(v-3)*(i%2?-1:1);
        counts[i%4]++;
      }
    }
  }

  // Normalized soft tendencies in [-1, 1]: I(-)->E(+), S(-)->N(+), F(-)->T(+), J(-)->P(+)
  const norm=i=>counts[i]?clamp((axes[i]/(counts[i]*2)+1)*.5)*2-1:0;
  const ie=norm(0);
  const sn=norm(1);
  const ft=norm(2); // -1 = F (warm), +1 = T (cool/crisp)
  const jp=norm(3); // -1 = J (symmetric), +1 = P (playful tilt)

  // Softmax blend across the four temperament palettes
  const temp=2.35;
  const logits={
    NT:(sn*1.05+ft*0.95)*temp,
    NF:(sn*1.05-ft*0.95)*temp,
    SJ:(-sn*1.05-jp*0.9)*temp,
    SP:(-sn*1.05+jp*0.9)*temp,
  };
  const maxL=Math.max(...Object.values(logits));
  const exps={};let sum=0;
  for(const [k,l] of Object.entries(logits)){exps[k]=Math.exp(l-maxL);sum+=exps[k];}
  const weights={};
  for(const [k,e] of Object.entries(exps))weights[k]=e/sum;

  // Blend subtle IPIP mood shift into brightness & saturation so Q33..Q82 visibly respond
  const mood=ipipCount?ipipSum/(ipipCount*2):0; // -1..+1
  const warm=ipipWarmCount?ipipWarm/(ipipWarmCount*2):0;
  const tintStrength=clamp(values.length/72);
  const paperBase=new T.Color('#f5ebd9').lerp(
    ft>=0?new T.Color('#efeae2'):new T.Color('#faf0df'),
    Math.abs(ft)*0.55
  );

  const primary=mixHex(weights,'primary').lerp(new T.Color('#f3e8d6'),0.22-0.18*tintStrength);
  const secondary=mixHex(weights,'secondary').lerp(new T.Color('#d8cab2'),0.18-0.14*tintStrength);
  const accent=mixHex(weights,'accent');
  const light=mixHex(weights,'light');
  const hair=mixHex(weights,'hair');

  // Subtle saturation/lightness shift from IPIP answers (no spoiler!)
  const lShift=clamp(1+mood*0.055+warm*0.025,0.9,1.12);
  primary.multiplyScalar(lShift);
  accent.multiplyScalar(clamp(1+warm*0.04,0.94,1.08));

  return {
    axes:{ie,sn,ft,jp},
    mood,
    paperBase,
    primary,
    secondary,
    accent,
    light,
    hair,
    // Subtle posture nudges keeping the anonymous figure harmonious and recognizable
    armSpread:ie*0.13+warm*0.03,
    headTilt:sn*0.05+jp*0.045,
    stanceLift:Math.max(0,ie)*0.025,
    symmetry:1-Math.max(0,jp)*0.75,
  };
}
