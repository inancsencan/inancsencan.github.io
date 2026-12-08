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

  // STATE: Enemies attack when their target is within range.
  attacking: "attacking",
  // STATE: Defeated enemies wait before respawning.
  dead: "dead",
};

let creatures = [];
let projectiles = [];
let damageNumbers = [];
let base;
let wave = 1;
let waveReadyAt = null;
const ENEMY_COUNT = 20;
// define player
let player;

function setup() {
  let canvas = createCanvas(1200, 800);
  canvas.parent("sketch-holder");

  // Listen directly on the canvas, including when CSS scales it.
  canvas.elt.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !player) return;
    const bounds = canvas.elt.getBoundingClientRect();
    const aimX = ((event.clientX - bounds.left) * width) / bounds.width;
    const aimY = ((event.clientY - bounds.top) * height) / bounds.height;
    player.attack(aimX, aimY);
  });

  // Add player
  player = new Player(width / 12, height / 8);

  base = { x: player.x, y: player.y, radius: 350 };

  // Spawn enemies outside the player's safe zone
  for (let i = 0; i < ENEMY_COUNT; i++) {
    let spawn = getSpawnPosition();

    creatures.push(new Creature(spawn.x, spawn.y, randomPersonality()));
  }
}

function draw() {
  background(35);

  // Update the player
  player.update();
  updateWave();
  showBase();

  // Update shots before enemies act.
  for (let shot of projectiles) shot.update();
  projectiles = projectiles.filter((shot) => !shot.finished);

  // TARGET: Enemies now react to the player instead of the mouse.
  let target = player;

  // Update and display enemies
  for (let c of creatures) {
    c.update(target);
  }

  for (let c of creatures) c.show(target);
  for (let shot of projectiles) shot.show();

  // Display the player
  player.show();
  showDamageNumbers();
  showWaveStatus();

  // Controls
  noStroke();
  fill(255);
  textSize(12);
  text("WASD: Move | Mouse: Aim", 10, 20);
}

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

    // Health
    this.health = this.personality.maxHealth;

    // Combat properties
    this.lastAttackTime = -Infinity;
    this.fearUntil = 0;
    this.lastHitTime = -Infinity;

    // Wandering properties
    this.wanderAngle = random(TWO_PI);
    this.wanderSpeed = 0.8;
    this.wanderTimer = random(60, 180);
  }

  update(target) {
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

        if (!targetSafe && d < this.personality.detectionRange) {
          this.state = STATES.chasing;
        }
        break;

      case STATES.chasing:
        if (d > this.personality.detectionRange + 100) {
          this.state = STATES.wandering;
        } else if (d <= this.personality.attackRange) {
          this.state = STATES.attacking;
        } else {
          this.personality.chase(this, target);
        }
        break;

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
        if (d > 350 || millis() >= this.fearUntil) {
          this.state = STATES.wandering;
        }
        break;
    }

    // PERSONALITY: Boundary constraints depend on enemy size.
    let radius = this.personality.size / 2;

    this.x = constrain(this.x, radius, width - radius);
    this.y = constrain(this.y, radius, height - radius);
    keepOutsideBase(this);
  }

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
    if (this.state === STATES.dead) return;
    push();

    let size = this.personality.size;

    stroke(0);
    strokeWeight(1);

    if (this.state === STATES.fleeing) {
      fill(255, 150, 150);
    } else {
      fill(this.personality.color);
    }

    if (millis() - this.lastHitTime < 140) fill(255);

    // PERSONALITY: Each enemy class has its own body size.
    circle(this.x, this.y, size);

    // STATE: A red outline indicates an attacking enemy.
    if (this.state === STATES.attacking) {
      noFill();
      stroke(255, 80, 80);
      strokeWeight(2);
      circle(this.x, this.y, size + 10);

      stroke(0);
      strokeWeight(1);
    }

    // STATE: Brief white flash when an attack is performed.
    if (millis() - this.lastAttackTime < 120) {
      noFill();
      stroke(255);
      strokeWeight(3);
      circle(this.x, this.y, size + 16);
    }

    stroke(0);
    strokeWeight(1);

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

// Fixed safe hub: the player's center determines whether they are inside.
function isInBase(actor) {
  return dist(actor.x, actor.y, base.x, base.y) <= base.radius;
}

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
