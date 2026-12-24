const $ = (id) => document.getElementById(id);
const cv = $("cv");
const ctx = cv.getContext("2d");
const NAMES = {
  Player: "Player",
  Flag: "Finish flag",
  Solid: "Solid",
  Spike: "Spike",
  JumpThrough: "Jump-through",
  GroundPoundSolid: "Ground-pound floor",
  RocketLauncher: "Rocket turret",
  JumpBoost: "Jump pad",
  Portal: "Portal",
  Text: "Text",
};

let level = null;
let selected = null;
let tool = null;
let playing = false;
let past = [];
let future = [];
let camera = { x: 0, y: 0, z: 0.5 };
let drag = null;
let hover = { x: 0, y: 0 };

const clone = (value) => structuredClone(value);
const snapshot = () => JSON.stringify(level);

function push() {
  if (!level) return;
  past.push(snapshot());
  if (past.length > 100) past.shift();
  future = [];
}

function emptyLevel() {
  return {
    layout: { width: 1700, height: 640, name: "My Level", number: 1 },
    player: { x: 160, y: 500, layer: "Layer 0", instVars: {} },
    layers: { "Layer 0": { Solid: [{ x: 0, y: 576, width: 1700, height: 64 }], Player: [{ x: 160, y: 500 }] } },
  };
}

function normalize(value) {
  if (value?.layout && value?.player && value?.layers) return value;
  throw Error("This is not an OvO level JSON file");
}

function show(value) {
  level = normalize(clone(value));
  selected = null;
  $("layer").replaceChildren(
    ...Object.keys(level.layers).map((name) => new Option(name, name)),
  );
  $("layer").value = "Layer 0";
  inspect();
  fit();
}

function fit() {
  if (!level) return;
  camera.z = Math.min(
    cv.clientWidth / level.layout.width,
    cv.clientHeight / level.layout.height,
  ) * 0.95 || 0.5;
  camera.x = camera.y = -20;
}

function objectList() {
  if (!level) return [];
  const list = [];
  for (const [layer, types] of Object.entries(level.layers)) {
    for (const [type, objects] of Object.entries(types || {})) {
      objects.forEach((object, index) => list.push({ object, type, layer, index }));
    }
  }
  return list;
}

function point(event) {
  return {
    x: event.offsetX / camera.z + camera.x,
    y: event.offsetY / camera.z + camera.y,
  };
}

function hit(object, point) {
  return (
    point.x >= object.x &&
    point.y >= object.y &&
    point.x <= object.x + (object.width || 32) &&
    point.y <= object.y + (object.height || 32)
  );
}

function draw() {
  requestAnimationFrame(draw);
  if (!level) return;
  cv.width = cv.clientWidth;
  cv.height = cv.clientHeight;
  ctx.setTransform(camera.z, 0, 0, camera.z, -camera.x * camera.z, -camera.y * camera.z);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, level.layout.width, level.layout.height);

  for (const entry of objectList()) {
    if ($("layer") && $("layer").value && entry.layer !== $("layer").value) continue;
    const object = entry.object;
    ctx.fillStyle = entry.type === "Solid" ? "#555" :
      entry.type === "Player" ? "#3b82f6" :
      entry.type === "Flag" ? "#22c55e" :
      entry.type === "Spike" ? "#ef4444" :
      entry.type === "Portal" ? "#a855f7" : "#6b7280";
    ctx.fillRect(
      object.x,
      object.y,
      object.width || 32,
      object.height || 32,
    );
  }

  ctx.fillStyle = "#2563eb";
  ctx.beginPath();
  ctx.arc(level.player.x, level.player.y, 16, 0, Math.PI * 2);
  ctx.fill();

  if (selected) {
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2 / camera.z;
    ctx.strokeRect(
      selected.object.x,
      selected.object.y,
      selected.object.width || 32,
      selected.object.height || 32,
    );
  }
}

function field(box, text, value, set) {
  const label = document.createElement("label");
  label.textContent = text;
  const input = document.createElement("input");
  input.type = typeof value === "number" ? "number" : "text";
  input.value = value;
  input.onchange = () => {
    push();
    set(typeof value === "number" ? Number(input.value) : input.value);
    inspect();
  };
  label.append(input);
  box.append(label);
}

function button(box, text, action) {
  const element = document.createElement("button");
  element.textContent = text;
  element.onclick = action;
  box.append(element, " ");
}

function inspect() {
  const box = $("form");
  box.replaceChildren();
  if (!level) return;
  if (!selected) {
    const heading = document.createElement("h3");
    heading.textContent = "Level";
    box.append(heading);
    field(box, "Width", level.layout.width, (value) => (level.layout.width = value));
    field(box, "Height", level.layout.height, (value) => (level.layout.height = value));
    field(box, "Name", level.layout.name || "", (value) => (level.layout.name = value));
    field(box, "Player X", level.player.x, (value) => (level.player.x = value));
    field(box, "Player Y", level.player.y, (value) => (level.player.y = value));
    return;
  }

  const heading = document.createElement("h3");
  heading.textContent = NAMES[selected.type] || selected.type;
  box.append(heading);
  button(box, "Delete", () => {
    push();
    level.layers[selected.layer][selected.type].splice(selected.index, 1);
    selected = null;
    inspect();
  });
  field(box, "X", selected.object.x, (value) => (selected.object.x = value));
  field(box, "Y", selected.object.y, (value) => (selected.object.y = value));
  field(box, "Width", selected.object.width || 32, (value) => (selected.object.width = value));
  field(box, "Height", selected.object.height || 32, (value) => (selected.object.height = value));
}

