import * as THREE from "three";

/**
 * Pure lacy rose-pink typography shader — NO opaque maroon polygon backing!
 * Every petal is formed purely by luminous glowing serif phrases layered
 * in 3D space over pure black, directly matching the reference video.
 */
export function createPetalMaterial(denseTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: denseTexture },
      uBloom: { value: 0.0 },
      uAlpha: { value: 1.0 },
      uTime: { value: 0.0 },
      uKeyDir: { value: new THREE.Vector3(0.42, 0.85, 0.48).normalize() },
      uRimDir: { value: new THREE.Vector3(-0.5, 0.55, -0.7).normalize() },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aLocalUV;
      attribute vec4 aBase;   // baseRadius, baseY, length, width
      attribute vec4 aShape;  // budTilt, bloomTilt, cupDepth, tipCurl
      attribute vec4 aRuffle; // ruffleAmp, ruffleFreq, rufflePhase, twist
      attribute vec3 aMeta;   // angle, t, shade

      uniform float uBloom;
      uniform float uTime;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vLayerT;
      varying float vShade;

      vec3 evalPetalPos(float u, float v) {
        float baseR = aBase.x;
        float baseY = aBase.y;
        float len = aBase.z;
        float wid = aBase.w;

        float budTilt = aShape.x;
        float bloomTilt = aShape.y;
        float cupDepth = aShape.z;
        float tipCurl = aShape.w;

        float ruffleAmp = aRuffle.x;
        float ruffleFreq = aRuffle.y;
        float rufflePhase = aRuffle.z;
        float twist = aRuffle.w;

        float angle = aMeta.x;
        float t = aMeta.y;

        float localBloom = clamp((uBloom - (1.0 - t) * 0.20) / 0.80, 0.0, 1.0);
        float easedBloom = localBloom * localBloom * (3.0 - 2.0 * localBloom);

        float breathe = sin(uTime * 0.78 + rufflePhase + t * 2.2) * 0.015 * (0.3 + easedBloom * 0.7);

        float uC = u - 0.5;
        float baseNarrow = 0.22 + 0.78 * pow(sin(clamp(v, 0.0, 1.0) * 1.98), 0.72);
        float crownCurve = v > 0.58
          ? sqrt(max(0.03, 1.0 - pow((v - 0.58) / 0.42, 2.0) * 0.86))
          : 1.0;
        float notch = v > 0.84
          ? 1.0 - 0.045 * exp(-pow(uC / 0.22, 2.0)) * ((v - 0.84) / 0.16)
          : 1.0;
        float widthScale = mix(1.08, 1.15, easedBloom);
        float x = uC * wid * baseNarrow * crownCurve * notch * widthScale;

        // Smooth interior keeps phrases razor-readable; soft ruffle only along outer rim
        float edgeMask = smoothstep(0.64, 1.0, v) * (0.2 + 0.8 * abs(uC) * 2.0);
        float ruffleWave = sin(u * ruffleFreq * 6.283185 + rufflePhase + uTime * 0.28) * ruffleAmp * (0.1 + easedBloom * 0.82);
        float ruffleWave2 = sin(u * (ruffleFreq * 1.75) * 6.283185 - rufflePhase) * ruffleAmp * 0.22 * easedBloom;

        float cupStrength = cupDepth * mix(1.45, 0.72, easedBloom);
        float zCup = -pow(abs(uC) * 2.0, 1.85) * cupStrength * sin(v * 2.95);

        // Bud: soft rounded tulip-teardrop closing cleanly at apex
        float budR = baseR + sin(pow(v, 0.62) * 3.1415926) * (0.58 + t * 0.56) * (1.0 - v * 0.14);
        float budY = baseY + v * len * (0.86 + (1.0 - t) * 0.12);
        vec2 budRZ = vec2(budR + zCup * 0.55, budY);

        // Bloom: lush layered rose/peony rosette fanning smoothly outward
        float tilt = bloomTilt + breathe;
        float curl = pow(v, 2.15) * tipCurl;
        float effTilt = tilt + curl * 0.85;
        float sLen = v * len;
        float bloomY = baseY + sLen * cos(effTilt * 0.82) + sin(v * 2.8) * 0.08 * t + (1.0 - t) * 0.32;
        float bloomR = baseR + sLen * sin(effTilt * 0.82) + zCup + (ruffleWave + ruffleWave2) * edgeMask;
        vec2 bloomRZ = vec2(bloomR, bloomY);

        vec2 rz = mix(budRZ, bloomRZ, easedBloom);

        float tw = twist * v * (0.25 + easedBloom * 0.75);
        float ct = cos(tw);
        float st = sin(tw);
        float tx = x * ct - (rz.x - baseR) * st;
        float radial = baseR + x * st + (rz.x - baseR) * ct;

        float ca = cos(angle);
        float sa = sin(angle);

        vec3 p;
        p.x = ca * tx + sa * radial;
        p.y = rz.y;
        p.z = -sa * tx + ca * radial;

        p.x += sin(uTime * 0.5) * 0.03 * max(0.0, p.y + 0.5);
        return p;
      }

      void main() {
        float u = aLocalUV.x;
        float v = aLocalUV.y;

        vec3 pos = evalPetalPos(u, v);
        float eps = 0.035;
        vec3 pu = evalPetalPos(min(1.0, u + eps), v) - pos;
        vec3 pv = evalPetalPos(u, min(1.0, v + eps)) - pos;
        vec3 norm = normalize(cross(pv, pu));
        if (length(norm) < 0.001) norm = vec3(0.0, 1.0, 0.0);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * norm);
        vUv = uv;
        vLocalUV = aLocalUV;
        vLayerT = aMeta.y;
        vShade = aMeta.z;

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uBloom;
      uniform float uAlpha;
      uniform vec3 uKeyDir;
      uniform vec3 uRimDir;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vLayerT;
      varying float vShade;

      void main() {
        float u = vLocalUV.x;
        float v = vLocalUV.y;
        float uDist = abs(u - 0.5) * 2.0;

        float crown = smoothstep(1.0, 0.88, v);
        float sides = smoothstep(1.0, 0.86, uDist);
        float base = smoothstep(0.0, 0.06, v);
        float petalMask = crown * sides * base;

        // Flip horizontal UV on back/inner faces so phrases read left-to-right from EVERY angle
        vec2 sampleUv = vUv;
        if (!gl_FrontFacing) {
          sampleUv.x = 1.0 - sampleUv.x;
        }

        // Crisp serif letters with subtle velvet-dark shadow behind each petal so
        // overlapping back petals never mash through front words like static!
        float rawText = texture2D(uMap, sampleUv).a;
        float camDist = length(cameraPosition - vWorldPos);
        float macroBoost = smoothstep(6.0, 2.0, camDist);

        float edgeLow = mix(0.20, 0.24, macroBoost);
        float edgeHigh = mix(0.50, 0.44, macroBoost);
        float letterAlpha = smoothstep(edgeLow, edgeHigh, rawText);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.6) / 1.6, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 1.9);
        float backRim = max(0.0, dot(N, uRimDir)) * 0.40;

        // Luminous rose-pink gradient matching the reference video
        vec3 deepRose = vec3(0.68, 0.22, 0.36);
        vec3 midPink = vec3(0.98, 0.46, 0.64);
        vec3 softBlush = vec3(1.16, 0.78, 0.90);
        vec3 crispCrest = vec3(1.32, 1.06, 1.14);

        float grad = clamp(v * 0.86 + vLayerT * 0.18, 0.0, 1.0);
        vec3 textCol = mix(deepRose, midPink, smoothstep(0.0, 0.42, grad));
        textCol = mix(textCol, softBlush, smoothstep(0.36, 0.78, grad));
        textCol = mix(textCol, crispCrest, smoothstep(0.74, 0.98, v));

        float ao = mix(0.54, 1.0, smoothstep(0.04, 0.68, v)) * mix(0.72, 1.0, vLayerT * 0.50 + 0.50);
        float lightMix = 0.74 + wrapDiff * 0.34;
        textCol = textCol * ao * lightMix * vShade;
        textCol += crispCrest * (rim * 0.22 + backRim * 0.14) * (0.35 + v * 0.65);

        // Soft glowing dusty-rose velvet backing cleanly separates layers, hides stem bleed,
        // and keeps the entire rose luminous pink just like the reference video!
        float bgStrength = mix(0.90, 0.72, smoothstep(0.25, 0.90, v)) * smoothstep(0.0, 0.14, v) * smoothstep(1.0, 0.78, uDist);
        vec3 bgCol = mix(vec3(0.22, 0.055, 0.115), vec3(0.46, 0.14, 0.26), v) * (0.68 + wrapDiff * 0.34);

        float outAlpha = max(letterAlpha, bgStrength) * petalMask * uAlpha;
        if (outAlpha < 0.04) discard;

        vec3 finalCol = mix(bgCol, textCol, letterAlpha);
        gl_FragColor = vec4(finalCol, clamp(outAlpha, 0.0, 1.0));
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    depthTest: true,
  });
}

