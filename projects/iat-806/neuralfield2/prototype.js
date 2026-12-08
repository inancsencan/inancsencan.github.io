import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js";

const host = document.getElementById("canvas-host");
const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171716);
const camera = new THREE.PerspectiveCamera(
  38,
  innerWidth / innerHeight,
  0.1,
  100,
);
camera.position.set(0, 0, 7.8);
const ambient = new THREE.HemisphereLight(0xe9e2d5, 0x39312d, 1.5);
scene.add(ambient);
const key = new THREE.DirectionalLight(0xffedd4, 4.1);
key.position.set(-3.4, 5.5, 5.5);
key.castShadow = false;
key.shadow.mapSize.set(512, 512);
key.shadow.camera.left = -5;
key.shadow.camera.right = 5;
key.shadow.camera.top = 4;
key.shadow.camera.bottom = -4;
key.shadow.bias = -0.00025;
key.shadow.normalBias = 0.025;
key.shadow.radius = 7;
key.shadow.blurSamples = 4;
scene.add(key);
const fillLight = new THREE.DirectionalLight(0xcbd8e3, 0.75);
fillLight.position.set(4, 1.5, 2);
scene.add(fillLight);

const fibers = [];
let growthUniform;
let motionTimeUniform;
let motionIntensityUniform;
let fieldMesh;
let boundaryObject;
let fiberCount = 200;
const radius = 0.009;
const tubeRadialSegments = 4;
const basePathSteps = 270;
const baseTubeLengthSegments = 216;
let lineLengthScale = 1;
let pathSteps = basePathSteps;
let tubeLengthSegments = baseTubeLengthSegments;
const baseGrowthDuration = 12;
let growthDuration = baseGrowthDuration;
const lineRepulsion = 0;
let vortexScale = 1;
let vortexCount = 3;
let vortexSeed = 806;
const broadFlowScale = 1.35;
const broadFlowWaveScale = 0.82;
const colors = [0x4b9fe8, 0x55c99f, 0xe6d36f];
const state = {
  elapsed: 0,
  corruption: 0,
  pace: 1,
  auto: false,
  started: false,
  appliedVortexScale: null,
  appliedFiberCount: null,
  appliedVortexCount: null,
  appliedVortexSeed: null,
  appliedLineLengthScale: null,
  frame: 0,
  lastBuild: 0,
};
const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
let vortices = [];
function createSeededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function regenerateVortices() {
  const random = createSeededRandom(vortexSeed);
  vortices = Array.from({ length: vortexCount }, (_, index) => {
    const baseStrength = (index % 2 === 0 ? 1 : -1) * 2.6;
    return {
      x: -3.55 + random() * 7.1,
      y: -1.55 + random() * 3.1,
      baseStrength,
      strength: baseStrength * vortexScale,
      radius: 1.05,
    };
  });
}
regenerateVortices();
const boundaryGeometry = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(-4.1, -2.05, 0),
  new THREE.Vector3(4.1, -2.05, 0),
  new THREE.Vector3(4.1, 2.05, 0),
  new THREE.Vector3(-4.1, 2.05, 0),
]);
const boundaryMaterial = new THREE.LineDashedMaterial({
  color: 0xc8beae,
  dashSize: 0.09,
  gapSize: 0.07,
  transparent: true,
  opacity: 0.65,
  depthTest: false,
});
boundaryObject = new THREE.LineLoop(boundaryGeometry, boundaryMaterial);
boundaryObject.computeLineDistances();
boundaryObject.visible = false;
boundaryObject.renderOrder = 10;
scene.add(boundaryObject);
function sampleFlow(point) {
  // A broad stream function creates a smooth, divergence-free flow whose
  // direction changes across XY instead of carrying every line the same way.
  const xPhase = point.x * 0.62;
  const yPhase = point.y * 0.57;
  const broadPhase = point.x * 0.46 + point.y * 0.61;
  const broadWave = broadFlowWaveScale * Math.cos(broadPhase);
  const velocity = new THREE.Vector3(
    broadFlowScale * 0.57 * Math.sin(xPhase) * Math.cos(yPhase) + broadWave * 0.61,
    -broadFlowScale * 0.62 * Math.cos(xPhase) * Math.sin(yPhase) - broadWave * 0.46,
    0,
  );
  for (const vortex of vortices) {
    const dx = point.x - vortex.x;
    const dy = point.y - vortex.y;
    const envelope = Math.exp(-(dx * dx + dy * dy) / (2 * vortex.radius * vortex.radius));
    velocity.x += -dy * vortex.strength * envelope * 1.18;
    velocity.y += dx * vortex.strength * envelope * 1.18;
  }
  return velocity;
}
function heightField(x, y) {
  // One spatial XY velocity field determines both streamline direction and height.
  // Therefore every curve crossing the same XY coordinate receives the same Z.
  const speed = sampleFlow({ x, y }).length();
  return 1.65 * Math.tanh((speed - 1.8) / 2.4);
}
class HeightFieldCurve extends THREE.Curve {
  constructor(points) {
    super();
    this.xyCurve = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(point.x, point.y, 0)),
    );
  }

  getPoint(t, target = new THREE.Vector3()) {
    this.xyCurve.getPoint(t, target);
    target.z = heightField(target.x, target.y);
    return target;
  }
}
function buildFlowPaths() {
  // Jitter a grid with a fixed seed: visually scattered starts without clumps,
  // and the same paths are rebuilt consistently when the user presses reset.
  let randomState = 0x4e455552;
  const random = () => {
    randomState = (randomState + 0x6d2b79f5) | 0;
    let value = randomState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const columns = 20;
  const rows = Math.ceil(fiberCount / columns);
  const paths = Array.from({ length: fiberCount }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = -4.1 + ((column + 0.2 + random() * 0.6) / columns) * 8.2;
    const y = -2.05 + ((row + 0.2 + random() * 0.6) / rows) * 4.1;
    const lane = row / Math.max(rows - 1, 1);
    const point = new THREE.Vector3(x, y, heightField(x, y));
    return { lane, point, points: [point.clone()], active: true };
  });

  for (let step = 0; step < pathSteps; step++) {
    const velocities = paths.map(({ point, active }) =>
      active ? sampleFlow(point) : new THREE.Vector3(),
    );
    // Optional XY-only line repulsion; disabled for this force-field comparison.
    const laneCount = fiberCount / 2;
    const contactRadius = 0.16;
    for (let leftLane = 0; lineRepulsion > 0 && leftLane < laneCount; leftLane++) {
      const leftIndex = leftLane * 2;
      const leftPoint = paths[leftIndex].point;
      for (let rightLane = 0; rightLane < laneCount; rightLane++) {
        const rightIndex = rightLane * 2 + 1;
        const rightPoint = paths[rightIndex].point;
        const dx = leftPoint.x - rightPoint.x;
        const dy = leftPoint.y - rightPoint.y;
        const distanceXY = Math.hypot(dx, dy);
        if (distanceXY >= contactRadius) continue;
        let ux = dx,
          uy = dy;
        if (distanceXY < 0.015) {
          ux = 0;
          uy = (leftLane + rightLane) % 2 === 0 ? -1 : 1;
        } else {
          ux /= distanceXY;
          uy /= distanceXY;
        }
        const force = ((contactRadius - distanceXY) / contactRadius) * lineRepulsion;
        velocities[leftIndex].x += ux * force;
        velocities[leftIndex].y += uy * force;
        velocities[rightIndex].x -= ux * force;
        velocities[rightIndex].y -= uy * force;
      }
    }
    for (let i = 0; i < fiberCount; i++) {
      const path = paths[i];
      if (!path.active) continue;
      const speed = velocities[i].length();
      // A zero-speed stagnation point cannot be normalized into a direction.
      // Stop the streamline instead of appending the same vertex repeatedly.
      if (speed < 1e-6) {
        path.active = false;
        continue;
      }
      const speedScale = THREE.MathUtils.clamp(speed / 1.12, 0.08, 1.35);
      const stepLength = 0.044 * speedScale;
      const direction = velocities[i].multiplyScalar(1 / speed);
      const nextX = path.point.x + direction.x * stepLength;
      const nextY = path.point.y + direction.y * stepLength;
      const hitBoundary = nextX < -5.1 || nextX > 5.1 || nextY < -3.0 || nextY > 3.0;
      const boundedX = THREE.MathUtils.clamp(nextX, -5.1, 5.1);
      const boundedY = THREE.MathUtils.clamp(nextY, -3.0, 3.0);
      if (Math.hypot(boundedX - path.point.x, boundedY - path.point.y) < 1e-8) {
        path.active = false;
        continue;
      }
      path.point.x = boundedX;
      path.point.y = boundedY;
      path.point.z = heightField(path.point.x, path.point.y);
      path.points.push(path.point.clone());
      // End at the domain boundary once; don't keep accumulating duplicate
      // clamped vertices, which create zero tangents and unstable tube frames.
      if (hitBoundary) path.active = false;
    }
  }
  return paths
    .filter((path) => path.points.length >= 3)
    .map((path) => ({ points: path.points, lane: path.lane }));
}
function mergeFiberGeometries(geometries) {
  const merged = new THREE.BufferGeometry();
  const names = ["position", "normal", "uv", "color", "pathProgress"];
  const vertexTotal = geometries.reduce((sum, geometry) => sum + geometry.attributes.position.count, 0);
  for (const name of names) {
    const itemSize = geometries[0].attributes[name].itemSize;
    const values = new Float32Array(vertexTotal * itemSize);
    let offset = 0;
    for (const geometry of geometries) {
      const source = geometry.attributes[name].array;
      values.set(source, offset);
      offset += source.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  }
  const indexTotal = geometries.reduce((sum, geometry) => sum + geometry.index.count, 0);
  const indices = new Uint32Array(indexTotal);
  let indexOffset = 0;
  let vertexOffset = 0;
  for (const geometry of geometries) {
    const source = geometry.index.array;
    for (let i = 0; i < source.length; i++) indices[indexOffset + i] = source[i] + vertexOffset;
    indexOffset += source.length;
    vertexOffset += geometry.attributes.position.count;
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}
function buildFibers() {
  if (fieldMesh) {
    scene.remove(fieldMesh);
    fieldMesh.geometry.dispose();
    fieldMesh.material.dispose();
  }
  const geometries = [];
  const paths = buildFlowPaths();
  for (let i = 0; i < paths.length; i++) {
    const { points: path, lane } = paths[i];
    const curve = new HeightFieldCurve(path);
    const geometry = new THREE.TubeGeometry(curve, tubeLengthSegments, radius, tubeRadialSegments, false);
    const color = lane < 0.5
      ? new THREE.Color(colors[0]).lerp(new THREE.Color(colors[1]), lane * 2)
      : new THREE.Color(colors[1]).lerp(new THREE.Color(colors[2]), (lane - 0.5) * 2);
    const vertexCount = geometry.attributes.position.count;
    const vertexColors = new Float32Array(vertexCount * 3);
    const pathProgress = new Float32Array(vertexCount);
    const rgb = color.toArray();
    for (let v = 0; v < vertexCount; v++) {
      vertexColors.set(rgb, v * 3);
      const ring = Math.floor(v / (tubeRadialSegments + 1));
      pathProgress[v] = Math.min(ring / tubeLengthSegments, 1);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(vertexColors, 3));
    geometry.setAttribute("pathProgress", new THREE.Float32BufferAttribute(pathProgress, 1));
    geometries.push(geometry);
  }
  const merged = mergeFiberGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  growthUniform = { value: 0 };
  motionTimeUniform = { value: 0 };
  motionIntensityUniform = { value: Number(motionIntensityControl.value) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrowth = growthUniform;
    shader.uniforms.uMotionTime = motionTimeUniform;
    shader.uniforms.uMotionIntensity = motionIntensityUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float pathProgress;\nvarying float vPathProgress;\nuniform float uGrowth;\nuniform float uMotionTime;\nuniform float uMotionIntensity;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPathProgress = pathProgress;\nfloat motionGate = smoothstep(0.995, 1.0, uGrowth) * uMotionIntensity;\nfloat motionPhase = position.x * 1.35 + position.y * 1.7 + pathProgress * 6.28318;\ntransformed.x += motionGate * 0.015 * sin(uMotionTime * 0.38 + motionPhase);\ntransformed.y += motionGate * 0.012 * cos(uMotionTime * 0.31 + motionPhase * 0.77);\ntransformed.z += motionGate * 0.03 * sin(uMotionTime * 0.24 + motionPhase * 0.52);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGrowth;\nvarying float vPathProgress;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat tipDistance = max(uGrowth - vPathProgress, 0.0);\nfloat tipMarker = 1.0 - smoothstep(0.0, 0.012, tipDistance);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.31, 0.055), tipMarker);")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vPathProgress > uGrowth) discard;");
  };
  fieldMesh = new THREE.Mesh(merged, material);
  scene.add(fieldMesh);
}
document.getElementById("loading")?.remove();

