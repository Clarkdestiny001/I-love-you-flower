export type SequencePhase =
  | "converge"
  | "bud"
  | "bloom"
  | "macro"
  | "underside"
  | "orbit";

export interface PhaseInfo {
  id: SequencePhase;
  label: string;
  start: number;
  end: number;
  jumpTime: number;
}

export const SEQUENCE_DURATION = 34.0;

export const SEQUENCE_PHASES: PhaseInfo[] = [
  { id: "converge", label: "Converge", start: 0.0, end: 4.5, jumpTime: 1.6 },
  { id: "bud", label: "Bud", start: 4.5, end: 9.0, jumpTime: 6.8 },
  { id: "bloom", label: "Bloom", start: 9.0, end: 17.5, jumpTime: 15.2 },
  { id: "macro", label: "Macro", start: 17.5, end: 23.0, jumpTime: 20.2 },
  { id: "underside", label: "Underside", start: 23.0, end: 26.8, jumpTime: 25.0 },
  { id: "orbit", label: "Orbit", start: 26.8, end: SEQUENCE_DURATION, jumpTime: 29.8 },
];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

export interface SequenceState {
  time: number;
  phase: SequencePhase;
  convergeProgress: number;
  flowerAlpha: number;
  stemAlpha: number;
  bloomProgress: number;
  cloudAlpha: number;
  camera: CameraPose;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

interface Keyframe {
  t: number;
  pos: Vec3;
  target: Vec3;
  fov: number;
}

/**
 * Refined camera choreography giving generous velvety black margin above the bottom dock
 * and clean readable framing at every moment of the sequence.
 */
const CAMERA_KEYFRAMES: Keyframe[] = [
  // Converge intro: wide sweeping frontal view of the delicate swirling phrase nebula
  { t: 0.0, pos: { x: -0.5, y: 1.2, z: 12.6 }, target: { x: 0, y: 0.2, z: 0 }, fov: 42 },
  { t: 2.2, pos: { x: 0.2, y: 0.85, z: 11.4 }, target: { x: 0, y: 0.0, z: 0 }, fov: 41 },
  { t: 4.5, pos: { x: 0.0, y: 0.55, z: 10.6 }, target: { x: 0, y: -0.45, z: 0 }, fov: 40 },

  // Bud phase: full upright tulip bud + graceful slender green stem floating cleanly in black space
  { t: 7.0, pos: { x: 1.15, y: 0.85, z: 10.2 }, target: { x: 0, y: -0.55, z: 0 }, fov: 40 },
  { t: 9.2, pos: { x: 1.65, y: 1.65, z: 9.8 }, target: { x: 0, y: -0.25, z: 0 }, fov: 40 },

  // Bloom phase: sweeps up and slightly back to frame the entire lush rosette cleanly above the dock
  { t: 12.5, pos: { x: 1.0, y: 4.8, z: 8.8 }, target: { x: 0, y: 0.35, z: 0 }, fov: 40 },
  { t: 15.2, pos: { x: -0.35, y: 7.6, z: 6.8 }, target: { x: 0, y: 0.45, z: 0 }, fov: 40 },
  { t: 17.5, pos: { x: -0.9, y: 6.7, z: 6.4 }, target: { x: 0, y: 0.45, z: 0 }, fov: 40 },

  // Macro dive: gracefully glides across the curved face of layered outer-mid petals
  { t: 19.2, pos: { x: 0.0, y: 2.95, z: 3.15 }, target: { x: 0.15, y: 1.25, z: 0.25 }, fov: 43 },
  { t: 21.0, pos: { x: 0.55, y: 2.75, z: 2.85 }, target: { x: -0.05, y: 1.15, z: 0.15 }, fov: 43 },
  { t: 22.8, pos: { x: 1.05, y: 2.55, z: 3.45 }, target: { x: 0.0, y: 0.95, z: 0.0 }, fov: 42 },

  // Underside pullback: reveals the green text stem, flared calyx sepals & lacy underside
  { t: 24.4, pos: { x: 1.85, y: -2.25, z: 6.2 }, target: { x: 0, y: 0.15, z: 0 }, fov: 41 },
  { t: 26.6, pos: { x: 2.35, y: -1.15, z: 8.6 }, target: { x: 0, y: -0.45, z: 0 }, fov: 40 },

  // Heroic full bloom orbit: full stem + lush pink bloom centered cleanly in black void
  { t: 28.8, pos: { x: 1.5, y: 1.65, z: 11.2 }, target: { x: 0, y: -0.75, z: 0 }, fov: 39 },
  { t: 31.6, pos: { x: -0.9, y: 2.15, z: 11.4 }, target: { x: 0, y: -0.75, z: 0 }, fov: 39 },
  { t: 34.0, pos: { x: -0.5, y: 1.2, z: 12.6 }, target: { x: 0, y: 0.2, z: 0 }, fov: 42 },
];

function sampleCamera(time: number): CameraPose {
  const t = Math.max(0, Math.min(SEQUENCE_DURATION, time));
  let idx = 0;
  for (let i = 0; i < CAMERA_KEYFRAMES.length - 1; i++) {
    if (t >= CAMERA_KEYFRAMES[i].t && t <= CAMERA_KEYFRAMES[i + 1].t) {
      idx = i;
      break;
    }
  }
  const k0 = CAMERA_KEYFRAMES[idx];
  const k1 = CAMERA_KEYFRAMES[Math.min(CAMERA_KEYFRAMES.length - 1, idx + 1)];
  const span = Math.max(0.0001, k1.t - k0.t);
  const localT = clamp01((t - k0.t) / span);
  const eased = localT * localT * (3 - 2 * localT);

  return {
    position: lerpVec3(k0.pos, k1.pos, eased),
    target: lerpVec3(k0.target, k1.target, eased),
    fov: lerp(k0.fov, k1.fov, eased),
  };
}

export function getPhaseForTime(time: number): SequencePhase {
  const t = ((time % SEQUENCE_DURATION) + SEQUENCE_DURATION) % SEQUENCE_DURATION;
  for (const p of SEQUENCE_PHASES) {
    if (t >= p.start && t < p.end) {
      return p.id;
    }
  }
  return "orbit";
}

export function evaluateSequence(rawTime: number): SequenceState {
  const time = Math.max(0, Math.min(SEQUENCE_DURATION, rawTime));
  const phase = getPhaseForTime(time);

  const convergeProgress = smootherstep(0.15, 4.4, time);
  const flowerAlpha = smoothstep(1.9, 4.1, time);
  const stemAlpha = smoothstep(2.3, 4.4, time);
  const cloudFadeIn = smoothstep(0.0, 0.9, time);
  const cloudFadeOut = 1.0 - smoothstep(3.1, 4.9, time);
  const cloudAlpha = cloudFadeIn * cloudFadeOut;
  const bloomProgress = smootherstep(8.2, 16.4, time);

  const camera = sampleCamera(time);

  return {
    time,
    phase,
    convergeProgress,
    flowerAlpha,
    stemAlpha,
    bloomProgress,
    cloudAlpha,
    camera,
  };
}
