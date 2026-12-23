import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const wasm = new URL('../app/static/scripts/bartsim.wasm', import.meta.url);
const module = new WebAssembly.Module(readFileSync(wasm));
assert.deepEqual(WebAssembly.Module.imports(module), []);
const { drift, wash, spring } = new WebAssembly.Instance(module).exports;

const near = (actual, expected, tolerance = 1e-10) => {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be near ${expected}`);
};

assert.equal(drift.length, 2);
assert.equal(wash.length, 3);
assert.equal(spring.length, 3);
near(drift(1.25, 0.6), 34 * Math.sin(0.9 * 1.25 + 0.6) + 11 * Math.sin(2.1 * 1.25 + 0.3));
let minWind = Infinity;
let maxWind = -Infinity;
for (let frame = 0; frame < 3600; frame++) {
    const wind = drift(frame / 60, 0.6);
    minWind = Math.min(minWind, wind);
    maxWind = Math.max(maxWind, wind);
}
assert.ok(minWind >= -45 && minWind < -40);
assert.ok(maxWind <= 45 && maxWind > 40);

const right = wash(20.5, 15.25, 100.5);
assert.ok(right > 0);
near(wash(-20.5, 15.25, 100.5), -right);
assert.ok(wash(20.5, 65, 100.5) < right);
assert.equal(wash(0, 15, 100), 0);
assert.equal(wash(20, -1, 100), 0);
assert.equal(wash(20, 15, 0), 0);
assert.equal(wash(20, 15, -100), 0);
assert.equal(wash(60, 80, 100), 0);
assert.equal(wash(60, 81, 100), 0);

assert.equal(spring(100, 1.25, 0), 1.25);
assert.equal(spring(100, 1.25, -0.01), 1.25);
assert.equal(spring(100, 0, 1), spring(100, 0, 0.05));
near(spring(-22.5, -12.75, 0.016), -spring(22.5, 12.75, 0.016));

for (const hz of [30, 60, 144]) {
    const dt = 1 / hz;
    let position = 0;
    let velocity = 0;
    let peak = 0;
    for (let frame = 0; frame < 5 * hz; frame++) {
        velocity = spring(100 - position, velocity, dt);
        position += velocity * dt;
        peak = Math.max(peak, position);
    }
    assert.ok(peak > 101 && peak < 108, `${hz} Hz spring peaked at ${peak}`);
    near(position, 100, 0.01);
    near(velocity, 0, 0.01);
}

console.log('bartsim WASM: drift, wash, and spring passed');
