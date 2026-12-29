export interface PetalSpec {
  index: number;
  /** Normalized depth from innermost center (0) to outermost guard petal (1) */
  t: number;
  /** Azimuthal angle around flower stem (radians) */
  angle: number;
  /** Radial base offset from stem axis */
  baseRadius: number;
  /** Height offset above the calyx top */
  baseY: number;
  /** Petal length along its spine */
  length: number;
  /** Petal maximum width */
  width: number;
  /** Closed bud tilt angle from +Y axis (radians) */
  budTilt: number;
  /** Full bloom tilt angle from +Y axis (radians) */
  bloomTilt: number;
  /** Transverse cupping curvature */
  cupDepth: number;
  /** Ruffle wave amplitude at tip */
  ruffleAmp: number;
  /** Ruffle spatial frequency */
  ruffleFreq: number;
  /** Ruffle phase offset */
  rufflePhase: number;
  /** Sideways twist angle (subtle natural imperfection) */
  twist: number;
  /** Outward tip curl strength in full bloom */
  tipCurl: number;
  /** UV offset into the multilingual text atlas */
  uvOffsetU: number;
  uvOffsetV: number;
  /** UV repeat scale so text density stays uniform across petal sizes */
  uvScaleU: number;
  uvScaleV: number;
  /** Shade multiplier (inner petals richer & slightly deeper) */
  shade: number;
}

export interface SepalSpec {
  index: number;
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

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.507764°

/** Deterministic Mulberry32 PRNG */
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
 * Generates clean, well-separated botanical rose/peony whorls that morph smoothly
 * from a rounded teardrop tulip bud into a lush layered rosette with distinct
 * overlapping scalloped petals.
 */
export function generatePetalLayout(count = 72, seed = 1170214): PetalSpec[] {
  const rand = createSeededRandom(seed);
  const petals: PetalSpec[] = [];

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0; // 0 = inner core, 1 = outer guard
    const angle = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.08;

    // Deliberate radial stepping closes the center core richly and prevents layer z-fighting
    const baseRadius = 0.015 + Math.pow(t, 1.24) * 0.56;
    const baseY = 0.28 - Math.pow(t, 1.0) * 0.28;

    // Generous rounded garden-rose / peony petal proportions
    const length = 1.68 + Math.pow(t, 0.72) * 1.42 + (rand() - 0.5) * 0.14;
    const width = 0.98 + Math.pow(t, 0.74) * 1.42 + (rand() - 0.5) * 0.14;

    // Bud silhouette: gracefully curved upright teardrop tulip/rosebud
    const budTilt = 0.06 + Math.pow(t, 1.35) * 0.38 + (rand() - 0.5) * 0.025;

    // Full bloom silhouette: tight upright core, sweeping cupped mid-layers,
    // softly reflexed broad outer guard petals
    const bloomTilt = 0.22 + Math.pow(t, 0.86) * 1.46 + (rand() - 0.5) * 0.06;

    const cupDepth = 0.28 + (1 - t * 0.35) * 0.24;
    const ruffleAmp = 0.032 + t * 0.10 + rand() * 0.025;
    const ruffleFreq = 2.0 + Math.floor(rand() * 3) + t * 1.5;
    const rufflePhase = rand() * Math.PI * 2;
    const twist = (rand() - 0.5) * 0.11;
    const tipCurl = 0.12 + t * 0.42 + rand() * 0.1;

    // Slightly larger, ultra-legible serif text scale across every petal
    const uvScaleU = width * 0.175;
    const uvScaleV = length * 0.175;
    const uvOffsetU = rand() * 0.8;
    const uvOffsetV = rand() * 0.8;

    // Progressive depth richness: inner core darker crimson, outer whorls luminous blush
    const shade = 0.66 + t * 0.34 + (rand() - 0.5) * 0.06;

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
      shade: Math.max(0.48, Math.min(1.06, shade)),
    });
  }

  return petals;
}

/**
 * Generates sculpted pointed botanical sepals cradling the base of the bloom.
 */
export function generateSepalLayout(count = 8, seed = 4207): SepalSpec[] {
  const rand = createSeededRandom(seed);
  const sepals: SepalSpec[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    sepals.push({
      index: i,
      angle,
      baseRadius: 0.20 + (rand() - 0.5) * 0.025,
      baseY: -0.14,
      length: 1.08 + rand() * 0.22,
      width: 0.44 + rand() * 0.10,
      budTilt: 0.36 + (rand() - 0.5) * 0.05,
      bloomTilt: 1.62 + (rand() - 0.5) * 0.14,
      uvOffsetU: rand() * 0.72,
      uvOffsetV: rand() * 0.72,
      phase: rand() * Math.PI * 2,
    });
  }

  return sepals;
}

/**
 * Evaluates a slender graceful curved stem centerline from calyx bottom (s=0) to stem foot (s=1).
 */
export function sampleStemCenter(s: number): { x: number; y: number; z: number } {
  const y = -0.16 - s * 5.1;
  const x = Math.sin(s * Math.PI * 0.78) * 0.12 + s * s * 0.16;
  const z = Math.sin(s * Math.PI * 1.1) * -0.09;
  return { x, y, z };
}

/**
 * Slender delicate stem radius tapering softly below the receptacle cup.
 */
export function sampleStemRadius(s: number): number {
  const receptacleFlare = Math.exp(-Math.pow(s / 0.085, 2)) * 0.19;
  const taper = 0.125 - s * 0.04;
  return Math.max(0.068, taper + receptacleFlare);
}

/**
 * Petal width envelope across normalized length v in [0, 1].
 */
export function petalWidthEnvelope(uCentered: number, v: number): number {
  const baseNarrow = 0.22 + 0.78 * Math.pow(Math.sin(Math.min(1, v) * Math.PI * 0.62), 0.72);
  const crownCurve =
    v > 0.72
      ? Math.sqrt(Math.max(0.04, 1 - Math.pow((v - 0.72) / 0.28, 2.2) * 0.75))
      : 1.0;
  const notch = v > 0.85 ? 1.0 - 0.05 * Math.exp(-Math.pow(uCentered / 0.22, 2)) * ((v - 0.85) / 0.15) : 1.0;
  return baseNarrow * crownCurve * notch;
}

/**
 * Generates delicate drifting multilingual phrase particles arranged in a wide
 * galactic disk that swirls inward into the tulip bud (matching frames 00:00–00:03).
 */
export function generateScatterParticles(
  count = 540,
  phraseCount = 117,
  seed = 900117
): ScatterParticleSpec[] {
  const rand = createSeededRandom(seed);
  const particles: ScatterParticleSpec[] = [];

  for (let i = 0; i < count; i++) {
    const isStem = i >= count * 0.84;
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
        size: 0.22 + rand() * 0.18,
        swirl: (rand() - 0.5) * 2.2,
        brightness: 0.45 + rand() * 0.55,
        isAmbientWhisper: false,
      });
    } else {
      // Wide graceful horizontal galaxy cloud (lots of black negative space around it!)
      const theta = rand() * Math.PI * 2;
      const dist = 1.1 + Math.pow(rand(), 0.72) * 6.8;
      const startY = 1.4 + (rand() - 0.5) * 2.1 * (0.45 + 0.55 * (1 - dist / 8.0));

      // Target: rounded teardrop tulip bud envelope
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
        size: isAmbientWhisper ? 0.28 + rand() * 0.22 : 0.22 + rand() * 0.26,
        swirl: (rand() > 0.5 ? 1 : -1) * (1.1 + rand() * 1.9),
        brightness: 0.42 + rand() * 0.58,
        isAmbientWhisper,
      });
    }
  }

  return particles;
}
