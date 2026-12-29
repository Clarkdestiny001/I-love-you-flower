import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TOTAL_LANGUAGES } from "../data/languages";
import {
  SEQUENCE_DURATION,
  evaluateSequence,
  type SequencePhase,
} from "../flower/choreography";
import {
  generatePetalLayout,
  generateScatterParticles,
  generateSepalLayout,
} from "../flower/geometryMath";
import {
  buildPetalGeometry,
  buildScatterCloudGeometry,
  buildStemAndSepalGeometry,
} from "../flower/flowerGeometry";
import {
  createPetalMaterial,
  createScatterCloudMaterial,
  createStemMaterial,
} from "../flower/flowerShaders";
import { createTextAtlases } from "../flower/textAtlases";

export interface FlowerController {
  seekTo: (time: number) => void;
  setBloomOverride: (value: number | null) => void;
  resumeTour: () => void;
  replay: () => void;
}

interface LoveFlowerCanvasProps {
  isPlaying: boolean;
  cameraFollowsTour: boolean;
  bloomOverride: number | null;
  initialTime: number;
  onUserOrbit: () => void;
  onTimelineSample: (time: number, phase: SequencePhase, bloom: number) => void;
  controllerRef: React.MutableRefObject<FlowerController | null>;
}

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const probeCanvas = document.createElement("canvas");
  const gl = probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
  if (!gl) return true;
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || "");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export default function LoveFlowerCanvas({
  isPlaying,
  cameraFollowsTour,
  bloomOverride,
  initialTime,
  onUserOrbit,
  onTimelineSample,
  controllerRef,
}: LoveFlowerCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store reactive props in refs so the WebGL scene mounts once and never resets
  const isPlayingRef = useRef(isPlaying);
  const cameraFollowsRef = useRef(cameraFollowsTour);
  const bloomOverrideRef = useRef<number | null>(bloomOverride);
  const onUserOrbitRef = useRef(onUserOrbit);
  const onTimelineSampleRef = useRef(onTimelineSample);
  const initialTimeRef = useRef(initialTime);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    cameraFollowsRef.current = cameraFollowsTour;
  }, [cameraFollowsTour]);

  useEffect(() => {
    bloomOverrideRef.current = bloomOverride;
  }, [bloomOverride]);

  useEffect(() => {
    onUserOrbitRef.current = onUserOrbit;
  }, [onUserOrbit]);

  useEffect(() => {
    onTimelineSampleRef.current = onTimelineSample;
  }, [onTimelineSample]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 1);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.setAttribute("data-testid", "flower-canvas");
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 120);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.minDistance = 1.1;
    controls.maxDistance = 24.0;
    controls.maxPolarAngle = Math.PI * 0.96;

    // Hand off seamlessly from cinematic camera when the user drags or scrolls
    const handleControlsStart = () => {
      if (cameraFollowsRef.current) {
        cameraFollowsRef.current = false;
        onUserOrbitRef.current();
      }
    };
    controls.addEventListener("start", handleControlsStart);

    // Procedural high-resolution 117-language serif atlases (zero external assets)
    const atlases = createTextAtlases(renderer);

    // Deterministic botanical layout
    const petals = generatePetalLayout(72, 1170214);
    const sepals = generateSepalLayout(8, 4207);
    const scatterParticles = generateScatterParticles(540, TOTAL_LANGUAGES, 900117);

    // Build single-draw-call merged geometries
    const petalGeo = buildPetalGeometry(petals);
    const stemGeo = buildStemAndSepalGeometry(sepals);
    const cloudGeo = buildScatterCloudGeometry(scatterParticles);

    const petalMat = createPetalMaterial(atlases.denseTexture);
    const stemMat = createStemMaterial(atlases.denseTexture);
    const cloudMat = createScatterCloudMaterial(atlases.phraseTexture);

    const flowerGroup = new THREE.Group();
    flowerGroup.name = "love_flower_root";

    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.name = "stem_and_sepals";
    stemMesh.frustumCulled = false;

    const petalMesh = new THREE.Mesh(petalGeo, petalMat);
    petalMesh.name = "text_petals";
    petalMesh.frustumCulled = false;

    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.name = "phrase_scatter_cloud";
    cloudMesh.frustumCulled = false;

    flowerGroup.add(stemMesh);
    flowerGroup.add(petalMesh);
    flowerGroup.add(cloudMesh);
    scene.add(flowerGroup);

    // Re-bake serif atlases once web fonts finish loading
    let disposed = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!disposed) {
          atlases.rebake();
        }
      });
    }

    // Track timeline state in closure (never calling setState at 60Hz)
    let simTime = initialTimeRef.current;
    let clockTime = 0;
    let lastPerf = performance.now();
    let lastUiPush = 0;
    let snapCamera = true;
    let contextLost = false;
    let frameId = 0;

    const applySequenceFrame = (dt: number, forceSnap: boolean) => {
      const seq = evaluateSequence(simTime);
      const effectiveBloom =
        bloomOverrideRef.current !== null ? bloomOverrideRef.current : seq.bloomProgress;

      // Update flower material uniforms
      petalMat.uniforms.uBloom.value = effectiveBloom;
      petalMat.uniforms.uAlpha.value = seq.flowerAlpha;
      petalMat.uniforms.uTime.value = clockTime;

      stemMat.uniforms.uBloom.value = effectiveBloom;
      stemMat.uniforms.uAlpha.value = seq.stemAlpha;
      stemMat.uniforms.uTime.value = clockTime;

      cloudMat.uniforms.uConverge.value = seq.convergeProgress;
      cloudMat.uniforms.uCloudAlpha.value = seq.cloudAlpha;
      cloudMat.uniforms.uTime.value = clockTime;

      // Gentle hypnotic rotation across the bloom matching the video's poise
      flowerGroup.rotation.y = clockTime * 0.14;

      if (cameraFollowsRef.current) {
        _desiredPos.set(seq.camera.position.x, seq.camera.position.y, seq.camera.position.z);
        _desiredTarget.set(seq.camera.target.x, seq.camera.target.y, seq.camera.target.z);

        if (forceSnap || snapCamera) {
          camera.position.copy(_desiredPos);
          controls.target.copy(_desiredTarget);
          camera.fov = seq.camera.fov;
          camera.updateProjectionMatrix();
          snapCamera = false;
        } else {
          const dampK = 1 - Math.exp(-3.4 * dt);
          camera.position.lerp(_desiredPos, dampK);
          controls.target.lerp(_desiredTarget, dampK);
          if (Math.abs(camera.fov - seq.camera.fov) > 0.01) {
            camera.fov = THREE.MathUtils.lerp(camera.fov, seq.camera.fov, dampK);
            camera.updateProjectionMatrix();
          }
        }
      }

      controls.update();

      // Expose deterministic state on document body for verification & assistive context
      document.body.dataset.phase = seq.phase;
      document.body.dataset.bloom = effectiveBloom.toFixed(2);
      document.body.dataset.seqTime = simTime.toFixed(1);

      const now = performance.now();
      if (forceSnap || now - lastUiPush >= 120) {
        lastUiPush = now;
        onTimelineSampleRef.current(simTime, seq.phase, effectiveBloom);
      }
    };

    // Imperative controller for instant phase jumping, replay, scrubbing
    controllerRef.current = {
      seekTo: (targetTime: number) => {
        simTime = Math.max(0, Math.min(SEQUENCE_DURATION, targetTime));
        snapCamera = true;
        applySequenceFrame(0.016, true);
      },
      setBloomOverride: (val: number | null) => {
        bloomOverrideRef.current = val;
        applySequenceFrame(0.016, true);
      },
      resumeTour: () => {
        cameraFollowsRef.current = true;
        snapCamera = false;
      },
      replay: () => {
        simTime = 0;
        bloomOverrideRef.current = null;
        cameraFollowsRef.current = true;
        snapCamera = true;
        applySequenceFrame(0.016, true);
      },
    };

    // Pre-warm shaders on hardware GPUs (skip on software WebGL)
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Initial deterministic frame
    applySequenceFrame(0.016, true);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      atlases.rebake();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;

      if (!contextLost) {
        clockTime += dt;
        if (isPlayingRef.current) {
          simTime += dt;
          if (simTime >= SEQUENCE_DURATION) {
            simTime -= SEQUENCE_DURATION;
          }
        }
        applySequenceFrame(dt, false);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("start", handleControlsStart);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
      controls.dispose();
      petalGeo.dispose();
      stemGeo.dispose();
      cloudGeo.dispose();
      petalMat.dispose();
      stemMat.dispose();
      cloudMat.dispose();
      atlases.dispose();
      renderer.dispose();
      controllerRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [controllerRef]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full bg-black cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D flower sculpted from 'I love you' in 117 languages"
    />
  );
}
