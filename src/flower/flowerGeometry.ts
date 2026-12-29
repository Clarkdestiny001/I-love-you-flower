import * as THREE from "three";
import {
  type PetalSpec,
  type ScatterParticleSpec,
  type SepalSpec,
  sampleStemCenter,
  sampleStemRadius,
} from "./geometryMath";
import { PHRASE_ATLAS_LAYOUT } from "./textAtlases";

/**
 * Merges all 100+ curved, finely subdivided petals into a single BufferGeometry.
 * Petal morphing from tight bud -> wide ruffled peony bloom happens in the vertex shader
 * so the entire flower head draws in ONE draw call at 60 FPS.
 */
export function buildPetalGeometry(petals: PetalSpec[]): THREE.BufferGeometry {
  const segU = 10;
  const segV = 12;
  const vertsPerPetal = (segU + 1) * (segV + 1);
  const idxPerPetal = segU * segV * 6;
  const totalVerts = petals.length * vertsPerPetal;
  const totalIdx = petals.length * idxPerPetal;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const localUVs = new Float32Array(totalVerts * 2);
  const baseAttr = new Float32Array(totalVerts * 4); // baseRadius, baseY, length, width
  const shapeAttr = new Float32Array(totalVerts * 4); // budTilt, bloomTilt, cupDepth, tipCurl
  const ruffleAttr = new Float32Array(totalVerts * 4); // ruffleAmp, ruffleFreq, rufflePhase, twist
  const metaAttr = new Float32Array(totalVerts * 3); // angle, t, shade
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (let p = 0; p < petals.length; p++) {
    const petal = petals[p];
    const baseVertex = vOffset;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const p3 = vOffset * 3;
        const p2 = vOffset * 2;
        const p4 = vOffset * 4;

        // Placeholder resting coordinates (overridden by vertex shader deformation)
        positions[p3] = (u - 0.5) * petal.width;
        positions[p3 + 1] = petal.baseY + v * petal.length;
        positions[p3 + 2] = petal.baseRadius;

        // Uniform physical-scale text mapping with per-petal atlas offset
        uvs[p2] = petal.uvOffsetU + (u - 0.5) * petal.uvScaleU;
        uvs[p2 + 1] = petal.uvOffsetV + v * petal.uvScaleV;

        localUVs[p2] = u;
        localUVs[p2 + 1] = v;

        baseAttr[p4] = petal.baseRadius;
        baseAttr[p4 + 1] = petal.baseY;
        baseAttr[p4 + 2] = petal.length;
        baseAttr[p4 + 3] = petal.width;

        shapeAttr[p4] = petal.budTilt;
        shapeAttr[p4 + 1] = petal.bloomTilt;
        shapeAttr[p4 + 2] = petal.cupDepth;
        shapeAttr[p4 + 3] = petal.tipCurl;

        ruffleAttr[p4] = petal.ruffleAmp;
        ruffleAttr[p4 + 1] = petal.ruffleFreq;
        ruffleAttr[p4 + 2] = petal.rufflePhase;
        ruffleAttr[p4 + 3] = petal.twist;

        metaAttr[p3] = petal.angle;
        metaAttr[p3 + 1] = petal.t;
        metaAttr[p3 + 2] = petal.shade;

        vOffset++;
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = baseVertex + iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;

        indices[iOffset++] = a;
        indices[iOffset++] = b;
        indices[iOffset++] = d;

        indices[iOffset++] = a;
        indices[iOffset++] = d;
        indices[iOffset++] = c;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aLocalUV", new THREE.BufferAttribute(localUVs, 2));
  geometry.setAttribute("aBase", new THREE.BufferAttribute(baseAttr, 4));
  geometry.setAttribute("aShape", new THREE.BufferAttribute(shapeAttr, 4));
  geometry.setAttribute("aRuffle", new THREE.BufferAttribute(ruffleAttr, 4));
  geometry.setAttribute("aMeta", new THREE.BufferAttribute(metaAttr, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  // Generous bounding sphere so dynamic bloom never frustum-culls
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 8.0);
  return geometry;
}

/**
 * Builds an individual rose petal in local coordinates (origin at its curved center
 * pivot, facing +Z) with its exact real size, cup depth, crown curve, and ruffles
 * so Three.js raycasting, detaching, dragging, and rotating match 1:1 visually.
 */
export function buildSinglePetalGeometry(petal: PetalSpec): THREE.BufferGeometry {
  const segU = 10;
  const segV = 12;
  const totalVerts = (segU + 1) * (segV + 1);
  const totalIdx = segU * segV * 6;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const localUVs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p3 = vOffset * 3;
      const p2 = vOffset * 2;

      const uC = u - 0.5;
      const baseNarrow = 0.22 + 0.78 * Math.pow(Math.sin(Math.min(1, v) * 1.98), 0.72);
      const crownCurve =
        v > 0.58
          ? Math.sqrt(Math.max(0.03, 1.0 - Math.pow((v - 0.58) / 0.42, 2.0) * 0.86))
          : 1.0;
      const notch =
        v > 0.84
          ? 1.0 - 0.045 * Math.exp(-Math.pow(uC / 0.22, 2.0)) * ((v - 0.84) / 0.16)
          : 1.0;

      const x = uC * petal.width * baseNarrow * crownCurve * notch * 1.12;
      const y = (v - 0.0) * petal.length;

      const edgeMask = Math.max(0, Math.min(1, (v - 0.64) / 0.36)) * (0.2 + 0.8 * Math.abs(uC) * 2.0);
      const ruffleWave =
        Math.sin(u * petal.ruffleFreq * Math.PI * 2 + petal.rufflePhase) * petal.ruffleAmp * 0.75;
      const zCup = -Math.pow(Math.abs(uC) * 2.0, 1.85) * petal.cupDepth * 0.85 * Math.sin(v * 2.95);
      const tipCurl = Math.pow(v, 2.15) * petal.tipCurl * 0.38;

      const z = zCup + tipCurl + ruffleWave * edgeMask;

      positions[p3] = x;
      positions[p3 + 1] = y;
      positions[p3 + 2] = z;

      uvs[p2] = petal.uvOffsetU + (u - 0.5) * petal.uvScaleU;
      uvs[p2 + 1] = petal.uvOffsetV + v * petal.uvScaleV;

      localUVs[p2] = u;
      localUVs[p2 + 1] = v;

      vOffset++;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices[iOffset++] = a;
      indices[iOffset++] = b;
      indices[iOffset++] = d;
      indices[iOffset++] = a;
      indices[iOffset++] = d;
      indices[iOffset++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aLocalUV", new THREE.BufferAttribute(localUVs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

export interface MorphablePetalResult {
  geometry: THREE.BufferGeometry;
  budPositions: Float32Array;
  openPositions: Float32Array;
  budBaseRadius: number;
  budBaseY: number;
}

/**
 * Builds an individual rose petal with BOTH:
 * - `budPositions`: plump lower belly hugging inward around a tight spiral dome crown
 *   so the closed stage looks like a real folded teardrop rosebud (never a flaring cone!)
 * - `openPositions`: lush cupped & ruffled open rose petal matching real size & text scale.
 */
export function buildMorphablePetalGeometry(petal: PetalSpec): MorphablePetalResult {
  const segU = 10;
  const segV = 12;
  const totalVerts = (segU + 1) * (segV + 1);
  const totalIdx = segU * segV * 6;

  const t = petal.t;
  const budBaseRadius = 0.09 + t * 0.27;
  const budBaseY = -0.06 - t * 0.38;

  const openPositions = new Float32Array(totalVerts * 3);
  const budPositions = new Float32Array(totalVerts * 3);
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const localUVs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p3 = vOffset * 3;
      const p2 = vOffset * 2;
      const uC = u - 0.5;

      // 1. Open rose petal shape (matches real plucked petal size & ruffled rim)
      const baseNarrow = 0.22 + 0.78 * Math.pow(Math.sin(Math.min(1, v) * 1.98), 0.72);
      const crownCurve =
        v > 0.58
          ? Math.sqrt(Math.max(0.03, 1.0 - Math.pow((v - 0.58) / 0.42, 2.0) * 0.86))
          : 1.0;
      const notch =
        v > 0.84
          ? 1.0 - 0.045 * Math.exp(-Math.pow(uC / 0.22, 2.0)) * ((v - 0.84) / 0.16)
          : 1.0;

      const openX = uC * petal.width * baseNarrow * crownCurve * notch * 1.12;
      const openY = v * petal.length;
      const edgeMask = Math.max(0, Math.min(1, (v - 0.64) / 0.36)) * (0.2 + 0.8 * Math.abs(uC) * 2.0);
      const ruffleWave =
        Math.sin(u * petal.ruffleFreq * Math.PI * 2 + petal.rufflePhase) * petal.ruffleAmp * 0.75;
      const zCup = -Math.pow(Math.abs(uC) * 2.0, 1.85) * petal.cupDepth * 0.85 * Math.sin(v * 2.95);
      const tipCurl = Math.pow(v, 2.15) * petal.tipCurl * 0.38;
      const openZ = zCup + tipCurl + ruffleWave * edgeMask;

      openPositions[p3] = openX;
      openPositions[p3 + 1] = openY;
      openPositions[p3 + 2] = openZ;

      // 2. Real folded teardrop rosebud shape: plump rounded belly + inward-tucking crown!
      const budWidthEnv =
        (0.32 + 0.68 * Math.pow(Math.sin(Math.min(1, v) * Math.PI * 0.82), 0.7)) *
        (v > 0.72 ? Math.sqrt(Math.max(0.06, 1.0 - Math.pow((v - 0.72) / 0.28, 1.9) * 0.82)) : 1.0);
      const budWidth = petal.width * (0.68 + t * 0.16) * budWidthEnv;
      const budLen = petal.length * (0.88 - t * 0.08);

      // Gentle cylindrical spiral embrace around the center axis
      const arcAngle = uC * (0.72 + t * 0.34);
      const belly = Math.sin(v * Math.PI * 0.84) * (0.26 + t * 0.44);
      const tuck = Math.pow(v, 1.8) * (0.16 + t * 0.30);
      const lipKiss = Math.pow(Math.max(0, (v - 0.86) / 0.14), 1.8) * (0.02 + t * 0.06);
      const centerR = budBaseRadius + belly - tuck + lipKiss;
      const wrapIn = Math.pow(Math.abs(uC) * 2.0, 1.7) * Math.min(0.45, centerR * 0.62) * Math.sin(Math.min(1, v) * Math.PI * 0.92);

      // Twist slightly as petals shingle into a classic rosebud spiral swirl
      const swirlShift = (v * 0.16) * (t * 0.6 + 0.4) * (petal.index % 2 === 0 ? 1 : 0.85);
      const budX = uC * budWidth * Math.cos(arcAngle * 0.5) + swirlShift;
      const budY = v * budLen;
      const budZ = (belly - tuck + lipKiss) - wrapIn;

      budPositions[p3] = budX;
      budPositions[p3 + 1] = budY;
      budPositions[p3 + 2] = budZ;

      positions[p3] = budX;
      positions[p3 + 1] = budY;
      positions[p3 + 2] = budZ;

      uvs[p2] = petal.uvOffsetU + (u - 0.5) * petal.uvScaleU;
      uvs[p2 + 1] = petal.uvOffsetV + v * petal.uvScaleV;

      localUVs[p2] = u;
      localUVs[p2 + 1] = v;

      vOffset++;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices[iOffset++] = a;
      indices[iOffset++] = b;
      indices[iOffset++] = d;
      indices[iOffset++] = a;
      indices[iOffset++] = d;
      indices[iOffset++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aLocalUV", new THREE.BufferAttribute(localUVs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  // Generous bounding sphere so dynamic bud->bloom morphing never frustum-culls
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, petal.length * 0.5, 0), petal.length + petal.width);
  return {
    geometry,
    budPositions,
    openPositions,
    budBaseRadius,
    budBaseY,
  };
}

/**
 * Builds the curved tubular botanical stem and receptacle plus flaring green calyx sepals
 * in a single merged BufferGeometry draped in dense multilingual green text.
 */
export function buildStemAndSepalGeometry(sepals: SepalSpec[]): THREE.BufferGeometry {
  const stemSegY = 28;
  const stemSegR = 14;
  const stemVerts = (stemSegY + 1) * (stemSegR + 1);
  const stemIdx = stemSegY * stemSegR * 6;

  const sepSegU = 6;
  const sepSegV = 8;
  const vertsPerSepal = (sepSegU + 1) * (sepSegV + 1);
  const idxPerSepal = sepSegU * sepSegV * 6;

  const totalVerts = stemVerts + sepals.length * vertsPerSepal;
  const totalIdx = stemIdx + sepals.length * idxPerSepal;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const kinds = new Float32Array(totalVerts * 4); // kind (0=stem,1=sepal), u, v, shade
  const sepalData = new Float32Array(totalVerts * 4); // angle, budTilt, bloomTilt, phase
  const sepalSize = new Float32Array(totalVerts * 4); // baseRadius, baseY, length, width
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  // 1. Curved stem + swollen top receptacle
  for (let iy = 0; iy <= stemSegY; iy++) {
    const s = iy / stemSegY;
    const c = sampleStemCenter(s);
    const cNext = sampleStemCenter(Math.min(1, s + 0.01));
    const r = sampleStemRadius(s);

    const tx = cNext.x - c.x;
    const ty = cNext.y - c.y;
    const tz = cNext.z - c.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    const tangent = new THREE.Vector3(tx / tLen, ty / tLen, tz / tLen);
    const upRef = Math.abs(tangent.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const binorm = new THREE.Vector3().crossVectors(tangent, upRef).normalize();
    const normBasis = new THREE.Vector3().crossVectors(binorm, tangent).normalize();

    for (let ir = 0; ir <= stemSegR; ir++) {
      const u = ir / stemSegR;
      const theta = u * Math.PI * 2;
      const nx = Math.cos(theta) * normBasis.x + Math.sin(theta) * binorm.x;
      const ny = Math.cos(theta) * normBasis.y + Math.sin(theta) * binorm.y;
      const nz = Math.cos(theta) * normBasis.z + Math.sin(theta) * binorm.z;

      const p3 = vOffset * 3;
      const p2 = vOffset * 2;
      const p4 = vOffset * 4;

      positions[p3] = c.x + nx * r;
      positions[p3 + 1] = c.y + ny * r;
      positions[p3 + 2] = c.z + nz * r;

      normals[p3] = nx;
      normals[p3 + 1] = ny;
      normals[p3 + 2] = nz;

      // Wrap text cleanly around stem circumference reading left-to-right on front face
      uvs[p2] = (1.0 - u) * 0.48;
      uvs[p2 + 1] = s * 0.96;

      kinds[p4] = 0.0;
      kinds[p4 + 1] = u;
      kinds[p4 + 2] = 1.0 - s;
      kinds[p4 + 3] = 0.72 + (1 - s) * 0.28;

      vOffset++;
    }
  }

  for (let iy = 0; iy < stemSegY; iy++) {
    for (let ir = 0; ir < stemSegR; ir++) {
      const a = iy * (stemSegR + 1) + ir;
      const b = a + 1;
      const c = a + (stemSegR + 1);
      const d = c + 1;

      indices[iOffset++] = a;
      indices[iOffset++] = c;
      indices[iOffset++] = d;

      indices[iOffset++] = a;
      indices[iOffset++] = d;
      indices[iOffset++] = b;
    }
  }

  // 2. Pointed flaring green calyx sepals
  for (let si = 0; si < sepals.length; si++) {
    const sepal = sepals[si];
    const baseVertex = vOffset;

    for (let iv = 0; iv <= sepSegV; iv++) {
      const v = iv / sepSegV;
      for (let iu = 0; iu <= sepSegU; iu++) {
        const u = iu / sepSegU;
        const p3 = vOffset * 3;
        const p2 = vOffset * 2;
        const p4 = vOffset * 4;

        positions[p3] = (u - 0.5) * sepal.width;
        positions[p3 + 1] = sepal.baseY + v * sepal.length;
        positions[p3 + 2] = sepal.baseRadius;

        normals[p3] = 0;
        normals[p3 + 1] = 0;
        normals[p3 + 2] = 1;

        // Multiple complete readable green lines across each broad leaf & calyx sepal
        const uvScaleX = sepal.isStemLeaf ? 0.21 : 0.17;
        const uvScaleY = sepal.isStemLeaf ? 0.25 : 0.21;
        uvs[p2] = sepal.uvOffsetU + (u - 0.5) * uvScaleX;
        uvs[p2 + 1] = sepal.uvOffsetV + v * uvScaleY;

        kinds[p4] = sepal.isStemLeaf ? 2.0 : 1.0;
        kinds[p4 + 1] = u;
        kinds[p4 + 2] = v;
        kinds[p4 + 3] = sepal.isStemLeaf ? 0.95 + v * 0.12 : 0.85 + v * 0.2;

        sepalData[p4] = sepal.angle;
        sepalData[p4 + 1] = sepal.budTilt;
        sepalData[p4 + 2] = sepal.bloomTilt;
        sepalData[p4 + 3] = sepal.phase;

        sepalSize[p4] = sepal.baseRadius;
        sepalSize[p4 + 1] = sepal.baseY;
        sepalSize[p4 + 2] = sepal.length;
        sepalSize[p4 + 3] = sepal.width;

        vOffset++;
      }
    }

    for (let iv = 0; iv < sepSegV; iv++) {
      for (let iu = 0; iu < sepSegU; iu++) {
        const a = baseVertex + iv * (sepSegU + 1) + iu;
        const b = a + 1;
        const c = a + (sepSegU + 1);
        const d = c + 1;

        indices[iOffset++] = a;
        indices[iOffset++] = b;
        indices[iOffset++] = d;

        indices[iOffset++] = a;
        indices[iOffset++] = d;
        indices[iOffset++] = c;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 4));
  geometry.setAttribute("aSepalData", new THREE.BufferAttribute(sepalData, 4));
  geometry.setAttribute("aSepalSize", new THREE.BufferAttribute(sepalSize, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -2.5, 0), 8.0);
  return geometry;
}

/**
 * Builds an individual curved botanical stem leaf mesh centered around its base attachment
 * point so it can be raycasted, detached, and smoothly flutter downward when tapped.
 */
export function buildSingleLeafGeometry(leaf: SepalSpec): THREE.BufferGeometry {
  const segU = 8;
  const segV = 12;
  const totalVerts = (segU + 1) * (segV + 1);
  const totalIdx = segU * segV * 6;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const kinds = new Float32Array(totalVerts * 4);
  const sepalData = new Float32Array(totalVerts * 4);
  const sepalSize = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p3 = vOffset * 3;
      const p2 = vOffset * 2;
      const p4 = vOffset * 4;

      const uC = u - 0.5;
      const taper = Math.sin(Math.pow(v, 0.52) * Math.PI) * (0.98 - v * 0.12);
      const x = uC * leaf.width * Math.max(0.06, taper);
      const sLen = v * leaf.length;
      const tilt = leaf.bloomTilt;
      const curl = Math.pow(v, 1.7) * 0.34;
      const sY = sLen * Math.cos(tilt + curl * 0.35);
      const sZ = sLen * Math.sin(tilt + curl * 0.35) - Math.pow(Math.abs(uC) * 2.0, 1.7) * 0.12;

      positions[p3] = x;
      positions[p3 + 1] = sY;
      positions[p3 + 2] = sZ;

      normals[p3] = 0;
      normals[p3 + 1] = Math.sin(tilt);
      normals[p3 + 2] = Math.cos(tilt);

      uvs[p2] = leaf.uvOffsetU + (u - 0.5) * 0.21;
      uvs[p2 + 1] = leaf.uvOffsetV + v * 0.25;

      kinds[p4] = 2.0;
      kinds[p4 + 1] = u;
      kinds[p4 + 2] = v;
      kinds[p4 + 3] = 0.98 + v * 0.12;

      sepalData[p4] = 0;
      sepalData[p4 + 1] = 0;
      sepalData[p4 + 2] = 0;
      sepalData[p4 + 3] = leaf.phase;

      sepalSize[p4] = 0;
      sepalSize[p4 + 1] = 0;
      sepalSize[p4 + 2] = leaf.length;
      sepalSize[p4 + 3] = leaf.width;

      vOffset++;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices[iOffset++] = a;
      indices[iOffset++] = b;
      indices[iOffset++] = d;
      indices[iOffset++] = a;
      indices[iOffset++] = d;
      indices[iOffset++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 4));
  geometry.setAttribute("aSepalData", new THREE.BufferAttribute(sepalData, 4));
  geometry.setAttribute("aSepalSize", new THREE.BufferAttribute(sepalSize, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Builds camera-facing billboard quads for the swirling multilingual phrase cloud
 * intro (single draw call).
 */
export function buildScatterCloudGeometry(
  particles: ScatterParticleSpec[]
): THREE.BufferGeometry {
  const { cols, rows } = PHRASE_ATLAS_LAYOUT;
  const totalVerts = particles.length * 4;
  const totalIdx = particles.length * 6;

  const positions = new Float32Array(totalVerts * 3);
  const startAttr = new Float32Array(totalVerts * 3);
  const targetAttr = new Float32Array(totalVerts * 3);
  const cornerAttr = new Float32Array(totalVerts * 2);
  const uvAttr = new Float32Array(totalVerts * 2);
  const metaAttr = new Float32Array(totalVerts * 4); // delay, swirl, size, isStem
  const extraAttr = new Float32Array(totalVerts * 2); // brightness, isAmbientWhisper
  const indices = new Uint32Array(totalIdx);

  const corners: [number, number][] = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];

  let vOffset = 0;
  let iOffset = 0;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const col = p.phraseIndex % cols;
    const row = Math.floor(p.phraseIndex / cols);

    const u0 = col / cols;
    const u1 = (col + 1) / cols;
    // Canvas textures flip Y vertically in WebGL UV space
    const vTop = 1.0 - row / rows;
    const vBot = 1.0 - (row + 1) / rows;

    const uvCorners: [number, number][] = [
      [u0, vBot],
      [u1, vBot],
      [u1, vTop],
      [u0, vTop],
    ];

    const baseV = vOffset;

    for (let c = 0; c < 4; c++) {
      const p3 = vOffset * 3;
      const p2 = vOffset * 2;
      const p4 = vOffset * 4;

      positions[p3] = p.startX;
      positions[p3 + 1] = p.startY;
      positions[p3 + 2] = p.startZ;

      startAttr[p3] = p.startX;
      startAttr[p3 + 1] = p.startY;
      startAttr[p3 + 2] = p.startZ;

      targetAttr[p3] = p.targetX;
      targetAttr[p3 + 1] = p.targetY;
      targetAttr[p3 + 2] = p.targetZ;

      cornerAttr[p2] = corners[c][0];
      cornerAttr[p2 + 1] = corners[c][1];

      uvAttr[p2] = uvCorners[c][0];
      uvAttr[p2 + 1] = uvCorners[c][1];

      metaAttr[p4] = p.delay;
      metaAttr[p4 + 1] = p.swirl;
      metaAttr[p4 + 2] = p.size;
      metaAttr[p4 + 3] = p.isStem ? 1.0 : 0.0;

      extraAttr[p2] = p.brightness;
      extraAttr[p2 + 1] = p.isAmbientWhisper ? 1.0 : 0.0;

      vOffset++;
    }

    indices[iOffset++] = baseV;
    indices[iOffset++] = baseV + 1;
    indices[iOffset++] = baseV + 2;

    indices[iOffset++] = baseV;
    indices[iOffset++] = baseV + 2;
    indices[iOffset++] = baseV + 3;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aStart", new THREE.BufferAttribute(startAttr, 3));
  geometry.setAttribute("aTarget", new THREE.BufferAttribute(targetAttr, 3));
  geometry.setAttribute("aCorner", new THREE.BufferAttribute(cornerAttr, 2));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvAttr, 2));
  geometry.setAttribute("aMeta", new THREE.BufferAttribute(metaAttr, 4));
  geometry.setAttribute("aExtra", new THREE.BufferAttribute(extraAttr, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 22.0);
  return geometry;
}