/**
 * Pure glowing sage-emerald typography shader for the stem, flared calyx sepals,
 * and prominent curved stem leaves — NO opaque dark polygon backing, crisp readable text!
 */
export function createStemMaterial(denseTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: denseTexture },
      uBloom: { value: 0.0 },
      uAlpha: { value: 1.0 },
      uTime: { value: 0.0 },
      uKeyDir: { value: new THREE.Vector3(0.42, 0.85, 0.48).normalize() },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aKind;      // kind (0=stem,1=sepal,2=stemLeaf), u, v, shade
      attribute vec4 aSepalData; // angle, budTilt, bloomTilt, phase
      attribute vec4 aSepalSize; // baseRadius, baseY, length, width

      uniform float uBloom;
      uniform float uTime;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vShade;
      varying float vKind;

      void main() {
        float kind = aKind.x;
        float u = aKind.y;
        float v = aKind.z;
        vShade = aKind.w;
        vKind = kind;
        vLocalUV = vec2(u, v);
        vUv = uv;

        vec3 pos = position;
        vec3 norm = normal;

        if (kind > 0.5) {
          float angle = aSepalData.x;
          float budTilt = aSepalData.y;
          float bloomTilt = aSepalData.z;
          float phase = aSepalData.w;

          float baseR = aSepalSize.x;
          float baseY = aSepalSize.y;
          float len = aSepalSize.z;
          float wid = aSepalSize.w;

          float easedBloom = uBloom * uBloom * (3.0 - 2.0 * uBloom);
          float tilt = mix(budTilt, bloomTilt, easedBloom) + sin(uTime * 0.65 + phase) * 0.02;
          float isLeaf = step(1.5, kind);
          float curl = pow(v, 1.7) * mix(0.26 + easedBloom * 0.48, 0.34, isLeaf);

          float uC = u - 0.5;
          // Broad graceful teardrop leaf silhouette for stem leaves; pointed tapered sepal under bloom
          float taper = isLeaf > 0.5
            ? sin(pow(v, 0.52) * 3.1415926) * (0.98 - v * 0.12)
            : sin(pow(v, 0.55) * 3.1415926) * (1.0 - v * 0.25);
          float x = uC * wid * max(0.06, taper);
          float sLen = v * len;
          float sY = sLen * cos(tilt + curl * 0.35);
          float sZ = sLen * sin(tilt + curl * 0.35) - pow(abs(uC) * 2.0, 1.7) * mix(0.08, 0.12, isLeaf);

          float ca = cos(angle);
          float sa = sin(angle);
          float radial = baseR + sZ;

          pos = vec3(ca * x + sa * radial, baseY + sY, -sa * x + ca * radial);
          norm = normalize(vec3(sa * cos(tilt), sin(tilt), ca * cos(tilt)));
        }

        pos.x += sin(uTime * 0.5) * 0.03 * max(0.0, pos.y + 0.5);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * norm);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha;
      uniform vec3 uKeyDir;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vShade;
      varying float vKind;

      void main() {
        vec2 sampleUv = vUv;
        if (vKind > 0.5 && !gl_FrontFacing) {
          sampleUv.x = 1.0 - sampleUv.x;
        }
        float rawText = texture2D(uMap, sampleUv).a;
        float letterAlpha = smoothstep(0.18, 0.46, rawText);

        float shapeMask = 1.0;
        if (vKind > 0.5) {
          float uDist = abs(vLocalUV.x - 0.5) * 2.0;
          shapeMask = smoothstep(1.0, 0.78, uDist) * smoothstep(1.0, 0.78, vLocalUV.y);
        } else {
          // Gently fade bottom of stem into black void cleanly above the title
          shapeMask = smoothstep(0.06, 0.34, vLocalUV.y);
        }

        // Vibrant botanical emerald backing makes stem & broad leaves pop unmistakably clearly
        float bgStrength = 0.76 * shapeMask;
        float outAlpha = max(letterAlpha * shapeMask, bgStrength) * uAlpha;
        if (outAlpha < 0.04) discard;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.62) / 1.62, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 1.9);

        // Bright crisp sage-mint lettering over glowing emerald leaf silhouette
        vec3 deepMoss = vec3(0.50, 0.92, 0.56);
        vec3 midSage = vec3(0.84, 1.24, 0.88);
        vec3 brightTip = vec3(1.10, 1.38, 1.12);

        float isLeaf = step(1.5, vKind);
        vec3 textCol = mix(deepMoss, midSage, wrapDiff * 0.72 + vLocalUV.y * 0.28 + isLeaf * 0.18);
        textCol = mix(textCol, brightTip, rim * 0.42 + smoothstep(0.72, 1.0, vLocalUV.y) * 0.24);
        textCol *= vShade;

        vec3 bgCol = mix(vec3(0.08, 0.24, 0.11), vec3(0.16, 0.40, 0.20), vLocalUV.y) * (0.72 + 0.28 * wrapDiff);
        vec3 finalCol = mix(bgCol, textCol, letterAlpha);

        gl_FragColor = vec4(finalCol, clamp(outAlpha, 0.0, 1.0));
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    depthTest: true,
  });
}

