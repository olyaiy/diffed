import assert from "node:assert/strict";
import { test } from "node:test";
import { TagPhysics } from "./tag-physics";

const FRAME = 1 / 60;

function run(tag: TagPhysics, seconds: number, each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += FRAME) {
    each?.(t);
    tag.advance(FRAME);
  }
}

/** How much the tag still moves over half a second: pixels plus degrees. */
function wobble(tag: TagPhysics) {
  const xs: number[] = [];
  const ys: number[] = [];
  const angles: number[] = [];
  run(tag, 0.5, () => {
    const p = tag.pose();
    xs.push(p.x);
    ys.push(p.y);
    angles.push(((p.angle + p.angleBehind) * 180) / Math.PI);
  });
  const range = (v: number[]) => Math.max(...v) - Math.min(...v);
  return range(xs) + range(ys) + range(angles);
}

const SPOTS = { hole: [0, 40], middle: [0, 170], "left edge": [-115, 150], "right edge": [115, 150], "bottom left": [-110, 290], "bottom right": [110, 290] };
const PULLS = { "nowhere": [0, 0], left: [-80, 0], right: [90, 10], up: [20, -140], "far left": [-500, 60], "far down": [0, 600], "far up": [200, -700] };

for (const [spot, [x, y]] of Object.entries(SPOTS)) {
  for (const [pull, [dx, dy]] of Object.entries(PULLS)) {
    test(`held at the ${spot} and pulled ${pull}, it stays still in the hand`, () => {
      const tag = new TagPhysics();
      tag.grab(x, y);
      run(tag, 0.3, (t) => tag.moveHand(x + (dx * t) / 0.3, y + (dy * t) / 0.3));
      tag.moveHand(x + dx, y + dy);
      run(tag, 2.5);
      const moved = wobble(tag);
      assert.ok(moved < 1, `still moving by ${moved}`);
    });
  }
}

for (const [spot, [x, y]] of Object.entries(SPOTS)) {
  test(`taking hold of the ${spot} without moving does nothing`, () => {
    const tag = new TagPhysics();
    tag.grab(x, y);
    run(tag, 3);
    const p = tag.pose();
    assert.ok(Math.hypot(p.x, p.y - 29) < 1 && Math.abs(p.angle - 0.026) < 0.01);
  });
}

test("a small pull puts the held spot under the pointer", () => {
  const tag = new TagPhysics();
  tag.grab(0, 170);
  tag.moveHand(-40, 130);
  run(tag, 2);
  const { x, y, angle } = tag.pose();
  const a = angle - 0.026;
  assert.ok(Math.hypot(x - 141 * Math.sin(a) + 40, y + 141 * Math.cos(a) - 130) < 6);
});

test("shaken hard and let go, it comes back to rest facing the front", () => {
  const tag = new TagPhysics();
  tag.grab(90, 200);
  run(tag, 2, (t) => tag.moveHand(90 + 300 * Math.sin(t * 25), 200 + 200 * Math.cos(t * 19)));
  tag.release();
  let furthest = 0;
  run(tag, 15, () => (furthest = Math.max(furthest, Math.hypot(tag.pose().x, tag.pose().y - 29))));
  assert.ok(furthest < 400, `flew ${furthest}px away`);
  assert.ok(tag.resting);
  assert.ok(Math.abs(tag.pose().turn) < 0.05);
});

test("it turns to the back and stays there", () => {
  const tag = new TagPhysics();
  tag.turnTo(Math.PI);
  run(tag, 3);
  assert.ok(Math.abs(tag.pose().turn - Math.PI) < 0.02);
});

test("nothing moves until it is touched", () => {
  const tag = new TagPhysics();
  assert.ok(tag.resting);
  assert.ok(wobble(tag) < 0.5);
});
