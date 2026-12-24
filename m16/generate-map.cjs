const fs = require('node:fs');
const path = require('node:path');
const map = require('./art-map.js');
const scales = require('../scales.js');
const out = path.join(__dirname, '82-question-art-map.md');
const pick = map.items.map((art, i) => {
  const q = scales.items[i];
  const labels = q.scale === 'OEJTS'
    ? ['完全偏左', '比较偏左', '两边接近', '比较偏右', '完全偏右']
    : ['很不符合', '不太符合', '说不清', '比较符合', '非常符合'];
  const sign = art.polarity > 0 ? '+' : '−';
  const deltas = [-2, -1, 0, 1, 2].map(n => n === 0 ? '0' : `${n < 0 ? '−' : '+'}${Math.abs(n)}×方向${sign}×${art.amplitude}`).join(' / ');
  return `| ${String(i + 1).padStart(2, '0')} | ${q.id} | ${q.text} | ${art.stage} | ${art.region} · ${art.target} | ${art.variable} | 1=${labels[0]}、2=${labels[1]}、3=${labels[2]}、4=${labels[3]}、5=${labels[4]} → ${deltas} |`;
});
const intro = `# M1.6 完整题目—画面变化映射表

此表按正式题库 scales.js 的 82 项顺序生成。题干、题号和选项分组均取自正式题库，避免另建一份可能漂移的题库。第一至第 32 题使用 OEJTS 两端选择，之后 50 题使用 IPIP 五级自述。正式分数仅在第 82 题显式提交时调用 PortraitScales.score。

## 回应到画面的确定规则

每个问题在 art-map.js 中只有一个绘画目标、一个局部变量、一个方向和一个强度。答案数值 v 转为 d=v-3，五档依次为 -2、-1、0、+1、+2。表内方向符号与强度来自独立的画面映射配置，与题库评分键 key 分开。第 1–50 题以 d×方向×1.8 改变折面的位置、角度和边长，第 41–50 题还会变更对应纸片的转角与尺寸。第 51–82 题以 d×方向改变对应纸片的颜色档位和折痕。中间档落在基准构形上，所选部位依然会新增结构或色片。

已答序列还形成折轴传递量。绘制第 k 题时，b(k)=clamp(Σ(i<k)(v(i)-3)×方向(i)/max(4,√(k-1)),-2,2)。后续纸片以该值轻微偏移位置和折角，因此修改旧答案时，那个题目的局部细节和其后构形会一起按当前答案重算。画面只读取已答位置的连续前缀，空白题不进入任何参数。用户种子只控制纸张纤维的可重复纹理；答案和种子相同时，折面、颜色及像素稳定重绘。

## 逐题映射

| 题号 | 正式题号 | 正式题干 | 形成阶段 | 画面部位与新增构形 | 可观察变量 | 答案档位如何改变该处 |
|---:|---|---|---|---|---|---|
${pick.join('\n')}

## 验收边界

- 第 1–10 题逐步放入人形纸片和关键折轴，形成中性全身轮廓。
- 第 11–20 题只细化腿部，第 21–30 题只细化躯干，第 31–40 题只细化匿名头部轮廓，第 41–50 题折出无类型指向的抽象纸片。
- 第 51–82 题为逐个身体或纸片区域设色，答案改变指定局部色片。
- 未提交第 82 题时不调用评分逻辑，不显示字母、名称、候选、分数或十六型图鉴图像。
- 这份原型使用画布绘制的多层矢量纸片、折线与投影。它不是连续网格变形，也未模拟一张真实纸沿物理折轴连续折叠。现有图鉴仅用于最终揭晓，没有拆分的关节、衣物或道具素材。
`;
fs.writeFileSync(out, intro, 'utf8');
console.log(`Wrote ${map.items.length} mappings to ${out}`);
