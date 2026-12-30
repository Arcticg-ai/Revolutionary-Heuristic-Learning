// Run with `node demo/test.js`. All inputs are synthetic.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("./control.js");

const close = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
const defaults = C.initial();

test("Riccati iteration agrees with a stationary SciPy DARE solve", () => {
  // Same four-state example as design(), with unit control cost.
  const expected = [46.72349365486294, 40.42558106782705, 12.41912712850694, 0.6636415662673887];
  C.gains.forEach((v, i) => close(v, expected[i]));
});

test("target reached along a short quaternion arc, including vertical pitch", () => {
  for (const angles of [...C.profiles, [0, 0, 0], [110, 90, 77], [-145, -90, -21], [-180, 0, 0]]) {
    const s = C.run({ ...defaults, angles, bias: 0, pulse: 0 });
    const target = C.exp(C.axis(angles));
    assert.ok(Math.hypot(...C.axis(angles)) <= Math.PI + 1e-12);
    assert.equal(s.length, C.end + 1);
    const stop = s[350];
    close(stop.angle, 0);
    const rendered = C.exp(C.axis(stop.angles));
    close(Math.abs(rendered.reduce((v, x, i) => v + x * target[i], 0)), 1);
    stop.ref.forEach((v, i) => close(v, target[i]));
    close(s.at(-1).t, 12);
  }
});

test("integral ablation uses identical events and no integral contribution when disabled", () => {
  const { on, off, active } = C.both({ ...defaults, integral: false });
  assert.equal(active, off);
  for (const [i, row] of off.entries()) {
    assert.equal(row.impulse, on[i].impulse);
    assert.equal(row.efficiency, on[i].efficiency);
    row.terms.forEach((t) => close(t[0], 0));
  }
  assert.ok(on.at(-1).distance < off.at(-1).distance);
  assert.ok(on.at(-1).angle < off.at(-1).angle);
});

test("adding a pulse preserves all preceding samples", () => {
  const normal = C.run(defaults);
  const extra = C.run({ ...defaults, extra: [5.5] });
  assert.deepEqual(extra.slice(0, 551), normal.slice(0, 551));
  assert.ok(extra[561].impulse > 0 && normal[561].impulse === 0);
  assert.notEqual(extra[565].distance, normal[565].distance);
  assert.equal(C.event(4.1, { ...defaults, pulse: 0 }), "定点保持");
  assert.equal(C.event(5.6, { ...defaults, extra: [5.5] }), "脉冲响应");
});

test("terms reconstruct bounded commands under extreme slider settings", () => {
  for (const angles of C.profiles)
    for (const bias of [-30, 30]) {
      const series = C.run({ ...defaults, angles, bias, pulse: 100, loss: 45 });
      for (const row of series) {
        close(Math.hypot(...row.q), 1);
        assert.ok(Number.isFinite(row.distance) && row.angle >= 0 && row.angle <= 180);
        const cosHalf = Math.abs(row.q.reduce((s, v, i) => s + v * row.ref[i], 0));
        close(Math.cos((row.angle * Math.PI) / 360), cosHalf);
        row.output.forEach((u, j) => {
          assert.ok(Math.abs(u) <= 2.4);
          close(
            row.terms[j].reduce((a, b) => a + b, 0),
            u,
          );
        });
      }
      assert.ok(series.at(-1).distance < 0.5 && series.at(-1).angle < 0.25);
    }
});

test("the exterior stays synchronized and loops only its hold frames", () => {
  const { frameAt, camera } = require("./illustration.js");
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(0.45), 12);
  assert.equal(frameAt(1.85), 48);
  assert.equal(frameAt(3.25), 84);
  const frames = Array.from({ length: C.end + 1 }, (_, i) => frameAt(i / C.Hz));
  assert.equal(new Set(frames).size, 96);
  assert.ok(frames.every((n, i) => Number.isInteger(n) && n >= 0 && n < 96 && (i < 325 || n >= 84)));
  for (const i of C.profiles.keys()) {
    assert.notDeepEqual(camera(i, 0), camera(i, 1));
    for (const view of [0, 1]) assert.ok(camera(i, view).every(Number.isFinite));
  }
});

test("all offline camera sheets are available at their expected tile size", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  for (const profile of ["inverted", "side", "compound"])
    for (const view of [1, 2])
      for (const page of [1, 2]) {
        const image = fs.readFileSync(
          path.join(__dirname, "frames", profile + "-" + view + "-" + page + ".webp"),
        );
        assert.equal(image.toString("ascii", 8, 16), "WEBPVP8X");
        assert.equal(image.readUIntLE(24, 3) + 1, 6 * 640);
        assert.equal(image.readUIntLE(27, 3) + 1, 8 * 460);
      }
});
