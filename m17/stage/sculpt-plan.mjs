// 82-question authentic 6-stage marble sculpting plan (14 + 14 + 14 + 14 + 13 + 13 = 82):
//  Stage 1 (Q1–Q14)  pitch : 定线开荒 — vertical plumb line, horizontal canon lines, 12 outer quarry slabs across all 4 sides
//  Stage 2 (Q15–Q28) point : 整体大粗胚 — 14 interleaved whole-body inner shell blocks + 7 brass pointing-machine pins
//  Stage 3 (Q29–Q42) claw  : 整体中粗胚 — coarse_blockout → mid_claw (55% global + 45% localized morphRegion)
//  Stage 4 (Q43–Q56) flat  : 整体细雕   — mid_claw → fine_flat (55% global + 45% localized morphRegion, smooth normals)
//  Stage 5 (Q57–Q69) rasp  : 局部精修   — fine_flat → Basis (50% global + 50% localized morphRegion: drape→limbs→base→hair→face)
//  Stage 6 (Q70–Q82) polish: 全尊抛光   — Basis 100%, per-vertex wetness/gloss polish sweep

export const STAGE_RANGES = [
  [0, 14],
  [14, 28],
  [28, 42],
  [42, 56],
  [56, 69],
  [69, 82],
];

const specs = [
  // ---- Stage 1 · 定线开荒 (Q1–Q14, pitch) ----
  { stage: 1, verb: '定线', technique: 'pitch', action: 'mark_vert',  zone: 'block',  name: '炭笔落定中轴垂线与轮廓框', impact: [ 0.00, 2.35,  0.80], orbitAngle:  0.00, radiusOffset: 0.04, shellId: null,       pinId: null,             morphRegion: null,          guideLevel: 1, resultDesc: '正面石壁画出中轴垂线与总高外框' },
  { stage: 1, verb: '定线', technique: 'pitch', action: 'mark_horiz', zone: 'block',  name: '横标头胸腰膝比例基准线',   impact: [ 0.00, 2.10,  0.80], orbitAngle: 0.00, radiusOffset: 0.04, shellId: null,       pinId: null,             morphRegion: null,          guideLevel: 2, resultDesc: '补齐头顶、下颌、肩腰膝与基座横线' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_high', zone: 'block',  name: '楔劈左上前角顶石',         impact: [-0.66, 3.38,  0.56], orbitAngle: -0.87, radiusOffset: 0.02, shellId: 'pitch_01', pinId: null,             morphRegion: null,          resultDesc: '左上前顶废石崩落，留出头肩余量' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_high', zone: 'block',  name: '楔劈右上前角顶石',         impact: [ 0.66, 3.38,  0.56], orbitAngle:  1.15, radiusOffset: 0.02, shellId: 'pitch_02', pinId: null,             morphRegion: null,          resultDesc: '右上前顶废石崩落，顶部双角对称' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_high', zone: 'block',  name: '绕后劈除左上后角',         impact: [-0.66, 3.34, -0.52], orbitAngle: -1.78, radiusOffset: 0.04, shellId: 'pitch_03', pinId: null,             morphRegion: null,          resultDesc: '后上方左侧荒石卸去，确立进深' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_high', zone: 'block',  name: '绕后劈除右上后角',         impact: [ 0.66, 3.34, -0.52], orbitAngle:  2.24, radiusOffset: 0.04, shellId: 'pitch_04', pinId: null,             morphRegion: null,          resultDesc: '后上方右侧荒石卸去，顶面成八棱雏形' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_mid',  zone: 'block',  name: '楔劈左侧中段石壁',         impact: [-0.96, 2.12,  0.24], orbitAngle: -1.28, radiusOffset: 0.02, shellId: 'pitch_05', pinId: null,             morphRegion: null,          resultDesc: '左侧厚壁劈开，显露整体肩宽边界' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_mid',  zone: 'block',  name: '楔劈右侧中段石壁',         impact: [ 0.96, 2.12,  0.24], orbitAngle:  1.28, radiusOffset: 0.02, shellId: 'pitch_06', pinId: null,             morphRegion: null,          resultDesc: '右侧厚壁劈开，两侧轮廓对称收窄' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_mid',  zone: 'block',  name: '退去后背左侧中段厚石',     impact: [-0.88, 1.96, -0.44], orbitAngle: -1.92, radiusOffset: 0.04, shellId: 'pitch_07', pinId: null,             morphRegion: null,          resultDesc: '背部左侧大块废石卸离石体' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_mid',  zone: 'block',  name: '退去后背右侧中段厚石',     impact: [ 0.88, 1.96, -0.44], orbitAngle:  1.92, radiusOffset: 0.04, shellId: 'pitch_08', pinId: null,             morphRegion: null,          resultDesc: '背部右侧大块废石卸离石体' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_low',  zone: 'block',  name: '斜劈左下前裙边废石',       impact: [-0.68, 0.96,  0.58], orbitAngle: -1.08, radiusOffset: 0.02, shellId: 'pitch_09', pinId: null,             morphRegion: null,          resultDesc: '左下前角削成斜坡，基座边界显现' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_low',  zone: 'block',  name: '斜劈右下前裙边废石',       impact: [ 0.68, 0.96,  0.58], orbitAngle:  1.08, radiusOffset: 0.02, shellId: 'pitch_10', pinId: null,             morphRegion: null,          resultDesc: '右下前角削成斜坡，下盘稳固均衡' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_low',  zone: 'block',  name: '绕后劈落左下后角',         impact: [-0.68, 0.92, -0.52], orbitAngle: -2.22, radiusOffset: 0.04, shellId: 'pitch_11', pinId: null,             morphRegion: null,          resultDesc: '后方左下余石劈落，四面进深统一' },
  { stage: 1, verb: '开荒', technique: 'pitch', action: 'pitch_low',  zone: 'block',  name: '绕后劈落右下后角',         impact: [ 0.68, 0.92, -0.52], orbitAngle:  2.22, radiusOffset: 0.04, shellId: 'pitch_12', pinId: null,             morphRegion: null,          resultDesc: '十二面外石尽除，准备点位大粗胚' },

  // ---- Stage 2 · 整体大粗胚 (Q15–Q28, point) ----
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'head',   name: '定头顶铜钉，剥开冠顶石壳', impact: [ 0.00, 3.48,  0.56], orbitAngle:  0.78, radiusOffset: 0.02, shellId: 'shell_01', pinId: 'pin_crown',      morphRegion: 'hair',        resultDesc: '头顶基准点落位，顶部粗壳退去' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'torso',  name: '定左肩基准点，打开左肩外石', impact: [-0.66, 2.22,  0.44], orbitAngle: -0.98, radiusOffset: 0.02, shellId: 'shell_02', pinId: 'pin_shoulder_l', morphRegion: 'arm_l',       resultDesc: '左肩铜钉落位，左肩轮廓脱出' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'torso',  name: '定右肩基准点，打开右肩外石', impact: [ 0.66, 2.22,  0.44], orbitAngle:  0.98, radiusOffset: 0.02, shellId: 'shell_03', pinId: 'pin_shoulder_r', morphRegion: 'arm_r',       resultDesc: '右肩铜钉落位，双肩宽度校准' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'legs',   name: '定双膝基准点，剥开右腿石壳', impact: [ 0.44, 0.74,  0.54], orbitAngle:  0.86, radiusOffset: 0.02, shellId: 'shell_04', pinId: 'pin_knees',      morphRegion: 'legs',        resultDesc: '膝部铜钉落位，右侧下摆石壳剥离' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'legs',   name: '尖凿斜打左侧腿袍外石',     impact: [-0.44, 0.96,  0.54], orbitAngle: -0.88, radiusOffset: 0.02, shellId: 'shell_05', pinId: null,             morphRegion: 'robe_low',    resultDesc: '左侧腿袍石壳同步卸去，双腿齐显' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'torso',  name: '定前胸基准点，压低胸前石壳', impact: [ 0.00, 2.04,  0.56], orbitAngle: 0.00, radiusOffset: 0.02, shellId: 'shell_06', pinId: 'pin_chest',      morphRegion: 'torso_front', resultDesc: '前胸铜钉落位，上半身正面轮廓显露' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'head',   name: '定下颌基准点，开启面部石面', impact: [ 0.00, 3.02,  0.56], orbitAngle:  0.70, radiusOffset: 0.02, shellId: 'shell_07', pinId: 'pin_chin',       morphRegion: 'head_mass',   resultDesc: '下颌铜钉落位，头部整体方块呈现' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'arms',   name: '尖凿分出左臂侧翼石块',     impact: [-0.74, 1.88,  0.14], orbitAngle: -1.32, radiusOffset: 0.02, shellId: 'shell_08', pinId: null,             morphRegion: 'arm_l',       resultDesc: '左肘与躯干侧向石壳分离' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'arms',   name: '尖凿分出右臂侧翼石块',     impact: [ 0.74, 1.88,  0.14], orbitAngle:  1.32, radiusOffset: 0.02, shellId: 'shell_09', pinId: null,             morphRegion: 'arm_r',       resultDesc: '右肘与躯干侧向石壳分离' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'drape',  name: '绕后剥离左上背厚石',       impact: [-0.50, 2.18, -0.48], orbitAngle: -1.92, radiusOffset: 0.04, shellId: 'shell_10', pinId: null,             morphRegion: 'back_up',     resultDesc: '后背左上厚石退去，背影轮廓初现' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'drape',  name: '绕后剥离右上背厚石',       impact: [ 0.50, 2.18, -0.48], orbitAngle:  2.34, radiusOffset: 0.04, shellId: 'shell_11', pinId: null,             morphRegion: 'back_up',     resultDesc: '后背右上厚石退去，双肩背面对齐' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'drape',  name: '清理后背左下段余石',       impact: [-0.50, 1.06, -0.48], orbitAngle: -2.02, radiusOffset: 0.04, shellId: 'shell_12', pinId: null,             morphRegion: 'back_low',    resultDesc: '背部下段左侧荒石脱开' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_diag', zone: 'drape',  name: '清理后背右下段余石',       impact: [ 0.50, 1.06, -0.48], orbitAngle:  2.02, radiusOffset: 0.04, shellId: 'shell_13', pinId: null,             morphRegion: 'back_low',    resultDesc: '背部下段右侧荒石脱开' },
  { stage: 2, verb: '粗胚', technique: 'point', action: 'point_pin',  zone: 'plinth', name: '定基座中心点，卸除底裙合形', impact: [ 0.00, 0.34,  0.68], orbitAngle: -0.76, radiusOffset: 0.02, shellId: 'shell_14', pinId: 'pin_plinth',     morphRegion: 'plinth',      resultDesc: '七钉齐全，全尊大粗胚完整脱壳' },

  // ---- Stage 3 · 整体中粗胚 (Q29–Q42, claw: coarse_blockout → mid_claw) ----
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_l', zone: 'torso',  name: '齿凿交叉排平前胸大转折',   impact: [-0.18, 2.10,  0.44], orbitAngle: -0.74, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_front', resultDesc: '前胸方块收出斜向切面与爪痕' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_r', zone: 'head',   name: '排痕轻收头部与面颊体块',   impact: [ 0.16, 3.04,  0.48], orbitAngle:  0.72, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'head_mass',   resultDesc: '头部方体面开始内收柔和' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_sweep',   zone: 'arms',   name: '爪凿扫匀左臂外侧轮廓',     impact: [-0.68, 1.92,  0.24], orbitAngle: -1.16, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_l',       resultDesc: '左袖大块转折更贴合比例' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_sweep',   zone: 'arms',   name: '爪凿扫匀右臂外侧轮廓',     impact: [ 0.68, 1.92,  0.24], orbitAngle:  1.16, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_r',       resultDesc: '右袖大块与左袖平衡匀称' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_l', zone: 'legs',   name: '排凿匀化长袍下摆大面',     impact: [-0.26, 1.04,  0.42], orbitAngle: -0.86, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'robe_low',    resultDesc: '袍裾厚壳变薄，垂直感增强' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_crouch',  zone: 'plinth', name: '蹲身齿凿找平八角台面',     impact: [ 0.00, 0.28,  0.66], orbitAngle:  0.78, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'plinth',      resultDesc: '基座四周棱面初步找平' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_r', zone: 'drape',  name: '绕后交叉排平上背衣面',     impact: [ 0.22, 2.12, -0.40], orbitAngle:  2.64, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_up',     resultDesc: '后背上半部粗石层退去' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_l', zone: 'drape',  name: '绕后排顺下背垂褶大面',     impact: [-0.22, 1.14, -0.40], orbitAngle: -1.98, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_low',    resultDesc: '后背下半部弧面与上背连贯' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_sweep',   zone: 'torso',  name: '扫平腰际与中段长袍体量',   impact: [ 0.20, 1.66,  0.44], orbitAngle:  0.80, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_mid',   resultDesc: '腰身过渡收窄，上下比例舒展' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_r', zone: 'head',   name: '排痕收出颈柱与肩领落差',   impact: [ 0.00, 2.52,  0.40], orbitAngle: -0.76, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'neck',        resultDesc: '脖颈柱面与衣领边界清晰' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_crouch',  zone: 'legs',   name: '蹲身理顺双腿支撑体块',     impact: [-0.26, 0.66,  0.48], orbitAngle: -0.82, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'legs',        resultDesc: '双腿重心与靴面大块明确' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_sweep',   zone: 'arms',   name: '梳理双腕与手部外轮廓',     impact: [ 0.60, 1.32,  0.36], orbitAngle:  1.08, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hands',       resultDesc: '手腕余石收去，手部位置清晰' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_hatch_l', zone: 'head',   name: '齿凿初收发冠整体轮廓',     impact: [ 0.18, 3.44,  0.38], orbitAngle:  0.88, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hair',        resultDesc: '发顶厚块收为饱满圆冠' },
  { stage: 3, verb: '中胚', technique: 'claw', action: 'claw_sweep',   zone: 'torso',  name: '全尊中胚统扫复核比例',     impact: [ 0.00, 1.96,  0.44], orbitAngle: -0.72, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'all',         resultDesc: '全身均匀迈入中粗胚阶段' },

  // ---- Stage 4 · 整体细雕 (Q43–Q56, flat: mid_claw → fine_flat) ----
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'torso',  name: '平凿切清前胸领口主折棱',   impact: [ 0.00, 2.08,  0.44], orbitAngle: -0.74, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_front', resultDesc: '前胸爪痕褪去，平滑折面显现' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'torso',  name: '片削腰腹长袍流线转折',     impact: [ 0.18, 1.64,  0.44], orbitAngle:  0.78, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_mid',   resultDesc: '躯干中段褶皱棱线利落清晰' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'arms',   name: '平削左袖内外弧面边缘',     impact: [-0.68, 1.90,  0.28], orbitAngle: -1.18, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_l',       resultDesc: '左袖面平滑衔接肩胸' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'arms',   name: '平削右袖内外弧面边缘',     impact: [ 0.68, 1.90,  0.28], orbitAngle:  1.18, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_r',       resultDesc: '右袖面平滑衔接肩胸' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'legs',   name: '切齐长袍下摆层次起伏',     impact: [-0.22, 1.02,  0.42], orbitAngle: -0.84, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'robe_low',    resultDesc: '下摆垂坠感与褶影清晰显现' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_crouch', zone: 'legs',   name: '蹲身平修双靴与裤脚折痕',   impact: [ 0.24, 0.66,  0.48], orbitAngle:  0.82, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'legs',        resultDesc: '双足站姿稳定，靴棱利落' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_crouch', zone: 'plinth', name: '平凿基座前侧阶梯倒角',     impact: [-0.44, 0.28,  0.64], orbitAngle: -0.76, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'plinth',      resultDesc: '前侧基座台沿平整笔直' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_crouch', zone: 'plinth', name: '绕后平凿基座背棱收口',     impact: [ 0.38, 0.26, -0.58], orbitAngle:  2.56, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'plinth',      resultDesc: '整圈八角基座规整闭环' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'drape',  name: '绕后平切披风上段折面',     impact: [-0.24, 2.12, -0.38], orbitAngle: -1.98, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_up',     resultDesc: '背部披风褶脊挺括' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'drape',  name: '绕后平切下背披风垂线',     impact: [ 0.24, 1.12, -0.38], orbitAngle:  2.58, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_low',    resultDesc: '后摆垂褶线条顺畅贯通' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'head',   name: '细平颈部与领缘交界处',     impact: [ 0.00, 2.52,  0.38], orbitAngle: -0.72, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'neck',        resultDesc: '颈肩衔接干净利落' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'head',   name: '轻削面部额颊与下颌骨线',   impact: [ 0.12, 3.04,  0.48], orbitAngle:  0.70, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'head_mass',   resultDesc: '面部比例与骨相开始清晰' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'head',   name: '理出额角与后发大卷转折',   impact: [-0.18, 3.44,  0.36], orbitAngle: -0.84, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hair',        resultDesc: '发丝大簇层次开始浮现' },
  { stage: 4, verb: '细雕', technique: 'flat', action: 'flat_slice',  zone: 'arms',   name: '平刻双手掌背与指块轮廓',   impact: [ 0.62, 1.30,  0.34], orbitAngle:  1.06, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hands',       resultDesc: '手部形体收齐，进入精修阶段' },

  // ---- Stage 5 · 局部精修 (Q57–Q69, rasp: fine_flat → Basis) ----
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_pushpull', zone: 'torso',  name: '粗锉抚平前胸衣褶细刀痕',   impact: [ 0.00, 2.12,  0.42], orbitAngle: -0.72, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_front', resultDesc: '前胸衣褶线条柔顺细腻' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'torso',  name: '弯锉探磨腰腹褶皱深槽',     impact: [ 0.16, 1.66,  0.44], orbitAngle:  0.76, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_mid',   resultDesc: '褶槽暗影深邃过渡自然' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_pushpull', zone: 'drape',  name: '绕后精修上背披风肌理',     impact: [ 0.20, 2.10, -0.38], orbitAngle:  1.94, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_up',     resultDesc: '背部上方刀痕抚平如丝' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'drape',  name: '绕后弯锉磨顺下摆垂褶',     impact: [-0.20, 1.10, -0.38], orbitAngle: -1.96, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_low',    resultDesc: '后背下摆褶影干净完整' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'arms',   name: '弧锉理顺左袖曲面光泽',     impact: [-0.66, 1.92,  0.28], orbitAngle: -1.14, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_l',       resultDesc: '左袖曲面圆融流畅' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_pushpull', zone: 'arms',   name: '细锉理顺右袖曲面光泽',     impact: [ 0.66, 1.92,  0.28], orbitAngle:  1.14, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_r',       resultDesc: '右袖曲面圆融流畅' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'arms',   name: '精锉双手掌指与袖口衔接',   impact: [-0.60, 1.32,  0.34], orbitAngle: -1.04, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hands',       resultDesc: '手部细节温润准确' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_crouch',   zone: 'legs',   name: '蹲身锉匀双靴与裙摆衔接',   impact: [ 0.22, 0.64,  0.48], orbitAngle:  0.80, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'legs',        resultDesc: '靴面折痕细腻清晰' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_crouch',   zone: 'plinth', name: '蹲身锉齐八角基座棱边',     impact: [ 0.00, 0.26,  0.66], orbitAngle: 0.00, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'plinth',      resultDesc: '基座倒角端正干净' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'head',   name: '弧锉细理前额发波卷浪',     impact: [ 0.22, 3.42,  0.34], orbitAngle:  0.86, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hair',        resultDesc: '额前发卷起伏柔和立体' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_pushpull', zone: 'head',   name: '绕后精修发冠与脑后发缕',   impact: [-0.24, 3.46, -0.26], orbitAngle: -2.25, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'hair',        resultDesc: '整圈发冠卷纹细致完整' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_curve',    zone: 'head',   name: '细锉收匀眉眼鼻颊神态',     impact: [ 0.08, 3.04,  0.48], orbitAngle:  0.68, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'head_mass',   resultDesc: '五官静谧生动，雕像神采浮现' },
  { stage: 5, verb: '精修', technique: 'rasp', action: 'rasp_pushpull', zone: 'head',   name: '轻锉颈项过渡完成精修',     impact: [ 0.00, 2.52,  0.40], orbitAngle: -0.70, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'neck',        resultDesc: '全尊精修完毕，准备水磨抛光' },

  // ---- Stage 6 · 全尊抛光 (Q70–Q82, polish: Basis 100%, aPolish gloss sweep) ----
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'head',   name: '水磨发冠去除浮砂微粒',   impact: [ 0.00, 3.46,  0.34], orbitAngle:  0.78, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'hair',        resultDesc: '发冠泛出柔润大理石微光' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_ccw', zone: 'head',   name: '细砂抛亮静谧面部肌理',   impact: [ 0.00, 3.04,  0.48], orbitAngle: -0.68, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'head_mass',   resultDesc: '面颊呈温润羊脂玉光泽' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'head',   name: '轻拭颈项过渡带高光',     impact: [ 0.00, 2.52,  0.40], orbitAngle:  0.72, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'neck',        resultDesc: '头颈高光自然贯通' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_ccw', zone: 'torso',  name: '毛毡推亮前胸肩领体面',   impact: [ 0.00, 2.08,  0.44], orbitAngle: -0.74, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_front', resultDesc: '前胸衣褶泛起缎面亮光' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'torso',  name: '打磨腰腹长袍柔和反光',   impact: [ 0.00, 1.66,  0.44], orbitAngle:  0.78, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'torso_mid',   resultDesc: '腰身光影细腻均匀' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_ccw', zone: 'arms',   name: '抛亮左袖曲面与腕线',     impact: [-0.68, 1.90,  0.28], orbitAngle: -1.16, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_l',       resultDesc: '左袖光泽透亮自然' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'arms',   name: '抛亮右袖曲面与腕线',     impact: [ 0.68, 1.90,  0.28], orbitAngle:  1.16, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'arm_r',       resultDesc: '右袖光泽透亮自然' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_ccw', zone: 'drape',  name: '绕后打磨上背披风光泽',   impact: [ 0.00, 2.12, -0.38], orbitAngle:  3.14, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_up',     resultDesc: '背部上方呈展馆级石泽' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'drape',  name: '绕后打磨下背披风垂褶',   impact: [ 0.00, 1.12, -0.38], orbitAngle: -1.98, radiusOffset: 0.02, shellId: null, pinId: null, morphRegion: 'back_low',    resultDesc: '整面背影柔光连贯' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_ccw', zone: 'legs',   name: '水磨前侧袍裾垂褶高光',   impact: [ 0.00, 1.04,  0.42], orbitAngle: -0.82, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'robe_low',    resultDesc: '长袍下摆明暗过渡柔润' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_crouch',     zone: 'legs',   name: '蹲身擦亮双靴折面微光',   impact: [ 0.20, 0.64,  0.48], orbitAngle:  0.80, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'legs',        resultDesc: '双靴表面洁净温润' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_crouch',     zone: 'plinth', name: '毛毡擦亮八角基座台面',   impact: [ 0.00, 0.26,  0.66], orbitAngle: 0.00, radiusOffset: 0.04, shellId: null, pinId: null, morphRegion: 'plinth',      resultDesc: '基座棱线泛起静谧光泽' },
  { stage: 6, verb: '抛光', technique: 'polish', action: 'polish_circle_cw',  zone: 'polish', name: '釉粉全尊收光圆满落成',   impact: [ 0.00, 1.96,  0.44], orbitAngle: -0.76, radiusOffset: 0.00, shellId: null, pinId: null, morphRegion: 'all',         resultDesc: '纯白卡拉拉大理石全尊完工' },
];

