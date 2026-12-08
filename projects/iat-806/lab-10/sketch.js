// LAB10 ANNOTATION: Original starter header and unchanged logic retained.
// LAB10 ANNOTATION: ADDED/MODIFIED labels identify new or replaced sections.
// LAB10 ANNOTATION: The unused original Ball class and enemy variable were removed in the working version.
// IAT 806 · Lab 10 starter
// ------------------------------------------------------------
// The creature sketch from class. Creatures wander around, chase
// their target when it comes close, and run away when you click
// near them.
//
// The three places you can change it:
//
//   1. STATES   → the STATES list, the switch in update(), and show()
//   2. TARGET   → draw() decides what the creatures react to
//   3. PERSONALITIES → personalities.js. How each kind of creature
//                     chases, flees, and what colour it is.
// ------------------------------------------------------------

// every state a creature can be in
const STATES = {
  wandering: "wandering",
  chasing: "chasing",
  fleeing: "fleeing",

  // STATE: Register attacking and dead alongside the original three states.
  // STATE: Enemies attack when their target is within range.
  attacking: "attacking",
  // STATE: Defeated enemies wait before respawning.
  dead: "dead",
};

let creatures = [];
// COMBAT / WAVES: Store shots, damage labels, the fixed base, and wave timing.
let projectiles = [];
let damageNumbers = [];
let base;
let wave = 1;
let waveReadyAt = null;
const ENEMY_COUNT = 20;
// TARGET: Store the controllable player as a game object.
// define player
let player;

function setup() {
  // LAB10 MODIFIED — ARENA: Increase the original 600 × 400 canvas to 1200 × 800.
  let canvas = createCanvas(1200, 800);
  canvas.parent("sketch-holder");

  // INPUT: Use native pointer events and scale browser coordinates to game coordinates.
  // Listen directly on the canvas, including when CSS scales it.
  canvas.elt.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !player) return;
    const bounds = canvas.elt.getBoundingClientRect();
    const aimX = ((event.clientX - bounds.left) * width) / bounds.width;
    const aimY = ((event.clientY - bounds.top) * height) / bounds.height;
    player.attack(aimX, aimY);
  });

  // TARGET: Create the player at the upper-left starting position.
  // Add player
  player = new Player(width / 12, height / 8);

  // BASE: Keep a fixed safe hub at the initial player location.
  base = { x: player.x, y: player.y, radius: 350 };

  // SPAWNING: Replace unrestricted random placement with safe positions.
  // Spawn enemies outside the player's safe zone
  for (let i = 0; i < ENEMY_COUNT; i++) {
    let spawn = getSpawnPosition();

    creatures.push(new Creature(spawn.x, spawn.y, randomPersonality()));
  }
}

function draw() {
  // VISUALS: Use a dark arena instead of the original light background.
  background(35);

  // GAME LOOP: Update player, wave countdown and base rendering.
  // Update the player
  player.update();
  updateWave();
  showBase();

  // COMBAT: Advance projectiles and remove expired shots.
  // Update shots before enemies act.
  for (let shot of projectiles) shot.update();
  projectiles = projectiles.filter((shot) => !shot.finished);

  // TARGET: Replace the mouse coordinates with the Player object.
  // TARGET: Enemies now react to the player instead of the mouse.
  let target = player;

  // GAME LOOP: Separate updates from rendering so all enemies act before drawing.
  // Update and display enemies
  for (let c of creatures) {
    c.update(target);
  }

  // RENDERING: Draw enemies and projectiles in separate passes.
  for (let c of creatures) c.show(target);
  for (let shot of projectiles) shot.show();

  // RENDERING: Draw the player, damage feedback and wave status.
  // Display the player
  player.show();
  showDamageNumbers();
  showWaveStatus();

  // UI: Display the current prototype movement/aim instructions.
  // Controls
  noStroke();
  fill(255);
  textSize(12);
  text("WASD: Move | Mouse: Aim", 10, 20);
}

// STATE / INPUT: Replace click-to-scare with the F-key fear skill and a timed exit.
// changed mousePressed to keyPressed to use the fear skill with the F key
function keyPressed() {
  // Fear skill: scare nearby enemies.
  if (key === "f" || key === "F") {
    for (let c of creatures) {
      if (
        c.state !== STATES.dead &&
        player.health > 0 &&
        dist(c.x, c.y, player.x, player.y) < 150
      ) {
        c.state = STATES.fleeing;
        c.fearUntil = millis() + 3000;
      }
    }
  }
}

