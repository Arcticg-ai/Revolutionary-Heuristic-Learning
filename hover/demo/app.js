(() => {
  "use strict";
  const C = window.HoverLab,
    V = window.LabView;
  const $ = (id) => document.getElementById(id);
  const presets = Array.from(document.querySelectorAll(".presets button"));
  const angles = ["roll", "pitch", "yaw"].map($);
  const sliders = ["pulse", "loss", "bias"].map($);
  const stages = ["180° 倒悬", "90° 侧悬", "复合姿态", "自定义姿态"];
  const speeds = [1, 1.5, 2, 0.5];
  const defaults = () => [0.87, 0.42];
  let view = 0,
    showInstrument = false;
  let options = C.initial(),
    data = C.both(options);
  let camera = defaults(),
    preset = 0,
    speed = 0,
    k = 0,
    startAt = 0,
    started = 0;
  let playing = false,
    raf = 0,
    drag = null,
    full = false;
  const values = ["积分补偿", "瞬时误差", "变化率", "驱动估计", "限幅修正", "反馈输出"].map((title) => {
    const div = document.createElement("div");
    div.className = "term";
    div.innerHTML = "<span></span><b></b><div class='bar'><i></i></div>";
    div.firstChild.textContent = title;
    $("terms").append(div);
    return div;
  });
  function range(el) {
    el.style.setProperty("--pct", (100 * (+el.value - +el.min)) / (+el.max - +el.min) + "%");
  }
  function ui() {
    options.instrument = preset === 3 || showInstrument;
    options.profile = preset;
    options.view = view;
    $("hero").classList.toggle("custom", preset === 3);
    const help = options.instrument ? "复位视角" : "切换到机位 " + (2 - view);
    $("center").dataset.tip = help;
    $("center").setAttribute("aria-label", help);
    $("center").querySelector("span").textContent = "机位 " + (view + 1);
    document.querySelector(".dragTip").textContent = options.instrument
      ? "拖动旋转视角"
      : "左右拖动切换机位";
    $("display").querySelector("span").textContent = options.instrument ? "飞行器" : "姿态仪";
    $("display").setAttribute("aria-pressed", String(!!options.instrument));
    $("hero").classList.toggle("instrument", !!options.instrument);
    $("scene").setAttribute(
      "aria-label",
      options.instrument
        ? "三维姿态仪，圆环和箭头显示当前旋转方向"
        : "倾转旋翼飞行器回放，左右拖动切换机位",
    );
    $("sceneTitle").textContent = stages[preset];
    presets.forEach((btn, i) => btn.setAttribute("aria-pressed", String(preset === i)));
    angles.forEach((input, i) => (input.value = options.angles[i]));
    $("integral").checked = options.integral;
    sliders.forEach((input) => {
      input.value = options[input.id];
      range(input);
      input.parentNode.querySelector("output").textContent =
        (input.id === "bias" && +input.value > 0 ? "+" : "") + input.value + "%";
    });
    $("markers").replaceChildren();
    for (const event of options.pulse ? [4, 7, ...options.extra] : [7]) {
      const node = document.createElement("i");
      node.style.left = (100 * event) / C.length + "%";
      $("markers").append(node);
    }
  }
  function readout(row) {
    const j = $("channel").selectedIndex;
    $("units").textContent = (j < 3 ? "m/s²" : "rad/s²") + " · " + row.t.toFixed(2) + " s";
    const terms = [...row.terms[j], row.output[j]],
      scale = Math.max(0.0001, ...terms.map(Math.abs));
    values.forEach((div, i) => {
      const val = terms[i],
        v = Math.abs(val) < 0.00005 ? 0 : val;
      div.querySelector("b").textContent = (v > 0 ? "+" : "") + v.toFixed(4);
      const bar = div.querySelector("i");
      bar.style.left = 50 + 50 * Math.min(0, val / scale) + "%";
      bar.style.width = 50 * Math.abs(val / scale) + "%";
      bar.style.background = val >= 0 ? "var(--cyan)" : "var(--hot)";
    });
  }
  function draw() {
    const row = data.active[k];
    $("time").firstChild.textContent = row.t.toFixed(2);
    $("cursor").value = k;
    $("cursor").setAttribute("aria-valuetext", row.t.toFixed(2) + " 秒");
    range($("cursor"));
    $("phase").textContent = C.event(row.t, options);
    $("phase").parentNode.dataset.hot = String(row.impulse > 0 || (row.t >= 7 && row.t < 7.8));
    row.angles.forEach((a, j) => {
      if (j !== 1 && options.angles[j] === 180 && a < -90) a += 360;
      if (j !== 1 && options.angles[j] === -180 && a > 90) a -= 360;
      $(["r", "p", "y"][j]).textContent = (Math.abs(a) < 0.05 ? 0 : a).toFixed(1) + "°";
    });
    $("dist").textContent = row.distance.toFixed(2);
    $("angleValue").textContent = row.angle.toFixed(2);
    const replay = k > C.end - C.Hz;
    const busy = [4, ...options.extra].some((t) => Math.abs(t - (replay ? 9 : row.t)) < 0.44);
    $("kick").disabled = options.pulse === 0 || busy;
    const hint =
      options.pulse === 0
        ? "请先调高脉冲强度"
        : busy
          ? "请先移动时间轴"
          : replay
            ? "从第 9 秒施加冲击"
            : "施加一次冲击";
    if ($("kickLabel").textContent !== hint) $("kickLabel").textContent = hint;
    V.scene($("scene"), row, options, camera);
    V.chart($("distance"), data, "distance", k, options);
    V.chart($("angle"), data, "angle", k, options);
    readout(row);
  }
  function recompute() {
    data = C.both(options);
    ui();
    draw();
  }
  function tick(now) {
    if (!playing) return;
    // Wait for both halves of the chosen manoeuvre before starting the clock.
    if (!options.instrument && (window.FlightField.loading() || !window.Aircraft.ready())) {
      const wait = $("wait");
      if (window.Aircraft.failed()) {
        play(false);
        wait.hidden = false;
        wait.textContent = "画面加载失败，请刷新或切换至姿态仪";
        return;
      }
      wait.hidden = false;
      wait.textContent = "正在加载飞行画面…";
      started = now;
      startAt = k;
      raf = requestAnimationFrame(tick);
      return;
    }
    const next = C.clamp(startAt + Math.floor(((now - started) * speeds[speed] * C.Hz) / 1000), 0, C.end);
    if (k !== next) {
      k = next;
      draw();
    }
    if (k === C.end) play(false);
    else raf = requestAnimationFrame(tick);
  }
  function play(on) {
    cancelAnimationFrame(raf);
    playing = on;
    if (!on) draw();
    if (on && k === C.end) {
      k = 0;
      draw();
    }
    $("play")
      .querySelector("use")
      .setAttribute("href", on ? "#i-pause" : "#i-play");
    $("play").setAttribute("aria-label", on ? "暂停" : "播放");
    if (on) {
      started = performance.now();
      startAt = k;
      raf = requestAnimationFrame(tick);
    }
  }
  function seek(next) {
    play(false);
    k = C.clamp(Math.round(next), 0, C.end);
    draw();
  }
  function choose(i) {
    preset = i;
    if (i === 3) {
      play(false);
      ui();
      draw();
      angles[0].focus();
      angles[0].select();
      return;
    }
    options.angles = [...C.profiles[i]];
    options.extra = [];
    k = 0;
    recompute();
    play(true);
  }
  presets.forEach((item, i) => item.addEventListener("click", () => choose(i)));
  angles.forEach((input, i) => {
    input.addEventListener("change", () => {
      if (input.value === "") {
        ui();
        return;
      }
      const degrees = C.clamp(Math.round(input.valueAsNumber), +input.min, +input.max);
      if (!Number.isFinite(degrees)) {
        ui();
        return;
      }
      options.angles[i] = degrees;
      preset = 3;
      play(false);
      k = Math.max(340, k);
      recompute();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
  });
  sliders.forEach((el) =>
    el.addEventListener("input", () => {
      options[el.id] = +el.value;
      recompute();
    }),
  );
  $("integral").onchange = () => {
    options.integral = $("integral").checked;
    data.active = options.integral ? data.on : data.off;
    draw();
  };
  $("reset").onclick = () => {
    options = C.initial();
    showInstrument = false;
    view = 0;
    camera = defaults();
    speed = 0;
    $("speed").textContent = "1×";
    $("channel").selectedIndex = 3;
    choose(0);
  };
  $("kick").onclick = () => {
    if (options.pulse === 0) return;
    if (k > C.end - C.Hz) k = 9 * C.Hz;
    options.extra.push(k / C.Hz);
    recompute();
    play(true);
  };
  $("channel").onchange = () => readout(data.active[k]);
  $("cursor").oninput = () => seek(+$("cursor").value);
  $("play").onclick = () => play(!playing);
  $("rewind").onclick = () => seek(0);
  $("speed").onclick = () => {
    speed = (speed + 1) % speeds.length;
    $("speed").textContent = speeds[speed] + "×";
    if (playing) play(true);
  };
  for (const el of [$("angle"), $("distance")]) {
    const scrub = (e) => {
      const rect = el.getBoundingClientRect();
      seek((C.end * (e.clientX - rect.left - 31)) / (rect.width - 46));
    };
    el.addEventListener("pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      scrub(e);
    });
    el.addEventListener("pointermove", (e) => {
      if (el.hasPointerCapture(e.pointerId)) scrub(e);
    });
  }
  const scene = $("scene");
  window.addEventListener("aircraftframe", draw);
  window.addEventListener("platechange", draw);
  $("display").onclick = () => {
    showInstrument = !showInstrument;
    ui();
    draw();
  };
  scene.onpointerdown = (e) => {
    scene.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, ...camera];
  };
  scene.onpointermove = (e) => {
    if (!drag || !scene.hasPointerCapture(e.pointerId)) return;
    if (!options.instrument) {
      if (Math.abs(e.clientX - drag[0]) >= 42) {
        drag = null;
        changeView();
      }
      return;
    }
    camera = [
      drag[2] + (e.clientX - drag[0]) * 0.008,
      C.clamp(drag[3] + (e.clientY - drag[1]) * 0.007, -1.46, 1.46),
    ];
    V.scene(scene, data.active[k], options, camera);
  };
  scene.onlostpointercapture = () => {
    drag = null;
  };
  function changeView() {
    if (options.instrument) camera = defaults();
    else {
      view = 1 - view;
      ui();
    }
    draw();
  }
  $("center").onclick = changeView;
  function zoom() {
    full = !full;
    $("hero").classList.toggle("zoom", full);
    $("fullscreen").setAttribute("aria-pressed", String(full));
    const label = full ? "缩小视图" : "放大视图";
    $("fullscreen").setAttribute("aria-label", label);
    $("fullscreen").dataset.tip = label;
  }
  $("fullscreen").onclick = zoom;
  $("info").onclick = () => {
    play(false);
    $("about").showModal();
  };
  $("close").onclick = () => $("about").close();
  document.addEventListener("keydown", (e) => {
    if ($("about").open) return;
    if (e.key === "Escape" && full) zoom();
    if (["INPUT", "BUTTON", "SELECT", "A"].includes(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      play(!playing);
    }
    if (e.key === "ArrowLeft") seek(k - 10);
    if (e.key === "ArrowRight") seek(k + 10);
  });
  $("download").onclick = () => {
    const j = $("channel").selectedIndex;
    const fields =
      "source,time_s,roll_deg,pitch_deg,yaw_deg,integral_enabled,position_on_cm,position_off_cm,angle_on_deg,angle_off_deg,channel,integral,pose,rate,drive,clipping,output";
    const rows = data.active.map((r, index) =>
      [
        "synthetic",
        r.t.toFixed(2),
        ...r.angles,
        Number(options.integral),
        data.on[index].distance,
        data.off[index].distance,
        data.on[index].angle,
        data.off[index].angle,
        j,
        ...r.terms[j],
        r.output[j],
      ].join(","),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([[fields, ...rows].join("\n")], { type: "text/csv" }));
    a.download = "hover-lab-synthetic-" + j + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const observer = new ResizeObserver(() => draw());
  observer.observe($("hero"));
  observer.observe($("distance"));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) play(false);
  });
  ui();
  const params = new URLSearchParams(location.search);
  if (params.has("t") && Number.isFinite(+params.get("t"))) seek(+params.get("t") * C.Hz);
  else if (matchMedia("(prefers-reduced-motion: reduce)").matches) seek(460);
  else {
    draw();
    play(true);
  }
})();
