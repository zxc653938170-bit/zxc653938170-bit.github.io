// Chinese demo adaptation of Eric Jorgenson, OEJTS 1.2 (2015), CC BY-NC-SA 4.0.
// Source question numbering and keys: https://openpsychometrics.org/tests/OJTS/development/OEJTS1.2.pdf
// IPIP factors I–V, 10-item scales: https://ipip.ori.org/newBigFive5broadKey.htm
// These are two independent inventories. Never average IPIP responses into the four letters.
(function (host) {
  'use strict';
  const axes = [
    ['I','E','内向','外向','精力与互动','独处给你留出整理想法的空间。','边交流边思考，常能帮你打开思路。'],
    ['S','N','实感','直觉','接收信息','你通常先收集事实，再看它们指向哪里。','你很快就会从几个线索想到其他可能。'],
    ['F','T','情感','思考','做出判断','你常先想这件事会给具体的人带来什么。','你会先找一个能够前后一致的判断标准。'],
    ['J','P','判断','感知','安排生活','明确下一步，你比较容易放松下来。','你习惯留出余地，等新信息进来再决定。']
  ];
  // Each source number maps to just one axis. The sign gives the influence of the RIGHT anchor.
  const keys = [
    [ -3, -7,-11, 15,-19, 23, 27,-31],
    [  4,  8, 12, 16, 20,-24,-28, 32],
    [ -2,  6, 10,-14,-18, 22,-26,-30],
    [  1,  5, -9, 13,-17, 21,-25, 29]
  ];
  const pairs = [
    ['记下要做的事时，我习惯…','列一张清单','靠记性'],
    ['遇到一个新说法，我倾向于…','先抱有怀疑','愿意先相信'],
    ['说到独处，我通常…','一个人待着会无聊','需要独处的时间'],
    ['面对现状，我更倾向于…','接受原样','对现状感到不满足'],
    ['我的房间通常…','收拾得整洁','东西随手放'],
    ['说一个人像机器一样思考，我觉得…','这是在贬低人','我也想这样思考'],
    ['平时的我给人的感觉更像…','精力充沛','平和舒缓'],
    ['如果考试可以选题型，我更喜欢…','选择题','论述题'],
    ['我平时做起事来…','有些杂乱','有条不紊'],
    ['面对别人说的话，我通常…','容易受伤','不太容易被刺痛'],
    ['工作时，我在哪种状态下发挥更好？','和大家一起','自己独立完成'],
    ['我的注意力更多放在…','当下','未来'],
    ['做计划时，我一般…','提前很久安排','等到最后才安排'],
    ['我更希望从别人那里得到…','尊重','喜爱'],
    ['一场聚会下来，我通常觉得…','消耗了精力','更有精神了'],
    ['在人群中，我通常…','融入其中','显得与众不同'],
    ['面临选择时，我更倾向于…','保留几种可能','选定一个就投入'],
    ['我更希望自己擅长…','修好出问题的东西','帮人走出困境'],
    ['和别人交谈时，我通常…','说得比较多','听得比较多'],
    ['跟朋友讲起一件事，我更常说…','事情是怎么发生的','这件事意味着什么'],
    ['有件工作要做时，我通常…','马上去做','往后拖一拖'],
    ['做决定时，我更常…','跟着内心感受走','依靠理性分析'],
    ['有空的时候，我更喜欢…','待在家里','出门逛逛'],
    ['了解一件事情时，我更想先看到…','整体面貌','具体细节'],
    ['遇到要处理的事，我更常…','临场发挥','提前准备'],
    ['判断一件事在道义上是否合适，我更看重…','公正','体恤'],
    ['想大声招呼远处的人时，我会…','觉得很难喊出口','很自然地喊出来'],
    ['理解一个现象时，我更偏向…','从理论出发','从实际观察出发'],
    ['下面哪一句更贴近我的日常？','工作起来很投入','玩起来很尽兴'],
    ['谈到情绪，我更接近…','面对情绪不太自在','很看重情绪'],
    ['说到在大家面前表达自己，我通常…','喜欢当众表演','尽量避开公开发言'],
    ['听到一件新鲜事，我更想追问…','谁、何时、做了什么','为什么会这样']
  ];
  const jung = pairs.map(([text, left, right], i) => {
    const n = i + 1;
    const axis = keys.findIndex(a => a.some(k => Math.abs(k) === n));
    return { id:'J'+n, scale:'OEJTS', n, axis, key:keys[axis].includes(n) ? 1 : -1, text, left, right };
  });

  // Chinese translations in the exact order within the + then – blocks of each IPIP factor.
  const factors = [
    ['外向性','你在社交场合主动表达、与人互动的频率。',5,[
      '聚会时，我常常是带动气氛的那个人。','跟大家待在一起，我觉得很自在。','我常常主动和别人聊起来。','在聚会上，我会和许多不同的人聊天。','成为大家关注的焦点，我也不介意。',
      '我平时话不多。','我常常待在不引人注意的地方。','我常觉得没什么可说的。','我不喜欢让别人注意到我。','在陌生人面前，我很安静。']],
    ['宜人性','你关注他人感受、愿意为别人留出时间的程度。',6,[
      '我对别人很感兴趣。','我能体谅别人的感受。','我很容易心软。','我会专门抽时间陪别人。','我能感受到别人的情绪。','和我相处，别人容易觉得自在。',
      '其实我对其他人不太感兴趣。','我会出言侮辱别人。','我对别人的难题不感兴趣。','我很少关心别人。']],
    ['尽责性','你平日安排事务、照顾细节和履行约定的习惯。',6,[
      '我做事总会事先准备好。','我很留意细节。','有杂事要处理时，我会马上做完。','我喜欢一切井井有条。','我会按照日程表行事。','我对自己的工作要求严格。',
      '我会把自己的东西随手乱放。','我常把事情弄得一团糟。','我经常忘了把东西放回原处。','我会推脱自己该做的事。']],
    ['情绪稳定性','你自述的情绪平稳程度。分数也会受到近期经历影响。',2,[
      '大多数时候，我都很放松。','我很少感到低落。','我很容易感到有压力。','我常为各种事担心。','我很容易受到干扰。','我很容易感到心烦。','我的心情常常变化。','我的情绪经常大起大落。','我很容易被惹恼。','我经常感到低落。']],
    ['思考与想象','你对抽象概念、语言和想象活动的自我描述。',7,[
      '我的词汇量很丰富。','我的想象很生动。','我常能想到很棒的主意。','我理解新事物很快。','我会使用比较深奥的词语。','我会花时间反思一些事情。','我脑子里总有很多点子。',
      '我觉得抽象的概念很难理解。','我对抽象的想法不感兴趣。','我的想象力不太丰富。']]
  ];
  // Interleave the five factors without changing the item/score mapping.
  const order = [
    [3,7,5,6,2,10,4,8,1,9],[2,7,4,9,5,3,10,1,8,6],[2,9,1,5,7,4,10,3,6,8],
    [4,1,7,9,2,6,5,10,3,8],[2,8,3,7,9,4,10,5,6,1]
  ];
  const ipip = Array.from({length:50}, (_, index) => {
    const axis = index%5, n = order[axis][Math.floor(index/5)];
    const [, , plus, items] = factors[axis];
    return {id:'I'+(axis+1)+'-'+n,scale:'IPIP',axis,n,key:n<=plus?1:-1,text:items[n-1]};
  });
  const items = [...jung,...ipip];
  const valid = v => Number.isInteger(v) && v>=1 && v<=5;
  function score(answers) {
    const js = [0,0,0,0], jc = js.slice(), sums = [0,0,0,0,0], counts = sums.slice();
    items.forEach((item,i)=>{
      const value=answers[i];
      if(!valid(value)) return;
      if(item.scale==='IPIP'){
        sums[item.axis]+=item.key===1 ? value : 6-value;
        counts[item.axis]++;
      }else{
        js[item.axis]+=item.key*(value-3);
        jc[item.axis]++;
      }
    });
    const levels=js.map((delta,i)=>{
      const pos=jc[i] ? 50+25*delta/jc[i] : 50;
      const axis=axes[i];
      return {delta,count:jc[i],raw:jc[i]===8 ? 24+delta : null, pos,
        letter:delta===0?'X':axis[delta>0?1:0], original:axis[delta>0?1:0],
        strength: delta===0 ? '两端持平' : Math.abs(delta)<=2 ? '接近中点' : Math.abs(delta)<=6 ? '略有偏向' : '偏向较明显'};
    });
    const traits=sums.map((raw,i)=>({raw,count:counts[i],pos:counts[i]?25*(raw/counts[i]-1):50}));
    const type=levels.map(l=>l.letter).join('');
    const originalType=levels.map(l=>l.original).join('');
    const candidates=levels.reduce((list,level,i)=>list.flatMap(s=>
      level.letter==='X'?[s+axes[i][0],s+axes[i][1]]:[s+level.letter]),['']);
    return {levels,traits,type,originalType,candidates,done:jc.reduce((a,b)=>a+b,0)+counts.reduce((a,b)=>a+b,0)};
  }
  const api = {items,axes,keys,factors,score,valid};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else host.PortraitScales=api;
})(globalThis);