class Creature {
  constructor(x, y, personality) {
    // Position
    this.x = x;
    this.y = y;

    // Personality
    this.personality = personality;

    // State
    this.state = STATES.wandering;

    // COMBAT: Track current enemy health, attack/fear timers and hit feedback.
    // Health
    this.health = this.personality.maxHealth;

    // Combat properties
    this.lastAttackTime = -Infinity;
    this.fearUntil = 0;
    this.lastHitTime = -Infinity;

    // STATE: Store a persistent roaming direction, speed and timer.
    // Wandering properties
    this.wanderAngle = random(TWO_PI);
    this.wanderSpeed = 0.8;
    this.wanderTimer = random(60, 180);
  }

  update(target) {
    // STATE / TARGET: Skip dead enemies and suppress aggression toward a safe or dead player.
    // STATE: Dead enemies stay dead until the next wave.
    if (this.state === STATES.dead) return;
    let targetSafe = target.health <= 0 || isInBase(target);
    if (targetSafe && this.state !== STATES.fleeing) {
      this.state = STATES.wandering;
    }
    let d = dist(this.x, this.y, target.x, target.y);

    switch (this.state) {
      case STATES.wandering:
        this.wander();

        // STATE / PERSONALITY: Enter chasing using class-specific detection distance and safe-zone rules.
        if (!targetSafe && d < this.personality.detectionRange) {
          this.state = STATES.chasing;
        }
        break;

      // STATE: Lose the target or enter attacking based on personality ranges.
      case STATES.chasing:
        if (d > this.personality.detectionRange + 100) {
          this.state = STATES.wandering;
        } else if (d <= this.personality.attackRange) {
          this.state = STATES.attacking;
        } else {
          this.personality.chase(this, target);
        }
        break;

      // STATE: Attack within range, otherwise return to chasing.
      // STATE: Attack the target while it remains within range.
      case STATES.attacking:
        if (d > this.personality.attackRange) {
          this.state = STATES.chasing;
        } else {
          this.personality.chase(this, target);
          this.attack(target);
        }
        break;

      case STATES.fleeing:
        this.personality.flee(this, target); // ask the personality
        // STATE: Fear ends after sufficient distance or three seconds.
        if (d > 350 || millis() >= this.fearUntil) {
          this.state = STATES.wandering;
        }
        break;
    }

    // PERSONALITY: Constrain each enemy using its own body radius.
    // PERSONALITY: Boundary constraints depend on enemy size.
    let radius = this.personality.size / 2;

    this.x = constrain(this.x, radius, width - radius);
    this.y = constrain(this.y, radius, height - radius);
    // BASE: Prevent living enemies from crossing the safe boundary.
    keepOutsideBase(this);
  }

  // STATE: Replace frame-by-frame jitter with directional roaming and edge reflection.
  // STATE: Creatures wander in a persistent direction
  // instead of randomly jittering every frame.
  wander() {
    this.wanderTimer--;

    // Occasionally choose a new direction
    if (this.wanderTimer <= 0) {
      this.wanderAngle += random(-PI / 2, PI / 2);
      this.wanderTimer = random(60, 180);
    }

    // Move in the current direction
    this.x += cos(this.wanderAngle) * this.wanderSpeed;
    this.y += sin(this.wanderAngle) * this.wanderSpeed;

    let radius = this.personality.size / 2;

    // Turn away from horizontal boundaries
    if (this.x <= radius || this.x >= width - radius) {
      this.wanderAngle = PI - this.wanderAngle;
    }

    // Turn away from vertical boundaries
    if (this.y <= radius || this.y >= height - radius) {
      this.wanderAngle = -this.wanderAngle;
    }
  }