const toggle = document.getElementById("ui-toggle");
function hideUI(hidden) {
  document.body.classList.toggle("interface-hidden", hidden);
  toggle.setAttribute("aria-pressed", String(hidden));
  toggle.innerHTML = hidden
    ? "SHOW INTERFACE <span>H</span>"
    : "HIDE INTERFACE <span>H</span>";
}
toggle.addEventListener("click", () =>
  hideUI(!document.body.classList.contains("interface-hidden")),
);
document.addEventListener("keydown", (e) => {
  if (
    e.key.toLowerCase() === "h" &&
    !e.repeat &&
    !/INPUT|BUTTON/.test(e.target.tagName)
  )
    hideUI(!document.body.classList.contains("interface-hidden"));
});
const corruption = document.getElementById("corruption");
corruption.addEventListener("input", () => {
  state.corruption = Number(corruption.value) / 100;
});
document.getElementById("pace").addEventListener("input", (e) => {
  state.pace = Number(e.target.value);
  document.getElementById("pace-value").textContent =
    `${state.pace.toFixed(1).padStart(4, "0")}×`;
});
const vortexStrengthControl = document.getElementById("vortex-strength");
const vortexStrengthValue = document.getElementById("vortex-strength-value");
const lineCountControl = document.getElementById("line-count");
const lineCountValue = document.getElementById("line-count-value");
const vortexCountControl = document.getElementById("vortex-count");
const vortexSeedControl = document.getElementById("vortex-seed");
const lineLengthControl = document.getElementById("line-length");
const lineLengthValue = document.getElementById("line-length-value");
const motionIntensityControl = document.getElementById("motion-intensity");
const motionIntensityValue = document.getElementById("motion-intensity-value");
const startFieldButton = document.getElementById("start-field");
motionIntensityControl.addEventListener("input", (e) => {
  const intensity = Number(e.target.value);
  motionIntensityValue.textContent = `${intensity.toFixed(2)}×`;
  if (motionIntensityUniform) motionIntensityUniform.value = intensity;
});
function updateStartLabel() {
  if (!state.started) {
    startFieldButton.textContent = "START FIELD";
  } else if (
    state.appliedVortexScale !== vortexScale ||
    state.appliedFiberCount !== fiberCount ||
    state.appliedVortexCount !== vortexCount ||
    state.appliedVortexSeed !== vortexSeed ||
    state.appliedLineLengthScale !== lineLengthScale
  ) {
    startFieldButton.textContent = "APPLY & RESTART";
  } else {
    startFieldButton.textContent = "RESTART FIELD";
  }
}
vortexStrengthControl.addEventListener("input", (e) => {
  vortexScale = Number(e.target.value);
  vortexStrengthValue.textContent = `${vortexScale.toFixed(2)}×`;
  updateStartLabel();
});
lineCountControl.addEventListener("input", (e) => {
  fiberCount = Number(e.target.value);
  lineCountValue.textContent = String(fiberCount);
  updateStartLabel();
});
lineCountControl.addEventListener("change", () => {
  if (!state.started) return;
  startFieldButton.disabled = true;
  startFieldButton.textContent = "BUILDING FIELD…";
  state.elapsed = 0;
  state.frame = 0;
  regenerateVortices();
  requestAnimationFrame(() => {
    try {
      buildFibers();
      state.appliedVortexScale = vortexScale;
      state.appliedFiberCount = fiberCount;
      state.appliedVortexCount = vortexCount;
      state.appliedVortexSeed = vortexSeed;
      state.appliedLineLengthScale = lineLengthScale;
    } catch (error) {
      console.error("Field rebuild after line count change failed:", error);
    } finally {
      startFieldButton.disabled = false;
      updateStartLabel();
    }
  });
});
function updateVortexLayoutSettings() {
  vortexCount = THREE.MathUtils.clamp(Math.round(Number(vortexCountControl.value) || 1), 1, 12);
  vortexSeed = THREE.MathUtils.clamp(Math.floor(Number(vortexSeedControl.value) || 0), 0, 999999999);
  vortexCountControl.value = vortexCount;
  vortexSeedControl.value = vortexSeed;
  updateStartLabel();
}
vortexCountControl.addEventListener("input", updateVortexLayoutSettings);
vortexSeedControl.addEventListener("input", updateVortexLayoutSettings);
lineLengthControl.addEventListener("input", (e) => {
  lineLengthScale = Number(e.target.value);
  pathSteps = Math.round(basePathSteps * lineLengthScale);
  tubeLengthSegments = Math.round(baseTubeLengthSegments * lineLengthScale);
  growthDuration = baseGrowthDuration * lineLengthScale;
  lineLengthValue.textContent = `${lineLengthScale.toFixed(2)}×`;
  updateStartLabel();
});
startFieldButton.addEventListener("click", () => {
  startFieldButton.disabled = true;
  startFieldButton.textContent = "BUILDING FIELD…";
  state.elapsed = 0;
  state.frame = 0;
  state.started = true;
  regenerateVortices();
  requestAnimationFrame(() => {
    buildFibers();
    state.appliedVortexScale = vortexScale;
    state.appliedFiberCount = fiberCount;
    state.appliedVortexCount = vortexCount;
    state.appliedVortexSeed = vortexSeed;
    state.appliedLineLengthScale = lineLengthScale;
    startFieldButton.disabled = false;
    updateStartLabel();
  });
});
const boundaryToggle = document.getElementById("boundary-toggle");
boundaryToggle.addEventListener("click", () => {
  boundaryObject.visible = !boundaryObject.visible;
  boundaryToggle.setAttribute("aria-pressed", String(boundaryObject.visible));
});
const auto = document.getElementById("auto-toggle");
auto.classList.remove("active");
auto.setAttribute("aria-pressed", "false");
auto.disabled = true;
auto.innerHTML = '<span class="toggle-knob"></span> AUTO CORRUPTION · OFF';
corruption.disabled = true;
document.getElementById("reset").addEventListener("click", () => {
  state.elapsed = 0;
  state.frame = 0;
  state.corruption = 0;
  corruption.value = 0;
  if (state.started) {
    regenerateVortices();
    buildFibers();
    state.appliedVortexScale = vortexScale;
    state.appliedFiberCount = fiberCount;
    state.appliedVortexCount = vortexCount;
    state.appliedVortexSeed = vortexSeed;
    state.appliedLineLengthScale = lineLengthScale;
    updateStartLabel();
  }
});

