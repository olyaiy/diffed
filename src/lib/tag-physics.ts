/**
 * The motion of a card tag hung on a string, with a second tag loose behind it.
 *
 * The string is a chain of points. The front tag is two more: its punched hole
 * and its centre of weight, a fixed distance apart. Each tick moves the points
 * freely, then puts right any distance that got too long (position-based
 * dynamics). The tag turning round on its string is a separate damped spring.
 *
 * Units are CSS pixels, seconds and radians. x is measured from the tag's
 * centre line and y from its top edge when at rest.
 */

interface Point {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it was at the start of the tick. */
  px: number;
  py: number;
  /** One over its mass. 0 is pinned in place. */
  w: number;
}

export interface Pose {
  /** Where the hole is. Both tags hang from it. */
  x: number;
  y: number;
  angle: number;
  angleBehind: number;
  /** Turned round on the string: 0 shows the front, π the back. */
  turn: number;
  turnBehind: number;
  /** Bottom edge lifting towards the viewer. */
  lift: number;
  /** SVG paths. The knot's loose ends are apart since they cast no shadow. */
  string: string;
  ends: string;
  knot: { x: number; y: number; angle: number };
}

export const HOLE_Y = 29;
const TICK = 1 / 960;
const GRAVITY = 6050;
/** How fast swinging dies down, per second: normally, in the hand, and with the pointer on a button. */
const DRAG = 1.05;
const DRAG_HELD = 10;
const DRAG_CALM = 8;
const LINKS = 6;
const KNOT_TO_HOLE = 54;
const TOP_TO_KNOT = 114;
const HOLE_TO_WEIGHT = 150;
/** The hand is a damped spring, and can only pull so hard, so the string always wins. */
const HAND_SPEED = 42;
const HAND_FORCE = 32_000;
const TAG_MASS = 1.25;
const MAX_SPEED = 2600;
/** How the two tags sit when still, so neither looks machine-placed. */
const REST_ANGLE = 0.026;
const REST_ANGLE_BEHIND = -0.079;

export class TagPhysics {
  private readonly points: Point[] = [];
  private readonly hole: Point;
  private readonly weight: Point;
  private hand: { x: number; y: number; across: number; along: number } | null = null;
  private behind = { angle: 0, speed: 0 };
  private turn = { angle: 0, speed: 0, target: 0 };
  private turnBehind = { angle: 0, speed: 0 };
  private lift = { angle: 0, speed: 0 };
  /** The hole's sideways speed, smoothed. What pushes the tag behind around. */
  private holeSpeed = 0;
  private leftover = 0;
  /** A slight turn towards the pointer. */
  lean = 0;
  /** Settle down quickly, for when someone is aiming at a button. */
  calm = false;

  constructor() {
    const top = HOLE_Y - KNOT_TO_HOLE - TOP_TO_KNOT;
    for (let i = 0; i <= LINKS; i++) this.points.push(point(top + (TOP_TO_KNOT * i) / LINKS, i === 0 ? 0 : 1 / 0.06));
    this.hole = point(HOLE_Y, 1 / 0.25);
    this.weight = point(HOLE_Y + HOLE_TO_WEIGHT, 1);
    this.points.push(this.hole, this.weight);

    // The string gives a little under the weight. Let it, then hang the hole back where it belongs.
    for (let t = 0; t < 2; t += TICK) this.tick(TICK);
    const sag = this.hole.y - HOLE_Y;
    for (const p of this.points) {
      p.y -= sag;
      p.vx = p.vy = 0;
    }
  }

  get held() {
    return this.hand !== null;
  }

  /** Take hold of the tag at this spot. */
  grab(x: number, y: number) {
    const { ux, uy } = this.axis();
    const dx = x - this.hole.x;
    const dy = y - this.hole.y;
    this.hand = { x, y, along: dx * ux + dy * uy, across: dy * ux - dx * uy };
  }

  moveHand(x: number, y: number) {
    if (!this.hand) return;
    // Pulling sideways turns it a little too.
    this.turn.speed = clamp(this.turn.speed + (x - this.hand.x) * 0.012, 5);
    this.hand.x = x;
    this.hand.y = y;
  }