  show(target) {
    // STATE / RENDERING: Hide dead enemies and isolate drawing settings.
    if (this.state === STATES.dead) return;
    push();

    // PERSONALITY: Scale enemy visuals using its class-specific diameter.
    let size = this.personality.size;

    stroke(0);
    strokeWeight(1);

    if (this.state === STATES.fleeing) {
      // STATE: Use pale pink for fear so it differs from the red melee class.
      fill(255, 150, 150);
    } else {
      fill(this.personality.color);
    }

    // COMBAT FEEDBACK: Briefly flash white when damaged.
    if (millis() - this.lastHitTime < 140) fill(255);

    // PERSONALITY: Each enemy class has its own body size.
    circle(this.x, this.y, size);

    // STATE: Draw a red outline while attacking.
    // STATE: A red outline indicates an attacking enemy.
    if (this.state === STATES.attacking) {
      noFill();
      stroke(255, 80, 80);
      strokeWeight(2);
      circle(this.x, this.y, size + 10);

      stroke(0);
      strokeWeight(1);
    }

    // COMBAT FEEDBACK: Show a white ring for each completed attack.
    // STATE: Brief white flash when an attack is performed.
    if (millis() - this.lastAttackTime < 120) {
      noFill();
      stroke(255);
      strokeWeight(3);
      circle(this.x, this.y, size + 16);
    }

    // RENDERING: Restore the stroke after drawing attack rings.
    stroke(0);
    strokeWeight(1);

    // STATE: Look along roaming or fleeing direction; otherwise face the target.
    // STATE: Eye direction changes according to enemy behaviour.
    let angle;

    switch (this.state) {
      case STATES.wandering:
        angle = this.wanderAngle;
        break;

      case STATES.fleeing:
        angle = atan2(this.y - target.y, this.x - target.x);
        break;

      default:
        angle = atan2(target.y - this.y, target.x - this.x);
        break;
    }

    // PERSONALITY: Scale eye and pupil positions and diameters with body size.
    fill(255);
    circle(
      this.x + cos(angle) * size * 0.2,
      this.y + sin(angle) * size * 0.2,
      size * 0.4,
    );

    fill(0);
    circle(
      this.x + cos(angle) * size * 0.27,
      this.y + sin(angle) * size * 0.27,
      size * 0.17,
    );

    // COMBAT UI: Show remaining enemy health relative to its class maximum.
    // Health bar above each living enemy.
    noStroke();
    fill(70);
    rect(this.x - size / 2, this.y - size / 2 - 10, size, 5);
    fill(80, 220, 100);
    rect(
      this.x - size / 2,
      this.y - size / 2 - 10,
      (size * this.health) / this.personality.maxHealth,
      5,
    );
    pop();
  }

  // STATE / COMBAT: Apply damage, create floating damage feedback and enter the dead state.
  // STATE: Losing all health marks the enemy dead until the next wave.
  takeDamage(amount) {
    if (this.state === STATES.dead) return;
    let damage = min(this.health, amount);
    this.health = max(0, this.health - amount);
    this.lastHitTime = millis();
    damageNumbers.push({
      x: this.x,
      y: this.y - this.personality.size / 2,
      amount: damage,
      time: millis(),
    });
    if (this.health === 0) {
      this.state = STATES.dead;
    }
  }

  // COMBAT: Respect individual attack cooldowns and delegate the attack to the personality.
  attack(target) {
    if (target.health <= 0 || isInBase(target)) return;
    let time = millis();

    // Check whether the attack is ready.
    if (time - this.lastAttackTime >= this.personality.attackCooldown) {
      this.personality.attack(this, target);

      this.lastAttackTime = time;
    }
  }
}

// COMBAT: Projectile class handles movement, piercing collision and bright shot trails.
// Piercing player projectiles can hit each enemy once.
class Projectile {
  constructor(x, y, angle, damage) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.damage = damage;
    this.speed = 12;
    this.radius = 4;
    this.remaining = 500;
    this.finished = false;
    this.hitEnemies = new Set();
  }

  update() {
    // Small movement steps prevent shots from skipping through enemies.
    for (let i = 0; i < 3 && !this.finished; i++) {
      let step = min(this.speed / 3, this.remaining);
      this.x += cos(this.angle) * step;
      this.y += sin(this.angle) * step;
      this.remaining -= step;
      if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
        this.finished = true;
        break;
      }
      for (let c of creatures) {
        if (c.state === STATES.dead || this.hitEnemies.has(c)) continue;
        if (
          dist(this.x, this.y, c.x, c.y) <=
          this.radius + c.personality.size / 2
        ) {
          this.hitEnemies.add(c);
          c.takeDamage(this.damage);
        }
      }
      if (this.remaining <= 0) this.finished = true;
    }
  }

  show() {
    push();
    // Bright trail and core; collision radius is unchanged.
    stroke(70, 255, 180, 90);
    strokeWeight(12);
    line(
      this.x,
      this.y,
      this.x - cos(this.angle) * 32,
      this.y - sin(this.angle) * 32,
    );
    stroke(160, 255, 210);
    strokeWeight(5);
    line(
      this.x,
      this.y,
      this.x - cos(this.angle) * 25,
      this.y - sin(this.angle) * 25,
    );
    noStroke();
    fill(255);
    circle(this.x, this.y, 10);
    pop();
  }
}

// BASE: Test whether an actor is inside the fixed safe hub.
// Fixed safe hub: the player's center determines whether they are inside.
function isInBase(actor) {
  return dist(actor.x, actor.y, base.x, base.y) <= base.radius;
}

