import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TOTAL_LANGUAGES } from "../data/languages";
import {
  SEQUENCE_DURATION,
  evaluateSequence,
} from "../flower/choreography";
import {
  type PetalSpec,
  type SepalSpec,
  generatePetalLayout,
  generateScatterParticles,
  generateSepalLayout,
} from "../flower/geometryMath";
import {
  buildMorphablePetalGeometry,
  buildScatterCloudGeometry,
  buildSingleLeafGeometry,
  buildStemAndSepalGeometry,
} from "../flower/flowerGeometry";
import {
  createInteractivePetalMaterial,
  createLeafMaterial,
  createScatterCloudMaterial,
  createStemMaterial,
} from "../flower/flowerShaders";
import { createTextAtlases } from "../flower/textAtlases";

export type PluckedMode = "move" | "rotate";

export interface PluckedStatus {
  count: number;
  activeKind: "leaf" | "petal" | null;
}

interface LoveFlowerCanvasProps {
  initialTime?: number;
  replayNonce: number;
  putBackNonce: number;
  pluckedMode: PluckedMode;
  onPluckedChange: (status: PluckedStatus) => void;
}

interface PluckableItem {
  id: string;
  kind: "leaf" | "petal";
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  parentAttached: THREE.Object3D;
  localBasePos: THREE.Vector3;
  budBasePos?: THREE.Vector3;
  localBaseEuler: THREE.Euler;
  phase: number;
  petalSpec?: PetalSpec;
  leafSpec?: SepalSpec;
  budPositions?: Float32Array;
  openPositions?: Float32Array;
  lastMorph?: number;
  plucked: boolean;
  floatAnim: number; // 0 -> 1 smooth pluck flutter offset
  floatStartPos: THREE.Vector3;
  floatTargetPos: THREE.Vector3;
  userMoved: boolean;
  userRotated: boolean;
}

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _dragPlane = new THREE.Plane();
const _dragHit = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _camNormal = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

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

/**
 * Self-running 3D love flower where EVERY rose petal and EVERY green stem leaf
 * can be tapped to pluck straight off the flower at its exact real size and curved shape.
 * Once plucked, drag it directly in 3D space to move it around or spin/rotate it to read
 * every phrase written on both front and back faces.
 */