  release() {
    this.hand = null;
  }

  push(vx: number, vy: number) {
    this.weight.vx += vx;
    this.weight.vy += vy;
    this.hole.vx += vx * 0.5;
    this.hole.vy += vy * 0.7;
  }

  /** Turn to this angle. More than half a turn away spins it round on the way. */
  turnTo(angle: number) {
    this.turn.target = angle;
  }

  /** Go straight to rest, for people who prefer reduced motion. */
  settle() {
    this.turn.angle = this.turnBehind.angle = this.turn.target;
    this.turn.speed = this.turnBehind.speed = 0;
  }

  get resting(): boolean {
    return (
      !this.hand &&
      Math.hypot(this.weight.vx, this.weight.vy) < 1.5 &&
      Math.abs(this.weight.x) < 1 &&
      Math.abs(this.behind.speed) < 0.01 &&
      Math.abs(this.behind.angle) < 0.01 &&
      Math.abs(this.turn.speed) < 0.01 &&
      Math.abs(this.turn.angle - this.turn.target - this.lean) < 0.01 &&
      Math.abs(this.turnBehind.angle - this.turn.angle) < 0.01 &&
      Math.abs(this.lift.speed) < 0.01
    );
  }

  /** Move on by this much time. */
  advance(seconds: number) {
    this.leftover += Math.min(seconds, 0.034); // after a stall, carry on rather than catch up
    while (this.leftover >= TICK) {
      this.tick(TICK);
      this.leftover -= TICK;
    }
  }

  private axis() {
    const dx = this.weight.x - this.hole.x;
    const dy = this.weight.y - this.hole.y;
    const length = Math.hypot(dx, dy) || 1;
    return { ux: dx / length, uy: dy / length };
  }

  private tick(dt: number) {
    const { points, hole, weight } = this;
    if (this.hand) this.pullByHand(dt);

    const keep = Math.exp(-(this.hand ? DRAG_HELD : this.calm ? DRAG_CALM : DRAG) * dt);
    for (const p of points) {
      if (p.w === 0) continue;
      p.vx *= keep;
      p.vy = (p.vy + GRAVITY * dt) * keep;
      p.px = p.x;
      p.py = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < LINKS; i++) join(points[i], points[i + 1], TOP_TO_KNOT / LINKS, true);
    join(points[LINKS], hole, KNOT_TO_HOLE, true);
    join(hole, weight, HOLE_TO_WEIGHT, false);

    for (const p of points) {
      if (p.w === 0) continue;
      p.vx = clamp((p.x - p.px) / dt, MAX_SPEED);
      p.vy = clamp((p.y - p.py) / dt, MAX_SPEED);
    }

    // The tag behind is its own pendulum, thrown about by the hole it shares.
    const jerk = clamp((hole.vx - this.holeSpeed) / 0.03, 6000);
    this.holeSpeed += (hole.vx - this.holeSpeed) * (dt / 0.03);
    const b = this.behind;
    b.speed += (-(GRAVITY * Math.sin(b.angle) + jerk * Math.cos(b.angle)) / 170 - (this.hand ? 7 : 3) * b.speed) * dt;
    b.angle = clamp(b.angle + b.speed * dt, 1.2);

    const t = this.turn;
    t.speed += (-55 * (t.angle - t.target - this.lean) - 9 * t.speed) * dt;
    t.angle += t.speed * dt;
    const tb = this.turnBehind;
    tb.speed += (70 * (t.angle - tb.angle) - 11 * tb.speed) * dt;
    tb.angle += tb.speed * dt;

    const l = this.lift;
    l.speed += (-46 * l.angle - 6 * l.speed - clamp(weight.vy, 700) * 0.007) * dt;
    l.angle = clamp(l.angle + l.speed * dt, 0.4);
  }

