class Player {
  constructor(x, y) {
    // Position and movement
    this.x = x;
    this.y = y;
    this.size = 36;
    this.speed = 4;

    // Health
    this.maxHealth = 100;
    this.health = this.maxHealth;
    this.spawnX = x;
    this.spawnY = y;
    this.attackDamage = 25;
    this.attackCooldown = 400;
    this.lastAttackTime = -Infinity;
    this.respawnTime = 0;
    this.invulnerableUntil = 0;
  }

  update() {
    if (this.health <= 0) {
      if (millis() >= this.respawnTime) {
        this.x = this.spawnX;
        this.y = this.spawnY;
        this.health = this.maxHealth;
        this.invulnerableUntil = millis() + 3000;
        this.lastAttackTime = -Infinity;
      }
      return;
    }
    this.move();
    // Heal at 25 HP per second while inside the safe base.
    if (isInBase(this)) {
      this.health = min(this.maxHealth, this.health + (25 * deltaTime) / 1000);
    }
  }

  move() {
    // Movement direction
    let direction = createVector(0, 0);

    if (keyIsDown("KeyW")) direction.y -= 1;
    if (keyIsDown("KeyS")) direction.y += 1;
    if (keyIsDown("KeyA")) direction.x -= 1;
    if (keyIsDown("KeyD")) direction.x += 1;

    // Maintain consistent diagonal speed
    direction.normalize();
    direction.mult(this.speed);

    this.x += direction.x;
    this.y += direction.y;

    // Stay inside the canvas
    this.x = constrain(this.x, this.size / 2, width - this.size / 2);

    this.y = constrain(this.y, this.size / 2, height - this.size / 2);
  }

  attack(aimX = mouseX, aimY = mouseY) {
    if (
      this.health <= 0 ||
      millis() - this.lastAttackTime < this.attackCooldown
    )
      return;
    let angle = atan2(aimY - this.y, aimX - this.x);
    projectiles.push(
      new Projectile(
        this.x + (cos(angle) * this.size) / 2,
        this.y + (sin(angle) * this.size) / 2,
        angle,
        this.attackDamage,
      ),
    );
    this.lastAttackTime = millis();
    this.lastAttackAngle = angle;
  }

  show() {
    push();
    if (this.health <= 0) {
      fill(255);
      noStroke();
      textAlign(CENTER, CENTER);
      textSize(24);
      text(
        "You died! Respawning in " +
          ceil(max(0, this.respawnTime - millis()) / 1000),
        width / 2,
        height / 2,
      );
      pop();
      return;
    }

    // Player body
    stroke(255);
    strokeWeight(2);
    fill(50, 200, 120);
    circle(this.x, this.y, this.size);

    // Aiming direction
    let angle = atan2(mouseY - this.y, mouseX - this.x);

    stroke(255);
    strokeWeight(3);

    line(
      this.x,
      this.y,
      this.x + (cos(angle) * this.size) / 2,
      this.y + (sin(angle) * this.size) / 2,
    );
    // Brief muzzle flash confirms that an attack was fired.
    if (millis() - this.lastAttackTime < 140) {
      let a = this.lastAttackAngle;
      noStroke();
      fill(255, 230, 120);
      circle(
        this.x + cos(a) * (this.size / 2 + 7),
        this.y + sin(a) * (this.size / 2 + 7),
        18,
      );
    }
    if (millis() < this.invulnerableUntil) {
      noFill();
      stroke(100, 220, 255);
      circle(this.x, this.y, this.size + 12);
    }
    this.showHealthBar();
    // Attack readiness bar: fills as the cooldown expires.
    let ready = constrain(
      (millis() - this.lastAttackTime) / this.attackCooldown,
      0,
      1,
    );
    noStroke();
    fill(70);
    rect(this.x - 25, this.y + this.size / 2 + 8, 50, 5);
    fill(100, 210, 255);
    rect(this.x - 25, this.y + this.size / 2 + 8, 50 * ready, 5);
    pop();
  }

  takeDamage(amount) {
    if (this.health <= 0 || millis() < this.invulnerableUntil || isInBase(this))
      return;
    this.health = max(0, this.health - amount);
    if (this.health === 0) {
      this.respawnTime = millis() + 2000;
      projectiles.length = 0;
    }
  }

  showHealthBar() {
    let barWidth = 50;
    let barHeight = 6;

    let x = this.x - barWidth / 2;
    let y = this.y - this.size / 2 - 12;

    noStroke();

    // Background
    fill(70);
    rect(x, y, barWidth, barHeight);

    // Remaining health
    fill(50, 220, 100);
    rect(x, y, barWidth * (this.health / this.maxHealth), barHeight);
  }
}
