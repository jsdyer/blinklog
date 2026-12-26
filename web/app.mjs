import { config } from "./config.mjs";
import { trace, intervals, matches } from "./model.mjs";

("use strict");
const $ = (s) => document.getElementById(s),
  v = $("video"),
  bar = $("scrub"),
  chart = $("chart"),
  file = $("file");
const palette = ["#94f5cc", "#ffb46b", "#97c6ff"],
  names = ["A", "B", "C"];
let mode = "modem",
  samples = [],
  tracks = [],
  points = [],
  url = null,
  task = 0,
  timer = null,
  scanning = false,
  duration = 15,
  plotDim = null;
const show = (id, str) => {
  $(id).textContent = str;
};
const roundsec = (n) => n.toFixed(1) + " s";
function circles(container, x, y, c) {
  $(container).insertAdjacentHTML(
    "beforeend",
    '<g transform="translate(' +
      x +
      " " +
      y +
      ')"><circle r="9" fill="#071b22" stroke="#4a6366"/><g fill="' +
      c +
      '" class="lit"><circle r="12" filter="url(#glow)" opacity=".86"/><circle r="6"/><circle r="2.6" fill="#fffadf"/></g></g>',
  );
}
[144, 250, 356].forEach((x, i) => circles("leds", x, 129, palette[i]));
circles("beacons", 125, 68, "#ff4a43");
circles("beacons", 358, 113, "#73ffb3");
function statusLine(s, err = false) {
  show("status", s);
  $("status").classList.toggle("error", err);
}
function stop() {
  clearInterval(timer);
  timer = null;
  v.pause();
  show("play", "Play");
}
function viewTime(t) {
  const n = Math.max(0, Math.min(+bar.max, t));
  bar.value = n;
  show("time", roundsec(n));
  const idx = Math.min(samples.length - 1, Math.round(n * 10));
  if (idx < 0 || !tracks.length) return;
  let states = tracks.map((tr, j) =>
    tr.flat ? "steady" : samples[idx][j] >= tr.cut ? "bright" : "dim",
  );
  show("reading", states.map((s, j) => tracks[j].label + " " + s).join(" · "));
  if (mode !== "local")
    $(mode)
      .querySelectorAll(".lit")
      .forEach(
        (g, i) =>
          (g.style.opacity =
            states[i] === "bright" ||
            (states[i] === "steady" && samples[idx][i] >= 128)
              ? 1
              : 0),
      );
  draw();
}
function clearRead() {
  $("aim").hidden = true;
  $("filters").hidden = true;
  $("changes").hidden = true;
  show("matchStatus", "");
  samples = [];
  tracks = [];
  $("csv").hidden = $("plot").hidden = true;
  show("reading", "");
}
function readTracks(labels) {
  tracks = labels.map((label, j) => {
    return {
      label,
      ...trace(samples, j),
      color: mode === "coast" ? ["#ff7b6b", palette[0]][j] : palette[j],
    };
  });
  $("plot").hidden = $("csv").hidden = false;
}
function draw() {
  if (!samples.length || !tracks.length) return;
  const w = chart.parentNode.clientWidth,
    h = tracks.length * 40 + 24,
    d = window.devicePixelRatio || 1;
  if (w < 10) return;
  if (chart.width !== Math.round(w * d) || chart.height !== Math.round(h * d)) {
    chart.width = Math.round(w * d);
    chart.height = Math.round(h * d);
    chart.parentNode.style.height = h + "px";
  }
  const c = chart.getContext("2d");
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  const x0 = mode === "local" ? 28 : 69,
    pw = w - x0 - 15,
    end = samples.length / 10;
  plotDim = { x0, pw, end };
  c.font = "12px monospace";
  c.textBaseline = "middle";
  const steps = w < 410 ? 3 : 5;
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (pw * i) / steps;
    c.fillStyle = "#345056";
    c.fillRect(x, 0, 1, h - 22);
    c.fillStyle = "#c1d7d6";
    c.textAlign = "center";
    c.fillText(((end * i) / steps).toFixed(1), x, h - 10);
  }
  c.textAlign = "left";
  tracks.forEach((tr, j) => {
    const y = j * 40 + 19;
    c.fillStyle = tr.color;
    c.fillText(tr.label, 1, y);
    c.beginPath();
    samples.forEach((row, i) => {
      const x = x0 + (i * pw) / samples.length,
        yy = y + 12 - (row[j] / 255) * 24;
      if (i === 0) c.moveTo(x, yy);
      else c.lineTo(x, yy);
    });
    c.lineTo(x0 + pw, y + 12 - (samples[samples.length - 1][j] / 255) * 24);
    c.lineWidth = 2;
    c.strokeStyle = tr.color;
    c.stroke();
    if (!tr.flat) {
      c.setLineDash([2, 5]);
      c.lineWidth = 0.7;
      c.strokeStyle = "#95b4bc";
      c.beginPath();
      const yy = y + 12 - (tr.cut / 255) * 24;
      c.moveTo(x0, yy);
      c.lineTo(x0 + pw, yy);
      c.stroke();
      c.setLineDash([]);
    }
  });
  c.fillStyle = "#fff9cf";
  c.fillRect(x0 + (pw * Number(bar.value)) / end - 1, 0, 2, h - 22);
}
function seekUser(t) {
  if (scanning) return;
  stop();
  viewTime(t);
  if (mode === "local" && v.readyState >= 1) v.currentTime = +bar.value;
}
bar.oninput = () => seekUser(+bar.value);
chart.onclick = (e) => {
  if (plotDim)
    seekUser(
      ((e.clientX - chart.getBoundingClientRect().left - plotDim.x0) *
        plotDim.end) /
        plotDim.pw,
    );
};
window.addEventListener("resize", draw);
function change(to) {
  ++task;
  stop();
  scanning = false;
  if (url) {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
    url = null;
  }
  mode = to;
  points = [];
  $("pins").replaceChildren();
  clearRead();
  for (let id of ["modem", "coast"])
    $(id).toggleAttribute("hidden", mode !== id);
  $("movie").hidden = $("opts").hidden = mode !== "local";
  document
    .querySelectorAll("#modes button")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.mode || "local") === mode),
      ),
    );
  $("play").disabled = bar.disabled = mode === "local";
  if (mode === "local") {
    show("eyebrow", "Your video · On this device");
    show("answer", "Choose a light to measure.");
    show(
      "desc",
      "Move the slider until the light is visible. Tap its centre on the video. Repeat for up to three fixed points, then press Measure.",
    );
    localNote([]);
    statusLine("Opening video…");
    show("time", "0.0 s");
    bar.value = 0;
    show("scan", "Measure");
    controls();
    return;
  }
  const modem = to === "modem";
  duration = modem ? 15 : 20;
  bar.max = duration - 0.1;
  for (let i = 0; i < duration * 10; i++) {
    let values = modem
      ? [true, i < 32 || i >= 90, i < 47 || i >= 119]
      : [i % 50 < 15, i % 30 < 10];
    samples.push(
      values.map(
        (b, j) => (b ? 224 : 17) + Math.round(6 * Math.sin(i * 1.47 + j * 3.5)),
      ),
    );
  }
  readTracks(modem ? ["Power", "Fibre", "Internet"] : ["Point", "Wharf"]);
  show(
    "eyebrow",
    modem ? "Which went dark first?" : "Two lights · Two rhythms",
  );
  show(
    "answer",
    modem
      ? "Fibre went dark 1.5 s before Internet."
      : "Three seconds at the wharf. Five at the point.",
  );
  show(
    "desc",
    modem
      ? "Power stayed steady. Fibre dimmed at 3.2 s and Internet followed at 4.7 s. The order is a useful clue for support. It cannot prove the cause."
      : "The wharf light is green for 1 second. The point is red for 1.5 seconds. Start them together and they light up together again at 15 seconds.",
  );
  statusLine(
    "Play or scrub the example. To measure something real, open a short, steady video and tap a light.",
  );
  show(
    "footnote",
    modem
      ? "This is a simulated outage. A future version could compare your readings with a wired computer’s connection log."
      : "Timing model based on Lightkeeper records 486 and 487. Many lights share a rhythm. For education only, never for navigation.",
  );
  viewTime(modem ? 3.8 : 0);
  rebuild();
}
document
  .querySelectorAll("[data-mode]")
  .forEach((b) => (b.onclick = () => change(b.dataset.mode)));
