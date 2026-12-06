import assert from "node:assert/strict";
import test from "node:test";
import { observeReducedMotion } from "../apps/mobile/reduced-motion.ts";

function observe() {
  const initial = Promise.withResolvers();
  const values = [];
  let emit;
  let removed = false;
  const dispose = observeReducedMotion(
    {
      addEventListener(event, listener) {
        assert.equal(event, "reduceMotionChanged");
        emit = listener;
        return {
          remove() {
            removed = true;
          },
        };
      },
      isReduceMotionEnabled: () => initial.promise,
    },
    (value) => values.push(value),
  );
  return { initial, values, emit, dispose, isRemoved: () => removed };
}

test("uses the initial motion preference and listens for subsequent changes", async () => {
  const observation = observe();
  observation.initial.resolve(false);
  await Promise.resolve();
  observation.emit(true);
  assert.deepEqual(observation.values, [false, true]);
  observation.dispose();
  assert.equal(observation.isRemoved(), true);
});

test("a live motion preference takes priority over an older startup read", async () => {
  const observation = observe();
  observation.emit(true);
  observation.initial.resolve(false);
  await Promise.resolve();
  assert.deepEqual(observation.values, [true]);
  observation.dispose();
});

test("unavailable motion settings use immediate transitions", async () => {
  const observation = observe();
  observation.initial.reject(new Error("setting unavailable"));
  await Promise.resolve();
  assert.deepEqual(observation.values, [true]);
  observation.dispose();
});

test("disposed observers ignore late events and startup reads", async () => {
  const observation = observe();
  observation.dispose();
  observation.emit(false);
  observation.initial.resolve(false);
  await Promise.resolve();
  assert.equal(observation.isRemoved(), true);
  assert.deepEqual(observation.values, []);
});
