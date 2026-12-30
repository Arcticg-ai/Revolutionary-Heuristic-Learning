// A hand-drawn, rescalable exterior illustration. All lengths are artboard
// spacings. The curves, highlights and blade motion are illustrative only.
(function (host) {
  "use strict";
  const tau = Math.PI * 2;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, n) => [a[0] * n, a[1] * n, a[2] * n];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const offset = (p, u, t) => add(p, scale(u, t));
  const blend = (a, b, t) => add(scale(a, 1 - t), scale(b, t));
  const spin = (u, v, t) => add(scale(u, Math.cos(t)), scale(v, Math.sin(t)));
  const porcelain = ["#4c657c", "#879eb2", "#d8e6ee", "#ffffff", "#b0cadc"];
  const enamel = ["#024259", "#007590", "#04bace", "#67fbff", "#0cafca"];
  const slate = ["#101f30", "#233e57", "#51738b", "#90a5b4", "#43637e"];
  const sunset = ["#aa390c", "#ef640e", "#ff9519", "#ffd37a", "#ff9621"];

  host.drawExterior = function (c, w, h, row, { right, up, dir }) {
    const project = (v) => [dot(v, right), -dot(v, up), dot(v, dir)];
    const [X, Y, Z] = host.HoverLab.frame(row.q).map(project);
    const at = (x, y, z = 0) => add(scale(X, x), add(scale(Y, y), scale(Z, z)));
    const small = w < 570;
    const top = h < 305 ? 10 : w < 710 ? 80 : 21;
    const bottom = h - (h < 305 ? 64 : small ? 84 : 105);
    const region = Math.max(60, bottom - top),
      mid = (bottom + top) * 0.5;
    const drift = project(row.pos);
    const roll = (row.angles[0] * Math.PI) / 180;
    const lift = spin(Z, Y, roll),
      side = spin(Y, Z, -roll);
    // Fit the swept discs, bows and feet, independent of the blade phase.
    function extent(i) {
      const x = X[i],
        y = Y[i],
        z = Z[i];
      const lateral = Math.abs(8 * x + z) + 137 * Math.abs(y);
      return Math.max(
        108,
        Math.abs(-204 * x + 16 * z) + 61 * Math.hypot(x, y),
        lateral + Math.abs(lift[i]) * 16 + 67 * Math.hypot(x, side[i]),
        lateral + 78 * Math.abs(x) + 8,
        Math.abs(-90 * x - 100 * z) + 16 * Math.abs(y) + 5,
        Math.abs(64 * x - 100 * z) + 75 * Math.abs(y) + 16 * Math.abs(x) + 8 * Math.abs(y) + 5,
      );
    }
    const zoom = Math.max(0.1, Math.min(region / (2 * extent(1)), (w * 0.455) / extent(0)));
    const center = [w * 0.5, mid];
    const ox = center[0] + drift[0] * zoom * 120,
      oy = center[1] + drift[1] * zoom * 120;
    c.save();
    // Lock the world-space marker to the display, independent of the orbit view.
    c.save();
    c.translate(...center);
    const reach = Math.min(w * 0.38, region * 0.45);
    const bg = c.createRadialGradient(0, 0, 0, 0, 0, reach * 1.9);
    bg.addColorStop(0, "#44779945");
    bg.addColorStop(1, "#10375600");
    c.fillStyle = bg;
    c.fillRect(-w, -h, w * 2, h * 2);
    c.setLineDash([3, 6]);
    c.strokeStyle = "#7aadd546";
    c.beginPath();
    c.moveTo(-w * 0.46, 0);
    c.lineTo(w * 0.46, 0);
    c.moveTo(0, -region * 0.45);
    c.lineTo(0, region * 0.47);
    c.stroke();
    c.setLineDash([]);
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 14; i++) {
        const a = (i - 7) * 0.049 + (sign < 0 ? Math.PI : 0);
        const r = Math.min(w * 0.405, region * 0.99);
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(r * Math.cos(a), r * Math.sin(a));
        c.lineTo((r - (i % 7 === 0 ? 11 : 4)) * Math.cos(a), (r - (i % 7 === 0 ? 11 : 4)) * Math.sin(a));
        c.strokeStyle = i === 7 ? "#b3e2fbad" : "#8fb6d459";
        c.stroke();
      }
    }
    if (row.impulse > 0) {
      c.strokeStyle = "rgba(255,174,98," + row.impulse + ")";
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, 0, reach * (1.5 + 0.4 * row.impulse), reach, 0, 0, tau);
      c.stroke();
    }
    c.restore();
    c.translate(ox, oy);
    c.scale(zoom, zoom);
    c.lineJoin = "round";
    c.lineCap = "round";
    const layers = [];
    const paint = (z, fn) => layers.push({ z, fn });
    const ramp = (from, to, colors) => {
      const g = c.createLinearGradient(from[0], from[1], to[0], to[1]);
      colors.forEach((a, i) => g.addColorStop(i / (colors.length - 1), a));
      return g;
    };
    function line(a, b, color, width) {
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    function polygon(pts, fill, edge, width = 0.65) {
      c.beginPath();
      pts.forEach((p) => c.lineTo(p[0], p[1]));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = width;
        c.stroke();
      }
    }
    function bead(p, r, colors) {
      const g = c.createRadialGradient(p[0] - r * 0.23, p[1] - r * 0.43, 0.1, p[0], p[1], r);
      [colors[3], colors[2], colors[1], colors[0]].forEach((v, i) => g.addColorStop(i / 3, v));
      c.fillStyle = g;
      c.beginPath();
      c.arc(p[0], p[1], r, 0, tau);
      c.fill();
    }
    function tube(a, b, width, colors) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      if (len < 0.1) {
        bead(a, width * 0.5, colors);
        return;
      }
      const d = ((dx - 0.4 * dy < 0 ? -1 : 1) * width * 0.5) / len,
        normal = [-dy * d, dx * d, 0];
      line(a, b, ramp(add(a, normal), offset(a, normal, -1), colors), width);
    }
    function strand(a, b, width, colors, layer = 0) {
      const count = Math.ceil(Math.hypot(...add(a, scale(b, -1))) / 14);
      for (let i = 0; i < count; i++) {
        const p = blend(a, b, i / count),
          q = blend(a, b, (i + 1) / count);
        paint((p[2] + q[2]) / 2 + layer, () => tube(p, q, width, colors));
      }
    }
    // The cabin is one opaque fairing with a continuous dark belt. No openings.
    function shell() {
      const outline = [
        [-81, -10],
        [-48, -31],
        [10, -42],
        [41, -33],
        [65, -13],
        [65, 13],
        [41, 33],
        [10, 42],
        [-48, 31],
        [-81, 10],
      ];
      const rim = (z, s) => outline.map(([x, y]) => at(x * s, y * s, z));
      const waist = rim(0, 1);
      function band(z1, s1, z2, s2, palette) {
        const from = rim(z1, s1),
          to = rim(z2, s2);
        for (let i = 0; i < waist.length; i++) {
          const j = (i + 1) % waist.length,
            a = from[i],
            b = from[j],
            d = to[i],
            e = to[j];
          const facing = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
          if (facing > 0) continue;
          const tint = Math.max(0, a[2] + b[2]) / 132;
          const color = palette[Math.min(palette.length - 1, Math.floor(tint * palette.length))];
          const start = blend(a, b, 0.5),
            end = blend(d, e, 0.5);
          polygon([a, b, e, d], ramp(start, end, [color, palette[1]]), color, 1.05);
        }
      }
      const upper = Z[2] > 0;
      const plates = [
        [-22, 0.68, -15, 0.94, ["#5b718a", "#9fb5c7", "#c8d4e3"]],
        [-15, 0.94, -6, 0.99, ["#95adc3", "#d0dfe9", "#f5fbff"]],
        [-6, 0.99, 4, 1, ["#112235", "#23394c", "#465d71"]],
        [4, 1, 12, 0.94, ["#9fb5c7", "#dce8f3", "#f4faff"]],
        [12, 0.94, 18, 0.76, ["#b6c9d3", "#fcfeff", "#d5edff"]],
      ];
      const far = rim(upper ? -22 : 18, upper ? 0.68 : 0.76);
      polygon(far, "#647f95");
      if (!upper) plates.reverse();
      plates.forEach((args) => band(...args));
      const z = upper ? 18 : -22;
      const near = rim(z, upper ? 0.76 : 0.68);
      polygon(
        near,
        ramp(
          near[0],
          near[5],
          upper ? ["#90aec4", "#effbff", "#fbfeff"] : ["#51718d", "#94afc6", "#ccdae5"],
        ),
        "#e7f6ffb3",
      );
      const here = (x, y) => at(x, y, z);
      const mask = [
        [-49, -4],
        [-25, -12],
        [20, -12],
        [35, -4],
        [35, 4],
        [20, 12],
        [-25, 12],
        [-49, 4],
      ].map((p) => here(...p));
      polygon(mask, ramp(mask[0], mask[4], ["#2a4054", "#54778a", "#102739"]), "#c4e7f4", 1);
      line(here(-35, 0), here(-11, 0), "#37e7e4", 2.3);
      if (upper) {
        const a = here(12, 0),
          b = here(24, 0);
        tube(a, b, 17, slate);
        tube(offset(a, Z, 4), offset(b, Z, 4), 16, sunset);
      } else {
        line(here(5, -5), here(18, -5), "#93adbe", 2);
        line(here(5, 0), here(18, 0), "#93adbe", 2);
        line(here(5, 5), here(18, 5), "#93adbe", 2);
      }
      const tip = at(63, 0, 0);
      if (tip[2] > 0) {
        tube(at(62, -7), at(62, 7), 4, sunset);
      }
    }
    paint(0, shell);
    // Three splayed supports, with capped feet.
    for (const sign of [-1, 0, 1]) {
      const a = sign ? at(28, sign * 25, -13) : at(-49, 0, -10);
      const b = sign ? at(64, sign * 75, -100) : at(-90, 0, -100);
      strand(a, b, 5.4, porcelain, -4);
      strand(blend(a, b, 0.83), b, 6.6, slate, -3);
      const foot = sign ? spin(X, Y, -sign * 0.51) : Y;
      paint(b[2] + 1, () => {
        tube(offset(b, foot, -15), offset(b, foot, 15), 7.5, slate);
        for (const s of [-1, 1]) tube(offset(b, foot, s * 11), offset(b, foot, s * 16), 8.4, porcelain);
      });
    }
    // Blade silhouettes and translucent motion streaks use the playback clock.
    function rotor(p, u, v, r, angle, warm) {
      const tone = warm ? "#ff8b27" : "#45f7ff";
      const pale = warm ? "#ffce78" : "#d3ffff";
      const dark = warm ? "#c95114" : "#058398";
      const edge = warm ? "#ffb047" : "#57eaf5";
      const pos = (a, q = 1) => offset(p, spin(u, v, a), q * r);
      const ring = Array.from({ length: 81 }, (_, i) => pos((i * tau) / 80));
      paint(p[2] - 0.4, () => {
        polygon(ring, tone + "0c", edge + "50", 0.82);
        for (const side of [0, Math.PI]) {
          for (let j = 0; j < 9; j++) {
            const t = angle + side - j * 0.084;
            const section = [pos(t, 0.34), pos(t, 1), pos(t - 0.085, 1), pos(t - 0.085, 0.34)];
            polygon(
              section,
              tone +
                Math.round(36 * (1 - j / 9))
                  .toString(16)
                  .padStart(2, "0"),
            );
            line(pos(t, 0.987), pos(t - 0.085, 0.987), edge + "8a", 1.2);
          }
        }
      });
      for (const turn of [angle, angle + Math.PI]) {
        const d = spin(u, v, turn),
          f = spin(u, v, turn + Math.PI / 2);
        const blade = (t, s) => offset(offset(p, d, t * r), f, s * r);
        const start = blade(0.04, 0),
          end = blade(1, 0);
        paint(blade(0.5, 0)[2] + 0.3, () => {
          const outline = [
            [0.04, -0.022],
            [0.25, -0.032],
            [0.58, -0.079],
            [0.94, -0.071],
            [1, -0.05],
            [0.988, 0.005],
            [0.79, 0.049],
            [0.57, 0.062],
            [0.22, 0.024],
            [0.04, 0.02],
          ];
          polygon(
            outline.map((x) => blade(...x)),
            ramp(start, end, [dark, tone, tone, pale]),
            tone,
            0.76,
          );
          line(blade(0.22, 0.02), blade(0.63, 0.045), pale, 0.9);
          line(blade(0.88, -0.063), blade(0.89, 0.014), "#f9faf6", 2);
        });
      }
      paint(p[2] + 4, () => bead(p, 5.2, warm ? sunset : enamel));
    }
    const phase = row.t * tau * 1.72;
    for (const sign of [-1, 1]) {
      const p = at(8, sign * 137, 1);
      const bow = (t) => add(p, add(scale(X, 78 * Math.sin(t)), scale(Y, -sign * 78 * Math.cos(t))));
      const endA = bow(-Math.PI / 2),
        endB = bow(Math.PI / 2);
      strand(at(8, sign * 29), bow(0), 12.5, slate);
      strand(at(8, sign * 44), bow(0), 14, enamel);
      strand(endA, endB, 6.4, porcelain);
      for (let i = 0; i < 52; i++) {
        const a = bow(Math.PI * (i / 52 - 0.5)),
          b = bow(Math.PI * ((i + 1) / 52 - 0.5));
        paint((a[2] + b[2]) * 0.5, () => {
          tube(a, b, 13, ["#003c55", "#03657f", "#039cb1", "#12c9d6", "#70f8f9", "#02a7b8"]);
        });
      }
      for (const end of [endA, endB])
        paint(end[2] + 3, () => {
          tube(offset(end, Y, -4), offset(end, Y, 4), 13, enamel);
          bead(end, 3.8, porcelain);
        });
      paint(p[2] + 1, () => {
        tube(offset(p, lift, -9), offset(p, lift, 9), 16, porcelain);
        tube(offset(p, lift, -2), offset(p, lift, 2), 16.6, slate);
      });
      rotor(offset(p, lift, 16), X, side, 66, phase + sign * 0.81, false);
      rotor(offset(p, lift, -16), X, side, 66, -phase + sign * 1.28, true);
    }
    const rear = at(-204, 0, 3);
    strand(at(-55, 0, 1), rear, 6, porcelain);
    strand(at(-69, 0, 1), at(-85, 0, 1), 8.4, slate);
    paint(rear[2] + 0.1, () => tube(offset(rear, Z, -4), offset(rear, Z, 7), 14, porcelain));
    rotor(offset(rear, Z, 13), X, Y, 60, phase * 1.31 + 0.3, true);
    layers.sort((a, b) => a.z - b.z).forEach((layer) => layer.fn());
    c.restore();

    // A small orientation key stays legible when the craft is edge-on.
    if (w > 590 && h > 330) {
      const p = [56, h - 51, 0];
      c.save();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "bold 11px monospace";
      [X, Y, Z]
        .map((dir, i) => ({ dir, i }))
        .sort((a, b) => a.dir[2] - b.dir[2])
        .forEach(({ dir, i }) => {
          const color = ["#ff946d", "#b8a4ff", "#55e5d4"][i];
          const end = offset(p, dir, 29),
            label = offset(p, dir, 40);
          line(p, end, color, 1.7);
          c.fillStyle = color;
          c.fillText("XYZ"[i], label[0], label[1]);
        });
      c.restore();
    }
  };
})(globalThis);