$("play").onclick = () => {
  if (timer || !v.paused) {
    stop();
    return;
  }
  if (
    +bar.value >= +bar.max - 0.01 ||
    (mode === "modem" && +bar.value === 3.8)
  ) {
    viewTime(0);
    if (mode === "local") v.currentTime = 0;
  }
  show("play", "Pause");
  if (mode === "local") {
    v.play().catch(() => {
      stop();
      statusLine("Playback failed. Try another browser-supported clip.", true);
    });
    return;
  }
  timer = setInterval(() => {
    const t = +bar.value + 0.1;
    viewTime(t);
    if (t >= +bar.max - 0.001) stop();
  }, 100);
};
v.ontimeupdate = () => {
  if (mode === "local" && !scanning && !v.paused) {
    viewTime(v.currentTime);
    if (v.currentTime >= duration) stop();
  }
};
v.onended = () => {
  if (!scanning) {
    stop();
    viewTime(+bar.max);
  }
};
$("pick").onclick = () => {
  stop();
  file.value = "";
  file.click();
};
file.onchange = () => {
  if (!file.files.length) return;
  change("local");
  url = URL.createObjectURL(file.files[0]);
  v.src = url;
  v.load();
};
v.onerror = () => {
  if (mode !== "local" || !url) return;
  statusLine(
    "This browser could not decode the video. Try a short MP4 or WebM.",
    true,
  );
};
v.onloadeddata = () => {
  if (mode !== "local") return;
  if (!Number.isFinite(v.duration) || v.duration < 0.5 || !v.videoWidth) {
    statusLine(
      "Choose a clip with a known duration of at least half a second.",
      true,
    );
    return;
  }
  duration = Math.min(+$("length").value, v.duration);
  bar.max = (Math.ceil(duration * 10) - 1) / 10;
  bar.value = 0;
  $("play").disabled = bar.disabled = false;
  controls();
  viewTime(0);
};
function localNote(traces) {
  const found = [];
  for (const t of traces) {
    if (t.up.length < 3) continue;
    const pairs = [];
    for (let i = 0; i < t.up.length - 1; i++) {
      const fall = t.down.find((x) => x > t.up[i] && x < t.up[i + 1]);
      if (fall != null) pairs.push([fall - t.up[i], t.up[i + 1] - t.up[i]]);
    }
    if (pairs.length >= 2)
      for (const [on, period, location] of config.examples) {
        if (
          pairs.every(
            (pair) =>
              Math.abs(pair[0] - on) <= 0.201 &&
              Math.abs(pair[1] - period) <= 0.201,
          )
        )
          found.push(
            t.label +
              " has timing similar to " +
              location +
              " (" +
              period +
              " s).",
          );
      }
  }
  show(
    "footnote",
    found.length
      ? found.join(" ") +
          " Many lights share a rhythm. This timing comparison cannot identify a light. Never use it for navigation."
      : "The clip stays on your device. Keep the camera still. Motion and exposure changes can look like flashes.",
  );
}
function controls() {
  $("scan").disabled = !points.length;
  $("undo").disabled = !points.length || scanning;
  if (v.readyState >= 1)
    statusLine(
      points.length +
        " of 3 points selected · " +
        roundsec(duration) +
        " to sample.",
    );
}
function mark() {
  clearRead();
  localNote([]);
  $("pins").innerHTML = points
    .map(
      (p, j) =>
        '<span class="pin" style="left:' +
        p.x * 100 +
        "%;top:" +
        p.y * 100 +
        "%;color:" +
        palette[j] +
        '"><b>' +
        names[j] +
        "</b></span>",
    )
    .join("");
  controls();
  show(
    "answer",
    points.length
      ? "Ready to measure " +
          points.length +
          " light" +
          (points.length === 1 ? "" : "s") +
          "."
      : "Choose a light to measure.",
  );
  show(
    "desc",
    "Select up to three stationary lights on the frame. Measure from the start of the clip, even if you chose the points later.",
  );
}
v.onclick = (e) => {
  if (scanning || points.length >= 3 || bar.disabled) return;
  stop();
  const b = v.getBoundingClientRect();
  points.push({
    x: (e.clientX - b.x) / b.width,
    y: (e.clientY - b.y) / b.height,
  });
  mark();
};
$("undo").onclick = () => {
  points.pop();
  mark();
};
$("reset").onclick = () => change("modem");
function getFrame(t) {
  return new Promise((resolve, reject) => {
    const clean = () => {
      clearTimeout(watch);
      v.removeEventListener("seeked", done);
      v.removeEventListener("error", fail);
    };
    const done = () => {
      clean();
      resolve();
    };
    const fail = () => {
      clean();
      reject(new Error("Seek failed"));
    };
    const watch = setTimeout(fail, 5000);
    v.addEventListener("seeked", done);
    v.addEventListener("error", fail);
    if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - t) < 0.0001)
      done();
    else v.currentTime = t;
  });
}
function unlock() {
  scanning = false;
  bar.disabled = $("play").disabled = false;
  show("scan", "Measure");
  controls();
}
$("scan").onclick = async () => {
  if (scanning) {
    ++task;
    unlock();
    mark();
    statusLine("Measurement stopped. Adjust the points or try again.");
    return;
  }
  const id = ++task;
  stop();
  clearRead();
  scanning = bar.disabled = $("play").disabled = $("undo").disabled = true;
  localNote([]);
  show("scan", "Stop");
  show("answer", "Measuring brightness…");
  show("desc", "The video stays on your device. You can stop at any time.");
  const canvas = document.createElement("canvas"),
    side = Math.max(3, Math.round(Math.min(v.videoWidth, v.videoHeight) / 110));
  canvas.width = canvas.height = side;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const n = Math.ceil(duration * 10);
  let rows = [];
  try {
    for (let i = 0; i < n; i++) {
      await getFrame(i / 10);
      if (id !== task) return;
      rows.push(
        points.map((p) => {
          const x = Math.max(
              0,
              Math.min(
                v.videoWidth - side,
                Math.round(p.x * v.videoWidth - side / 2),
              ),
            ),
            y = Math.max(
              0,
              Math.min(
                v.videoHeight - side,
                Math.round(p.y * v.videoHeight - side / 2),
              ),
            );
          g.drawImage(v, x, y, side, side, 0, 0, side, side);
          const data = g.getImageData(0, 0, side, side).data,
            values = [];
          for (let a = 0; a < data.length; a += 4)
            values.push(Math.max(data[a], data[a + 1], data[a + 2]));
          values.sort((a, b) => b - a);
          const take = Math.ceil(values.length / 4);
          return Math.round(
            values.slice(0, take).reduce((a, b) => a + b, 0) / take,
          );
        }),
      );
      if (i % 4 === 0) {
        bar.value = i / 10;
        show("time", roundsec(i / 10));
        statusLine("Measuring " + (i + 1) + " of " + n + " frames…");
      }
    }
    if (id !== task) return;
    samples = rows;
    readTracks(names.slice(0, points.length));
    localNote(tracks);
    unlock();
    rebuild();
    const dim = tracks
      .filter((a) => a.down.length)
      .sort((a, b) => a.down[0] - b.down[0]);
    const allUp = tracks.reduce((sum, a) => sum + a.up.length, 0);
    const first = dim.length
      ? dim
          .filter((a) => a.down[0] === dim[0].down[0])
          .map((a) => a.label)
          .join(" + ")
      : "";
    show(
      "answer",
      dim.length && tracks.length > 1
        ? "First dimming at " + roundsec(dim[0].down[0]) + " on " + first + "."
        : allUp
          ? allUp + " brightening event" + (allUp === 1 ? "" : "s") + "."
          : dim.length
            ? "First dimming at " + roundsec(dim[0].down[0]) + "."
            : "No clear transitions.",
    );
    show(
      "desc",
      tracks
        .map(
          (tr) =>
            tr.label +
            " — " +
            (tr.flat
              ? "little change"
              : tr.up.length +
                " rises, " +
                tr.down.length +
                " falls" +
                (tr.median
                  ? ", median time between rises " + roundsec(tr.median)
                  : "")) +
            ".",
        )
        .join(" "),
    );
    statusLine(n + " samples per point. Scrub to inspect the changes.");
    seekUser(0);
  } catch (e) {
    if (id === task) {
      unlock();
      mark();
      statusLine(
        "Could not seek through this video. Try a different clip or browser.",
        true,
      );
    }
  }
};
$("csv").onclick = () => {
  const rows = [
    [
      "seconds",
      ...tracks.flatMap((tr) => [tr.label + "_peak_mean", tr.label + "_state"]),
    ].join(","),
  ];
  samples.forEach((r, i) =>
    rows.push(
      [
        (i / 10).toFixed(1),
        ...r.flatMap((x, k) => [
          x,
          tracks[k].flat ? "steady" : x >= tracks[k].cut ? "bright" : "dim",
        ]),
      ].join(","),
    ),
  );
  const link = document.createElement("a"),
    obj = URL.createObjectURL(
      new Blob([rows.join("\r\n") + "\r\n"], { type: "text/csv" }),
    );
  link.href = obj;
  link.download = "Blink-Log-" + mode + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(obj), 5000);
};
let aimX = 0.5,
  aimY = 0.5,
  db,
  limit = config.pageSize;
