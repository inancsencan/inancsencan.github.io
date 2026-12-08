// Original Brave and Timid classes were replaced by RPG enemy types.
// IAT 806 · Lab 10
// Enemy classes and their specialized behaviours

// modified-personality: Extend the original parent class with a stats object for combat, size, and movement.
// PERSONALITY: Shared attributes and behaviours of all enemy types.
class Personality {
  constructor(stats) {
    this.name = stats.name;
    this.color = stats.color;
    this.size = stats.size;

    this.maxHealth = stats.maxHealth;

    this.moveSpeed = stats.moveSpeed;
    this.fleeSpeed = stats.fleeSpeed;

    this.detectionRange = stats.detectionRange;
    this.attackRange = stats.attackRange;
    this.attackDamage = stats.attackDamage;
    this.attackCooldown = stats.attackCooldown;
  }

  // modified-personality: Use constant-speed pursuit that stops at the class attack range.
  // Shared movement toward the target
  chase(creature, target) {
    let angle = atan2(target.y - creature.y, target.x - creature.x);

    let d = dist(creature.x, creature.y, target.x, target.y);

    if (d > this.attackRange) {
      let step = min(this.moveSpeed, d - this.attackRange);

      creature.x += cos(angle) * step;
      creature.y += sin(angle) * step;
    }
  }

  // Retained the starter flee algorithm; only formatting differs.
  // Shared movement away from the target
  flee(creature, target) {
    let angle = atan2(creature.y - target.y, creature.x - target.x);

    creature.x += cos(angle) * this.fleeSpeed;
    creature.y += sin(angle) * this.fleeSpeed;
  }

  // Share direct damage across subclasses through inheritance.
  // PERSONALITY: All enemy types share a basic attack.
  // Specialized classes can override this behaviour later.
  attack(creature, target) {
    target.takeDamage(this.attackDamage);
  }
}

// Melee replaces Brave with close-range combat statistics.
// PERSONALITY: Close-range enemy with high health.
class Melee extends Personality {
  constructor() {
    super({
      name: "Melee",
      color: [239, 68, 68],
      size: 44,
      maxHealth: 100,
      moveSpeed: 2.5,
      fleeSpeed: 3,
      detectionRange: 220,
      attackRange: 45,
      attackDamage: 15,
      attackCooldown: 1000,
    });
  }
}

// Ranged replaces Timid with long-range combat statistics.
// PERSONALITY: Mobile enemy that maintains its distance.
class Ranged extends Personality {
  constructor() {
    super({
      name: "Ranged",
      color: [234, 179, 8],
      size: 28,
      maxHealth: 60,
      moveSpeed: 2,
      fleeSpeed: 4,
      detectionRange: 260,
      attackRange: 180,
      attackDamage: 10,
      attackCooldown: 1500,
    });
  }

  // Override chasing to retreat when the target gets too close.
  // Move away if the target gets too close.
  chase(creature, target) {
    let d = dist(creature.x, creature.y, target.x, target.y);

    if (d < 100) {
      this.flee(creature, target);
    } else {
      super.chase(creature, target);
    }
  }
}

// Caster adds a third class with its own statistics; special casting is not implemented yet.
// PERSONALITY: Slow enemy with powerful magic attacks.
class Caster extends Personality {
  constructor() {
    super({
      name: "Caster",
      color: [168, 85, 247],
      size: 36,
      maxHealth: 40,
      moveSpeed: 1.4,
      fleeSpeed: 2.5,
      detectionRange: 300,
      attackRange: 150,
      attackDamage: 20,
      attackCooldown: 2000,
    });
  }

  // Special casting behaviour will be added later.
}

// Register the three RPG enemy types instead of Brave and Timid.
// Randomly select an enemy class.
function randomPersonality() {
  return random([new Melee(), new Ranged(), new Caster()]);
}