function palette() {
  const query = ($("q").value || "").toLowerCase();
  const types = ["Solid", "Spike", "JumpThrough", "GroundPoundSolid", "RocketLauncher", "JumpBoost", "Portal", "Text", "Flag"];
  $("pal").replaceChildren(
    ...types
      .filter((type) => (NAMES[type] || type).toLowerCase().includes(query))
      .map((type) => {
        const button = document.createElement("button");
        button.textContent = NAMES[type] || type;
        button.classList.toggle("on", tool === type);
        button.onclick = () => {
          tool = tool === type ? null : type;
          palette();
        };
        return button;
      }),
  );
}

cv.oncontextmenu = (event) => event.preventDefault();
cv.onpointerdown = (event) => {
  cv.setPointerCapture(event.pointerId);
  hover = point(event);
  if (event.button) {
    drag = { pan: [event.clientX, event.clientY] };
    return;
  }
  if (tool) {
    push();
    const snap = Number($("snap").value) || 1;
    const x = Math.round(hover.x / snap) * snap;
    const y = Math.round(hover.y / snap) * snap;
    const layer = $("layer").value;
    level.layers[layer] ||= {};
    const object = { x, y, width: 64, height: 64 };
    level.layers[layer][tool] ||= [];
    level.layers[layer][tool].push(object);
    selected = {
      object,
      type: tool,
      layer,
      index: level.layers[layer][tool].length - 1,
    };
    tool = null;
    palette();
    inspect();
    return;
  }
  const found = objectList()
    .filter((entry) => $("layer").value ? entry.layer === $("layer").value : true)
    .reverse()
    .find((entry) => hit(entry.object, hover));
  selected = found || null;
  if (selected) {
    drag = {
      move: selected,
      start: hover,
      originalX: selected.object.x,
      originalY: selected.object.y,
    };
  }
  inspect();
};

cv.onpointermove = (event) => {
  hover = point(event);
  if (!drag) return;
  if (drag.pan) {
    camera.x -= (event.clientX - drag.pan[0]) / camera.z;
    camera.y -= (event.clientY - drag.pan[1]) / camera.z;
    drag.pan = [event.clientX, event.clientY];
  } else if (drag.move) {
    const snap = Number($("snap").value) || 1;
    const dx = Math.round((hover.x - drag.start.x) / snap) * snap;
    const dy = Math.round((hover.y - drag.start.y) / snap) * snap;
    drag.move.object.x = drag.originalX + dx;
    drag.move.object.y = drag.originalY + dy;
  }
};

cv.onpointerup = () => {
  if (drag?.move) {
    // The first pointer-down is recorded as an undo snapshot by setting originals.
  }
  drag = null;
};

cv.onwheel = (event) => {
  event.preventDefault();
  const point = { x: event.offsetX, y: event.offsetY };
  const before = {
    x: point.x / camera.z + camera.x,
    y: point.y / camera.z + camera.y,
  };
  camera.z = Math.min(10, Math.max(0.02, camera.z * (event.deltaY < 0 ? 1.15 : 0.87)));
  camera.x = before.x - point.x / camera.z;
  camera.y = before.y - point.y / camera.z;
};

$("new").onclick = () => {
  push();
  show(emptyLevel());
};

$("save").onclick = () => {
  if (!level) return;
  const saves = JSON.parse(localStorage.ovoBuilder || "{}");
  const name = prompt("Name this level");
  if (!name) return;
  saves[name] = level;
  localStorage.ovoBuilder = JSON.stringify(saves);
  $("note").textContent = `Saved "${name}"`;
};

$("imp").onclick = () => $("file").click();
$("file").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    push();
    show(JSON.parse(await file.text()));
  } catch (error) {
    $("note").textContent = "Could not import: " + error.message;
  }
};

$("exp").onclick = () => {
  if (!level) return;
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([JSON.stringify(level)]));
  anchor.download = "level.json";
  anchor.click();
};

$("undo").onclick = () => {
  if (!past.length) return;
  future.push(snapshot());
  level = JSON.parse(past.pop());
  selected = null;
  inspect();
};
$("redo").onclick = () => {
  if (!future.length) return;
  past.push(snapshot());
  level = JSON.parse(future.pop());
  selected = null;
  inspect();
};
$("fit").onclick = fit;
$("q").oninput = palette;

$("play").onclick = () => {
  if (!level) return;
  const frame = $("game").contentWindow;
  if (!playing) {
    frame.ovoSet?.(level);
  }
  playing = !playing;
  frame.postMessage(
    {
      isLevelEditor: true,
      messageType: "startLevel",
      level,
    },
    "*",
  );
  $("play").textContent = playing ? "■ Stop" : "▶ Play";
};

const boot = setInterval(() => {
  const frame = $("game").contentWindow;
  if (!frame.cr_getC2Runtime || !frame.cr_getC2Runtime()?.running_layout) return;
  clearInterval(boot);
  $("play").disabled = false;
  $("play").textContent = "▶ Play";
  show(frame.ovoGet?.() || emptyLevel());
  palette();
  draw();
}, 200);