// BASE: Project enemies outside the hub while respecting arena boundaries.
// Enemies cannot cross the base boundary. Their whole body stays outside.
function keepOutsideBase(c) {
  let r = c.personality.size / 2;
  let limit = base.radius + r;
  if (dist(c.x, c.y, base.x, base.y) >= limit) return;

  // Find the closest feasible point on the circle inside the arena.
  // The base intersects the top and left edges, so a simple radial
  // projection followed by clamping could put an enemy back inside.
  let angle = atan2(c.y - base.y, c.x - base.x);
  let candidates = [angle];
  for (let x of [r, width - r]) {
    let v = (x - base.x) / limit;
    if (abs(v) <= 1) candidates.push(acos(v), -acos(v));
  }
  for (let y of [r, height - r]) {
    let v = (y - base.y) / limit;
    if (abs(v) <= 1) candidates.push(asin(v), PI - asin(v));
  }
  let best = null;
  let bestDistance = Infinity;
  for (let a of candidates) {
    let x = base.x + cos(a) * limit;
    let y = base.y + sin(a) * limit;
    if (
      x < r - 0.00001 ||
      x > width - r + 0.00001 ||
      y < r - 0.00001 ||
      y > height - r + 0.00001
    )
      continue;
    let d = dist(x, y, c.x, c.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = { x, y };
    }
  }
  if (best) {
    c.x = constrain(best.x, r, width - r);
    c.y = constrain(best.y, r, height - r);
    if (c.state === STATES.wandering) {
      c.wanderAngle =
        atan2(c.y - base.y, c.x - base.x) + random(-PI / 3, PI / 3);
    }
  }
}

// STATE / WAVES: Respawn the entire population after three continuous seconds in base following a clear.
// STATE: A new wave begins only after every enemy is defeated and
// the living player stays in the base for three continuous seconds.
function updateWave() {
  let cleared = creatures.every((c) => c.state === STATES.dead);
  if (!cleared || player.health <= 0 || !isInBase(player)) {
    waveReadyAt = null;
    return;
  }
  if (waveReadyAt === null) waveReadyAt = millis() + 3000;
  if (millis() >= waveReadyAt) {
    wave++;
    projectiles.length = 0;
    creatures = [];
    for (let i = 0; i < ENEMY_COUNT; i++) {
      let spawn = getSpawnPosition();
      creatures.push(new Creature(spawn.x, spawn.y, randomPersonality()));
    }
    waveReadyAt = null;
  }
}

// BASE UI: Draw the safe-zone circle and its label.
function showBase() {
  push();
  fill(40, 110, 85, 65);
  stroke(80, 210, 150);
  strokeWeight(2);
  circle(base.x, base.y, base.radius * 2);
  noStroke();
  fill(150, 240, 195);
  textAlign(CENTER, CENTER);
  textSize(20);
  text("BASE", base.x + 60, base.y + 65);
  textSize(13);
  text("Safe zone · Healing", base.x + 60, base.y + 90);
  pop();
}

// WAVE UI: Show remaining enemies, wave number and respawn countdown.
function showWaveStatus() {
  let alive = creatures.filter((c) => c.state !== STATES.dead).length;
  push();
  textAlign(RIGHT, TOP);
  noStroke();
  fill(255);
  textSize(18);
  text(
    "Wave " + wave + "  |  Enemies: " + alive + "/" + ENEMY_COUNT,
    width - 20,
    20,
  );
  if (alive === 0) {
    textSize(16);
    fill(150, 240, 195);
    let message =
      waveReadyAt === null
        ? "Area cleared! Return to base"
        : "Next wave in " + ceil(max(0, waveReadyAt - millis()) / 1000) + "s";
    text(message, width - 20, 48);
  }
  pop();
}

// SPAWNING: Choose positions outside the base and away from the player, with a bounded fallback.
// Generate a random spawn outside the fixed base and away from the player.
function getSpawnPosition() {
  for (let i = 0; i < 500; i++) {
    let x = random(30, width - 30);
    let y = random(30, height - 30);
    if (
      dist(x, y, base.x, base.y) >= base.radius + 22 &&
      dist(x, y, player.x, player.y) >= 350
    )
      return { x, y };
  }
  // On this arena at least one corner is safely outside both circles.
  let corners = [
    { x: 30, y: 30 },
    { x: width - 30, y: 30 },
    { x: 30, y: height - 30 },
    { x: width - 30, y: height - 30 },
  ];
  return corners.find(
    (c) =>
      dist(c.x, c.y, base.x, base.y) >= base.radius + 22 &&
      dist(c.x, c.y, player.x, player.y) >= 350,
  );
}

// COMBAT UI: Animate and expire floating damage numbers.
// Show actual damage dealt, even when the enemy dies.
function showDamageNumbers() {
  damageNumbers = damageNumbers.filter((n) => millis() - n.time < 700);
  push();
  textAlign(CENTER, CENTER);
  textSize(20);
  for (let n of damageNumbers) {
    let t = (millis() - n.time) / 700;
    stroke(0, 255 * (1 - t));
    strokeWeight(3);
    fill(255, 220, 90, 255 * (1 - t));
    text("-" + n.amount, n.x, n.y - 12 - t * 35);
  }
  pop();
}
