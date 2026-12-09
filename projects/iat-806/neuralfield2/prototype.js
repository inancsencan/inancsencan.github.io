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

const fiberBatches = [];
let spawnedLineCount = 0;
let densityBatchSerial = 0;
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
  lastDensitySpawnElapsed: -1,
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
function sampleFlow(point, irregularitySeed = 0, irregularityAmount = 1) {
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
  if (irregularitySeed) {
    // A smooth curl field bends the added red bundles without introducing
    // point-to-point jitter. Each button press gets a different coherent phase.
    const phase = (irregularitySeed % 4096) * 0.00153398;
    const ax = point.x * 1.75 + phase;
    const ay = point.y * 1.45 - phase * 0.73;
    const bx = point.x * 3.2 - phase * 0.41;
    const by = point.y * 2.65 + phase * 0.62;
    const cx = point.x * 6.8 + point.y * 1.15 + phase * 0.83;
    const cy = point.y * 5.4 - point.x * 0.85 - phase * 0.54;
    const dx = point.x * 11.2 - point.y * 2.1 - phase * 0.31;
    const dy = point.y * 9.1 + point.x * 1.65 + phase * 0.47;
    velocity.x += irregularityAmount * (
      1.65 * Math.sin(ax) * Math.cos(ay)
      + 0.78 * Math.sin(bx) * Math.cos(by)
      + 0.44 * Math.sin(cx) * Math.cos(cy)
      + 0.2 * Math.sin(dx) * Math.cos(dy)
    );
    velocity.y -= irregularityAmount * (
      1.65 * (1.75 / 1.45) * Math.cos(ax) * Math.sin(ay)
      + 0.78 * (3.2 / 2.65) * Math.cos(bx) * Math.sin(by)
      + 0.44 * ((6.8 - 0.85) / (5.4 - 1.15)) * Math.cos(cx) * Math.sin(cy)
      + 0.2 * ((11.2 + 1.65) / (9.1 + 2.1)) * Math.cos(dx) * Math.sin(dy)
    );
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
  constructor(points, zOffset = 0) {
    super();
    this.zOffset = zOffset;
    this.xyCurve = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(point.x, point.y, 0)),
    );
  }

  getPoint(t, target = new THREE.Vector3()) {
    this.xyCurve.getPoint(t, target);
    target.z = heightField(target.x, target.y) + this.zOffset;
    return target;
  }
}
function buildFlowPaths(count = fiberCount, seed = 0x4e455552, clustered = false, irregularitySeed = 0, irregularityAmount = 1, zOffset = 0, stepLimit = pathSteps) {
  // Jitter a grid with a fixed seed: visually scattered starts without clumps,
  // and the same paths are rebuilt consistently when the user presses reset.
  let randomState = seed | 0;
  const random = () => {
    randomState = (randomState + 0x6d2b79f5) | 0;
    let value = randomState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const columns = clustered ? Math.ceil(Math.sqrt(count)) : 20;
  const rows = clustered ? Math.ceil(count / columns) : Math.ceil(count / columns);
  const clusterX = clustered ? -3.8 + random() * 7.6 : 0;
  const clusterY = clustered ? -1.8 + random() * 3.6 : 0;
  const paths = Array.from({ length: count }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = clustered
      ? clusterX + (column - (columns - 1) / 2) * 0.065 + (random() - 0.5) * 0.04
      : -4.1 + ((column + 0.2 + random() * 0.6) / columns) * 8.2;
    const y = clustered
      ? clusterY + (row - (rows - 1) / 2) * 0.065 + (random() - 0.5) * 0.04
      : -2.05 + ((row + 0.2 + random() * 0.6) / rows) * 4.1;
    const lane = row / Math.max(rows - 1, 1);
    const point = new THREE.Vector3(x, y, heightField(x, y) + zOffset);
    return { lane, point, points: [point.clone()], active: true };
  });

  for (let step = 0; step < stepLimit; step++) {
    const velocities = paths.map(({ point, active }) =>
      active ? sampleFlow(point, irregularitySeed, irregularityAmount) : new THREE.Vector3(),
    );
    // Optional XY-only line repulsion; disabled for this force-field comparison.
    const laneCount = count / 2;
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
    for (let i = 0; i < count; i++) {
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
      path.point.z = heightField(path.point.x, path.point.y) + zOffset;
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
  const names = ["position", "normal", "uv", "color", "hotColor", "pathProgress"];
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
function clearFiberBatches() {
  for (const batch of fiberBatches) {
    scene.remove(batch.mesh);
    batch.mesh.geometry.dispose();
    batch.mesh.material.dispose();
  }
  fiberBatches.length = 0;
}
function buildFiberBatch(count, seed, startElapsed, options = {}) {
  const geometries = [];
  const zOffset = options.zOffset ?? 0;
  const paths = buildFlowPaths(count, seed, options.clustered === true, options.irregularitySeed ?? 0, options.irregularityAmount ?? 1, zOffset, options.stepLimit ?? pathSteps);
  for (let i = 0; i < paths.length; i++) {
    const { points: path, lane } = paths[i];
    const curve = new HeightFieldCurve(path, zOffset);
    const geometry = new THREE.TubeGeometry(curve, tubeLengthSegments, radius, tubeRadialSegments, false);
    const coldColor = lane < 0.5
      ? new THREE.Color(colors[0]).lerp(new THREE.Color(colors[1]), lane * 2)
      : new THREE.Color(colors[1]).lerp(new THREE.Color(colors[2]), (lane - 0.5) * 2);
    const hotColor = new THREE.Color(0xe34b38).lerp(new THREE.Color(0x783fa5), lane);
    const vertexCount = geometry.attributes.position.count;
    const vertexColors = new Float32Array(vertexCount * 3);
    const hotColors = new Float32Array(vertexCount * 3);
    const pathProgress = new Float32Array(vertexCount);
    const coldRgb = coldColor.toArray();
    const hotRgb = (options.corruptionColor ? hotColor : coldColor).toArray();
    for (let v = 0; v < vertexCount; v++) {
      vertexColors.set(coldRgb, v * 3);
      hotColors.set(hotRgb, v * 3);
      const ring = Math.floor(v / (tubeRadialSegments + 1));
      pathProgress[v] = Math.min(ring / tubeLengthSegments, 1);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(vertexColors, 3));
    geometry.setAttribute("hotColor", new THREE.Float32BufferAttribute(hotColors, 3));
    geometry.setAttribute("pathProgress", new THREE.Float32BufferAttribute(pathProgress, 1));
    geometries.push(geometry);
  }
  if (!geometries.length) return;
  const merged = mergeFiberGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const growthUniform = { value: 0 };
  const motionTimeUniform = { value: state.elapsed };
  const waveTimeUniform = { value: 0 };
  const swayIntensityUniform = { value: Number(swayIntensityControl.value) };
  const waveIntensityUniform = { value: Number(waveIntensityControl.value) };
  const corruptionUniform = { value: options.corruptionColor ? (options.corruptionAtSpawn ?? 0) : 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrowth = growthUniform;
    shader.uniforms.uMotionTime = motionTimeUniform;
    shader.uniforms.uWaveTime = waveTimeUniform;
    shader.uniforms.uSwayIntensity = swayIntensityUniform;
    shader.uniforms.uWaveIntensity = waveIntensityUniform;
    shader.uniforms.uCorruptionColorMix = corruptionUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float pathProgress;\nattribute vec3 hotColor;\nvarying vec3 vHotColor;\nvarying float vPathProgress;\nuniform float uGrowth;\nuniform float uMotionTime;\nuniform float uWaveTime;\nuniform float uSwayIntensity;\nuniform float uWaveIntensity;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPathProgress = pathProgress;\nfloat growthGate = smoothstep(0.995, 1.0, uGrowth);\nfloat sway = growthGate * uSwayIntensity;\nfloat motionPhase = position.x * 1.35 + position.y * 1.7 + pathProgress * 6.28318;\ntransformed.x += sway * 0.015 * sin(uMotionTime * 0.38 + motionPhase);\ntransformed.y += sway * 0.012 * cos(uMotionTime * 0.31 + motionPhase * 0.77);\ntransformed.z += sway * 0.03 * sin(uMotionTime * 0.24 + motionPhase * 0.52);\nfloat waveCenter = fract(uWaveTime * 0.14);\nfloat waveDistance = pathProgress - waveCenter;\nfloat radiusWave = exp(-(waveDistance * waveDistance) / (2.0 * 0.045 * 0.045));\ntransformed += objectNormal * (growthGate * uWaveIntensity * 0.0045 * radiusWave);");
    shader.vertexShader = shader.vertexShader.replace("vPathProgress = pathProgress;", "vPathProgress = pathProgress;\nvHotColor = hotColor;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGrowth;\nuniform float uCorruptionColorMix;\nvarying float vPathProgress;\nvarying vec3 vHotColor;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vHotColor, uCorruptionColorMix);\nfloat tipDistance = max(uGrowth - vPathProgress, 0.0);\nfloat tipMarker = 1.0 - smoothstep(0.0, 0.012, tipDistance);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.31, 0.055), tipMarker);")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vPathProgress > uGrowth) discard;");
  };
  const mesh = new THREE.Mesh(merged, material);
  const batch = {
    mesh,
    growthUniform,
    motionTimeUniform,
    waveTimeUniform,
    swayIntensityUniform,
    waveIntensityUniform,
    corruptionUniform,
    startElapsed,
    duration: options.duration ?? growthDuration,
  };
  fiberBatches.push(batch);
  scene.add(mesh);
}
function buildFibers() {
  clearFiberBatches();
  spawnedLineCount = fiberCount;
  densityBatchSerial = 0;
  state.lastDensitySpawnElapsed = state.elapsed - 0.12;
  buildFiberBatch(fiberCount, 0x4e455552, state.elapsed);
  document.getElementById("line-total-counter").textContent = String(spawnedLineCount);
}
function addLineGroup() {
  if (!state.started) return;
  densityBatchSerial++;
  const seed = (0x4e455552 + Math.imul(densityBatchSerial, 0x9e3779b9)) >>> 0;
  const count = 20;
  const corruptionAtSpawn = state.corruption;
  const corruptedPathSteps = Math.max(24, Math.round(pathSteps * 0.4));
  const redPathSteps = Math.round(THREE.MathUtils.lerp(pathSteps, corruptedPathSteps, corruptionAtSpawn));
  const redGrowthDuration = THREE.MathUtils.lerp(growthDuration, growthDuration / 4, corruptionAtSpawn);
  buildFiberBatch(count, seed, state.elapsed, {
    clustered: true,
    corruptionColor: true,
    corruptionAtSpawn,
    irregularitySeed: seed,
    irregularityAmount: corruptionAtSpawn,
    duration: redGrowthDuration,
    zOffset: 0.65,
    stepLimit: redPathSteps,
  });
  spawnedLineCount += count;
  document.getElementById("line-total-counter").textContent = String(spawnedLineCount);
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
  state.auto = false;
  updateAutoToggle();
  state.corruption = Number(corruption.value) / 100;
  updateStartLabel();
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
const swayIntensityControl = document.getElementById("sway-intensity");
const swayIntensityValue = document.getElementById("sway-intensity-value");
const waveIntensityControl = document.getElementById("wave-intensity");
const waveIntensityValue = document.getElementById("wave-intensity-value");
const startFieldButton = document.getElementById("start-field");
const addLinesButton = document.getElementById("add-lines");
function updateMotionIntensity(control, valueElement, uniform) {
  const intensity = Number(control.value);
  valueElement.textContent = `${intensity.toFixed(2)}×`;
  for (const batch of fiberBatches) batch[uniform].value = intensity;
}
swayIntensityControl.addEventListener("input", () => {
  updateMotionIntensity(swayIntensityControl, swayIntensityValue, "swayIntensityUniform");
});
waveIntensityControl.addEventListener("input", () => {
  updateMotionIntensity(waveIntensityControl, waveIntensityValue, "waveIntensityUniform");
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
  state.auto = false;
  state.corruption = 0;
  corruption.value = 0;
  updateAutoToggle();
  regenerateVortices();
  requestAnimationFrame(() => {
    buildFibers();
    state.appliedVortexScale = vortexScale;
    state.appliedFiberCount = fiberCount;
    state.appliedVortexCount = vortexCount;
    state.appliedVortexSeed = vortexSeed;
    state.appliedLineLengthScale = lineLengthScale;
    addLinesButton.disabled = false;
    startFieldButton.disabled = false;
    updateStartLabel();
  });
});
addLinesButton.addEventListener("click", () => addLineGroup());
const chatPanel = document.getElementById("chat-panel");
const chatLaunch = document.getElementById("chat-launch");
const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");
const chatConnect = document.getElementById("chat-connect");
const chatStatus = document.getElementById("chat-status");
const chatHistory = [];
const localChatApi = "http://127.0.0.1:8000";
let chatConnected = false;
let chatBusy = false;
chatLaunch.addEventListener("click", () => {
  const open = chatPanel.hidden;
  chatPanel.hidden = !open;
  chatLaunch.setAttribute("aria-expanded", String(open));
  chatLaunch.textContent = open ? "CLOSE FIELD CHAT" : "OPEN FIELD CHAT";
});
function addChatMessage(role, content) {
  const node = document.createElement("div");
  node.className = `chat-message ${role}`;
  node.textContent = content;
  chatMessages.append(node);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return node;
}
function parseModelResult(raw) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const value = JSON.parse(cleaned);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {}
  return { reply: raw };
}
function showProposal(container, proposal) {
  const values = {};
  if (Number.isFinite(Number(proposal.corruption))) values.corruption = THREE.MathUtils.clamp(Number(proposal.corruption), 0, 100);
  if (Number.isFinite(Number(proposal.vortexStrength))) values.vortexStrength = THREE.MathUtils.clamp(Number(proposal.vortexStrength), 0, 3.2);
  if (proposal.addLines === true) values.addLines = true;
  if (!Object.keys(values).length) return;
  const card = document.createElement("div");
  card.className = "proposal-card";
  const summary = [];
  if (values.corruption !== undefined) summary.push(`Corruption ${Math.round(values.corruption)}%`);
  if (values.vortexStrength !== undefined) summary.push(`Vortex ${values.vortexStrength.toFixed(2)}×`);
  if (values.addLines) summary.push("Add 20 lines");
  const text = document.createElement("p");
  text.textContent = `PROPOSED FIELD CHANGE · ${summary.join(" · ")}`;
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "proposal-apply";
  apply.textContent = "APPLY TO FIELD";
  apply.addEventListener("click", () => {
    if (values.corruption !== undefined) {
      corruption.value = String(Math.round(values.corruption));
      corruption.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (values.vortexStrength !== undefined) {
      vortexStrengthControl.value = String(values.vortexStrength);
      vortexStrengthControl.dispatchEvent(new Event("input", { bubbles: true }));
      for (const vortex of vortices) vortex.strength = vortex.baseStrength * vortexScale;
    }
    if (values.addLines && state.started) addLineGroup();
    apply.disabled = true;
    apply.textContent = "APPLIED";
  });
  card.append(text, apply);
  container.append(card);
}
chatConnect.addEventListener("click", async () => {
  if (chatBusy) return;
  if (chatConnected) {
    chatConnected = false;
    chatStatus.textContent = "LOCAL MODEL DISCONNECTED";
    chatConnect.textContent = "CONNECT QWEN";
    chatInput.disabled = true;
    chatSend.disabled = true;
    return;
  }
  chatConnect.disabled = true;
  chatStatus.textContent = "CHECKING LOCAL QWEN…";
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    let response;
    try { response = await fetch(`${localChatApi}/api/status`, { signal: controller.signal, cache: "no-store" }); }
    finally { clearTimeout(timeout); }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const info = await response.json();
    chatConnected = true;
    chatStatus.textContent = `QWEN CONNECTED · ${info.device || "LOCAL"}`;
    chatConnect.textContent = "DISCONNECT";
    chatInput.disabled = false;
    chatSend.disabled = false;
    chatConnect.disabled = false;
    addChatMessage("assistant", "Local Qwen connected. Describe the field change you want; I’ll show parameter proposals here before applying them.");
  } catch (error) {
    chatStatus.textContent = "LOCAL BACKEND UNAVAILABLE";
    chatConnect.textContent = "RETRY QWEN";
    chatConnect.disabled = false;
    addChatMessage("assistant", "Could not reach http://127.0.0.1:8000/api/status. Start the local Qwen backend, then retry.");
  }
});
async function sendFieldChat(message) {
  if (!chatConnected || chatBusy || !message) return;
  chatBusy = true;
  chatSend.disabled = true;
  addChatMessage("user", message);
  const answer = addChatMessage("assistant", "…");
  const system = {
    role: "system",
    content: 'You are the NeuralField visual collaborator. Reply ONLY as JSON: {"reply":"short conversational answer","proposal":{"corruption":0-100,"vortexStrength":0-3.2,"addLines":true|false}}. Include only proposal fields that should change. Never claim changes were applied; they are proposals for the user to apply.',
  };
  try {
    const response = await fetch(`${localChatApi}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [system, ...chatHistory, { role: "user", content: message }], corruption: state.corruption, max_new_tokens: 180 }),
    });
    if (!response.ok || !response.body) throw new Error(`API ${response.status}`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let latest = "";
    let done = false;
    const consumeLine = (line) => {
      if (!line.trim()) return;
      const event = JSON.parse(line);
      if (event.type === "token") latest = event.text || latest;
      else if (event.type === "done") { latest = event.text || latest; done = true; }
      else if (event.type === "error") throw new Error(event.message || "Backend error");
      if (latest) answer.textContent = latest;
    };
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        consumeLine(line);
      }
    }
    if (buffer.trim()) consumeLine(buffer.trim());
    if (!latest) throw new Error("Empty model response");
    const result = parseModelResult(latest);
    answer.textContent = String(result.reply ?? latest);
    if (result.proposal) showProposal(answer, result.proposal);
    chatHistory.push({ role: "user", content: message }, { role: "assistant", content: latest });
    chatStatus.textContent = done ? "QWEN CONNECTED" : "QWEN RESPONSE RECEIVED";
  } catch (error) {
    answer.textContent = `Connection error: ${error.message}`;
    chatStatus.textContent = "BACKEND ERROR";
  } finally {
    chatBusy = false;
    chatSend.disabled = !chatConnected;
  }
}
document.getElementById("chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const message = chatInput.value.trim();
  if (!message) return;
  chatInput.value = "";
  sendFieldChat(message);
});
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    document.getElementById("chat-form").requestSubmit();
  }
});
const boundaryToggle = document.getElementById("boundary-toggle");
boundaryToggle.addEventListener("click", () => {
  boundaryObject.visible = !boundaryObject.visible;
  boundaryToggle.setAttribute("aria-pressed", String(boundaryObject.visible));
});
const auto = document.getElementById("auto-toggle");
function updateAutoToggle() {
  auto.classList.toggle("active", state.auto);
  auto.setAttribute("aria-pressed", String(state.auto));
  auto.innerHTML = `<span class="toggle-knob"></span> AUTO CORRUPTION · ${state.auto ? "ON" : "OFF"}`;
  auto.disabled = !state.started;
}
auto.addEventListener("click", () => {
  if (!state.started) return;
  state.auto = !state.auto;
  updateAutoToggle();
});
updateAutoToggle();
document.getElementById("reset").addEventListener("click", () => {
  state.elapsed = 0;
  state.frame = 0;
  state.corruption = 0;
  corruption.value = 0;
  state.auto = false;
  updateAutoToggle();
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
  addLinesButton.disabled = !state.started;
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
  let growthProgress = 0;
  for (const batch of fiberBatches) {
    const progress = state.started
      ? THREE.MathUtils.clamp((state.elapsed - batch.startElapsed) / batch.duration, 0, 1)
      : 0;
    batch.growthUniform.value = progress;
    batch.motionTimeUniform.value = state.elapsed;
    batch.waveTimeUniform.value = Math.max(state.elapsed - batch.startElapsed - batch.duration, 0);
    growthProgress = Math.max(growthProgress, progress);
  }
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
