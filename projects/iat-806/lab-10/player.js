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
  }

  update() {
    this.move();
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

  show() {
    push();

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

    pop();
  }
}
