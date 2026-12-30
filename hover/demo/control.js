// Six synthetic error channels. No aircraft assets, plant values or captured signals.
(function (host) {
  "use strict";
  const Hz = 100,
    dt = 1 / Hz,
    length = 12,
    end = length * Hz;
  const rad = Math.PI / 180;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const norm = Math.hypot;
  const profiles = [
    [180, 0, 0],
    [90, 0, 0],
    [120, -35, 70],
  ];
  const initial = () => ({
    angles: [...profiles[0]],
    pulse: 65,
    loss: 22,
    bias: 15,
    integral: true,
    extra: [],
  });

  function multiply([a, b, c, d], [w, x, y, z]) {
    return [
      a * w - b * x - c * y - d * z,
      a * x + b * w + c * z - d * y,
      a * y - b * z + c * w + d * x,
      a * z + b * y - c * x + d * w,
    ];
  }
  function exp(v) {
    const r = norm(...v),
      s = r < 1e-9 ? 0.5 : Math.sin(r / 2) / r;
    return [Math.cos(r / 2), ...v.map((x) => x * s)];
  }
  function axis([roll, pitch, yaw]) {
    const q = multiply(
      multiply(exp([0, 0, yaw * rad]), exp([0, pitch * rad, 0])),
      exp([roll * rad, 0, 0]),
    );
    const half = Math.acos(clamp(Math.abs(q[0]), 0, 1));
    const s = half < 1e-9 ? 2 : (2 * half) / Math.sin(half);
    return q.slice(1).map((x) => x * s * (q[0] < 0 ? -1 : 1));
  }
  function frame([w, x, y, z]) {
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
      [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
      [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
    ];
  }
  function euler(q) {
    const [x, y, z] = frame(q);
    // At pitch ±90° only a combination of roll and yaw is observable.
    if (Math.hypot(x[0], x[1]) < 1e-8) return [0, -90 * Math.sign(x[2]), Math.atan2(-y[0], y[1]) / rad];
    return [
      Math.atan2(y[2], z[2]) / rad,
      Math.asin(clamp(-x[2], -1, 1)) / rad,
      Math.atan2(x[1], x[0]) / rad,
    ];
  }

  // Discrete Riccati iteration for [integral, error, rate, lagged drive].
  const alpha = Math.exp(-dt / 0.065);
  function design() {
    const A = [
      [1, dt, 0, 0],
      [0, 1, dt, 0],
      [0, 0, 1, dt],
      [0, 0, 0, alpha],
    ];
    const Q = [2400, 500, 26, 0],
      b = 1 - alpha;
    const ids = [0, 1, 2, 3],
      sum = (fn) => fn(0) + fn(1) + fn(2) + fn(3);
    let p = ids.map((i) => ids.map((j) => (i === j ? Q[i] : 0)));
    for (let n = 0; n < 3000; n++) {
      const pa = ids.map((i) => ids.map((j) => sum((k) => p[i][k] * A[k][j])));
      const gain = pa[3].map((v) => (v * b) / (1 + b * b * p[3][3]));
      const next = ids.map((i) =>
        ids.map((j) => (i === j ? Q[i] : 0) + sum((k) => A[k][i] * pa[k][j]) - pa[3][i] * b * gain[j]),
      );
      if (Math.max(...ids.flatMap((i) => ids.map((j) => Math.abs(p[i][j] - next[i][j])))) < 1e-9)
        return gain;
      p = next;
    }
    throw Error("Riccati iteration did not converge");
  }
  const gains = design();
  const zeros = () => Array(6).fill(0);
  const pulseShape = (t) => (t >= 0 && t < 0.22 ? Math.sin((Math.PI * t) / 0.22) : 0);

  function run(options, integral = options.integral) {
    const { angles, pulse, loss, bias, extra } = options;
    const arc = axis(angles);
    const values = [],
      p = zeros(),
      v = zeros(),
      memory = zeros(),
      z = zeros(),
      drive = zeros();
    const beta = Math.exp(-dt / (0.065 * (1 + bias / 80)));
    const events = [4, ...extra];
    for (let k = 0; k <= end; k++) {
      const t = k * dt;
      const s = clamp((t - 0.45) / 2.8, 0, 1),
        ease = s * s * s * (10 + s * (-15 + 6 * s));
      const acc = (60 * s * (1 - s) * (1 - 2 * s)) / (2.8 * 2.8);
      const ref = exp(arc.map((x) => x * ease));
      const deviation = exp(p.slice(3));
      const q = multiply(deviation, ref);
      const impulse = (events.reduce((a, at) => a + pulseShape(t - at), 0) * pulse) / 100;
      const step = t >= 7;
      const efficiency = step ? 1 - loss / 100 : 1;
      const row = {
        t,
        q,
        ref,
        angles: euler(q),
        pos: p.slice(0, 3),
        distance: norm(...p.slice(0, 3)) * 100,
        angle: (2 * Math.atan2(norm(...deviation.slice(1)), Math.abs(deviation[0]))) / rad,
        terms: [],
        output: [],
        impulse,
        efficiency,
      };
      values.push(row);
      for (let j = 0; j < 6; j++) {
        z[j] = integral ? clamp(z[j] + dt * p[j], -0.45, 0.45) : 0;
        const terms = [z[j], p[j], v[j], memory[j]].map((value, i) => -value * gains[i]);
        const raw = terms.reduce((a, b) => a + b, 0);
        const cmd = clamp(raw, -2.4, 2.4);
        row.terms.push([...terms, cmd - raw]);
        row.output.push(cmd);
        // Normalized disturbance directions are illustrative. The bias also
        // perturbs the effective time constant and acceleration response.
        const load = (step ? 1 : 0) * [0.44, -0.32, 0.25, 0.45, -0.37, 0.29][j];
        const kick = impulse * [2.7, -1.1, 1.45, 3.3, -1.8, 0.82][j];
        const mismatch = 0.01 * bias * (j < 3 ? [0.38, -0.24, 0.42][j] : -arc[j - 3] * acc);
        const a = drive[j] / (1 + bias / 100) + load + kick + mismatch;
        p[j] += dt * v[j];
        v[j] += dt * a;
        drive[j] = beta * drive[j] + (1 - beta) * efficiency * cmd;
        memory[j] = alpha * memory[j] + (1 - alpha) * cmd;
      }
    }
    return values;
  }
  function both(options) {
    const a = run(options, true),
      b = run(options, false);
    return { on: a, off: b, active: options.integral ? a : b };
  }
  function event(t, { pulse, extra }) {
    if (pulse && [4, ...extra].some((s) => t >= s && t < s + 0.8)) return "脉冲响应";
    if (t < 0.45) return "初始悬停";
    if (t < 3.25) return "姿态过渡";
    if (t < 7) return "定点保持";
    return "持续载荷";
  }
  const api = {
    Hz,
    dt,
    length,
    end,
    profiles,
    initial,
    clamp,
    exp,
    axis,
    frame,
    gains,
    run,
    both,
    event,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else host.HoverLab = api;
})(globalThis);