let previous = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  state.elapsed += dt * state.pace;
  state.frame++;
  if (state.auto)
    state.corruption = Math.min(1, state.corruption + (dt * state.pace) / 110);
  corruption.value = Math.round(state.corruption * 100);
  const percent = String(Math.round(state.corruption * 100)).padStart(2, "0");
  document.getElementById("corruption-value").textContent = percent + "%";
  document.getElementById("status-value").textContent = percent + "%";
  document.getElementById("status-label").textContent =
    state.corruption < 0.18
      ? "FIELD STABLE"
      : state.corruption < 0.55
        ? "FIELD DRIFTING"
        : state.corruption < 0.82
          ? "FIELD CORRUPTED"
          : "FIELD UNRAVELING";
  document.getElementById("frame-counter").textContent =
    `FRAME ${String(state.frame).padStart(4, "0")}`;
  document.getElementById("fps-counter").textContent =
    `${Math.round(1 / Math.max(dt, 0.001))} FPS`;
  const growthProgress = state.started
    ? THREE.MathUtils.clamp(state.elapsed / growthDuration, 0, 1)
    : 0;
  if (growthUniform) growthUniform.value = growthProgress;
  if (motionTimeUniform) motionTimeUniform.value = state.elapsed;
  const growthPercent = Math.round(growthProgress * 100);
  document.getElementById("growth-counter").textContent =
    `GROWTH ${String(growthPercent).padStart(2, "0")}% · ${growthDuration}s`;
  renderer.render(scene, camera);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
requestAnimationFrame(animate);
