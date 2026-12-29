import * as THREE from "three";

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

        // Staggered outer-to-inner unfurling creates authentic botanical bloom timing
        float localBloom = clamp((uBloom - (1.0 - t) * 0.20) / 0.80, 0.0, 1.0);
        float easedBloom = localBloom * localBloom * (3.0 - 2.0 * localBloom);

        // Gentle organic living breath
        float breathe = sin(uTime * 0.78 + rufflePhase + t * 2.2) * 0.015 * (0.3 + easedBloom * 0.7);

        float uC = u - 0.5;
        // Rounded teardrop obovate petal silhouette (no sharp clipped corners)
        float baseNarrow = 0.22 + 0.78 * pow(sin(clamp(v, 0.0, 1.0) * 1.98), 0.72);
        float crownCurve = v > 0.58
          ? sqrt(max(0.03, 1.0 - pow((v - 0.58) / 0.42, 2.0) * 0.86))
          : 1.0;
        float notch = v > 0.84
          ? 1.0 - 0.045 * exp(-pow(uC / 0.22, 2.0)) * ((v - 0.84) / 0.16)
          : 1.0;
        float widthScale = mix(1.08, 1.14, easedBloom);
        float x = uC * wid * baseNarrow * crownCurve * notch * widthScale;

        // Keep petal interior smooth so every word stays crisp and readable; ruffle only the outer crest
        float edgeMask = smoothstep(0.62, 1.0, v) * (0.2 + 0.8 * abs(uC) * 2.0);
        float ruffleWave = sin(u * ruffleFreq * 6.283185 + rufflePhase + uTime * 0.28) * ruffleAmp * (0.1 + easedBloom * 0.82);
        float ruffleWave2 = sin(u * (ruffleFreq * 1.75) * 6.283185 - rufflePhase) * ruffleAmp * 0.22 * easedBloom;

        // Cupping curvature across petal width
        float cupStrength = cupDepth * mix(1.45, 0.72, easedBloom);
        float zCup = -pow(abs(uC) * 2.0, 1.85) * cupStrength * sin(v * 2.95);

        // Two distinct botanical silhouettes:
        // 1) BUD: graceful bulging rounded tulip-teardrop closing softly at the apex
        float budR = baseR + sin(pow(v, 0.62) * 3.1415926) * (0.58 + t * 0.56) * (1.0 - v * 0.14);
        float budY = baseY + v * len * (0.86 + (1.0 - t) * 0.12);
        vec2 budRZ = vec2(budR + zCup * 0.55, budY);

        // 2) BLOOM: curved rose/peony petals fanning cleanly outward with soft rolled lip
        float tilt = bloomTilt + breathe;
        float curl = pow(v, 2.15) * tipCurl;
        float effTilt = tilt + curl * 0.85;
        float sLen = v * len;
        float bloomY = baseY + sLen * cos(effTilt * 0.82) + sin(v * 2.8) * 0.08 * t;
        float bloomR = baseR + sLen * sin(effTilt * 0.82) + zCup + (ruffleWave + ruffleWave2) * edgeMask;
        // Slight vertical staggering between layers creates crisp layered shadow separation
        bloomY += (1.0 - t) * 0.32;
        vec2 bloomRZ = vec2(bloomR, bloomY);

        vec2 rz = mix(budRZ, bloomRZ, easedBloom);

        // Small organic sideways twist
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

        // Subtle wind sway near upper petals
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

        // Soft scalloped organic edge silhouette
        float crown = smoothstep(1.0, 0.90, v);
        float sides = smoothstep(1.0, 0.88, uDist);
        float base = smoothstep(0.0, 0.07, v);
        float petalMask = crown * sides * base;
        if (petalMask < 0.08) discard;

        // Flip horizontal UV on the inside/back face so every phrase reads
        // naturally left-to-right from BOTH outside and inside the bloom!
        vec2 sampleUv = vUv;
        if (!gl_FrontFacing) {
          sampleUv.x = 1.0 - sampleUv.x;
        }

        // High-res multilingual serif text texture
        float textMask = texture2D(uMap, sampleUv).a;
        float camDist = length(cameraPosition - vWorldPos);

        // Two-sided normal oriented toward camera
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.58) / 1.58, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 2.0);
        float backRim = max(0.0, dot(N, uRimDir)) * 0.42;

        // Luminous velvety rose-pink linear palette calibrated for ACES + sRGB:
        // deep ruby-wine valleys -> dusty rose midtones -> soft luminous blush rims
        vec3 velvetShadow = vec3(0.16, 0.032, 0.075);
        vec3 deepWine = vec3(0.54, 0.12, 0.25);
        vec3 richRose = vec3(0.95, 0.34, 0.52);
        vec3 softPink = vec3(1.18, 0.64, 0.78);
        vec3 blushEdge = vec3(1.38, 1.02, 1.14);

        float grad = clamp(v * 0.85 + vLayerT * 0.20, 0.0, 1.0);
        vec3 inkCol = mix(deepWine, richRose, smoothstep(0.0, 0.40, grad));
        inkCol = mix(inkCol, softPink, smoothstep(0.36, 0.76, grad));
        inkCol = mix(inkCol, blushEdge, smoothstep(0.72, 0.98, v));

        // Crisp bright rim outline on every single petal so layered whorls pop vividly
        float edgeHighlight = smoothstep(0.80, 0.98, v) * 0.78 + smoothstep(0.78, 0.98, uDist) * 0.22 * v;
        float ao = mix(0.42, 1.0, smoothstep(0.02, 0.64, v)) * mix(0.66, 1.0, vLayerT * 0.62 + 0.38);
        float shadeFactor = (0.58 + wrapDiff * 0.48) * ao * vShade;

        // Dark velvety rose substrate between crisp glowing serif phrases
        vec3 substrateCol = velvetShadow * (0.62 + v * 0.95) * (0.55 + wrapDiff * 0.5);
        vec3 litInk = inkCol * shadeFactor + blushEdge * (edgeHighlight * 0.34 + rim * 0.22 + backRim * 0.16);

        // Extra sharp letter contrast up close during Macro dive
        float macroBoost = smoothstep(5.5, 1.8, camDist);
        float sharpText = smoothstep(mix(0.10, 0.22, macroBoost), mix(0.58, 0.46, macroBoost), textMask);

        vec3 finalCol = mix(substrateCol, litInk, sharpText);
        // Luminous delicate lace sheen along petal crest
        finalCol += blushEdge * smoothstep(0.86, 0.99, v) * (0.14 + sharpText * 0.20);

        float edgeLaceAlpha = mix(0.96, mix(0.24, 1.0, sharpText), max(macroBoost * 0.45, smoothstep(0.78, 1.0, v) * 0.55));
        float outAlpha = petalMask * edgeLaceAlpha * uAlpha;

        if (outAlpha < 0.04) discard;
        gl_FragColor = vec4(finalCol, outAlpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });
}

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
      attribute vec4 aKind;      // kind (0=stem,1=sepal), u, v, shade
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
          float curl = pow(v, 1.8) * (0.28 + easedBloom * 0.52);

          float uC = u - 0.5;
          float taper = sin(pow(v, 0.55) * 3.1415926) * (1.0 - v * 0.35);
          float x = uC * wid * max(0.05, taper);
          float sLen = v * len;
          float sY = sLen * cos(tilt + curl * 0.35);
          float sZ = sLen * sin(tilt + curl * 0.35) - pow(abs(uC) * 2.0, 1.8) * 0.07;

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
        float textMask = texture2D(uMap, sampleUv).a;
        float sharpText = smoothstep(0.16, 0.65, textMask);

        if (vKind > 0.5) {
          float uDist = abs(vLocalUV.x - 0.5) * 2.0;
          float mask = smoothstep(1.0, 0.85, uDist) * smoothstep(1.0, 0.82, vLocalUV.y);
          if (mask < 0.08) discard;
        }

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;

        float wrapDiff = clamp((dot(N, uKeyDir) + 0.58) / 1.58, 0.0, 1.0);
        float rim = pow(1.0 - max(0.0, dot(N, viewDir)), 2.0);

        // Smooth dark forest substrate with crisp luminous sage-olive serif typography
        vec3 substrate = vec3(0.055, 0.105, 0.068) * (0.72 + wrapDiff * 0.38);
        vec3 deepMoss = vec3(0.24, 0.44, 0.28);
        vec3 midSage = vec3(0.52, 0.78, 0.54);
        vec3 highlight = vec3(0.84, 1.06, 0.82);

        vec3 ink = mix(deepMoss, midSage, wrapDiff * 0.82 + vLocalUV.y * 0.18);
        ink = mix(ink, highlight, rim * 0.55);
        ink *= vShade;

        vec3 finalCol = mix(substrate, ink, sharpText);
        gl_FragColor = vec4(finalCol, uAlpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: false,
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
          alpha = appear * uCloudAlpha * brightness * 0.72;
        }

        vAlpha = alpha;

        // Delicate small floating word billboards with abundant black void breathing room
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

        vec3 flowerCol = mix(vec3(0.88, 0.52, 0.65), vec3(1.0, 0.90, 0.94), vBrightness);
        vec3 stemCol = mix(vec3(0.36, 0.60, 0.42), vec3(0.66, 0.84, 0.68), vBrightness);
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