/**
 * Standalone interactive leaf material for the 3 tappable stem leaves.
 * Uses the mesh's own transform so detaching, fluttering, and raycasting align 1:1.
 */
export function createLeafMaterial(denseTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: denseTexture },
      uAlpha: { value: 1.0 },
      uHover: { value: 0.0 },
      uKeyDir: { value: new THREE.Vector3(0.42, 0.85, 0.48).normalize() },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aKind; // kind=2, u, v, shade

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vShade;

      void main() {
        vUv = uv;
        vLocalUV = vec2(aKind.y, aKind.z);
        vShade = aKind.w;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha;
      uniform float uHover;
      uniform vec3 uKeyDir;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vShade;

      void main() {
        vec2 sampleUv = vUv;
        if (!gl_FrontFacing) {
          sampleUv.x = 1.0 - sampleUv.x;
        }
        float rawText = texture2D(uMap, sampleUv).a;
        float letterAlpha = smoothstep(0.18, 0.46, rawText);

        float uDist = abs(vLocalUV.x - 0.5) * 2.0;
        float shapeMask = smoothstep(1.0, 0.78, uDist) * smoothstep(1.0, 0.78, vLocalUV.y);

        float bgStrength = 0.80 * shapeMask;
        float outAlpha = max(letterAlpha * shapeMask, bgStrength) * uAlpha;
        if (outAlpha < 0.04) discard;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.62) / 1.62, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 1.9);

        vec3 deepMoss = vec3(0.52, 0.94, 0.58);
        vec3 midSage = vec3(0.86, 1.26, 0.90);
        vec3 brightTip = vec3(1.12, 1.40, 1.14);

        vec3 textCol = mix(deepMoss, midSage, wrapDiff * 0.72 + vLocalUV.y * 0.28 + 0.14);
        textCol = mix(textCol, brightTip, rim * 0.42 + smoothstep(0.72, 1.0, vLocalUV.y) * 0.24 + uHover * 0.28);
        textCol *= vShade;

        vec3 bgCol = mix(vec3(0.09, 0.26, 0.12), vec3(0.18, 0.44, 0.22), vLocalUV.y) * (0.74 + 0.26 * wrapDiff + uHover * 0.22);
        vec3 finalCol = mix(bgCol, textCol, letterAlpha);

        gl_FragColor = vec4(finalCol, clamp(outAlpha, 0.0, 1.0));
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    depthTest: true,
  });
}