  /**
   * Pull the spot being held towards the pointer. It acts as a real force at
   * that spot, so holding the tag by its edge tilts it and then stops.
   */
  private pullByHand(dt: number) {
    const { hole, weight } = this;
    const { x, y, along, across } = this.hand!;
    const { ux, uy } = this.axis();
    const k = along / HOLE_TO_WEIGHT;
    const a = across / HOLE_TO_WEIGHT;
    const spin = { x: weight.vx - hole.vx, y: weight.vy - hole.vy };
    const px = hole.x + along * ux - across * uy;
    const py = hole.y + along * uy + across * ux;
    const vx = hole.vx + k * spin.x - a * spin.y;
    const vy = hole.vy + k * spin.y + a * spin.x;

    let fx = (x - px) * TAG_MASS * HAND_SPEED ** 2;
    let fy = (y - py) * TAG_MASS * HAND_SPEED ** 2;
    // Pulling at the limit is a softer spring, so it needs less damping or it would creep.
    const over = Math.max(1, Math.hypot(fx, fy) / HAND_FORCE);
    const damping = (2 * HAND_SPEED * TAG_MASS) / Math.sqrt(over);
    fx = (fx / over - damping * vx) * dt;
    fy = (fy / over - damping * vy) * dt;

    // Share the force between the two ends the way the held spot depends on them.
    hole.vx += ((1 - k) * fx - a * fy) * hole.w;
    hole.vy += ((1 - k) * fy + a * fx) * hole.w;
    weight.vx += (k * fx + a * fy) * weight.w;
    weight.vy += (k * fy - a * fx) * weight.w;
  }

  /** Everything needed to draw it. */
  pose(): Pose {
    const { points, hole, weight } = this;
    const knot = points[LINKS];
    const dx = hole.x - knot.x;
    const dy = hole.y - knot.y;
    const length = Math.hypot(dx, dy) || 1;

    // Two strands down to the knot, closing in on each other.
    const strand = (offset: number) => {
      let d = "";
      for (let i = 0; i < LINKS; i++) {
        const p = points[i];
        const q = points[i + 1];
        const o = offset * (1 - (0.75 * i) / LINKS);
        d += i === 0 ? `M${n(p.x + o)} ${n(p.y)}` : `Q${n(p.x + o)} ${n(p.y)} ${n((p.x + q.x) / 2 + o)} ${n((p.y + q.y) / 2)}`;
      }
      return `${d}L${n(knot.x + offset * 0.25)} ${n(knot.y)}`;
    };
    // Then a loop through the hole, wider when slack and narrower seen side-on.
    const width = (10 + Math.max(0, KNOT_TO_HOLE - length) * 0.5) * Math.max(0.3, Math.abs(Math.cos(this.turn.angle)));
    const loop = (side: number) => {
      const bx = (-dy / length) * width * side;
      const by = (dx / length) * width * side;
      return `M${n(knot.x)} ${n(knot.y)}C${n(knot.x + dx * 0.35 + bx)} ${n(knot.y + dy * 0.35 + by)} ${n(knot.x + dx * 0.75 + bx)} ${n(knot.y + dy * 0.75 + by)} ${n(hole.x + (dx / length) * 3)} ${n(hole.y + (dy / length) * 3)}`;
    };

    return {
      x: hole.x,
      y: hole.y,
      angle: Math.atan2(hole.x - weight.x, weight.y - hole.y) + REST_ANGLE,
      angleBehind: this.behind.angle + REST_ANGLE_BEHIND,
      turn: this.turn.angle,
      turnBehind: this.turnBehind.angle,
      lift: this.lift.angle,
      string: strand(-3) + strand(3) + loop(1) + loop(-1),
      ends: `M${n(knot.x)} ${n(knot.y)}q-10 9 -16 25M${n(knot.x)} ${n(knot.y)}q11 6 19 20`,
      knot: { x: knot.x, y: knot.y, angle: Math.atan2(-dx, dy) },
    };
  }
}

function point(y: number, w: number): Point {
  return { x: 0, y, vx: 0, vy: 0, px: 0, py: y, w };
}

/** Bring two points back to this far apart. String can go slack; card can't. */
function join(a: Point, b: Point, length: number, slack: boolean) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy) || 1e-6;
  if (slack && distance < length) return;
  const share = (distance - length) / distance / (a.w + b.w);
  a.x += dx * share * a.w;
  a.y += dy * share * a.w;
  b.x -= dx * share * b.w;
  b.y -= dy * share * b.w;
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value));
}

function n(value: number) {
  return value.toFixed(2);
}