export default function LoveFlowerCanvas({
  initialTime = 0,
  replayNonce,
  putBackNonce,
  pluckedMode,
  onPluckedChange,
}: LoveFlowerCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initialTimeRef = useRef(initialTime);
  const pluckedModeRef = useRef<PluckedMode>(pluckedMode);
  const onPluckedChangeRef = useRef(onPluckedChange);
  const resetHandlerRef = useRef<(() => void) | null>(null);
  const putBackHandlerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    pluckedModeRef.current = pluckedMode;
  }, [pluckedMode]);

  useEffect(() => {
    onPluckedChangeRef.current = onPluckedChange;
  }, [onPluckedChange]);

  useEffect(() => {
    if (replayNonce > 0 && resetHandlerRef.current) {
      resetHandlerRef.current();
    }
  }, [replayNonce]);

  useEffect(() => {
    if (putBackNonce > 0 && putBackHandlerRef.current) {
      putBackHandlerRef.current();
    }
  }, [putBackNonce]);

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
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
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
    controls.enablePan = false;
    controls.minDistance = 1.2;
    controls.maxDistance = 24.0;
    controls.maxPolarAngle = Math.PI * 0.96;

    let userInteracting = false;
    let lastUserInteraction = -999;

    const handleStart = () => {
      userInteracting = true;
      lastUserInteraction = performance.now();
    };
    const handleEnd = () => {
      userInteracting = false;
      lastUserInteraction = performance.now();
    };
    controls.addEventListener("start", handleStart);
    controls.addEventListener("end", handleEnd);

    const atlases = createTextAtlases(renderer);

    const petalSpecs = generatePetalLayout(38, 1170214);
    const allSepals = generateSepalLayout(8, 4207);
    const calyxSepals = allSepals.filter((s) => !s.isStemLeaf);
    const stemLeafSpecs = allSepals.filter((s) => s.isStemLeaf);
    const scatterParticles = generateScatterParticles(420, TOTAL_LANGUAGES, 900117);

    const stemGeo = buildStemAndSepalGeometry(calyxSepals);
    const cloudGeo = buildScatterCloudGeometry(scatterParticles);
    const stemMat = createStemMaterial(atlases.denseTexture);
    const cloudMat = createScatterCloudMaterial(atlases.phraseTexture);

    const flowerGroup = new THREE.Group();
    flowerGroup.name = "love_flower_root";

    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.name = "stem_and_sepals";
    stemMesh.frustumCulled = false;

    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.name = "phrase_scatter_cloud";
    cloudMesh.frustumCulled = false;

    flowerGroup.add(stemMesh);
    flowerGroup.add(cloudMesh);
    scene.add(flowerGroup);

    // Individual pluckable items: 38 rose petals + 3 stem leaves
    const items: PluckableItem[] = [];

    petalSpecs.forEach((spec, idx) => {
      const morph = buildMorphablePetalGeometry(spec);
      const geo = morph.geometry;
      const mat = createInteractivePetalMaterial(
        atlases.denseTexture,
        spec.t,
        spec.shade
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `interactive_petal_${idx}`;
      mesh.userData.itemId = `petal-${idx}`;
      mesh.rotation.order = "YXZ";

      const basePos = new THREE.Vector3(
        Math.sin(spec.angle) * spec.baseRadius,
        spec.baseY,
        Math.cos(spec.angle) * spec.baseRadius
      );
      const budBasePos = new THREE.Vector3(
        Math.sin(spec.angle) * morph.budBaseRadius,
        morph.budBaseY,
        Math.cos(spec.angle) * morph.budBaseRadius
      );
      const baseEuler = new THREE.Euler(spec.budTilt, spec.angle, 0, "YXZ");

      mesh.position.copy(budBasePos);
      mesh.rotation.copy(baseEuler);
      flowerGroup.add(mesh);

      items.push({
        id: `petal-${idx}`,
        kind: "petal",
        mesh,
        geo,
        mat,
        parentAttached: flowerGroup,
        localBasePos: basePos,
        budBasePos,
        localBaseEuler: baseEuler,
        phase: spec.rufflePhase,
        petalSpec: spec,
        budPositions: morph.budPositions,
        openPositions: morph.openPositions,
        lastMorph: 0,
        plucked: false,
        floatAnim: 0,
        floatStartPos: new THREE.Vector3(),
        floatTargetPos: new THREE.Vector3(),
        userMoved: false,
        userRotated: false,
      });
    });

    stemLeafSpecs.forEach((spec, idx) => {
      const geo = buildSingleLeafGeometry(spec);
      const mat = createLeafMaterial(atlases.denseTexture);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `interactive_leaf_${idx}`;
      mesh.userData.itemId = `leaf-${idx}`;
      mesh.rotation.order = "YXZ";

      const basePos = new THREE.Vector3(
        Math.sin(spec.angle) * spec.baseRadius,
        spec.baseY,
        Math.cos(spec.angle) * spec.baseRadius
      );
      const baseEuler = new THREE.Euler(0, spec.angle, 0, "YXZ");

      mesh.position.copy(basePos);
      mesh.rotation.copy(baseEuler);
      flowerGroup.add(mesh);

      items.push({
        id: `leaf-${idx}`,
        kind: "leaf",
        mesh,
        geo,
        mat,
        parentAttached: flowerGroup,
        localBasePos: basePos,
        localBaseEuler: baseEuler,
        phase: spec.phase,
        leafSpec: spec,
        plucked: false,
        floatAnim: 0,
        floatStartPos: new THREE.Vector3(),
        floatTargetPos: new THREE.Vector3(),
        userMoved: false,
        userRotated: false,
      });
    });

    const itemById = new Map(items.map((it) => [it.id, it]));
    const allPluckableMeshes = items.map((it) => it.mesh);

    let disposed = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!disposed) {
          window.setTimeout(() => {
            if (!disposed) atlases.rebake();
          }, 120);
        }
      });
    }

    let simTime = initialTimeRef.current;
    let clockTime = 0;
    let lastPerf = performance.now();
    let snapCamera = true;
    let contextLost = false;
    let frameId = 0;
    let hoveredItemId: string | null = null;
    let activePluckedId: string | null = null;

    const emitPluckedStatus = () => {
      const pluckedItems = items.filter((it) => it.plucked);
      const active = activePluckedId ? itemById.get(activePluckedId) : null;
      onPluckedChangeRef.current({
        count: pluckedItems.length,
        activeKind: active ? active.kind : pluckedItems[0]?.kind ?? null,
      });
    };

    const reattachItem = (item: PluckableItem) => {
      if (!item.plucked) return;
      item.plucked = false;
      item.floatAnim = 0;
      item.userMoved = false;
      item.userRotated = false;
      item.mat.uniforms.uHover.value = 0;
      scene.remove(item.mesh);
      item.parentAttached.add(item.mesh);
      item.mesh.position.copy(item.localBasePos);
      item.mesh.rotation.copy(item.localBaseEuler);
    };

    const putBackAll = () => {
      for (const it of items) {
        reattachItem(it);
      }
      activePluckedId = null;
      hoveredItemId = null;
      emitPluckedStatus();
    };

    const resetAll = () => {
      putBackAll();
      simTime = 0;
      clockTime = 0;
      snapCamera = true;
      lastUserInteraction = -999;
      applySequenceFrame(0.016, performance.now());
      if (!contextLost) {
        renderer.render(scene, camera);
      }
    };

    resetHandlerRef.current = resetAll;
    putBackHandlerRef.current = putBackAll;

    const pluckItem = (item: PluckableItem) => {
      if (item.plucked) {
        activePluckedId = item.id;
        emitPluckedStatus();
        return;
      }

      // Detach cleanly in world space preserving exact real size & orientation!
      item.mesh.getWorldPosition(_worldPos);
      item.mesh.getWorldQuaternion(_worldQuat);
      item.parentAttached.remove(item.mesh);
      scene.add(item.mesh);
      item.mesh.position.copy(_worldPos);
      item.mesh.quaternion.copy(_worldQuat);

      item.plucked = true;
      item.floatAnim = 0;
      item.userMoved = false;
      item.userRotated = false;
      item.floatStartPos.copy(_worldPos);

      // Gently flutter outward to a comfortable foreground reading spot (exact real size!)
      camera.getWorldDirection(_camNormal);
      _camRight.crossVectors(_camNormal, camera.up).normalize();
      const relX = _worldPos.x - flowerGroup.position.x;
      const sideSign = item.kind === "leaf" ? (relX >= 0 ? 1 : -1) : 0.4;
      item.floatTargetPos
        .copy(_worldPos)
        .addScaledVector(_camNormal, item.kind === "leaf" ? -2.0 : -1.8)
        .addScaledVector(_camRight, item.kind === "leaf" ? sideSign * 1.05 : 0.3)
        .add(new THREE.Vector3(0, item.kind === "leaf" ? -0.25 : -0.15, 0));

      // Keep detached item nicely in front of camera without clipping through near plane
      const distToCam = item.floatTargetPos.distanceTo(camera.position);
      if (distToCam < 3.4) {
        const pushDir = item.floatTargetPos.clone().sub(camera.position).normalize();
        item.floatTargetPos.copy(camera.position).addScaledVector(pushDir, 3.4);
      }

      activePluckedId = item.id;
      emitPluckedStatus();
    };

    // Pointer handling: tap to pluck, drag directly on any plucked leaf/petal to move or rotate it!
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let draggingItem: PluckableItem | null = null;
    let prevDragX = 0;
    let prevDragY = 0;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const hitTestAll = (clientX: number, clientY: number): PluckableItem | null => {
      updatePointer(clientX, clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(allPluckableMeshes, false);
      if (hits.length === 0) return null;
      const hitId = hits[0].object.userData.itemId as string;
      return itemById.get(hitId) || null;
    };

    const hitTestPlucked = (clientX: number, clientY: number): PluckableItem | null => {
      const pluckedMeshes = items.filter((it) => it.plucked).map((it) => it.mesh);
      if (pluckedMeshes.length === 0) return null;
      updatePointer(clientX, clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(pluckedMeshes, false);
      if (hits.length === 0) return null;
      const hitId = hits[0].object.userData.itemId as string;
      return itemById.get(hitId) || null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      prevDragX = e.clientX;
      prevDragY = e.clientY;
      downTime = performance.now();

      // If user presses directly on a plucked leaf/petal, drag it instead of orbiting!
      const hitPlucked = hitTestPlucked(e.clientX, e.clientY);
      if (hitPlucked) {
        draggingItem = hitPlucked;
        activePluckedId = hitPlucked.id;
        emitPluckedStatus();
        controls.enabled = false;
        renderer.domElement.style.cursor = "grabbing";
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unsupported
        }

        if (pluckedModeRef.current === "move") {
          camera.getWorldDirection(_camNormal);
          _dragPlane.setFromNormalAndCoplanarPoint(
            _camNormal.clone().negate(),
            hitPlucked.mesh.position
          );
          updatePointer(e.clientX, e.clientY);
          _raycaster.setFromCamera(_pointer, camera);
          if (_raycaster.ray.intersectPlane(_dragPlane, _dragHit)) {
            _dragOffset.copy(hitPlucked.mesh.position).sub(_dragHit);
          } else {
            _dragOffset.set(0, 0, 0);
          }
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (draggingItem) {
        const dx = e.clientX - prevDragX;
        const dy = e.clientY - prevDragY;
        prevDragX = e.clientX;
        prevDragY = e.clientY;
        lastUserInteraction = performance.now();

        if (pluckedModeRef.current === "move") {
          updatePointer(e.clientX, e.clientY);
          _raycaster.setFromCamera(_pointer, camera);
          if (_raycaster.ray.intersectPlane(_dragPlane, _dragHit)) {
            draggingItem.mesh.position.copy(_dragHit).add(_dragOffset);
            draggingItem.userMoved = true;
          }
        } else {
          // Rotate freely in 3D relative to camera view so reading front & back feels natural!
          camera.getWorldDirection(_camNormal);
          _camRight.crossVectors(_camNormal, camera.up).normalize();
          _camUp.copy(camera.up).normalize();
          draggingItem.mesh.rotateOnWorldAxis(_camUp, dx * 0.012);
          draggingItem.mesh.rotateOnWorldAxis(_camRight, dy * 0.012);
          draggingItem.userRotated = true;
        }
        return;
      }

      if (!isSoftwareGl) {
        const hit = hitTestAll(e.clientX, e.clientY);
        hoveredItemId = hit ? hit.id : null;
        renderer.domElement.style.cursor = hit
          ? hit.plucked
            ? "grab"
            : "pointer"
          : "grab";
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (draggingItem) {
        draggingItem = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = "grab";
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if already released
        }
        return;
      }

      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist < 10 && elapsed < 360) {
        const hit = hitTestAll(e.clientX, e.clientY);
        if (hit && !hit.plucked) {
          pluckItem(hit);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointercancel", handlePointerUp);

    const applySequenceFrame = (dt: number, nowPerf: number) => {
      const seq = evaluateSequence(simTime);

      stemMat.uniforms.uBloom.value = seq.bloomProgress;
      stemMat.uniforms.uAlpha.value = seq.stemAlpha;
      stemMat.uniforms.uTime.value = clockTime;

      cloudMat.uniforms.uConverge.value = seq.convergeProgress;
      cloudMat.uniforms.uCloudAlpha.value = seq.cloudAlpha;
      cloudMat.uniforms.uTime.value = clockTime;

      flowerGroup.rotation.y = clockTime * 0.14;

      // Update every petal and leaf (either gracefully attached on rose or plucked loose in 3D!)
      for (const item of items) {
        const isHighlighted = item.id === hoveredItemId || item.id === activePluckedId;
        item.mat.uniforms.uHover.value = THREE.MathUtils.lerp(
          item.mat.uniforms.uHover.value,
          isHighlighted ? 1.0 : 0.0,
          Math.min(1, dt * 10)
        );

        if (!item.plucked) {
          if (item.kind === "petal" && item.petalSpec) {
            const spec = item.petalSpec;
            // Real roses peel open from outside in while the inner heart stays tightly spiraled
            const staggerDelay = (1.0 - spec.t) * 0.34;
            const localBloom = Math.max(
              0,
              Math.min(1, (seq.bloomProgress - staggerDelay) / 0.66)
            );
            const easedBloom = localBloom * localBloom * (3 - 2 * localBloom);

            // Morph vertex positions smoothly between folded teardrop bud & full open petal
            if (
              item.budPositions &&
              item.openPositions &&
              Math.abs(easedBloom - (item.lastMorph ?? -1)) > 0.002
            ) {
              const posAttr = item.geo.getAttribute("position") as THREE.BufferAttribute;
              const arr = posAttr.array as Float32Array;
              const budArr = item.budPositions;
              const openArr = item.openPositions;
              for (let k = 0; k < arr.length; k++) {
                arr[k] = budArr[k] + (openArr[k] - budArr[k]) * easedBloom;
              }
              posAttr.needsUpdate = true;
              item.geo.computeVertexNormals();
              item.lastMorph = easedBloom;
            }

            const breathe =
              Math.sin(clockTime * 0.8 + spec.rufflePhase + spec.t * 2.0) *
              0.015 *
              (0.25 + easedBloom * 0.75);
            const tilt = THREE.MathUtils.lerp(spec.budTilt, spec.bloomTilt, easedBloom) + breathe;
            if (item.budBasePos) {
              item.mesh.position.lerpVectors(item.budBasePos, item.localBasePos, easedBloom);
            } else {
              item.mesh.position.copy(item.localBasePos);
            }
            // Subtle spiral shingle twist in bud that relaxes gracefully as the rose opens
            const budTwist = (1.0 - easedBloom) * (0.08 + spec.t * 0.06);
            item.mesh.rotation.set(tilt, spec.angle + budTwist, spec.twist * 0.25);
            item.mat.uniforms.uAlpha.value = seq.flowerAlpha;
          } else if (item.kind === "leaf" && item.leafSpec) {
            const sway = Math.sin(clockTime * 0.85 + item.leafSpec.phase) * 0.04;
            item.mesh.position.copy(item.localBasePos);
            item.mesh.rotation.set(sway, item.leafSpec.angle, sway * 0.45);
            item.mat.uniforms.uAlpha.value = seq.stemAlpha;
          }
        } else {
          // Gentle botanical flutter right off the rose/stem to its real-size floating spot
          if (item.floatAnim < 1 && !item.userMoved) {
            item.floatAnim = Math.min(1, item.floatAnim + dt * 1.15);
            const p = item.floatAnim;
            const easeOut = 1 - Math.pow(1 - p, 3);
            const swayX = Math.sin(p * Math.PI * 2.0) * 0.28 * (1 - p);
            const swayY = Math.sin(p * Math.PI) * 0.16;

            item.mesh.position.lerpVectors(item.floatStartPos, item.floatTargetPos, easeOut);
            item.mesh.position.x += swayX;
            item.mesh.position.y += swayY;
          }

          if (!item.userRotated && draggingItem !== item && item.floatAnim < 1) {
            item.mesh.quaternion.slerp(camera.quaternion, Math.min(1, dt * 2.8));
          }
          item.mat.uniforms.uAlpha.value = 1.0;
        }
      }

      const hasPlucked = items.some((it) => it.plucked);
      const followTour =
        !hasPlucked && !userInteracting && nowPerf - lastUserInteraction > 4200;

      if (followTour) {
        _desiredTarget.set(seq.camera.target.x, seq.camera.target.y, seq.camera.target.z);
        _desiredPos.set(seq.camera.position.x, seq.camera.position.y, seq.camera.position.z);

        const aspect = camera.aspect;
        if (aspect < 0.95 && seq.phase !== "macro") {
          const pull = 1.0 + Math.min(0.62, (0.95 - aspect) * 0.78);
          _desiredPos.sub(_desiredTarget).multiplyScalar(pull).add(_desiredTarget);
        }

        if (snapCamera) {
          camera.position.copy(_desiredPos);
          controls.target.copy(_desiredTarget);
          camera.fov = seq.camera.fov;
          camera.updateProjectionMatrix();
          snapCamera = false;
        } else {
          const dampK = 1 - Math.exp(-3.2 * dt);
          camera.position.lerp(_desiredPos, dampK);
          controls.target.lerp(_desiredTarget, dampK);
          if (Math.abs(camera.fov - seq.camera.fov) > 0.01) {
            camera.fov = THREE.MathUtils.lerp(camera.fov, seq.camera.fov, dampK);
            camera.updateProjectionMatrix();
          }
        }
      }

      controls.update();
      document.body.dataset.phase = seq.phase;
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    applySequenceFrame(0.016, performance.now());

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!contextLost) {
        snapCamera = true;
        applySequenceFrame(0.016, performance.now());
        renderer.render(scene, camera);
      }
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

    // Light test hook so verification can test plucking exact real 3D leaf or petal
    (window as unknown as { __pluck?: (id: string) => void }).__pluck = (id: string) => {
      const it = itemById.get(id);
      if (it) pluckItem(it);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 70);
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
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;

      if (!contextLost) {
        clockTime += dt;
        const hasPlucked = items.some((it) => it.plucked);
        if (!hasPlucked) {
          simTime += dt;
          if (simTime >= SEQUENCE_DURATION) {
            simTime -= SEQUENCE_DURATION;
          }
        }
        applySequenceFrame(dt, now);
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
      delete (window as unknown as { __pluck?: (id: string) => void }).__pluck;
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("start", handleStart);
      controls.removeEventListener("end", handleEnd);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointercancel", handlePointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
      controls.dispose();
      stemGeo.dispose();
      cloudGeo.dispose();
      stemMat.dispose();
      cloudMat.dispose();
      for (const it of items) {
        it.geo.dispose();
        it.mat.dispose();
      }
      atlases.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full bg-black cursor-grab active:cursor-grabbing"
      aria-label="3D rose sculpted from 'I love you' in 117 languages — tap any leaf or petal to pluck and read it"
    />
  );
}