/**
 * Standalone interactive rose petal material matching the exact luminous dusty-rose
 * velvet & crisp readable typography so any plucked petal looks identical in 3D space.
 */
export function createInteractivePetalMaterial(
  denseTexture: THREE.Texture,
  layerT: number,
  shade: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: denseTexture },
      uAlpha: { value: 1.0 },
      uHover: { value: 0.0 },
      uLayerT: { value: layerT },
      uShade: { value: shade },
      uKeyDir: { value: new THREE.Vector3(0.42, 0.85, 0.48).normalize() },
      uRimDir: { value: new THREE.Vector3(-0.5, 0.55, -0.7).normalize() },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aLocalUV;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vLocalUV = aLocalUV;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha;
      uniform float uHover;
      uniform float uLayerT;
      uniform float uShade;
      uniform vec3 uKeyDir;
      uniform vec3 uRimDir;

      varying vec2 vUv;
      varying vec2 vLocalUV;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        float u = vLocalUV.x;
        float v = vLocalUV.y;
        float uDist = abs(u - 0.5) * 2.0;

        float crown = smoothstep(1.0, 0.88, v);
        float sides = smoothstep(1.0, 0.86, uDist);
        float base = smoothstep(0.0, 0.06, v);
        float petalMask = crown * sides * base;

        vec2 sampleUv = vUv;
        if (!gl_FrontFacing) {
          sampleUv.x = 1.0 - sampleUv.x;
        }

        float rawText = texture2D(uMap, sampleUv).a;
        float camDist = length(cameraPosition - vWorldPos);
        float macroBoost = smoothstep(6.0, 2.0, camDist);

        float edgeLow = mix(0.20, 0.24, macroBoost);
        float edgeHigh = mix(0.50, 0.44, macroBoost);
        float letterAlpha = smoothstep(edgeLow, edgeHigh, rawText);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.6) / 1.6, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 1.9);
        float backRim = max(0.0, dot(N, uRimDir)) * 0.40;

        vec3 deepRose = vec3(0.68, 0.22, 0.36);
        vec3 midPink = vec3(0.98, 0.46, 0.64);
        vec3 softBlush = vec3(1.16, 0.78, 0.90);
        vec3 crispCrest = vec3(1.32, 1.06, 1.14);

        float grad = clamp(v * 0.86 + uLayerT * 0.18, 0.0, 1.0);
        vec3 textCol = mix(deepRose, midPink, smoothstep(0.0, 0.42, grad));
        textCol = mix(textCol, softBlush, smoothstep(0.36, 0.78, grad));
        textCol = mix(textCol, crispCrest, smoothstep(0.74, 0.98, v));

        float ao = mix(0.54, 1.0, smoothstep(0.04, 0.68, v)) * mix(0.72, 1.0, uLayerT * 0.50 + 0.50);
        float lightMix = 0.74 + wrapDiff * 0.34 + uHover * 0.22;
        textCol = textCol * ao * lightMix * uShade;
        textCol += crispCrest * (rim * 0.22 + backRim * 0.14 + uHover * 0.16) * (0.35 + v * 0.65);

        float bgStrength = mix(0.90, 0.76, smoothstep(0.25, 0.90, v)) * smoothstep(0.0, 0.14, v) * smoothstep(1.0, 0.78, uDist);
        vec3 bgCol = mix(vec3(0.22, 0.055, 0.115), vec3(0.46, 0.14, 0.26), v) * (0.68 + wrapDiff * 0.34 + uHover * 0.22);

        float outAlpha = max(letterAlpha, bgStrength) * petalMask * uAlpha;
        if (outAlpha < 0.04) discard;

        vec3 finalCol = mix(bgCol, textCol, letterAlpha);
        gl_FragColor = vec4(finalCol, clamp(outAlpha, 0.0, 1.0));
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    depthTest: true,
  });
}

