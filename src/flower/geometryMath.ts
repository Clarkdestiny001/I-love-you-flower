export interface PetalSpec {
  index: number;
  t: number;
  angle: number;
  baseRadius: number;
  baseY: number;
  length: number;
  width: number;
  budTilt: number;
  bloomTilt: number;
  cupDepth: number;
  ruffleAmp: number;
  ruffleFreq: number;
  rufflePhase: number;
  twist: number;
  tipCurl: number;
  uvOffsetU: number;
  uvOffsetV: number;
  uvScaleU: number;
  uvScaleV: number;
  shade: number;
}

export interface SepalSpec {
  index: number;
  /** 0 = flared calyx sepal under bloom, 1 = broad readable botanical stem leaf */
  isStemLeaf: boolean;
  angle: number;
  baseRadius: number;
  baseY: number;
  length: number;
  width: number;
  budTilt: number;
  bloomTilt: number;
  uvOffsetU: number;
  uvOffsetV: number;
  phase: number;
}

export interface ScatterParticleSpec {
  index: number;
  isStem: boolean;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  delay: number;
  phraseIndex: number;
  size: number;
  swirl: number;
  brightness: number;
  isAmbientWhisper: boolean;
}

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates lush golden-angle phyllotaxis petals sculpted entirely from
 * delicate translucent rose typography.
 */
export function generatePetalLayout(count = 38, seed = 1170214): PetalSpec[] {
  const rand = createSeededRandom(seed);
  const petals: PetalSpec[] = [];

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    const angle = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.08;

    const baseRadius = 0.02 + Math.pow(t, 1.15) * 0.52;
    const baseY = 0.06 - Math.pow(t, 1.0) * 0.42;

    const length = 1.72 + Math.pow(t, 0.72) * 1.48 + (rand() - 0.5) * 0.12;
    const width = 1.12 + Math.pow(t, 0.74) * 1.48 + (rand() - 0.5) * 0.12;

    // Upright reference tilt in bud so the sculpted teardrop curve wraps cleanly inward
    const budTilt = 0.0 + Math.pow(t, 1.4) * 0.05;
    const bloomTilt = 0.22 + Math.pow(t, 0.85) * 1.46 + (rand() - 0.5) * 0.05;

    const cupDepth = 0.24 + (1 - t * 0.35) * 0.18;
    const ruffleAmp = 0.022 + t * 0.065 + rand() * 0.015;
    const ruffleFreq = 2.0 + Math.floor(rand() * 2) + t * 1.2;
    const rufflePhase = rand() * Math.PI * 2;
    const twist = (rand() - 0.5) * 0.06;
    const tipCurl = 0.10 + t * 0.36 + rand() * 0.08;

    // Balanced UV mapping so multiple FULL readable "I love you" phrases fit cleanly per petal
    const uvScaleU = width * 0.135;
    const uvScaleV = length * 0.135;
    const uvOffsetU = rand() * 0.80;
    const uvOffsetV = rand() * 0.80;

    const shade = 0.80 + t * 0.24 + (rand() - 0.5) * 0.04;

    petals.push({
      index: i,
      t,
      angle,
      baseRadius,
      baseY,
      length,
      width,
      budTilt,
      bloomTilt,
      cupDepth,
      ruffleAmp,
      ruffleFreq,
      rufflePhase,
      twist,
      tipCurl,
      uvOffsetU,
      uvOffsetV,
      uvScaleU,
      uvScaleV,
      shade: Math.max(0.68, Math.min(1.08, shade)),
    });
  }

  return petals;
}

/**
 * Generates BOTH the flared botanical calyx sepals right under the flower head
 * AND 3 graceful, broad stem leaves where the green "I love you" phrases are
 * clearly visible and easy to read!
 */
export function generateSepalLayout(count = 8, seed = 4207): SepalSpec[] {
  const rand = createSeededRandom(seed);
  const sepals: SepalSpec[] = [];

  // Flared calyx sepals cradling the underside of the plump rosebud & open bloom
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    sepals.push({
      index: i,
      isStemLeaf: false,
      angle,
      baseRadius: 0.32 + (rand() - 0.5) * 0.02,
      baseY: -0.44,
      length: 1.44 + rand() * 0.26,
      width: 0.72 + rand() * 0.14,
      budTilt: 0.58 + (rand() - 0.5) * 0.06,
      bloomTilt: 1.56 + (rand() - 0.5) * 0.12,
      uvOffsetU: rand() * 0.72,
      uvOffsetV: rand() * 0.72,
      phase: rand() * Math.PI * 2,
    });
  }

  // Prominent graceful botanical stem leaves angled outward so green text reads crisply
  const leafConfigs = [
    { s: 0.26, angle: 0.92, length: 2.35, width: 1.52, tilt: 1.24 },
    { s: 0.44, angle: 4.02, length: 2.50, width: 1.60, tilt: 1.18 },
    { s: 0.62, angle: 2.22, length: 1.98, width: 1.28, tilt: 1.28 },
  ];

  leafConfigs.forEach((cfg, idx) => {
    const c = sampleStemCenter(cfg.s);
    sepals.push({
      index: count + idx,
      isStemLeaf: true,
      angle: cfg.angle,
      baseRadius: sampleStemRadius(cfg.s) * 0.85,
      baseY: c.y,
      length: cfg.length,
      width: cfg.width,
      budTilt: cfg.tilt - 0.12,
      bloomTilt: cfg.tilt,
      uvOffsetU: idx * 0.27,
      uvOffsetV: idx * 0.31,
      phase: idx * 1.9,
    });
  });

  return sepals;
}

