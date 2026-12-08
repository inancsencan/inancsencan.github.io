// IAT 806 · In-class · 00 STARTER
// ------------------------------------------------------------
// Creatures that wander around, chase the mouse when it comes
// close, and run away when you click near them.
//
// This sketch WORKS. That is not the question today.
// The question is: what happens when we have to change it?
// ------------------------------------------------------------

const STATES = {
  fleeing: "fleeing",
  wandering: "wandering",
  chasing: "chasing",
};

let creatures = [];

let dropped = false;

function setup() {
  createCanvas(600, 400);

  // add creatures randomly with 50% chance
  for (let i = 0; i < 20; i++) {
    let type;
    if (random() < 0.5) {
      type = "brave";
    } else {
      type = "timid";
    }
    creatures.push(new Creature(random(width), random(height), type));
  }
}

// just the text on top left
function draw() {
  background(240);

  let target = { x: mouseX, y: mouseY };

  // what do these creatures do?
  for (let c of creatures) {
    if (!dropped) {
      c.update(target.x, target.y);
      c.show(target.x, target.y);
    } else {
      c.show(target.x, target.y);
    }
  }

  noStroke();
  fill(0);
  textSize(12);
  text("move the mouse near them · click to scare them", 10, 20);
}

function mousePressed() {
  for (let c of creatures) {
    if (dist(c.x, c.y, mouseX, mouseY) < 150) {
      // see, there were 3 different behaviours
      c.state = STATES.fleeing;
    }
  }
}

class Creature {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.state = STATES.wandering;
    this.isWandering = true;
    this.isChasing = false;
    this.isFleeing = false;
  }

  wander() {
    this.x += random(-2, 2);
    this.y += random(-2, 2);
  }

  chase(speedC) {
    this.x = lerp(this.x, mouseX, speedC);
    this.y = lerp(this.y, mouseY, speedC);
  }

  flee(speedF) {
    let angle = atan2(this.y - mouseY, this.x - mouseX);
    this.x += cos(angle) * speedF;
    this.y += sin(angle) * speedF;

    // constrain so it doesn't go off the canvas
    this.x = constrain(this.x, 15, width - 15);
    this.y = constrain(this.y, 15, height - 15);
  }

  update(targetX, targetY) {
    let d = dist(this.x, this.y, targetX, targetY);

    switch (this.state) {
      case STATES.wandering:
        // wandering
        this.wander();
        if (d < 100) {
          // switch to chasing
          this.state = STATES.chasing;
        }
        break;
      case STATES.chasing:
        // chasing
        if (this.type === "brave") {
          // lerp is the smooth movement if I am correct
          this.chase(0.05);
          this.wander();
        } else if (this.type === "timid") {
          this.chase(0.015);
        }
        if (d > 150) {
          // if distance is too much, not chasing anymore, wandering instead
          this.states = STATES.wandering;
        }
        break;
      case STATES.fleeing:
        // flee depending on type
        if (this.type === "brave") {
          this.flee(2);
        } else if (this.type === "timid") {
          this.flee(5);
        }

        if (dist(this.x, this.y, targetX, targetY) > 200) {
          // if distance is too much, not fleeing anymore, wandering instead
          this.state = STATES.wandering;
        }
        break;
    }

    if (this.isFleeing) {
    }
  }

  show(targetX, targetY) {
    stroke(0);
    strokeWeight(1);

    // colors based on type and if fleeing is true
    if (this.state === STATES.fleeing) {
      fill(255, 90, 90);
    } else if (this.type === "brave") {
      fill(255, 200, 0);
    } else if (this.type === "timid") {
      fill(140, 190, 255);
    }
    circle(this.x, this.y, 30);

    // the eye looks at the mouse
    let angle = atan2(targetY - this.y, targetX - this.x);
    fill(255);
    circle(this.x + cos(angle) * 6, this.y + sin(angle) * 6, 12);
    fill(0);
    circle(this.x + cos(angle) * 8, this.y + sin(angle) * 8, 5);

    // stop fleeing once we're far enough away
    if (this.isFleeing && dist(this.x, this.y, targetX, targetY) > 200) {
      this.isFleeing = false;
      this.isWandering = true;
    }
  }
}