export function createScatterCloudMaterial(phraseTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: phraseTexture },
      uConverge: { value: 0.0 },
      uCloudAlpha: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aStart;
      attribute vec3 aTarget;
      attribute vec2 aCorner;
      attribute vec4 aMeta;  // delay, swirl, size, isStem
      attribute vec2 aExtra; // brightness, isAmbientWhisper

      uniform float uConverge;
      uniform float uCloudAlpha;
      uniform float uTime;

      varying vec2 vUv;
      varying float vIsStem;
      varying float vAlpha;
      varying float vBrightness;

      void main() {
        float delay = aMeta.x;
        float swirl = aMeta.y;
        float size = aMeta.z;
        float isStem = aMeta.w;
        float brightness = aExtra.x;
        float isAmbient = aExtra.y;

        vUv = uv;
        vIsStem = isStem;
        vBrightness = brightness;

        float localP = clamp((uConverge - delay) / max(0.01, 1.0 - delay), 0.0, 1.0);
        float easedP = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);

        vec3 basePos;
        float alpha;
        if (isAmbient > 0.5 && uCloudAlpha < 0.98) {
          float driftA = uTime * 0.07 + swirl * 1.4;
          float ca = cos(driftA);
          float sa = sin(driftA);
          vec3 driftedStart = vec3(
            aStart.x * ca - aStart.z * sa,
            aStart.y + sin(uTime * 0.28 + delay * 12.0) * 0.3,
            aStart.x * sa + aStart.z * ca
          );
          basePos = mix(driftedStart, aTarget, easedP * 0.25);
          alpha = mix(0.11, 0.55, uCloudAlpha) * brightness * smoothstep(0.0, 0.3, uTime);
        } else {
          float spinAngle = (1.0 - easedP) * swirl * 1.1;
          float cs = cos(spinAngle);
          float ss = sin(spinAngle);
          vec3 startRot = vec3(
            aStart.x * cs - aStart.z * ss,
            aStart.y + sin(uTime * 0.42 + delay * 10.0) * 0.22 * (1.0 - easedP),
            aStart.x * ss + aStart.z * cs
          );
          basePos = mix(startRot, aTarget, easedP);
          float appear = smoothstep(0.0, 0.16, uConverge + 0.14 - delay * 0.4);
          alpha = appear * uCloudAlpha * brightness * 0.78;
        }

        vAlpha = alpha;

        vec4 mvCenter = modelViewMatrix * vec4(basePos, 1.0);
        float w = size * 1.24;
        float h = size * 0.36;
        mvCenter.xy += vec2(aCorner.x * w, aCorner.y * h);

        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;

      varying vec2 vUv;
      varying float vIsStem;
      varying float vAlpha;
      varying float vBrightness;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a < 0.02) discard;

        vec3 flowerCol = mix(vec3(0.92, 0.56, 0.68), vec3(1.0, 0.92, 0.96), vBrightness);
        vec3 stemCol = mix(vec3(0.45, 0.78, 0.50), vec3(0.76, 0.98, 0.78), vBrightness);
        vec3 col = mix(flowerCol, stemCol, vIsStem);

        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
}
