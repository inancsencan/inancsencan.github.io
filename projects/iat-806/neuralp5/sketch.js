/* NeuralField p5.js/WebGL comparison — independent reimplementation of prototype.js.
   Mathematics/seeds/control semantics preserved; rendering uses p5's WEBGL context,
   a custom indexed tube mesh, and GLSL instead of Three.js TubeGeometry/materials. */
"use strict";
const $ = (id) => document.getElementById(id);
const host = $("canvas-host");
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  lerp = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (v) => Math.hypot(...v);
const norm = (v) => {
  const d = len(v) || 1;
  return v.map((x) => x / d);
};
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const scale = (a, s) => a.map((x) => x * s);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const coldPalette = [
  [0x4b / 255, 0x9f / 255, 0xe8 / 255],
  [0x55 / 255, 0xc9 / 255, 0x9f / 255],
  [0xe6 / 255, 0xd3 / 255, 0x6f / 255],
];
const hotPalette = [
  [0xe3 / 255, 0x4b / 255, 0x38 / 255],
  [0x78 / 255, 0x3f / 255, 0xa5 / 255],
];
const colorsAt = (lane) => {
  const c =
    lane < 0.5
      ? coldPalette[0].map((v, i) => lerp(v, coldPalette[1][i], lane * 2))
      : coldPalette[1].map((v, i) =>
          lerp(v, coldPalette[2][i], (lane - 0.5) * 2),
        );
  const h = hotPalette[0].map((v, i) => lerp(v, hotPalette[1][i], lane));
  return [c, h];
};
function rng(seed) {
  let v = seed >>> 0;
  return () => {
    v = (v + 0x6d2b79f5) >>> 0;
    let t = v;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let gl,
  program,
  loc,
  batches = [],
  vortices = [],
  boundaryVisible = false;
let fiberCount = 200,
  vortexScale = 1,
  vortexCount = 3,
  vortexSeed = 806,
  lineLengthScale = 1,
  pathSteps = 270,
  tubeSegments = 216,
  growthDuration = 12;
let serial = 0,
  total = 0,
  camYaw = 0,
  camPitch = 0,
  camDistance = 7.8,
  mouseDown = false,
  lastMouse = [0, 0];
const state = {
  elapsed: 0,
  corruption: 0,
  pace: 1,
  auto: false,
  started: false,
  frame: 0,
  applied: null,
};
function refreshVortices() {
  const rand = rng(vortexSeed);
  vortices = Array.from({ length: vortexCount }, (_, i) => {
    const strength = (i % 2 === 0 ? 1 : -1) * 2.6 * vortexScale;
    return {
      x: -3.55 + rand() * 7.1,
      y: -1.55 + rand() * 3.1,
      strength,
      radius: 1.05,
    };
  });
}
function flow(pt, irrSeed = 0, amount = 1) {
  const x = pt[0],
    y = pt[1];
  const xp = x * 0.62,
    yp = y * 0.57,
    bp = x * 0.46 + y * 0.61,
    bw = 0.82 * Math.cos(bp);
  let vx = 1.35 * 0.57 * Math.sin(xp) * Math.cos(yp) + bw * 0.61;
  let vy = -1.35 * 0.62 * Math.cos(xp) * Math.sin(yp) - bw * 0.46;
  for (const v of vortices) {
    const dx = x - v.x,
      dy = y - v.y,
      env = Math.exp(-(dx * dx + dy * dy) / (2 * v.radius * v.radius));
    vx += -dy * v.strength * env * 1.18;
    vy += dx * v.strength * env * 1.18;
  }
  if (irrSeed) {
    const p = (irrSeed % 4096) * 0.00153398;
    const ax = x * 1.75 + p,
      ay = y * 1.45 - p * 0.73,
      bx = x * 3.2 - p * 0.41,
      by = y * 2.65 + p * 0.62,
      cx = x * 6.8 + y * 1.15 + p * 0.83,
      cy = y * 5.4 - x * 0.85 - p * 0.54,
      dx = x * 11.2 - y * 2.1 - p * 0.31,
      dy = y * 9.1 + x * 1.65 + p * 0.47;
    vx +=
      amount *
      (1.65 * Math.sin(ax) * Math.cos(ay) +
        0.78 * Math.sin(bx) * Math.cos(by) +
        0.44 * Math.sin(cx) * Math.cos(cy) +
        0.2 * Math.sin(dx) * Math.cos(dy));
    vy -=
      amount *
      (1.65 * (1.75 / 1.45) * Math.cos(ax) * Math.sin(ay) +
        0.78 * (3.2 / 2.65) * Math.cos(bx) * Math.sin(by) +
        0.44 * ((6.8 - 0.85) / (5.4 - 1.15)) * Math.cos(cx) * Math.sin(cy) +
        0.2 * ((11.2 + 1.65) / (9.1 + 2.1)) * Math.cos(dx) * Math.sin(dy));
  }
  return [vx, vy];
}
function heightField(x, y) {
  const v = flow([x, y]);
  return 1.65 * Math.tanh((Math.hypot(...v) - 1.8) / 2.4);
}
function makePaths(count, seed, opts = {}) {
  const rand = rng(seed),
    clustered = !!opts.clustered,
    columns = clustered ? Math.ceil(Math.sqrt(count)) : 20,
    rows = Math.ceil(count / columns);
  const cx = clustered ? -3.8 + rand() * 7.6 : 0,
    cy = clustered ? -1.8 + rand() * 3.6 : 0;
  const z = opts.zOffset || 0;
  const paths = Array.from({ length: count }, (_, i) => {
    const col = i % columns,
      row = Math.floor(i / columns);
    const x = clustered
      ? cx + (col - (columns - 1) / 2) * 0.065 + (rand() - 0.5) * 0.04
      : -4.1 + ((col + 0.2 + rand() * 0.6) / columns) * 8.2;
    const y = clustered
      ? cy + (row - (rows - 1) / 2) * 0.065 + (rand() - 0.5) * 0.04
      : -2.05 + ((row + 0.2 + rand() * 0.6) / rows) * 4.1;
    const p = [x, y, heightField(x, y) + z];
    return {
      point: p,
      points: [[...p]],
      lane: row / Math.max(rows - 1, 1),
      active: true,
    };
  });
  const steps = opts.stepLimit || pathSteps;
  for (let step = 0; step < steps; step++) {
    for (const p of paths) {
      if (!p.active) continue;
      const v = flow(
          p.point,
          opts.irregularitySeed || 0,
          opts.irregularityAmount ?? 1,
        ),
        sp = Math.hypot(...v);
      if (sp < 1e-6) {
        p.active = false;
        continue;
      }
      const distance = 0.044 * clamp(sp / 1.12, 0.08, 1.35);
      let x = p.point[0] + (v[0] * distance) / sp,
        y = p.point[1] + (v[1] * distance) / sp;
      const out = x < -5.1 || x > 5.1 || y < -3 || y > 3;
      x = clamp(x, -5.1, 5.1);
      y = clamp(y, -3, 3);
      if (Math.hypot(x - p.point[0], y - p.point[1]) < 1e-8) {
        p.active = false;
        continue;
      }
      p.point = [x, y, heightField(x, y) + z];
      p.points.push(p.point);
      if (out) p.active = false;
    }
  }
  return paths.filter((x) => x.points.length >= 3);
}
/* Port of Three.js CatmullRomCurve3 default centripetal segment interpolation,
   applied to XY before re-sampling the original velocity-dependent height field. */
function sampleCurve(points, t) {
  const n = points.length - 1,
    u = clamp(t, 0, 1) * n,
    k = Math.min(Math.floor(u), n - 1),
    f = u - k;
  const p0 = points[Math.max(0, k - 1)],
    p1 = points[k],
    p2 = points[k + 1],
    p3 = points[Math.min(n, k + 2)];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let dt0 = Math.sqrt(d(p0, p1)),
    dt1 = Math.sqrt(d(p1, p2)),
    dt2 = Math.sqrt(d(p2, p3));
  if (dt1 < 1e-4) dt1 = 1;
  if (dt0 < 1e-4) dt0 = dt1;
  if (dt2 < 1e-4) dt2 = dt1;
  const xy = [0, 1].map((i) => {
    let t1 =
      (p1[i] - p0[i]) / dt0 -
      (p2[i] - p0[i]) / (dt0 + dt1) +
      (p2[i] - p1[i]) / dt1;
    let t2 =
      (p2[i] - p1[i]) / dt1 -
      (p3[i] - p1[i]) / (dt1 + dt2) +
      (p3[i] - p2[i]) / dt2;
    t1 *= dt1;
    t2 *= dt1;
    const c0 = p1[i],
      c1 = t1,
      c2 = -3 * p1[i] + 3 * p2[i] - 2 * t1 - t2,
      c3 = 2 * p1[i] - 2 * p2[i] + t1 + t2;
    return ((c3 * f + c2) * f + c1) * f + c0;
  });
  return [
    xy[0],
    xy[1],
    heightField(xy[0], xy[1]) +
      (points[0][2] - heightField(points[0][0], points[0][1])),
  ];
}
function makeTubeBuffers(paths, opts = {}) {
  const p = [],
    normals = [],
    cols = [],
    hots = [],
    progs = [],
    inds = [];
  const rad = 0.009,
    R = 4,
    N = tubeSegments;
  let offset = 0;
  for (const path of paths) {
    const sampled = Array.from({ length: N + 1 }, (_, i) =>
      sampleCurve(path.points, i / N),
    );
    let initial = norm(sub(sampled[1], sampled[0])),
      frameN = norm(cross(initial, [0, 0, 1]));
    if (len(frameN) < 0.05) frameN = norm(cross(initial, [0, 1, 0]));
    let prevB = norm(cross(initial, frameN));
    const [cold, hot] = colorsAt(path.lane),
      target = opts.corruptionColor ? hot : cold;
    for (let i = 0; i <= N; i++) {
      const tan = norm(
        sub(sampled[Math.min(N, i + 1)], sampled[Math.max(0, i - 1)]),
      );
      frameN = norm(sub(frameN, scale(tan, dot(frameN, tan))));
      if (len(frameN) < 0.1) frameN = norm(cross(tan, prevB));
      prevB = norm(cross(tan, frameN));
      for (let j = 0; j <= R; j++) {
        const a = (2 * Math.PI * j) / R,
          normal = add(scale(frameN, Math.cos(a)), scale(prevB, Math.sin(a))),
          pos = add(sampled[i], scale(normal, rad));
        p.push(...pos);
        normals.push(...normal);
        cols.push(...cold);
        hots.push(...target);
        progs.push(i / N);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < R; j++) {
        const a = offset + i * (R + 1) + j,
          b = a + R + 1;
        inds.push(a, b, a + 1, b, b + 1, a + 1);
      }
    offset += (N + 1) * (R + 1);
  }
  return {
    positions: new Float32Array(p),
    normals: new Float32Array(normals),
    colors: new Float32Array(cols),
    hot: new Float32Array(hots),
    progress: new Float32Array(progs),
    indices: new Uint32Array(inds),
  };
}
function compileGLShader(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    throw Error(gl.getShaderInfoLog(sh));
  return sh;
}
const VS = `attribute vec3 aPosition;attribute vec3 aNormal;attribute vec3 aColor;attribute vec3 aHot;attribute float aProgress;
uniform mat4 uMVP;uniform float uGrowth,uTime,uWaveTime,uSway,uWave,uCorruption;
varying vec3 vNormal,vColor;varying float vProgress;varying float vTip;
void main(){float gate=smoothstep(.995,1.,uGrowth);float phase=aPosition.x*1.35+aPosition.y*1.7+aProgress*6.28318;
vec3 pos=aPosition;pos.x+=gate*uSway*.015*sin(uTime*.38+phase);pos.y+=gate*uSway*.012*cos(uTime*.31+phase*.77);pos.z+=gate*uSway*.03*sin(uTime*.24+phase*.52);
float d=aProgress-fract(uWaveTime*.14);float radiusWave=exp(-(d*d)/(2.*.045*.045));pos+=aNormal*(gate*uWave*.0045*radiusWave);
gl_Position=uMVP*vec4(pos,1.);vNormal=aNormal;vColor=mix(aColor,aHot,uCorruption);vProgress=aProgress;vTip=1.-smoothstep(0.,.012,max(uGrowth-aProgress,0.));}`;
const FS = `precision highp float;uniform float uGrowth;varying vec3 vNormal,vColor;varying float vProgress,vTip;
void main(){if(vProgress>uGrowth)discard;vec3 n=normalize(vNormal);vec3 key=normalize(vec3(-3.4,5.5,5.5)),fill=normalize(vec3(4.,1.5,2.));
float hemi=.65+.40*n.y;float light=hemi+2.55*max(dot(n,key),0.)+.50*max(dot(n,fill),0.);
vec3 base=mix(vColor,vec3(1.,.31,.055),vTip);vec3 col=base*light;col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);}`;
function initGL(context) {
  gl = context;
  if (!gl) throw Error("p5 WebGL context missing");
  if (
    !gl.getExtension("OES_element_index_uint") &&
    !(gl instanceof WebGL2RenderingContext)
  )
    throw Error("Uint32 indices require WebGL2 or OES_element_index_uint");
  program = gl.createProgram();
  gl.attachShader(program, compileGLShader(gl.VERTEX_SHADER, VS));
  gl.attachShader(program, compileGLShader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  loc = {};
  for (const a of ["aPosition", "aNormal", "aColor", "aHot", "aProgress"])
    loc[a] = gl.getAttribLocation(program, a);
  for (const u of [
    "uMVP",
    "uGrowth",
    "uTime",
    "uWaveTime",
    "uSway",
    "uWave",
    "uCorruption",
  ])
    loc[u] = gl.getUniformLocation(program, u);
}
function gpuBuffer(array, target) {
  const b = gl.createBuffer();
  gl.bindBuffer(target, b);
  gl.bufferData(target, array, gl.STATIC_DRAW);
  return b;
}
function upload(paths, opts = {}) {
  if (!paths.length) return;
  const chunk = 35;
  for (let i = 0; i < paths.length; i += chunk) {
    const data = makeTubeBuffers(paths.slice(i, i + chunk), opts);
    const buffers = {};
    for (const [key, arr] of Object.entries(data)) {
      buffers[key] = gpuBuffer(
        arr,
        key === "indices" ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER,
      );
    }
    batches.push({
      buffers,
      count: data.indices.length,
      start: state.elapsed,
      duration: opts.duration || growthDuration,
      corruption: opts.corruptionAtSpawn || 0,
    });
  }
}
function clearBatches() {
  for (const b of batches)
    Object.values(b.buffers).forEach((x) => gl.deleteBuffer(x));
  batches = [];
}
function buildField() {
  clearBatches();
  serial = 0;
  total = fiberCount;
  upload(makePaths(fiberCount, 0x4e455552));
  $("line-total-counter").textContent = total;
}
function addGroup() {
  if (!state.started) return;
  serial++;
  const seed = (0x4e455552 + Math.imul(serial, 0x9e3779b9)) >>> 0,
    c = state.corruption;
  const opts = {
    clustered: true,
    corruptionColor: true,
    corruptionAtSpawn: c,
    irregularitySeed: seed,
    irregularityAmount: c,
    zOffset: 0.65,
    stepLimit: Math.round(
      lerp(pathSteps, Math.max(24, Math.round(pathSteps * 0.4)), c),
    ),
    duration: lerp(growthDuration, growthDuration / 4, c),
  };
  upload(makePaths(20, seed, opts), opts);
  total += 20;
  $("line-total-counter").textContent = total;
}
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return [
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * far * near) / (near - far),
    0,
  ];
}
function lookAt(eye, target, up) {
  const z = norm(sub(eye, target)),
    x = norm(cross(up, z)),
    y = cross(z, x);
  return [
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ];
}
function mul4(a, b) {
  const c = new Float32Array(16);
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 4; k++)
        c[col * 4 + row] += a[k * 4 + row] * b[col * 4 + k];
  return c;
}
function cameraMatrix() {
  const eye = [
    camDistance * Math.sin(camYaw) * Math.cos(camPitch),
    camDistance * Math.sin(camPitch),
    camDistance * Math.cos(camYaw) * Math.cos(camPitch),
  ];
  return mul4(
    perspective(
      (38 * Math.PI) / 180,
      p5instance.width / p5instance.height,
      0.1,
      100,
    ),
    lookAt(eye, [0, 0, 0], [0, 1, 0]),
  );
}
function bindAttrib(attribute, buffer, size) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(loc[attribute]);
  gl.vertexAttribPointer(loc[attribute], size, gl.FLOAT, false, 0, 0);
}
function drawBatches() {
  gl.useProgram(program);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(0.0086, 0.0084, 0.0082, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(loc.uMVP, false, cameraMatrix());
  gl.uniform1f(loc.uTime, state.elapsed);
  gl.uniform1f(loc.uSway, Number($("sway-intensity").value));
  gl.uniform1f(loc.uWave, Number($("wave-intensity").value));
  let growth = 0;
  for (const b of batches) {
    const progress = clamp((state.elapsed - b.start) / b.duration, 0, 1);
    growth = Math.max(growth, progress);
    gl.uniform1f(loc.uGrowth, progress);
    gl.uniform1f(
      loc.uWaveTime,
      Math.max(state.elapsed - b.start - b.duration, 0),
    );
    gl.uniform1f(loc.uCorruption, b.corruption);
    bindAttrib("aPosition", b.buffers.positions, 3);
    bindAttrib("aNormal", b.buffers.normals, 3);
    bindAttrib("aColor", b.buffers.colors, 3);
    bindAttrib("aHot", b.buffers.hot, 3);
    bindAttrib("aProgress", b.buffers.progress, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.buffers.indices);
    gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0);
  }
  $("growth-counter").textContent =
    `GROWTH ${String(Math.round(growth * 100)).padStart(2, "0")}% · ${growthDuration.toFixed(1)}s`;
  if (boundaryVisible) drawBoundary();
}
let boundaryProgram = null,
  boundaryBuffer = null,
  boundaryMVP = null,
  boundaryPos = null;
