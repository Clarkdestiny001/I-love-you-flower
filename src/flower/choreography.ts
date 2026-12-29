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

export const SEQUENCE_DURATION = 24.0;

export const SEQUENCE_PHASES: PhaseInfo[] = [
  { id: "converge", label: "Converge", start: 0.0, end: 2.2, jumpTime: 1.0 },
  { id: "bud", label: "Bud", start: 2.2, end: 4.0, jumpTime: 3.1 },
  { id: "bloom", label: "Bloom", start: 4.0, end: 10.2, jumpTime: 8.4 },
  { id: "macro", label: "Macro", start: 10.2, end: 15.0, jumpTime: 12.6 },
  { id: "underside", label: "Underside", start: 15.0, end: 18.4, jumpTime: 16.8 },
  { id: "orbit", label: "Orbit", start: 18.4, end: SEQUENCE_DURATION, jumpTime: 21.0 },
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
 * Crisp, movie-paced camera choreography keeping the full rose, stem, and tappable
 * green leaves cleanly framed above the title at every moment.
 */
const CAMERA_KEYFRAMES: Keyframe[] = [
  // Converge intro: brisk magical phrase cloud swirling inward
  { t: 0.0, pos: { x: -0.4, y: 1.0, z: 12.6 }, target: { x: 0, y: -0.5, z: 0 }, fov: 42 },
  { t: 1.4, pos: { x: 0.2, y: 0.75, z: 11.8 }, target: { x: 0, y: -0.85, z: 0 }, fov: 41 },
  { t: 2.8, pos: { x: 0.1, y: 0.55, z: 11.4 }, target: { x: 0, y: -1.3, z: 0 }, fov: 40 },

  // Bud phase: full upright bud + crisp green stem & tappable leaves
  { t: 4.5, pos: { x: 1.25, y: 0.6, z: 12.2 }, target: { x: 0, y: -1.8, z: 0 }, fov: 40 },
  { t: 6.2, pos: { x: 1.7, y: 1.35, z: 11.6 }, target: { x: 0, y: -1.5, z: 0 }, fov: 40 },

  // Bloom phase: sweeps up smoothly as the petals unfurl into a full sculpted rose
  { t: 8.8, pos: { x: 0.9, y: 5.5, z: 11.6 }, target: { x: 0, y: -1.65, z: 0 }, fov: 40 },
  { t: 10.6, pos: { x: -0.35, y: 8.8, z: 9.8 }, target: { x: 0, y: -1.55, z: 0 }, fov: 40 },
  { t: 12.2, pos: { x: -0.85, y: 7.8, z: 9.0 }, target: { x: 0, y: -1.35, z: 0 }, fov: 40 },

  // Macro dive: gracefully glides across crisp readable multilingual serif text
  { t: 13.6, pos: { x: 0.0, y: 2.95, z: 3.15 }, target: { x: 0.12, y: 1.12, z: 0.22 }, fov: 43 },
  { t: 15.2, pos: { x: 0.55, y: 2.72, z: 2.85 }, target: { x: -0.05, y: 1.02, z: 0.14 }, fov: 43 },
  { t: 17.0, pos: { x: 1.05, y: 2.52, z: 3.45 }, target: { x: 0.0, y: 0.85, z: 0.0 }, fov: 42 },

  // Underside pullback: showcases the emerald stem, flared calyx sepals, and tappable leaves
  { t: 18.6, pos: { x: 2.1, y: -1.75, z: 10.8 }, target: { x: 0, y: -1.45, z: 0 }, fov: 41 },
  { t: 20.4, pos: { x: 2.5, y: -0.95, z: 12.8 }, target: { x: 0, y: -1.9, z: 0 }, fov: 40 },

  // Heroic full bloom orbit: full pink rose + stem + broad green leaves
  { t: 22.4, pos: { x: 1.65, y: 1.4, z: 15.0 }, target: { x: 0, y: -2.45, z: 0 }, fov: 40 },
  { t: 24.4, pos: { x: -1.0, y: 1.85, z: 15.2 }, target: { x: 0, y: -2.45, z: 0 }, fov: 40 },
  { t: 26.0, pos: { x: -0.4, y: 1.0, z: 14.4 }, target: { x: 0, y: -1.15, z: 0 }, fov: 42 },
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

  const convergeProgress = smootherstep(0.1, 2.7, time);
  const flowerAlpha = smoothstep(1.0, 2.6, time);
  const stemAlpha = smoothstep(1.2, 2.8, time);
  const cloudFadeIn = smoothstep(0.0, 0.5, time);
  const cloudFadeOut = 1.0 - smoothstep(2.0, 3.2, time);
  const cloudAlpha = cloudFadeIn * cloudFadeOut;
  const bloomProgress = smootherstep(5.6, 11.4, time);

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