export const TECHNIQUES = [
  { id: 'pitch',  label: '定线', tool: '炭笔+宽楔', range: '1–14',  desc: '先绘中轴与比例横线，环绕四面劈除十二块外石' },
  { id: 'point',  label: '粗胚', tool: '铜钉+尖凿', range: '15–28', desc: '七枚基准钉校准比例，全尊错落剥壳出大粗胚' },
  { id: 'claw',   label: '中胚', tool: '多齿爪凿',  range: '29–42', desc: '交叉排痕均匀收形，头身四肢基座同步推进' },
  { id: 'flat',   label: '细雕', tool: '平刃钢凿',  range: '43–56', desc: '切平大面过渡柔和法线，统一衣褶与八角台' },
  { id: 'rasp',   label: '精修', tool: '粗锉弯锉',  range: '57–69', desc: '大形落定后按衣袍→四肢→基座→发冠→面容精修' },
  { id: 'polish', label: '抛光', tool: '水磨毛毡',  range: '70–82', desc: '逐区水磨抛光提亮，呈现展馆级卡拉拉石泽' },
];

export const plan = specs.map((s, i) => ({
  step: i + 1,
  ...s,
}));

export const phase = n =>
  n < 14 ? '定线开荒·楔劈'
  : n < 28 ? '整体大粗胚'
  : n < 42 ? '整体中粗胚'
  : n < 56 ? '整体细雕'
  : n < 69 ? '局部精修'
  : n < 82 ? '全尊抛光'
  : '纯白落成';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const ease = x => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

export function strikePower(value) {
  if (value === 1 || value === 5) return { power: 1.0, taps: 2, chips: 18, label: '重凿' };
  if (value === 2 || value === 4) return { power: 0.68, taps: 1, chips: 11, label: '稳凿' };
  return { power: 0.40, taps: 1, chips: 6, label: '轻修' };
}

export function imprint(values, seed) {
  let h = 1779033703;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const marks = [0];
  for (const v of values) {
    h = Math.imul(h ^ v, 16777619);
    h ^= h >>> 15;
    marks.push((v - 3) * 0.34 + ((h >>> 0) / 4294967295 - 0.5) * 0.42);
  }
  return marks;
}

export const GRUMPY_LINES = [
  '又要改？刚才那刀白敲了…',
  '行吧行吧，我把石屑粘回去',
  '手艺人的节奏都被你打乱啦',
  '确认好再敲嘛，我这锤子抡得累',
  '石块都快被咱俩敲出感情了',
];
