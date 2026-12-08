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
let fieldMesh;
const fiberCount = 200;
const radius = 0.009;
const tubeRadialSegments = 3;
const pathSteps = 270;
const tubeLengthSegments = 216;
const growthDuration = 12;
const lineRepulsion = 0;
const vortexScale = 3.2;
const colors = [0xb7c4c7, 0xe2d9c7, 0xc65339];
const state = {
  elapsed: 0,
  corruption: 0,
  pace: 1,
  auto: false,
  frame: 0,
  lastBuild: 0,
};
const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const vortices = [
  { x: -1.3, y: -0.12, strength: 2.8 * vortexScale, depth: -0.48, radius: 0.92 },
  { x: 0.05, y: 0.48, strength: -2.6 * vortexScale, depth: 0.42, radius: 0.92 },
  { x: 1.35, y: -0.18, strength: 2.4 * vortexScale, depth: -0.28, radius: 0.92 },
];
function heightField(x, y) {
  const base = 0.16 * Math.sin(x * 0.42 + y * 0.5);
  const influences = vortices.map((vortex) => {
    const dx = x - vortex.x;
    const dy = y - vortex.y;
    return Math.exp(-(dx * dx + dy * dy) / (2 * vortex.radius * vortex.radius));
  });
  const amplitudes = vortices.map(
    (vortex) => vortex.depth * Math.abs(vortex.strength) * 0.27,
  );
  let height = base;
  for (let i = 0; i < vortices.length; i++) {
    height += amplitudes[i] * influences[i];
  }
  // Overlapping vortex footprints interact: like-signed cores reinforce a ridge,
  // while opposite-signed cores deepen the saddle between them.
  for (let i = 0; i < vortices.length; i++) {
    for (let j = i + 1; j < vortices.length; j++) {
      const sign = Math.sign(amplitudes[i] * amplitudes[j]);
      const pairAmplitude = Math.sqrt(Math.abs(amplitudes[i] * amplitudes[j]));
      height += sign * pairAmplitude * influences[i] * influences[j] * 0.2;
    }
  }
  // Soft saturation preserves smooth slopes while allowing a much deeper relief.
  return 1.9 * Math.tanh(height / 1.9);
}
function sampleFlow(point, lane, edge) {
  const velocity = new THREE.Vector3(
    edge === 1 ? -1.12 : 1.12,
    0.06 * Math.sin(point.x * 1.25 + lane * 4.5),
    0,
  );
  for (const vortex of vortices) {
    // Keep vortex centers anchored in XY; depth is steered by an explicit
    // smooth profile around each core instead of shifting the vortex itself.
    const dx = point.x - vortex.x;
    const dy = point.y - vortex.y;
    const envelope = Math.exp(-(dx * dx + dy * dy) * 1.25);
    velocity.x += -dy * vortex.strength * envelope * 1.18;
    velocity.y += dx * vortex.strength * envelope * 1.18;
    // Add a weaker inward component so streamlines spiral toward the core
    // instead of orbiting at a fixed radius and leaving an empty eye.
    const inward = Math.abs(vortex.strength) * envelope * 0.22;
    velocity.x -= dx * inward;
    velocity.y -= dy * inward;
  }
  return velocity;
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
  const paths = Array.from({ length: fiberCount }, (_, index) => {
    const edge = index % 2;
    const laneIndex = Math.floor(index / 2);
    const lane = laneIndex / (Math.ceil(fiberCount / 2) - 1);
    const y = -1.55 + lane * 3.1;
    const x = edge === 0 ? -3.2 : 3.2;
    const point = new THREE.Vector3(x, y, heightField(x, y));
    return { edge, lane, laneIndex, point, points: [point.clone()] };
  });

  for (let step = 0; step < pathSteps; step++) {
    const velocities = paths.map(({ point, lane, edge }) => sampleFlow(point, lane, edge));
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
      const speed = velocities[i].length();
      const speedScale = THREE.MathUtils.clamp(speed / 1.12, 0.08, 1.35);
      path.point.add(velocities[i].normalize().multiplyScalar(0.044 * speedScale));
      path.point.x = THREE.MathUtils.clamp(path.point.x, -3.75, 3.75);
      path.point.y = THREE.MathUtils.clamp(path.point.y, -2.3, 2.3);
      path.point.z = heightField(path.point.x, path.point.y);
      path.points.push(path.point.clone());
    }
  }
  return paths.map((path) => path.points);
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
  for (let i = 0; i < fiberCount; i++) {
    const edge = i % 2,
      lane = Math.floor(i / 2) / (Math.ceil(fiberCount / 2) - 1);
    const path = paths[i];
    const curve = new HeightFieldCurve(path);
    const geometry = new THREE.TubeGeometry(curve, tubeLengthSegments, radius, tubeRadialSegments, false);
    const warm = 1 - smooth(0.42, 0.9, lane),
      cool = smooth(0.05, 0.55, lane);
    const color = new THREE.Color(colors[1])
      .lerp(new THREE.Color(colors[0]), cool)
      .lerp(new THREE.Color(colors[2]), warm * 0.82);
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
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrowth = growthUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float pathProgress;\nvarying float vPathProgress;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPathProgress = pathProgress;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGrowth;\nvarying float vPathProgress;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat tipDistance = max(uGrowth - vPathProgress, 0.0);\nfloat tipMarker = 1.0 - smoothstep(0.0, 0.012, tipDistance);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.31, 0.055), tipMarker);")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vPathProgress > uGrowth) discard;");
  };
  fieldMesh = new THREE.Mesh(merged, material);
  scene.add(fieldMesh);
}
buildFibers();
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
  buildFibers();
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
  const growthProgress = THREE.MathUtils.clamp(state.elapsed / growthDuration, 0, 1);
  if (growthUniform) growthUniform.value = growthProgress;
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
