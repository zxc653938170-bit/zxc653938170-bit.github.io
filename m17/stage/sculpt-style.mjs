import {clamp} from './sculpt-plan.mjs';

/**
 * Computes strictly prefix-only, anonymous sculptural geometry & stone-surface styling.
 * Q1-Q32 (OEJTS): drives silhouette posture, facet sharpness, plinth symmetry & back drape.
 * Q33-Q82 (IPIP): drives marble warmth, roughness polish, carving regularity, lighting mood & prop size.
 * Never exposes letters, candidate lists, or character identities before reveal.
 */
export function computeSculptStyle(values = []) {
  const api = globalThis.PortraitScales;
  const axes = [0, 0, 0, 0], counts = [0, 0, 0, 0];
  const traits = [0, 0, 0, 0, 0], tCounts = [0, 0, 0, 0, 0];

  if (api && Array.isArray(api.items)) {
    for (let i = 0; i < values.length && i < api.items.length; i++) {
      const v = values[i];
      if (!api.valid(v)) continue;
      const item = api.items[i];
      const delta = item.key * (v - 3); // -2..+2
      if (item.scale === 'OEJTS') {
        axes[item.axis] += delta;
        counts[item.axis]++;
      } else {
        traits[item.axis] += delta;
        tCounts[item.axis]++;
      }
    }
  } else {
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (Number.isInteger(v) && v >= 1 && v <= 5) {
        if (i < 32) {
          axes[i % 4] += (v - 3) * (i % 2 ? -1 : 1);
          counts[i % 4]++;
        } else {
          traits[i % 5] += v - 3;
          tCounts[i % 5]++;
        }
      }
    }
  }

  const normAxis = i => counts[i] ? clamp((axes[i] / (counts[i] * 2) + 1) * 0.5) * 2 - 1 : 0;
  const normTrait = i => tCounts[i] ? clamp((traits[i] / (tCounts[i] * 2) + 1) * 0.5) * 2 - 1 : 0;

  // I(-)->E(+), S(-)->N(+), F(-)->T(+), J(-)->P(+)
  const ie = normAxis(0);
  const sn = normAxis(1);
  const ft = normAxis(2);
  const jp = normAxis(3);

  // Big Five independent traits (-1..+1): Extraversion, Agreeableness, Conscientiousness, Stability, Openness
  const extraversion = normTrait(0);
  const agreeableness = normTrait(1);
  const conscientiousness = normTrait(2);
  const stability = normTrait(3);
  const openness = normTrait(4);

  // Keep the pre-reveal marble strictly monochrome Carrara-white to ivory-alabaster (no spoiler colors!)
  // Agreeableness gently warms the white stone undertone; T/F nudges cool vs soft white slightly.
  const warmth = clamp(0.5 + agreeableness * 0.35 - ft * 0.18);
  // Roughness: Emotional Stability smooths the honed marble surface (0.88 rough chiseled -> 0.56 satin honed)
  const roughness = clamp(0.76 - stability * 0.16 - clamp((values.length - 70) / 12) * 0.10, 0.5, 0.92);

  return {
    axes: { ie, sn, ft, jp },
    traits: { extraversion, agreeableness, conscientiousness, stability, openness },
    // Geometry cues visible during Q9-Q82 (zero spoiler of specific character)
    armSpread: ie * 0.18,         // E spreads arms slightly wider, I keeps composed stance
    chestBroad: 1 + ie * 0.06,    // subtle shoulder poise
    headTilt: sn * 0.075 + jp * 0.04, // N lifts gaze slightly upward
    drapeSweep: (sn + 1) * 0.5,   // N gives stronger swept cloak volume
    facetSharp: (ft + 1) * 0.5,   // T = crisp flat facets, F = gentler softened planes
    plinthTwist: jp * 0.13,       // J = strict symmetrical axis, P = jaunty angled slab
    plinthOrder: (conscientiousness + 1) * 0.5, // higher C -> crisper stepped moldings
    propScale: 0.72 + (openness + 1) * 0.24,    // higher O -> taller layered draped mystery prop
    // Lighting & marble tone
    warmth,
    roughness,
    spotlight: 1.0 + extraversion * 0.14,
    dustProgress: clamp(values.length / 82),
  };
}
