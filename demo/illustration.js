// Only flattened, pre-rendered RGBA frames are used for the exterior.
// The attitude instrument remains fully interactive for arbitrary rotations.
(function (host) {
  "use strict";
  const views = [
    [
      [43, 18],
      [-48, 27],
    ],
    [
      [37, 18],
      [-40, 24],
    ],
    [
      [32, 18],
      [-23, 25],
    ],
  ];
  const names = ["inverted", "side", "compound"];
  const width = 640,
    height = 460,
    columns = 6,
    perSheet = 48;
  const camera = (profile, view) => views[profile][view].map((a) => (a * Math.PI) / 180);
  const dot = (a, b) => a.reduce((s, n, i) => s + n * b[i], 0);

  // 12 frames at level, 72 through the manoeuvre, then a 12-frame rotor loop.
  function frameAt(t) {
    const n = Math.round(((t - 0.45) * 72) / 2.8);
    if (n < 0) return Math.max(0, n + 12);
    return n < 72 ? 12 + n : 84 + ((n - 72) % 12);
  }

  let active;
  function sheets(profile, view, index) {
    const prefix = "./demo/frames/" + names[profile] + "-" + (view + 1);
    if (active?.prefix === prefix) return active.images;
    const group = { prefix, images: [] };
    active = group;
    for (const sheet of [index, 1 - index]) {
      const image = new Image();
      group.images[sheet] = image;
      image.onload = image.onerror = () => {
        if (group === active) host.dispatchEvent(new Event("aircraftframe"));
      };
      image.src = prefix + "-" + (sheet + 1) + ".webp";
    }
    return group.images;
  }
  function draw(c, w, h, row, options, { right, up, dir }) {
    const frame = frameAt(row.t),
      index = Math.floor(frame / perSheet);
    const img = sheets(options.profile, options.view, index)[index];
    const compact = w < 645;
    const top = h < 315 ? 8 : compact ? 79 : 14;
    const base = h - (h < 315 ? 60 : compact ? 82 : 98);
    const room = Math.max(64, base - top);
    // Pull back slightly as the span turns vertical, keeping the feet in frame.
    const progress = Math.min(1, Math.max(0, (frame - 12) / 72));
    const fit = options.profile === 0 ? 1.1 + 0.22 * Math.cos(progress * Math.PI) ** 4 : 1.1;
    const size = Math.min(w * (options.profile === 2 ? 1.025 : 1.14), ((room * width) / height) * fit);
    const scale = size / width;
    const x = w * 0.5,
      y = (top + base) * 0.5;
    c.save();
    const light = c.createRadialGradient(x, y, 1, x, y, size * 0.63);
    light.addColorStop(0, "#315e78a6");
    light.addColorStop(1, "#25476100");
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    c.setLineDash([3, 6]);
    c.strokeStyle = "#8fc5ec4d";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x, base);
    c.moveTo(w * 0.04, y);
    c.lineTo(w * 0.96, y);
    c.stroke();
    c.setLineDash([]);
    const drift = row.pos.map((v) => v * size * 0.34);
    if (img.complete && img.naturalWidth === columns * width && img.naturalHeight === height * 8) {
      c.save();
      c.translate(x + dot(drift, right), y - dot(drift, up));
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
      const n = frame % perSheet;
      c.drawImage(
        img,
        (n % columns) * width,
        Math.floor(n / columns) * height,
        width,
        height,
        -size / 2,
        (-height * scale) / 2,
        size,
        height * scale,
      );
      c.restore();
    } else {
      c.textAlign = "center";
      c.fillStyle = "#b1cfe3";
      c.font = "14px sans-serif";
      c.fillText(img.complete ? "画面文件缺失，请完整解压项目或切换至姿态仪" : "正在加载飞行器…", x, y);
    }
    if (row.impulse > 0) {
      c.beginPath();
      c.ellipse(x, y, size * 0.46, room * 0.45, 0, 0, 2 * Math.PI);
      c.strokeStyle = "rgba(255,169,88," + row.impulse + ")";
      c.lineWidth = 2;
      c.stroke();
    }
    if (w > 590 && h > 330) {
      // The axes follow the current numerical solution, including perturbations.
      c.font = "bold 11px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const axes = host.HoverLab.frame(row.q).map((v, i) => ({
        x: dot(v, right),
        y: -dot(v, up),
        z: dot(v, dir),
        i,
      }));
      axes.sort((a, b) => a.z - b.z);
      for (const a of axes) {
        c.strokeStyle = c.fillStyle = ["#ff9966", "#7eeaff", "#5df4c4"][a.i];
        c.lineWidth = 1.65;
        c.beginPath();
        c.moveTo(57, h - 52);
        c.lineTo(57 + 29 * a.x, h - 52 + 29 * a.y);
        c.stroke();
        c.fillText("XYZ"[a.i], 57 + 40 * a.x, h - 52 + 40 * a.y);
      }
    }
    c.restore();
  }
  const api = { frameAt, camera, draw };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else host.Aircraft = api;
})(globalThis);