export function sampleStemCenter(s: number): { x: number; y: number; z: number } {
  const y = -0.52 - s * 4.15;
  const x = Math.sin(s * Math.PI * 0.78) * 0.12 + s * s * 0.14;
  const z = Math.sin(s * Math.PI * 1.1) * -0.09;
  return { x, y, z };
}

export function sampleStemRadius(s: number): number {
  const receptacleFlare = Math.exp(-Math.pow(s / 0.09, 2)) * 0.22;
  const taper = 0.165 - s * 0.045;
  return Math.max(0.088, taper + receptacleFlare);
}

export function petalWidthEnvelope(uCentered: number, v: number): number {
  const baseNarrow = 0.22 + 0.78 * Math.pow(Math.sin(Math.min(1, v) * Math.PI * 0.62), 0.72);
  const crownCurve =
    v > 0.72
      ? Math.sqrt(Math.max(0.04, 1 - Math.pow((v - 0.72) / 0.28, 2.2) * 0.75))
      : 1.0;
  const notch = v > 0.85 ? 1.0 - 0.05 * Math.exp(-Math.pow(uCentered / 0.22, 2)) * ((v - 0.85) / 0.15) : 1.0;
  return baseNarrow * crownCurve * notch;
}

export function generateScatterParticles(
  count = 560,
  phraseCount = 117,
  seed = 900117
): ScatterParticleSpec[] {
  const rand = createSeededRandom(seed);
  const particles: ScatterParticleSpec[] = [];

  for (let i = 0; i < count; i++) {
    const isStem = i >= count * 0.82;
    const phraseIndex = Math.floor(rand() * phraseCount);

    if (isStem) {
      const s = rand();
      const c = sampleStemCenter(s);
      const r = sampleStemRadius(s);
      const theta = rand() * Math.PI * 2;
      const spreadR = 1.2 + rand() * 3.6;
      const startTheta = theta + (rand() - 0.5) * 1.4;
      particles.push({
        index: i,
        isStem: true,
        startX: c.x + Math.cos(startTheta) * spreadR,
        startY: c.y + (rand() - 0.5) * 0.8,
        startZ: c.z + Math.sin(startTheta) * spreadR,
        targetX: c.x + Math.cos(theta) * r,
        targetY: c.y,
        targetZ: c.z + Math.sin(theta) * r,
        delay: 0.05 + rand() * 0.34,
        phraseIndex,
        size: 0.24 + rand() * 0.18,
        swirl: (rand() - 0.5) * 2.2,
        brightness: 0.55 + rand() * 0.45,
        isAmbientWhisper: false,
      });
    } else {
      const theta = rand() * Math.PI * 2;
      const dist = 1.1 + Math.pow(rand(), 0.72) * 6.8;
      const startY = 1.4 + (rand() - 0.5) * 2.1 * (0.45 + 0.55 * (1 - dist / 8.0));

      const budV = rand();
      const budTheta = rand() * Math.PI * 2;
      const budProfile = Math.sin(Math.pow(budV, 0.65) * Math.PI * 0.96);
      const budR = 0.18 + budProfile * 0.88 * (0.45 + 0.55 * rand());
      const targetY = 0.15 + budV * 2.3;

      const isAmbientWhisper = i < 42;

      particles.push({
        index: i,
        isStem: false,
        startX: Math.cos(theta) * dist,
        startY,
        startZ: Math.sin(theta) * dist,
        targetX: Math.cos(budTheta) * budR,
        targetY,
        targetZ: Math.sin(budTheta) * budR,
        delay: rand() * 0.42,
        phraseIndex,
        size: isAmbientWhisper ? 0.28 + rand() * 0.22 : 0.24 + rand() * 0.26,
        swirl: (rand() > 0.5 ? 1 : -1) * (1.1 + rand() * 1.9),
        brightness: 0.48 + rand() * 0.52,
        isAmbientWhisper,
      });
    }
  }

  return particles;
}
