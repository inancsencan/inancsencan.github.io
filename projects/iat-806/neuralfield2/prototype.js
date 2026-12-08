/* NeuralField p5.js volume study. Dense ray-integrated strokes create a continuous volume, not particles. */
const NeuralFieldStudy = (() => {
  const state = {
    corruption: 0,
    auto: true,
    pace: 1,
    elapsed: 0,
    frame: 0,
    seed: 0,
    rebuildField: true,
    buildIndex: 0,
    fieldSeeds: [],
    fieldTransform: 0,
    fieldContext: null,
    fieldImage: null,
    backImage: null,
    backContext: null,
    fpsWindowStart: 0,
    fpsFrames: 0,
    nextRebuildAt: 0,
    transitionStartedAt: 0,
    transitionDuration: 5000,
    stateIndex: 0,
    transitionImage: null,
    transitionContext: null,
    strands: [],
    strandCount: 220,
    targetBuildAt: 0,
  };
  const settings = {
    steps: 64,
    layers: 30,
    noiseScale: 2.2,
    lightAngle: -0.72,
    cameraTilt: -0.12,
    cameraYaw: 0.34,
  };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const smooth = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const palette = {
    bg: [17, 17, 16],
    cool: [184, 199, 196],
    pale: [229, 219, 199],
    warm: [202, 91, 61],
    deep: [37, 30, 28],
  };
  function setup() {
    createCanvas(windowWidth, windowHeight);
    document
      .getElementById("canvas-host")
      .appendChild(document.querySelector("canvas"));
    pixelDensity(Math.min(window.devicePixelRatio || 1, 1.5));
    state.fieldTransform = Math.min(windowWidth * 0.36, windowHeight * 0.68);
    state.fieldImage = document.createElement("canvas");
    state.fieldImage.width = Math.ceil(
      windowWidth * Math.min(devicePixelRatio || 1, 1.5),
    );
    state.fieldImage.height = Math.ceil(
      windowHeight * Math.min(devicePixelRatio || 1, 1.5),
    );
    state.fieldContext = state.fieldImage.getContext("2d");
    state.fieldContext.scale(
      state.fieldImage.width / windowWidth,
      state.fieldImage.height / windowHeight,
    );
    state.backImage = document.createElement("canvas");
    state.backImage.width = state.fieldImage.width;
    state.backImage.height = state.fieldImage.height;
    state.backContext = state.backImage.getContext("2d");
    state.backContext.scale(
      state.backImage.width / windowWidth,
      state.backImage.height / windowHeight,
    );
    state.transitionImage = document.createElement("canvas");
    state.transitionImage.width = state.fieldImage.width;
    state.transitionImage.height = state.fieldImage.height;
    state.transitionContext = state.transitionImage.getContext("2d");
    state.transitionContext.scale(
      state.transitionImage.width / windowWidth,
      state.transitionImage.height / windowHeight,
    );
    noStroke();
    document.getElementById("loading").style.opacity = "0";
    setTimeout(() => document.getElementById("loading")?.remove(), 800);
    bindControls();
    state.strands = createStrands();
    beginTargetBuild();
  }
  function bindControls() {
    const uiToggle = document.getElementById("ui-toggle");
    const setInterfaceHidden = (hidden) => {
      document.body.classList.toggle("interface-hidden", hidden);
      uiToggle.setAttribute("aria-pressed", String(hidden));
      uiToggle.innerHTML = hidden
        ? 'SHOW INTERFACE <span>H</span>'
        : 'HIDE INTERFACE <span>H</span>';
    };
    uiToggle.addEventListener("click", () => {
      setInterfaceHidden(!document.body.classList.contains("interface-hidden"));
    });
    document.addEventListener("keydown", (event) => {
      if (event.key.toLowerCase() !== "h" || event.repeat) return;
      if (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || /INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName))) return;
      setInterfaceHidden(!document.body.classList.contains("interface-hidden"));
    });
    const corruption = document.getElementById("corruption");
    corruption.value = "0";
    state.corruption = 0;
    const pace = document.getElementById("pace");
    const auto = document.getElementById("auto-toggle");
    corruption.addEventListener("input", () => {
      state.corruption = Number(corruption.value) / 100;
      updateReadout();
    });
    pace.addEventListener("input", () => {
      state.pace = Number(pace.value);
      document.getElementById("pace-value").textContent =
        `${state.pace.toFixed(1).padStart(4, "0")}×`;
    });
    auto.addEventListener("click", () => {
      state.auto = !state.auto;
      auto.classList.toggle("active", state.auto);
      auto.setAttribute("aria-pressed", String(state.auto));
    });
    document.getElementById("reset").addEventListener("click", () => {
      state.elapsed = 0;
      state.corruption = 0;
      corruption.value = 0;
      state.seed += 1;
      state.strands = createStrands();
      clearTrailCache();
      beginTargetBuild();
      updateReadout();
    });
  }
  function createStrands() {
    return Array.from({ length: state.strandCount }, (_, i) => {
      const group = i % 4;
      const groupIndex = Math.floor(i / 4);
      const groupCount = Math.ceil(state.strandCount / 4);
      const lane = groupIndex / (groupCount - 1);
      const origins = [-0.78, -0.4, 0.05, 0.42];
      const x = origins[group] + 0.045 * Math.sin(groupIndex * 0.53 + group);
      const stagger = group * 0.13;
      const y = -0.5 + (((lane + stagger) % 1) * 1.0) + 0.025 * Math.sin(groupIndex * 0.31);
      const z = (((i * 7) % 17) / 16 - 0.5) * 0.82;
      const points = [{ x, y, z }];
      return { points, head: { x, y, z }, lane, direction: 1, age: 0, done: false, rendered: 0 };
    });
  }
  function beginTargetBuild() {
    state.rebuildField = true;
    state.buildIndex = 0;
  }
  function clearTrailCache() {
    state.fieldContext?.clearRect(0, 0, width, height);
    for (const strand of state.strands) strand.rendered = 0;
  }
  function updateReadout() {
    const percent = Math.round(state.corruption * 100)
      .toString()
      .padStart(2, "0");
    document.getElementById("corruption-value").textContent = `${percent}%`;
    document.getElementById("status-value").textContent = `${percent}%`;
    const label =
      state.corruption < 0.18
        ? "FIELD STABLE"
        : state.corruption < 0.55
          ? "FIELD DRIFTING"
          : state.corruption < 0.82
            ? "FIELD CORRUPTED"
            : "FIELD UNRAVELING";
    document.getElementById("status-label").textContent = label;
    const slider = document.getElementById("corruption");
    slider.style.background = `linear-gradient(90deg,#ce846c 0%,#ce846c ${percent}%,#555149 ${percent}%,#555149 100%)`;
  }
  function draw() {
    const dt = Math.min(deltaTime / 1000, 0.05);
    if (state.auto && frameCount % 8 === 0)
      state.corruption = clamp01(
        state.corruption + (dt * state.pace * 8) / 110,
      );
    if (state.auto)
      document.getElementById("corruption").value = Math.round(
        state.corruption * 100,
      );
    updateReadout();
    state.elapsed += dt;
    state.frame++;
    document.getElementById("frame-counter").textContent =
      `FRAME ${String(state.frame).padStart(4, "0")}`;
    state.fpsFrames++;
    if (millis() - state.fpsWindowStart >= 500) {
      const fps = Math.round(
        (state.fpsFrames * 1000) / Math.max(1, millis() - state.fpsWindowStart),
      );
      document.getElementById("fps-counter").textContent = `${fps} FPS`;
      state.fpsFrames = 0;
      state.fpsWindowStart = millis();
    }
    if (state.rebuildField) buildTargetBatch(1);
    if (state.strands.length) advanceStrands(dt);
    drawStrands();
    background(...palette.bg);
    if (state.fieldImage) {
      drawingContext.drawImage(state.fieldImage, 0, 0, width, height);
      drawFieldBoundary();
    }
  }
  function beginFieldBuild() {
    state.rebuildField = true;
    state.buildIndex = 0;
    state.fieldSeeds = [];
    state.transitionContext.clearRect(0, 0, width, height);
  }
  function buildTargetBatch(batchSize) {
    const total = state.strandCount;
    for (let n=0; n<batchSize && state.buildIndex<total; n++,state.buildIndex++) {
      const strand=state.strands[state.buildIndex];
      if(strand) strand.turn = state.stateIndex + Math.round(state.corruption*8);
    }
    if(state.buildIndex>=total){state.rebuildField=false;state.stateIndex++;}
  }
  function advanceStrands(dt) {
    for (let s=0;s<state.strands.length;s++) {
      const strand=state.strands[s], head=strand.head;
      if (strand.done) continue;
      const c=state.corruption, x=head.x, y=head.y, t=state.elapsed;
      let vx=.31, vy=.018*Math.sin(y*3.1);
      const vortices=[[-.5,-.18,1.25],[-.02,.14,-1.15],[.48,-.05,.95]];
      for(const [cx,cy,strength] of vortices){
        const dx=x-cx, dy=y-cy;
        const influence=Math.exp(-(dx*dx+dy*dy)*9)*strength;
        vx+=-dy*influence*2.6;
        vy+= dx*influence*2.6;
      }
      const phase=t*.2;
      vx+=c*(.12*Math.sin(x*7-y*4+phase)+.07*Math.sin(y*13+x*5-phase*.7));
      vy+=c*(.2*Math.sin(y*7+x*4-phase)+.12*Math.cos(x*12-y*6+phase*.8));
      vx+=.018*Math.sin(y*2.4+t*.12+strand.lane*2);
      vy+=.014*Math.sin(x*2.1-t*.1+strand.lane*2);
      const speed=Math.hypot(vx,vy)||1;
      const travel=.075*dt;
      head.x+=(vx/speed)*travel; head.y+=(vy/speed)*travel;
      head.z+=(Math.sin(state.elapsed*.5+s*.08)*(.012+c*.018))*dt;
      if(head.x>1.02) strand.done=true;
      if(strand.age>0.07){
        strand.points.push({...head}); strand.age=0;
      }
      strand.age+=dt;
    }
  }
  function drawStrands() {
    const ctx = state.fieldContext;
    if (!ctx) return;
    const scale = Math.min(width * 0.36, height * 0.68);
    // Match stroke weight to the normalized field size so the same artwork
    // keeps a similar visual density across small and large viewports.
    const strokeScale = Math.max(0.5, Math.min(1.65, scale / 600));
    const lineColor = (strand, point, shadeScale=1) => {
      const lane = strand.lane;
      const lowT = smooth(0, 0.62, lane), highT = smooth(0.52, 1, lane);
      const depth = clamp01((point.z + 0.8) / 1.6);
      const shade = (0.52 + depth * 0.43) * shadeScale;
      const base = [0,1,2].map((channel) => lane < 0.62
        ? lerp(palette.warm[channel], palette.pale[channel], lowT)
        : lerp(palette.pale[channel], palette.cool[channel], highT));
      return base.map((value, channel) => Math.round(
        lerp(value, palette.warm[channel], state.corruption * 0.16) * shade,
      )).join(",");
    };
    const segment = (a, b, color, alpha, lineWidth, offset) => {
      const ax=(a.x+a.z*.24)*scale+width*.53+offset;
      const ay=(a.y-a.z*.2)*scale+height*.53+offset;
      const bx=(b.x+b.z*.24)*scale+width*.53+offset;
      const by=(b.y-b.z*.2)*scale+height*.53+offset;
      ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by);
      ctx.strokeStyle=`rgba(${color},${alpha})`; ctx.lineWidth=lineWidth;
      ctx.lineCap="round"; ctx.stroke();
    };
    for (const strand of state.strands) {
      const points=strand.points;
      for(let j=Math.max(0,strand.rendered-1);j<points.length-1;j++){
        const a=points[j], b=points[j+1], color=lineColor(strand,b);
        segment(a,b,"8,7,7",.24,3.8*strokeScale,2.7*strokeScale);
        segment(a,b,`${palette.deep[0]},${palette.deep[1]},${palette.deep[2]}`,.68,2.0*strokeScale,1.0*strokeScale);
        segment(a,b,color,.93,1.25*strokeScale,0);
        segment(a,b,"244,232,211",.24,.42*strokeScale,-.45*strokeScale);
      }
      strand.rendered=points.length;
    }
  }
  function drawFieldBoundary() {
    const ctx=drawingContext;
    const scale=Math.min(width*.36,height*.68);
    ctx.save();
    const borderScale=Math.max(.65,Math.min(1.6,scale/600));
    ctx.strokeStyle="rgba(210,190,155,.48)"; ctx.lineWidth=borderScale;
    ctx.setLineDash([7*borderScale,6*borderScale]);
    ctx.strokeRect(width*.53-scale*.82,height*.53-scale*.57,scale*1.64,scale*1.14);
    ctx.restore();
  }
  function buildFieldBatch(batchSize) {
    const columns = 38,
      rows = 22,
      depthLayers = 10;
    const total = columns * rows * depthLayers;
    for (
      let n = 0;
      n < batchSize && state.buildIndex < total;
      n++, state.buildIndex++
    ) {
      const i = state.buildIndex,
        ix = i % columns,
        iy = Math.floor(i / columns) % rows,
        iz = Math.floor(i / (columns * rows));
      const x = (ix / (columns - 1) - 0.5) * 1.92,
        y = (iy / (rows - 1) - 0.5) * 1.14,
        z = (iz / (depthLayers - 1) - 0.5) * 1.18;
      if (density(x, y, z) > 0.035) state.fieldSeeds.push({ x, y, z });
    }
    if (state.buildIndex >= total) {
      state.rebuildField = false;
      drawVolume(state.transitionContext, state.fieldSeeds);
      state.transitionStartedAt = millis();
    }
  }
  function flow(x, y, z) {
    const t = state.elapsed * 0.075;
    const n1 = noise(
      x * settings.noiseScale + 13 + state.seed * 4,
      y * settings.noiseScale,
      z * settings.noiseScale + t,
    );
    const n2 = noise(
      x * settings.noiseScale,
      y * settings.noiseScale + 31,
      z * settings.noiseScale + t + 9,
    );
    let vx = (n1 - 0.5) * 1.9 + 0.17 * Math.sin(y * 5 - z * 3);
    let vy = (n2 - 0.5) * 1.8 + 0.18 * Math.sin(x * 4 + z * 2);
    const vortices = [
      [-0.42, -0.08, 0.05, 0.85],
      [0.18, 0.2, -0.12, -0.72],
      [0.5, -0.1, 0.12, 0.52],
    ];
    for (const [cx, cy, cz, strength] of vortices) {
      const dx = x - cx,
        dy = y - cy,
        dz = z - cz;
      const r2 = dx * dx + dy * dy + dz * dz * 0.8 + 0.025;
      const fall =
        Math.exp(-r2 * 5.8) * strength * (0.25 + state.corruption * 0.5);
      vx += -dy * fall * 4.0;
      vy += dx * fall * 4.0;
    }
    const c = state.corruption;
    const warp = noise(
      x * 3 + state.elapsed * 0.12 + 7,
      y * 3 + z * 2,
      z * 3 + state.seed,
    );
    vx +=
      c * (warp - 0.5) * 1.8 + c * c * 0.35 * Math.sin(y * 13 + state.elapsed);
    vy +=
      c * (noise(x * 3 + 21, y * 3 + state.elapsed * 0.13, z * 3) - 0.5) * 1.8;
    return [vx, vy];
  }
  function density(x, y, z) {
    const n = noise(x * 2.2 + 4, y * 2.2 + 7, z * 2.2 + state.elapsed * 0.025);
    const envelope =
      Math.exp(-Math.pow(y * 0.92, 6)) *
      Math.exp(-Math.pow(x * 0.75, 8)) *
      Math.exp(-Math.pow(z * 0.72, 6));
    const hollows = 0.38 + 0.62 * noise(x * 3 + 12, y * 3 + 5, z * 3 + 9);
    const corruptionRift =
      state.corruption *
      0.23 *
      Math.exp(-((x - 0.22) ** 2 + (y + 0.05) ** 2 + (z + 0.05) ** 2) * 7);
    return clamp01(envelope * (0.55 + n * 0.72) * hollows + corruptionRift);
  }
  function drawVolume(ctx, seeds) {
    const maxSteps = 82;
    const step = 0.009;
    ctx.save();
    ctx.translate(width * 0.53, height * 0.53);
    for (const seed of seeds) {
      let x = seed.x,
        y = seed.y,
        z = seed.z;
      const seedX = x,
        seedY = y,
        seedZ = z;
      let px = x,
        py = y,
        pz = z;
      const seedEnvelope = density(seedX, seedY, seedZ);
      if (seedEnvelope < 0.035) continue;
      const baseWidth = 0.001 + seedEnvelope * 0.0016;
      for (let k = 0; k < maxSteps; k++) {
        const [vx, vy] = flow(x, y, z);
        const mag = Math.hypot(vx, vy) + 0.0001;
        const dirx = vx / mag,
          diry = vy / mag;
        x += dirx * step;
        y += diry * step;
        z += Math.sin(x * 2 + y * 2 + state.elapsed * 0.12) * step * 0.12;
        if (Math.abs(x) > 1.08 || Math.abs(y) > 0.82 || Math.abs(z) > 0.82)
          break;
        const d = density(x, y, z);
        if (d < 0.018) {
          px = x;
          py = y;
          pz = z;
          continue;
        }
        const depth = clamp01((z + 0.85) / 1.7);
        const shadow = clamp01(
          0.32 + d * 0.48 + depth * 0.2 + Math.max(0, -diry) * 0.12,
        );
        const turbulence = clamp01(Math.abs(vx - vy) * 0.22);
        const corruption = clamp01(
          state.corruption *
            (0.45 +
              0.55 *
                noise(
                  seedX * 3 + 8,
                  seedY * 3 + 12,
                  k * 0.045 + state.elapsed * 0.035,
                )) +
            turbulence * state.corruption * 0.22,
        );
        const warmth = smooth(0.18, 0.78, corruption);
        const rim = smooth(0.52, 0.95, Math.abs(z)) * 0.28;
        const r = lerp(palette.cool[0], palette.warm[0], warmth),
          g = lerp(palette.cool[1], palette.warm[1], warmth),
          b = lerp(palette.cool[2], palette.warm[2], warmth);
        const alpha = clamp01((0.2 + d * 0.43) * (1 - depth * 0.28));
        const sx = (x + z * 0.24) * state.fieldTransform;
        const sy = (y - z * 0.2) * state.fieldTransform;
        const psx = (px + pz * 0.24) * state.fieldTransform;
        const psy = (py - pz * 0.2) * state.fieldTransform;
        const weight = Math.max(
          0.55,
          baseWidth * (0.48 + shadow * 0.78) * Math.min(width, height),
        );
        // Broad, soft under-stroke supplies the visual mass; a narrow lit
        // ridge and offset shade make the integrated field read as volume.
        const segment = (ax, ay, bx, by, color, opacity, w) => {
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.strokeStyle = `rgba(${color},${opacity})`;
          ctx.lineWidth = w;
          ctx.stroke();
        };
        segment(
          psx + 3,
          psy + 4,
          sx + 3,
          sy + 4,
          "15,13,13",
          alpha * 0.16,
          weight * 5.5,
        );
        segment(
          psx + 1.2,
          psy + 1.6,
          sx + 1.2,
          sy + 1.6,
          `${palette.deep[0]},${palette.deep[1]},${palette.deep[2]}`,
          alpha * 0.35,
          weight * 2.4,
        );
        segment(
          psx,
          psy,
          sx,
          sy,
          `${Math.round(r * shadow + rim * 255)},${Math.round(r * shadow + rim * 230)},${Math.round(b * shadow + rim * 205)}`,
          alpha * 1.25,
          weight * 1.45,
        );
        segment(
          psx - 0.35,
          psy - 0.4,
          sx - 0.35,
          sy - 0.4,
          "244,232,211",
          alpha * (0.07 + shadow * 0.18),
          Math.max(0.45, weight * 0.28),
        );
        px = x;
        py = y;
        pz = z;
      }
    }
    ctx.restore();
  }
  function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
    state.fieldImage.width = Math.ceil(
      windowWidth * Math.min(devicePixelRatio || 1, 1.5),
    );
    state.fieldImage.height = Math.ceil(
      windowHeight * Math.min(devicePixelRatio || 1, 1.5),
    );
    state.fieldContext = state.fieldImage.getContext("2d");
    state.fieldContext.scale(
      state.fieldImage.width / windowWidth,
      state.fieldImage.height / windowHeight,
    );
    for (const strand of state.strands) strand.rendered = 0;
    state.backImage.width = state.fieldImage.width;
    state.backImage.height = state.fieldImage.height;
    state.backContext = state.backImage.getContext("2d");
    state.backContext.scale(
      state.backImage.width / windowWidth,
      state.backImage.height / windowHeight,
    );
    state.transitionImage.width = state.fieldImage.width;
    state.transitionImage.height = state.fieldImage.height;
    state.transitionContext = state.transitionImage.getContext("2d");
    state.transitionContext.scale(
      state.transitionImage.width / windowWidth,
      state.transitionImage.height / windowHeight,
    );
    state.fieldTransform = Math.min(windowWidth * 0.36, windowHeight * 0.68);
    beginFieldBuild();
  }
  return { setup, draw, windowResized };
})();
function setup() {
  NeuralFieldStudy.setup();
}
function draw() {
  NeuralFieldStudy.draw();
}
function windowResized() {
  NeuralFieldStudy.windowResized();
}
