export interface Spring {
  readonly value: number;
  /** Move towards a resting value. */
  to(target: number): void;
  /** Push it, in units per second. It still comes to rest at the target. */
  kick(velocity: number): void;
  stop(): void;
}

/**
 * A damped spring that calls `draw` with each new value and sleeps once it settles.
 * With `still` (for people who prefer reduced motion) it jumps straight to the target.
 */
export function spring(
  { stiffness, damping, start, still }: { stiffness: number; damping: number; start: number; still: boolean },
  draw: (value: number) => void,
): Spring {
  let value = start;
  let target = start;
  let velocity = 0;
  let frame = 0;
  let last = 0;

  function step(now: number) {
    // A slow frame is capped, and split into small steps, so the spring can't blow up.
    const dt = Math.min(0.04, (now - last) / 1000) / 4;
    last = now;
    for (let i = 0; i < 4; i++) {
      velocity += (-stiffness * (value - target) - damping * velocity) * dt;
      value += velocity * dt;
    }
    if (Math.abs(value - target) < 0.02 && Math.abs(velocity) < 0.02) {
      value = target;
      velocity = 0;
      frame = 0;
    } else {
      frame = requestAnimationFrame(step);
    }
    draw(value);
  }

  function wake() {
    if (still) {
      value = target;
      velocity = 0;
      draw(value);
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  return {
    get value() {
      return value;
    },
    to(next) {
      target = next;
      wake();
    },
    kick(push) {
      velocity += push;
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
