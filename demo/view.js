// Orthographic view, optional attitude instrument and synchronized charts.
(function (host) {
  "use strict";
  const C = host.HoverLab,
    tau = 2 * Math.PI;
  const cyan = "#54ead8",
    amber = "#ffa768",
    colors = ["#ff9475", "#b09aff", cyan];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const mul = (a, s) => a.map((v) => v * s);
  const mix = (a, b, t) => add(mul(a, Math.cos(t)), mul(b, Math.sin(t)));
  function ctx(canvas) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      s = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * s) || canvas.height !== Math.round(h * s)) {
      canvas.width = Math.round(w * s);
      canvas.height = Math.round(h * s);
    }
    const c = canvas.getContext("2d");
    c.setTransform(s, 0, 0, s, 0, 0);
    c.clearRect(0, 0, w, h);
    return [c, w, h];
  }
  function stroke(c, points, color, width = 1, dash = []) {
    c.beginPath();
    c.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }
  function disk(c, x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function polygon(c, points, color, edge) {
    c.beginPath();
    points.forEach((p) => c.lineTo(p[0], p[1]));
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  function glow(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(5,18,29,0)");
    disk(c, x, y, r, g);
  }
  function scene(canvas, row, options, camera) {
    const [c, w, h] = ctx(canvas);
    if (!w || !h) return;
    const small = w < 570;
    const center = [w / 2, small ? h * 0.49 : (h - 48) * 0.5];
    const size = Math.max(1, Math.min((h - (small ? 142 : 108)) * 0.39, w * 0.31));
    const [a, b] = options.instrument ? camera : host.Aircraft.camera(options.profile, options.view),
      ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b);
    const right = [sa, ca, 0],
      up = [-ca * sb, sa * sb, cb],
      dir = [ca * cb, -sa * cb, sb];
    const project = (p) => [center[0] + size * dot(p, right), center[1] - size * dot(p, up), dot(p, dir)];
    const point = (p) => project(add(row.pos, p));
    c.fillStyle = "#0a1320";
    c.fillRect(0, 0, w, h);
    glow(c, ...center, size * 2.6, "#183653");
    glow(c, ...center, size * 1.5, "#0e445569");
    const floor = -1.03;
    for (let i = -28; i <= 28; i++) {
      const p = i * 0.32;
      const tint = i === 0 ? "#5295bf45" : "#638db81a";
      stroke(c, [project([p, -10, floor]), project([p, 10, floor])], tint);
      stroke(c, [project([-10, p, floor]), project([10, p, floor])], tint);
    }
    const fade = c.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, "#09121fec");
    fade.addColorStop(0.45, "#0c172865");
    fade.addColorStop(0.7, "#08121e07");
    fade.addColorStop(1, "#08121ec9");
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h);
    if (!options.instrument) {
      host.Aircraft.draw(c, w, h, row, options, { right, up, dir });
      return;
    }
    const frame = C.frame(row.q),
      goal = C.frame(C.exp(C.axis(options.angles)));
    const o = point([0, 0, 0]),
      radius = size * 1.09;
    // Fixed bezel and degree markings.
    for (let j = 0; j < 180; j++) {
      const t = (tau * j) / 180,
        dx = Math.cos(t),
        dy = Math.sin(t);
      const d = j % 15 === 0 ? 9 : j % 5 === 0 ? 5 : 2;
      stroke(
        c,
        [
          [center[0] + dx * (radius - d), center[1] + dy * (radius - d)],
          [center[0] + dx * radius, center[1] + dy * radius],
        ],
        j % 15 === 0 ? "#9cbddc89" : "#80b3d138",
        j % 15 ? 1 : 1.5,
      );
    }
    for (const s of [-1, 1]) {
      stroke(
        c,
        [
          [center[0] + s * radius, center[1]],
          [center[0] + s * w * 0.46, center[1]],
        ],
        "#72a0c144",
        1,
        [3, 6],
      );
    }
    for (let i = 0; i < 3; i++) {
      const g = project(mul(goal[i], 1.15));
      stroke(c, [center, g], "#d6e8f881", 1, [4, 6]);
      c.beginPath();
      c.arc(g[0], g[1], 4, 0, tau);
      c.strokeStyle = "#daedff9e";
      c.stroke();
    }
    // Draw each semicircle on its proper side of the rotating frame.
    function hoops(front) {
      for (const i of [2, 1, 0]) {
        const e = frame[(i + 1) % 3],
          f = frame[(i + 2) % 3],
          radius = 0.79 + 0.08 * i;
        const mid = Math.atan2(dot(f, dir), dot(e, dir)) + (front ? 0 : Math.PI);
        const arc = [];
        for (let k = 0; k <= 88; k++)
          arc.push(point(mul(mix(e, f, mid - Math.PI / 2 + (k * Math.PI) / 88), radius)));
        const color = colors[i];
        stroke(c, arc, color + (front ? "22" : "0c"), front ? 7 : 5);
        stroke(c, arc, color + (front ? "f0" : "67"), front ? 2.1 : 1.35);
        for (let k = 0; k < 48; k++) {
          const p = mix(e, f, (k * tau) / 48);
          if (dot(p, dir) > 0 !== front) continue;
          stroke(
            c,
            [point(mul(p, radius)), point(mul(p, radius - (k % 4 === 0 ? 0.055 : 0.022)))],
            color + (front ? "c7" : "47"),
            1.2,
          );
        }
      }
    }
    hoops(false);
    // Translucent unit sphere and a faceted coordinate marker.
    const sheen = c.createRadialGradient(
      o[0] - 0.25 * size,
      o[1] - 0.4 * size,
      4,
      o[0],
      o[1],
      0.71 * size,
    );
    sheen.addColorStop(0, "#619fb747");
    sheen.addColorStop(0.73, "#0c243352");
    sheen.addColorStop(1, "#639cc32a");
    disk(c, o[0], o[1], size * 0.705, sheen);
    for (let j = -3; j <= 3; j++) {
      const z = j / 5,
        ring = [];
      for (let k = 0; k <= 72; k++)
        ring.push(
          point(
            add(mul(frame[2], z), mul(mix(frame[0], frame[1], (tau * k) / 72), Math.sqrt(0.49 - z * z))),
          ),
        );
      stroke(c, ring, "#81cced21", 1);
    }
    for (let j = 0; j < 6; j++) {
      const ring = [],
        e = mix(frame[0], frame[1], (j * tau) / 12);
      for (let k = 0; k <= 72; k++) ring.push(point(mul(mix(frame[2], e, (tau * k) / 72), 0.7)));
      stroke(c, ring, "#9aceed22", 1);
    }
    const faces = [];
    for (let j = 0; j < 3; j++) {
      stroke(c, [point(mul(frame[j], -0.89)), o], colors[j] + "64", 1.25, [4, 5]);
      const tip = point(mul(frame[j], 0.66)),
        l = frame[(j + 1) % 3],
        m = frame[(j + 2) % 3];
      const hull = [l, m, mul(l, -1), mul(m, -1)].map((v) =>
        point(add(mul(frame[j], 0.14), mul(v, 0.067))),
      );
      for (let k = 0; k < 4; k++) {
        const p = [tip, hull[k], hull[(k + 1) % 4]];
        faces.push({
          p,
          depth: p.reduce((s, x) => s + x[2], 0),
          color: colors[j] + ["bf", "ff", "bd", "88"][k],
        });
      }
    }
    faces.sort((a, b) => a.depth - b.depth).forEach((f) => polygon(c, f.p, f.color, "#eaf8ff45"));
    const ox = o[0],
      oy = o[1];
    glow(c, ox, oy, size * 0.34, "#9ff5ff99");
    disk(c, ox, oy, size * 0.115, "#d8f8ff");
    disk(c, ox, oy, size * 0.096, "#1f4359");
    disk(c, ox, oy, size * 0.042, "#deffff");
    hoops(true);
    for (let i = 0; i < 3; i++) {
      const p = point(mul(frame[i], 1.12)),
        q = point(mul(frame[i], 0.66));
      stroke(c, [q, p], colors[i], 1.7);
      const x = p[0],
        y = p[1];
      glow(c, x, y, 21, colors[i] + "68");
      disk(c, x, y, 12, colors[i]);
      disk(c, x, y, 10.5, "#0e1c2d");
      c.fillStyle = colors[i];
      c.font = "bold 12px monospace";
      c.textBaseline = "middle";
      c.textAlign = "center";
      c.fillText("XYZ"[i], x, y + 0.6);
    }
    if (row.impulse > 0) {
      const t = row.impulse;
      c.beginPath();
      c.arc(ox, oy, size * (1.12 + 0.04 * t), 0, tau);
      c.strokeStyle = "rgba(255,171,95," + Math.min(0.9, t) + ")";
      c.lineWidth = 3;
      c.stroke();
    }
  }

  function chart(canvas, series, field, k, options) {
    const [c, w, h] = ctx(canvas);
    if (!w || !h) return;
    const L = 31,
      R = w - 15,
      T = 30,
      B = h - 22;
    const x = (i) => L + (i / C.end) * (R - L);
    const peak = Math.max(...series.on.map((a) => a[field]), ...series.off.map((a) => a[field]));
    const max = Math.max(1, Math.ceil(peak * 1.08));
    const y = (v) => B - ((B - T) * v) / max;
    c.font = "11px monospace";
    c.textAlign = "right";
    c.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const v = (max * i) / 4,
        yy = y(v);
      stroke(
        c,
        [
          [L, yy],
          [R, yy],
        ],
        "#27364a",
      );
      c.fillStyle = "#8196ae";
      if (i % 2 === 0) c.fillText(v.toString(), L - 9, yy);
    }
    c.textAlign = "center";
    for (let i = 0; i <= 12; i += w < 460 ? 3 : 2) {
      c.fillText(i + (i === 12 ? "s" : ""), x(i * 100), B + 15);
    }
    for (const [idx, label] of [
      [400, "冲击"],
      [700, "加载"],
    ]) {
      if (idx === 400 && !options.pulse) continue;
      const xx = x(idx);
      stroke(
        c,
        [
          [xx, T - 4],
          [xx, B],
        ],
        "#8296ad88",
        1,
        [3, 4],
      );
      c.fillStyle = "#afc2d7";
      c.font = "11px sans-serif";
      c.fillText(label, xx, 14);
    }
    for (const at of options.pulse ? options.extra : []) {
      const xx = x(Math.round(at * 100));
      stroke(
        c,
        [
          [xx, T],
          [xx, B],
        ],
        "#ffaf7370",
        1,
        [3, 3],
      );
      polygon(
        c,
        [
          [xx - 4, T - 6],
          [xx + 4, T - 6],
          [xx, T],
        ],
        amber,
      );
    }
    for (const name of ["off", "on"]) {
      const main = (name === "on") === options.integral;
      const color = name === "on" ? cyan : amber,
        set = series[name];
      const points = set.map((r, i) => [x(i), y(r[field])]);
      if (main) {
        const shade = c.createLinearGradient(0, T, 0, B);
        shade.addColorStop(0, color + "37");
        shade.addColorStop(1, color + "00");
        polygon(c, [[L, B], ...points, [R, B]], shade);
      }
      stroke(c, points, color + (main ? "ff" : "c5"), main ? 2 : 1.45, name === "off" ? [5, 4] : []);
    }
    stroke(
      c,
      [
        [x(k), T - 3],
        [x(k), B],
      ],
      "#deedfb93",
    );
    for (const name of ["off", "on"]) {
      disk(c, x(k), y(series[name][k][field]), 4.6, "#0a1520");
      disk(c, x(k), y(series[name][k][field]), 3.25, name === "on" ? cyan : amber);
    }
  }
  host.LabView = { scene, chart };
})(globalThis);