function initBoundary() {
  const vs = compileGLShader(
    gl.VERTEX_SHADER,
    `attribute vec3 aPoint;uniform mat4 uMVP;void main(){gl_Position=uMVP*vec4(aPoint,1.);}`,
  );
  const fs = compileGLShader(
    gl.FRAGMENT_SHADER,
    `precision mediump float;void main(){gl_FragColor=vec4(.79,.745,.682,.65);}`,
  );
  boundaryProgram = gl.createProgram();
  gl.attachShader(boundaryProgram, vs);
  gl.attachShader(boundaryProgram, fs);
  gl.linkProgram(boundaryProgram);
  boundaryPos = gl.getAttribLocation(boundaryProgram, "aPoint");
  boundaryMVP = gl.getUniformLocation(boundaryProgram, "uMVP");
  const verts = [],
    corners = [
      [-4.1, -2.05, 0],
      [4.1, -2.05, 0],
      [4.1, 2.05, 0],
      [-4.1, 2.05, 0],
    ];
  for (let e = 0; e < 4; e++) {
    const a = corners[e],
      b = corners[(e + 1) % 4],
      dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < dist; d += 0.16) {
      const t = d / dist,
        u = Math.min(d + 0.09, dist) / dist;
      verts.push(
        ...a.map((x, i) => lerp(x, b[i], t)),
        ...a.map((x, i) => lerp(x, b[i], u)),
      );
    }
  }
  boundaryBuffer = gpuBuffer(new Float32Array(verts), gl.ARRAY_BUFFER);
  boundaryVertices = verts.length / 3;
}
let boundaryVertices = 0;
function drawBoundary() {
  if (!boundaryProgram) return;
  gl.useProgram(boundaryProgram);
  gl.uniformMatrix4fv(boundaryMVP, false, cameraMatrix());
  gl.bindBuffer(gl.ARRAY_BUFFER, boundaryBuffer);
  gl.enableVertexAttribArray(boundaryPos);
  gl.vertexAttribPointer(boundaryPos, 3, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.drawArrays(gl.LINES, 0, boundaryVertices);
}
function updateIndicators(dt) {
  state.frame++;
  if (state.auto)
    state.corruption = Math.min(1, state.corruption + (dt * state.pace) / 110);
  $("corruption").value = Math.round(state.corruption * 100);
  const pct = String(Math.round(state.corruption * 100)).padStart(2, "0");
  $("corruption-value").textContent = pct + "%";
  $("status-value").textContent = pct + "%";
  $("status-label").textContent =
    state.corruption < 0.18
      ? "FIELD STABLE"
      : state.corruption < 0.55
        ? "FIELD DRIFTING"
        : state.corruption < 0.82
          ? "FIELD CORRUPTED"
          : "FIELD UNRAVELING";
  $("frame-counter").textContent =
    `FRAME ${String(state.frame).padStart(4, "0")}`;
  $("fps-counter").textContent = `${Math.round(1 / Math.max(dt, 0.001))} FPS`;
}
let p5instance = null,
  webglReady = false;
function setup(p) {
  const canvas = p.createCanvas(innerWidth, innerHeight, p.WEBGL);
  canvas.parent(host);
  p.pixelDensity(Math.min(devicePixelRatio, 1.25));
  try {
    initGL(p.drawingContext);
    initBoundary();
    refreshVortices();
    webglReady = true;
    $("loading")?.remove();
  } catch (e) {
    console.error(e);
    $("loading").textContent = "WebGL initialization failed: " + e.message;
    p.noLoop();
  }
}
function draw(p) {
  if (!webglReady) return;
  const dt = Math.min(p.deltaTime / 1000, 0.05);
  state.elapsed += dt * state.pace;
  updateIndicators(dt);
  drawBatches();
}
function windowResized(p) {
  p.resizeCanvas(innerWidth, innerHeight);
}
function initUI() {
  const toggle = $("ui-toggle");
  function hideUI(hidden) {
    document.body.classList.toggle("interface-hidden", hidden);
    toggle.setAttribute("aria-pressed", String(hidden));
    toggle.innerHTML = hidden
      ? "SHOW INTERFACE <span>H</span>"
      : "HIDE INTERFACE <span>H</span>";
  }
  toggle.onclick = () =>
    hideUI(!document.body.classList.contains("interface-hidden"));
  document.addEventListener("keydown", (e) => {
    if (
      e.key.toLowerCase() === "h" &&
      !e.repeat &&
      !/INPUT|BUTTON/.test(e.target.tagName)
    )
      hideUI(!document.body.classList.contains("interface-hidden"));
  });
  function readInputs() {
    vortexScale = +$("vortex-strength").value;
    fiberCount = +$("line-count").value;
    vortexCount = clamp(Math.round(+$("vortex-count").value || 1), 1, 12);
    vortexSeed = clamp(Math.round(+$("vortex-seed").value || 0), 0, 999999999);
    lineLengthScale = +$("line-length").value;
    pathSteps = Math.round(270 * lineLengthScale);
    tubeSegments = Math.round(216 * lineLengthScale);
    growthDuration = 12 * lineLengthScale;
  }
  function current() {
    return [
      vortexScale,
      fiberCount,
      vortexCount,
      vortexSeed,
      lineLengthScale,
    ].join("/");
  }
  function label() {
    const btn = $("start-field");
    btn.textContent = !state.started
      ? "START FIELD"
      : state.applied !== current()
        ? "APPLY & RESTART"
        : "RESTART FIELD";
  }
  function setAuto() {
    const el = $("auto-toggle");
    el.classList.toggle("active", state.auto);
    el.setAttribute("aria-pressed", String(state.auto));
    el.innerHTML = `<span class="toggle-knob"></span> AUTO CORRUPTION · ${state.auto ? "ON" : "OFF"}`;
    el.disabled = !state.started;
  }
  for (const [id, out, fmt] of [
    ["vortex-strength", "vortex-strength-value", (x) => x.toFixed(2) + "×"],
    ["line-count", "line-count-value", (x) => String(x)],
    ["line-length", "line-length-value", (x) => x.toFixed(2) + "×"],
    ["sway-intensity", "sway-intensity-value", (x) => x.toFixed(2) + "×"],
    ["wave-intensity", "wave-intensity-value", (x) => x.toFixed(2) + "×"],
  ]) {
    $(id).addEventListener("input", () => {
      $(out).textContent = fmt(+$(id).value);
      readInputs();
      label();
    });
  }
  for (const id of ["vortex-count", "vortex-seed"])
    $(id).addEventListener("input", () => {
      readInputs();
      label();
    });
  $("pace").oninput = (e) => {
    state.pace = +e.target.value;
    $("pace-value").textContent = state.pace.toFixed(1).padStart(4, "0") + "×";
  };
  $("corruption").oninput = (e) => {
    state.auto = false;
    state.corruption = +e.target.value / 100;
    setAuto();
  };
  $("auto-toggle").onclick = () => {
    if (!state.started) return;
    state.auto = !state.auto;
    setAuto();
  };
  function restart() {
    if (!webglReady) throw Error("WebGL context has not initialized");
    readInputs();
    refreshVortices();
    state.started = true;
    state.elapsed = 0;
    state.frame = 0;
    state.corruption = 0;
    state.auto = false;
    setAuto();
    buildField();
    state.applied = current();
    $("add-lines").disabled = false;
    label();
  }
  $("start-field").onclick = () => {
    const b = $("start-field");
    b.disabled = true;
    b.textContent = "BUILDING FIELD…";
    requestAnimationFrame(() => {
      try {
        restart();
      } catch (e) {
        console.error(e);
        alert("Geometry build error: " + e.message);
      } finally {
        b.disabled = false;
        label();
      }
    });
  };
  $("add-lines").onclick = () => {
    const b = $("add-lines");
    b.disabled = true;
    requestAnimationFrame(() => {
      try {
        addGroup();
      } catch (e) {
        console.error(e);
      } finally {
        b.disabled = false;
      }
    });
  };
  $("reset").onclick = () => {
    if (state.started) restart();
    else {
      state.elapsed = 0;
      state.corruption = 0;
      state.auto = false;
      setAuto();
    }
  };
  $("boundary-toggle").onclick = () => {
    boundaryVisible = !boundaryVisible;
    $("boundary-toggle").setAttribute("aria-pressed", String(boundaryVisible));
    $("boundary-toggle").classList.toggle("active", boundaryVisible);
  };
  $("line-count").addEventListener("change", () => {
    if (state.started) restart();
  });
  host.addEventListener("pointerdown", (e) => {
    mouseDown = true;
    lastMouse = [e.clientX, e.clientY];
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener("pointerup", () => {
    mouseDown = false;
  });
  host.addEventListener("pointermove", (e) => {
    if (!mouseDown) return;
    const dx = e.clientX - lastMouse[0],
      dy = e.clientY - lastMouse[1];
    lastMouse = [e.clientX, e.clientY];
    camYaw -= dx * 0.005;
    camPitch = clamp(camPitch + dy * 0.005, -1.35, 1.35);
  });
  host.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      camDistance = clamp(camDistance * Math.exp(e.deltaY * 0.001), 4.5, 25);
    },
    { passive: false },
  );
  readInputs();
  setAuto();
  label();
}
initUI();
// Explicit p5 instance mode avoids global auto-start timing and function-name collisions.
// Start the sketch only after the p5 library and application DOM have loaded.
function boot() {
  if (typeof window.p5 !== "function") {
    $("loading").textContent =
      "p5.js failed to load. Check your network connection.";
    return;
  }
  p5instance = new window.p5((p) => {
    p.setup = () => setup(p);
    p.draw = () => draw(p);
    p.windowResized = () => windowResized(p);
  });
}
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", boot, { once: true });
else boot();
