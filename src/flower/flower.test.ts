import test from "node:test";
import assert from "node:assert/strict";
import { LOVE_PHRASES, TOTAL_LANGUAGES } from "../data/languages";
import {
  createSeededRandom,
  generatePetalLayout,
  generateScatterParticles,
  generateSepalLayout,
  petalWidthEnvelope,
  sampleStemCenter,
  sampleStemRadius,
} from "./geometryMath";
import {
  SEQUENCE_DURATION,
  SEQUENCE_PHASES,
  evaluateSequence,
  getPhaseForTime,
} from "./choreography";

test("LOVE_PHRASES contains exactly 117 unique valid languages", () => {
  assert.equal(TOTAL_LANGUAGES, 117);
  assert.equal(LOVE_PHRASES.length, 117);

  const seenLangs = new Set<string>();
  for (const entry of LOVE_PHRASES) {
    assert.ok(entry.lang.trim().length > 0, `Empty lang name`);
    assert.ok(entry.text.trim().length > 0, `Empty phrase for ${entry.lang}`);
    assert.ok(entry.font.trim().length > 0, `Empty font for ${entry.lang}`);
    assert.ok(!seenLangs.has(entry.lang), `Duplicate language: ${entry.lang}`);
    seenLangs.add(entry.lang);
  }
});

test("opening entries match the reference JSON snippet order", () => {
  assert.equal(LOVE_PHRASES[0].lang, "English");
  assert.equal(LOVE_PHRASES[0].text, "I Love You");
  assert.equal(LOVE_PHRASES[1].lang, "Hindi");
  assert.equal(LOVE_PHRASES[2].lang, "Bengali");
  assert.equal(LOVE_PHRASES[3].lang, "French");
  assert.equal(LOVE_PHRASES[4].lang, "Spanish");
  assert.equal(LOVE_PHRASES[5].lang, "Portuguese");
  assert.equal(LOVE_PHRASES[6].lang, "Italian");
  assert.equal(LOVE_PHRASES[7].lang, "German");
  assert.equal(LOVE_PHRASES[8].lang, "Japanese");
  assert.equal(LOVE_PHRASES[9].lang, "Korean");
  assert.equal(LOVE_PHRASES[10].lang, "Chinese (Simplified)");
});

test("seeded PRNG is deterministic", () => {
  const a = createSeededRandom(12345);
  const b = createSeededRandom(12345);
  for (let i = 0; i < 10; i++) {
    assert.equal(a(), b());
  }
});

test("generatePetalLayout produces valid concentric petals", () => {
  const petals = generatePetalLayout(100, 117);
  assert.equal(petals.length, 100);
  assert.equal(petals[0].t, 0);
  assert.equal(petals[99].t, 1);

  for (const p of petals) {
    assert.ok(Number.isFinite(p.angle));
    assert.ok(p.length > 0 && p.width > 0);
    assert.ok(p.bloomTilt >= p.budTilt, "Outer bloom tilt should exceed bud tilt");
    assert.ok(p.uvOffsetU >= 0 && p.uvOffsetU < 1);
    assert.ok(p.uvOffsetV >= 0 && p.uvOffsetV < 1);
  }
});

test("stem and sepal geometry stay finite and tapered", () => {
  const top = sampleStemCenter(0);
  const bottom = sampleStemCenter(1);
  assert.ok(top.y > bottom.y);
  assert.ok(sampleStemRadius(0) > sampleStemRadius(1));

  const sepals = generateSepalLayout(8);
  assert.equal(sepals.length, 11);
  assert.equal(sepals.filter((s) => s.isStemLeaf).length, 3);
  for (const s of sepals) {
    assert.ok(s.bloomTilt >= s.budTilt);
    assert.ok(s.length > 0);
  }

  assert.ok(petalWidthEnvelope(0, 0.5) > petalWidthEnvelope(0, 0.01));
});

test("scatter particles index all phrases validly", () => {
  const particles = generateScatterParticles(400, TOTAL_LANGUAGES, 99);
  assert.equal(particles.length, 400);
  const stemCount = particles.filter((p) => p.isStem).length;
  assert.ok(stemCount > 40);
  for (const p of particles) {
    assert.ok(p.phraseIndex >= 0 && p.phraseIndex < TOTAL_LANGUAGES);
    assert.ok(Number.isFinite(p.startX) && Number.isFinite(p.targetY));
  }
});

test("choreography phases span the full sequence without gaps", () => {
  assert.equal(SEQUENCE_PHASES[0].start, 0);
  assert.equal(SEQUENCE_PHASES[SEQUENCE_PHASES.length - 1].end, SEQUENCE_DURATION);

  for (let i = 0; i < SEQUENCE_PHASES.length - 1; i++) {
    assert.equal(SEQUENCE_PHASES[i].end, SEQUENCE_PHASES[i + 1].start);
  }

  assert.equal(getPhaseForTime(1.0), "converge");
  assert.equal(getPhaseForTime(3.1), "bud");
  assert.equal(getPhaseForTime(7.5), "bloom");
  assert.equal(getPhaseForTime(12.5), "macro");
  assert.equal(getPhaseForTime(16.5), "underside");
  assert.equal(getPhaseForTime(21.0), "orbit");
});

test("evaluateSequence transitions cleanly from scattered cloud -> bud -> full bloom", () => {
  const t0 = evaluateSequence(0);
  const tBud = evaluateSequence(3.1);
  const tBloom = evaluateSequence(10.0);
  const tMacro = evaluateSequence(12.6);

  assert.equal(t0.convergeProgress, 0);
  assert.equal(t0.bloomProgress, 0);

  assert.equal(tBud.convergeProgress, 1);
  assert.equal(tBud.flowerAlpha, 1);
  assert.equal(tBud.bloomProgress, 0);

  assert.equal(tBloom.bloomProgress, 1);
  const tOrbit = evaluateSequence(21.0);
  const macroDist = Math.hypot(
    tMacro.camera.position.x,
    tMacro.camera.position.y,
    tMacro.camera.position.z
  );
  const orbitDist = Math.hypot(
    tOrbit.camera.position.x,
    tOrbit.camera.position.y,
    tOrbit.camera.position.z
  );
  assert.ok(macroDist < 5.0 && macroDist < orbitDist * 0.5, "Macro camera should zoom closely onto the petals");

  // Clamping safety
  const neg = evaluateSequence(-5);
  const over = evaluateSequence(999);
  assert.equal(neg.time, 0);
  assert.equal(over.time, SEQUENCE_DURATION);
});
