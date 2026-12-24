import {Stage} from './stage/stage.mjs';
import {PaperSound} from './stage/PaperSound.js';
import {plan,phase} from './stage/fold-plan.mjs';

const $=id=>document.getElementById(id);
const S=window.PortraitScales,P=window.PortraitProfiles,N=S.items.length;
const params=new URL(location.href).searchParams;
const storage={
  read(k){try{return localStorage.getItem('street-portrait:m16:'+k);}catch{return null;}},
  set(k,v){try{localStorage.setItem('street-portrait:m16:'+k,v);}catch{/* session only */}}
};
let seed=params.get('seed')||storage.read('seed');
if(!seed){seed=crypto.getRandomValues(new Uint32Array(1))[0].toString(16);storage.set('seed',seed);}
let answers=[];
try{
  const saved=JSON.parse(storage.read('answers'));
  if(Array.isArray(saved)&&saved.length===N){
    for(const v of saved){if(!S.valid(v))break;answers.push(v);}
  }
}catch{/* A corrupt draft must not prevent a new test. */}
const savedCursor=Number(storage.read('cursor')??-1);
let cursor=Number.isInteger(savedCursor)&&savedCursor>=0&&savedCursor<=answers.length?savedCursor:answers.length;
let result=null,index=0,scoreCalls=0,actions=0,submitting=false,ready=false;
const sound=new PaperSound();
const tints={NT:'#725780',NF:'#386d56',SJ:'#386885',SP:'#90541c'};
const stage=new Stage($('foldCanvas'),seed);
const motion=()=>!stage.reduce.matches;
function save(){
  storage.set('answers',JSON.stringify(Array.from({length:N},(_,i)=>answers[i]??null)));
  storage.set('cursor',String(cursor));
}
function audio(method){try{sound[method]();}catch{/* Muted environments still advance. */}}
function setSound(){
  $('sound').setAttribute('aria-pressed',String(!sound.muted));
  $('sound').querySelector('span').textContent=sound.muted?'纸声关':'纸声开';
}
$('sound').onclick=()=>{sound.toggleMute();setSound();if(!sound.muted)audio('playFold');};
setSound();
function caption(n,mode='normal'){
  const a=plan[n-1],preview=mode==='preview',back=mode==='back';
  $('phase').textContent=(preview?'预览 · ':'')+phase(n);
  $('artCount').textContent=n+' / '+N;
  $('badge').textContent=back?'展开':a?.verb||'折纸';
  $('badge').classList.toggle('tint',a?.verb==='上色'&&!back);
  $('caption').textContent=back?'已退回第 '+(n+1)+' 题':n===N?'纸坯已完成，等待揭晓':a?.name||'准备压出第一道折痕';
}
function choices(q){
  if(q.scale==='IPIP')return [
    ['很不符合',''],['不太符合',''],['说不清',''],['比较符合',''],['非常符合','']
  ];
  return [['明显偏 A','完全倾向'],['略偏 A','比较倾向'],['两边接近','居中'],['略偏 B','比较倾向'],['明显偏 B','完全倾向']];
}
function syncAnchorHighlight(val){
  const wrap=$('pairAnchors');
  if(wrap.hidden)return;
  const left=wrap.querySelector('[data-side="left"]');
  const right=wrap.querySelector('[data-side="right"]');
  left.classList.toggle('active',val===1||val===2);
  right.classList.toggle('active',val===4||val===5);
  left.classList.toggle('strong',val===1);
  right.classList.toggle('strong',val===5);
}
const controls=Array.from({length:5},(_,i)=>{
  const b=document.createElement('button');
  b.type='button';b.className='choice';b.dataset.value=i+1;
  const key=document.createElement('i');
  key.textContent=i+1;
  b.append(key,document.createElement('span'),document.createElement('small'));
  b.onclick=()=>choose(i+1);
  b.onpointerenter=()=>syncAnchorHighlight(i+1);
  b.onpointerleave=()=>syncAnchorHighlight(answers[Math.min(cursor,N-1)]??null);
  b.onfocus=()=>syncAnchorHighlight(i+1);
  b.onblur=()=>syncAnchorHighlight(answers[Math.min(cursor,N-1)]??null);
  $('choiceRow').append(b);
  return b;
});
$('pairAnchors').querySelectorAll('.anchor-card').forEach(card=>{
  card.onclick=()=>{
    if(submitting||result)return;
    choose(card.dataset.side==='left'?1:5);
  };
});
function render(){
  const q=Math.min(cursor,N-1),a=S.items[q],complete=cursor===N;
  const isPair=a.scale!=='IPIP';
  $('quiz').hidden=false;$('resultPanel').hidden=true;
  $('progressBar').style.width=cursor/N*100+'%';
  $('progressLabel').textContent='第 '+(q+1)+' / '+N+' 题';
  $('actionTag').textContent=complete?'已完成 · 待揭晓':'本步操作 · '+plan[q].verb;
  $('questionText').textContent=a.text;
  $('pairAnchors').hidden=!isPair;
  $('choiceRow').classList.toggle('is-scale',true);
  $('choiceRow').classList.toggle('is-pair',isPair);
  if(isPair){
    $('anchorLeft').textContent=a.left;
    $('anchorRight').textContent=a.right;
    $('pairAnchors').querySelector('[data-side="left"]').setAttribute('aria-label','直接选择 1，明显偏 A：'+a.left);
    $('pairAnchors').querySelector('[data-side="right"]').setAttribute('aria-label','直接选择 5，明显偏 B：'+a.right);
    syncAnchorHighlight(answers[q]??null);
  }
  const opts=choices(a);
  controls.forEach((b,i)=>{
    b.children[1].textContent=opts[i][0];b.children[2].textContent=opts[i][1];
    b.setAttribute('aria-pressed',String(answers[q]===i+1));
    b.disabled=submitting;
  });
  const picker=$('questionPicker');
  picker.replaceChildren(...Array.from({length:Math.min(answers.length+1,N)},(_,i)=>
    new Option('第 '+(i+1)+' 题'+(i<answers.length?' · 已答':''),i,false,q===i)));
  $('previousButton').disabled=cursor===0;
  $('nextButton').hidden=cursor>=answers.length;
  $('revealButton').hidden=!complete;
  $('revealButton').disabled=submitting;
  $('revealButton').textContent=submitting?'正在展开…':'完成最后一折，揭晓角色';
  $('keyHint').hidden=complete||cursor<answers.length;
  $('workshop').disabled=submitting;
  $('workshop').textContent='工坊预览';
  $('foldCanvas').setAttribute('aria-label','匿名立体折纸。左右拖动或按方向键旋转，按 Home 回正');
}
function clearResult(){
  result=null;ready=false;submitting=false;
  $('warning').hidden=true;
  for(const id of ['resultHeading','title','intro','family','resultLabel','reportTitle','reportBody','axes','typeList'])$(id).replaceChildren();
  $('resultPanel').hidden=true;
  $('candidateNav').hidden=true;
  $('report').close();
}
function go(n,instant=false){
  if(!Number.isInteger(n)||n<0||n>answers.length)return;
  const back=n<cursor||!!result;
  if(result||submitting){stage.yaw=0;clearResult();}
  cursor=n;save();render();caption(n,back?'back':'normal');
  stage.fold(answers.slice(0,cursor),{instant});
  if(!instant)audio(back?'playUnfold':'playFold');
}
function choose(value){
  if(submitting||result||!S.valid(value)||document.querySelector('dialog[open]'))return;
  const q=Math.min(cursor,N-1),step=q+1;
  answers[q]=value;
  cursor=step;actions++;save();render();caption(cursor);
  stage.fold(answers.slice(0,cursor),{step});
  audio(plan[q].verb==='上色'?'playPaint':'playFold');
  if(motion())$('questionText').animate([{opacity:.52,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:215});
}
$('previousButton').onclick=()=>go(cursor-1);
$('nextButton').onclick=()=>go(answers.length);
$('questionPicker').onchange=e=>go(Number(e.target.value));
$('edit').onclick=()=>{go(N-1);controls[answers[N-1]-1]?.focus({preventScroll:true});};
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.isComposing||document.querySelector('dialog[open]')||result||submitting||['SELECT','INPUT'].includes(e.target.tagName))return;
  if(/^[1-5]$/.test(e.key)){e.preventDefault();choose(Number(e.key));}
  if(e.key==='Backspace'&&cursor>0){e.preventDefault();go(cursor-1);}
});
function axes(){
  $('axes').replaceChildren();
  result.levels.forEach((l,i)=>{
    const row=document.createElement('div'),a=S.axes[i];
    row.className='axis';row.title=a[4]+' · '+l.strength;
    const marker=document.createElement('div');marker.style.setProperty('--x',l.pos+'%');
    for(const k of [0,1]){
      const label=document.createElement(l.letter===a[k]?'b':'span');
      label.textContent=k?a[k+2]+' '+a[k]:a[k]+' '+a[k+2];
      row.append(label);if(k===0)row.append(marker);
    }
    $('axes').append(row);
  });
}
function report(){
  const p=P[result.candidates[index]];
  $('reportTitle').textContent=p.name+' · '+p.code;
  const body=$('reportBody');body.replaceChildren();
  for(const [label,copy] of [['你的优势',p.asset],['容易忽略的地方',p.risk],['可以试试',p.tryIt],['五项特质','后 50 题单独计分，每项 10 至 50 分。']]){
    const title=document.createElement('h3'),text=document.createElement('p');
    title.textContent=label;text.textContent=copy;body.append(title,text);
  }
  result.traits.forEach((trait,i)=>{
    const r=document.createElement('div'),g=document.createElement('progress');
    r.className='trait';r.title=S.factors[i][1];
    g.value=trait.raw;g.max=50;
    r.append(S.factors[i][0],g,trait.raw+' / 50');body.append(r);
  });
  $('report').showModal();
}
$('details').onclick=report;
function present(type,info){
  const p=P[type],total=result.candidates.length;
  ready=true;submitting=false;
  $('quiz').hidden=true;$('resultPanel').hidden=false;
  $('resultPanel').style.setProperty('--theme',tints[p.family]);
  $('phase').textContent='作品完成 · '+p.name;
  $('badge').textContent='成形';$('badge').classList.remove('tint');
  $('caption').textContent=type+' · '+p.name;
  $('resultLabel').textContent=total===1?'你的折纸人格':'结果并列 · '+(index+1)+' / '+total+' 种可能';
  $('family').textContent=window.PortraitFamilies.find(f=>f.key===p.family).name;
  $('resultHeading').textContent=type+' · '+p.name;
  $('title').textContent=p.title;$('intro').textContent=p.intro;
  $('candidateNav').hidden=total===1;
  $('typeList').replaceChildren(...result.candidates.map((id,i)=>new Option(id+' · '+P[id].name,i,false,index===i)));
  $('workshop').disabled=false;$('workshop').textContent='模型回正';
  $('foldCanvas').setAttribute('aria-label',type+' '+p.name+' 立体模型。左右拖动或按方向键旋转，按 Home 回正');
  axes();
  $('resultHeading').focus({preventScroll:true});
  if(info.source==='procedural')$('caption').textContent+=' · 内置纸模';
}
async function show(i){
  const count=result.candidates.length;
  index=(i+count)%count;
  const type=result.candidates[index];
  submitting=true;ready=false;$('warning').hidden=true;
  $('badge').textContent='揭晓';$('caption').textContent='展开最后一折';
  $('phase').textContent='阶段五 · 破茧显形';
  $('workshop').disabled=true;
  for(const id of ['prevType','nextType','typeList','details'])$(id).disabled=true;
  try{
    await stage.reveal(type,tints[P[type].family],info=>{
      for(const id of ['prevType','nextType','typeList','details'])$(id).disabled=false;
      present(type,info);
    });
  }catch(error){
    console.error(error);go(N,true);
    $('warning').textContent='角色模型暂时无法打开。答案已保留，请再次揭晓。';$('warning').hidden=false;
  }
}
$('revealButton').onclick=()=>{
  if(submitting||result||cursor!==N||answers.length!==N||!answers.every(S.valid))return;
  result=S.score(answers.slice());scoreCalls++;submitting=true;render();audio('playReveal');show(0);
};
$('prevType').onclick=()=>show(index-1);
$('nextType').onclick=()=>show(index+1);
$('typeList').onchange=e=>show(Number(e.target.value));
function preview(n,instant){
  $('scrub').value=n;
  $('studioState').textContent=n+' / '+N+' · '+(plan[n-1]?.name||'一张素纸');
  stage.fold(Array.from({length:n},(_,i)=>answers[i]??3),{instant});
  caption(n,'preview');
}
$('workshop').onclick=()=>{
  if(result){stage.yaw=0;stage.draw();return;}
  $('studio').showModal();preview(cursor,true);
};
$('studio').onclose=()=>{stage.fold(answers.slice(0,cursor),{instant:true});caption(cursor);};
$('scrub').oninput=e=>preview(+e.target.value,true);
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>preview(+b.dataset.step,false));
function confirm(){
  $('confirmReset').returnValue='cancel';$('confirmReset').showModal();
}
$('restart').onclick=confirm;
$('clear').onclick=()=>{$('studio').close();confirm();};
$('confirmReset').onclose=()=>{
  if($('confirmReset').returnValue!=='reset')return;
  answers=[];stage.yaw=0;go(0,true);caption(0);
};
render();caption(cursor);stage.fold(answers.slice(0,cursor),{instant:true});
if(params.has('test')){
  window.__M16Test={get state(){return {cursor,answers:[...answers],ready,submitting,scoreCalls,actions,view:stage.summary(),types:result?.candidates||[]};}};
}