function aim() {
  $("aim").hidden = false;
  $("aim").style.left = aimX * 100 + "%";
  $("aim").style.top = aimY * 100 + "%";
}
v.onblur = () => {
  $("aim").hidden = true;
};
v.onkeydown = (e) => {
  if (scanning || bar.disabled || points.length >= 3) return;
  const step = e.shiftKey ? 0.05 : 0.005;
  if (e.key === "Enter") {
    e.preventDefault();
    stop();
    points.push({ x: aimX, y: aimY });
    mark();
    return;
  }
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
    return;
  e.preventDefault();
  aimX = Math.min(
    1,
    Math.max(
      0,
      aimX + ((e.key === "ArrowRight") - (e.key === "ArrowLeft")) * step,
    ),
  );
  aimY = Math.min(
    1,
    Math.max(
      0,
      aimY + ((e.key === "ArrowDown") - (e.key === "ArrowUp")) * step,
    ),
  );
  aim();
};
$("length").onchange = () => {
  if (scanning) $("scan").click();
  if (!v.videoWidth) return;
  stop();
  mark();
  v.onloadeddata();
  seekUser(0);
};
function rebuild() {
  const events = $("events");
  events.replaceChildren();
  $("changes").hidden = false;
  const all = tracks
    .flatMap((t) =>
      ["up", "down"].flatMap((edge) =>
        t[edge].map((time) => ({ time, label: t.label, edge })),
      ),
    )
    .sort((a, b) => a.time - b.time);
  if (!all.length) events.textContent = "No clear changes.";
  for (const item of all) {
    const li = document.createElement("li"),
      b = document.createElement("button");
    b.className = "linkbtn";
    b.textContent =
      roundsec(item.time) +
      " · " +
      item.label +
      " " +
      (item.edge === "up" ? "brightens" : "dims");
    b.onclick = () => seekUser(item.time);
    li.append(b);
    events.append(li);
  }
  if (db) {
    $("filters").hidden = false;
    $("track").replaceChildren(...tracks.map((t, i) => new Option(t.label, i)));
    $("track").value = String(
      Math.max(
        0,
        tracks.findIndex((t) => t.up.length >= 3),
      ),
    );
    refresh();
  }
}
function refresh() {
  limit = config.pageSize;
  compare();
}
function compare() {
  const track = tracks[+$("track").value];
  if (!db || !track) return;
  const pairs = intervals(track),
    term = $("where").value.trim().toLowerCase(),
    colour = $("colour").value;
  const hits = db.lights.filter(
    (t) =>
      matches(pairs, t.durations) &&
      (!colour || colour === t.colour) &&
      [t.name, db.sections[t.section]?.area, t.number]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  show(
    "matchStatus",
    pairs.length < 2
      ? "Choose a signal with at least three rises, or try the Peggy’s Cove example."
      : hits.length +
          " timing matches for " +
          track.label +
          " with these filters. Each interval must agree within " +
          config.tolerance +
          " s for at least two complete cycles. A match alone cannot identify a light.",
  );
  const box = $("matches");
  box.replaceChildren();
  for (const t of hits.slice(0, limit)) {
    const item = document.createElement("li"),
      ref = document.createElement("a"),
      details = document.createElement("span"),
      official = document.createElement("a");
    ref.href =
      "https://coolcode.ca/lightkeeper/records/" +
      encodeURIComponent(t.id) +
      "/";
    ref.textContent = t.name + " · " + t.number;
    details.textContent =
      t.colour +
      " · " +
      t.durations.join(" / ") +
      " s bright, dark · " +
      db.sections[t.section].area;
    official.textContent = "Coast Guard ↗";
    if (
      /^https:\/\/(?:www\.)?notmar\.gc\.ca\//.test(db.sections[t.section].url)
    )
      official.href = db.sections[t.section].url;
    item.append(ref, details, official);
    box.append(item);
  }
  $("more").hidden = hits.length <= limit;
}
$("more").onclick = () => {
  limit += config.pageSize;
  compare();
};
for (const id of ["where", "track", "colour"]) $(id).oninput = refresh;
$("load").onclick = async () => {
  if (!tracks.length) {
    show("matchStatus", "Measure a clip or choose an example first.");
    return;
  }
  if (db) {
    refresh();
    return;
  }
  $("load").disabled = true;
  show("matchStatus", "Reading Lightkeeper…");
  try {
    const response = await fetch(config.source, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error("No list");
    const data = await response.json();
    if (!data.sections || !Array.isArray(data.lights))
      throw Error("Unrecognized data");
    const timed = data.lights.filter(
      (r) =>
        Array.isArray(r.durations) &&
        r.durations.length > 0 &&
        data.sections[r.section],
    );
    if (!timed.length) throw Error("Missing timings");
    db = { lights: timed, sections: data.sections };
    show(
      "edition",
      timed.length.toLocaleString("en-CA") +
        " of " +
        data.lights.length.toLocaleString("en-CA") +
        " entries have timing detail · Lightkeeper snapshot " +
        data.retrieved +
        ".",
    );
    for (const c of [...new Set(timed.map((t) => t.colour))].sort())
      $("colour").add(new Option(c, c));
    show("credit", data.attribution);
    const a = document.createElement("a");
    a.href =
      "https://www.canada.ca/en/canadian-coast-guard/corporate/publications/open-information-licence.html";
    a.textContent = " Licence";
    $("credit").append(a);
    if (tracks.length) rebuild();
    $("load").hidden = true;
  } catch {
    show(
      "matchStatus",
      "The Lightkeeper list is unavailable. The local measurements and examples still work.",
    );
    $("load").disabled = false;
  }
};
change(location.hash === "#coast" ? "coast" : "modem");
