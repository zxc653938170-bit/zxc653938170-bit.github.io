const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {items,axes,score,valid}=require('../scales.js');
const {profiles,order,families}=require('../profiles.js');
const edition=JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','edition.js'),'utf8').split(' = ')[1].replace(/;\s*$/,''));
assert.equal(items.length,82);assert.equal(new Set(items.map(i=>i.id)).size,82);
assert.equal(new Set(order).size,16);assert.deepEqual(edition.types,order);
assert.equal(new Set(order.map(c=>profiles[c].person)).size,16);
assert.equal(profiles.INFJ.display,'J.K. 罗琳');
assert.equal(families.map(f=>f.key).join('-'),'NT-NF-SJ-SP');
const cn='刘慈欣 撒贝宁 何炅 邓紫棋 马龙 李子柒 成龙 周杰伦'.split(' ');
assert.equal(order.filter(c=>cn.includes(profiles[c].person)).length,8);
for (let v of [null,0,undefined,1.2,6,NaN,'3',true]) assert(!valid(v));
for (let i=0;i<5;i++){
  let group=items.filter(q=>q.scale==='IPIP'&&q.axis===i);
  assert.equal(group.length,10);assert.equal(group.filter(q=>q.key===1).length,[5,6,6,2,7][i]);
}
for (let i=0;i<4;i++)assert.equal(items.filter(q=>q.scale==='OEJTS'&&q.axis===i).length,8);
const half=score(items.map(()=>3));
assert.equal(half.type,'XXXX');assert.equal(half.originalType,'ISFJ');
assert.deepEqual([...half.candidates].sort(),[...order].sort());
assert(half.levels.every(l=>l.raw===24&&l.pos===50));
assert(half.traits.every(l=>l.raw===30&&l.count===10&&l.pos===50));
assert.equal(score([]).done,0);assert.equal(score([1,4,null,5,9]).done,3);
for (const code of order){
  const p=profiles[code];
  for (const field of ['name','intro','title','asset','risk','tryIt','association','short'])assert(p[field],code+field);
  const picks=items.map(q=>q.scale==='IPIP'?3+2*q.key:3+(axes[q.axis][1]===code[q.axis]?2:-2)*q.key);
  let r=score(picks);assert.equal(r.done,82);assert.equal(r.type,code);assert.equal(r.candidates[0],code);
  r.levels.forEach((l,i)=>{const right=axes[i][1]===code[i];assert.equal(l.raw,right?40:8);assert.equal(l.pos,right?100:0)});
  assert(r.traits.every(t=>t.raw===50&&t.pos===100));
  const changed=score(picks.map((n,i)=>i>=32?6-n:n));
  assert.equal(changed.type,code);assert(changed.traits.every(t=>t.raw===10&&t.pos===0));
}
for(let tieMask=0;tieMask<16;tieMask++){
  const picks=items.map(q=>q.scale==='IPIP'||(tieMask>>q.axis)&1?3:3+q.key);
  const r=score(picks);
  assert.equal(r.candidates.length,2**[0,1,2,3].filter(i=>tieMask&(1<<i)).length);
  assert(r.candidates.every(c=>profiles[c]));
}
// Verify nontrivial patterns directly against each original OEJTS 1.2 published equation.
let seed=42;
for(let sample=0;sample<1024;sample++){
  const a=items.map(()=>1+((seed=Math.imul(1664525,seed)+1013904223>>>0)%5));
  const q=[null,...a];
  const expected=[
    30-q[3]-q[7]-q[11]+q[15]-q[19]+q[23]+q[27]-q[31],
    12+q[4]+q[8]+q[12]+q[16]+q[20]-q[24]-q[28]+q[32],
    30-q[2]+q[6]+q[10]-q[14]-q[18]+q[22]-q[26]-q[30],
    18+q[1]+q[5]-q[9]+q[13]-q[17]+q[21]-q[25]+q[29]
  ];
  const r=score(a);
  assert.deepEqual(r.levels.map(x=>x.raw),expected);
  r.levels.forEach((l,i)=>assert.equal(l.pos,100*(expected[i]-8)/32));
}
console.log('Verified 82 items, 16 results, 16 tie patterns, IPIP keys and 1024 independent OEJTS equation checks.');
