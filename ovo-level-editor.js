// OvO custom levels: levels go through the game's own loader, exactly like built-in ones.
(() => {
  if (window.ovoLevels) return;
  const UI = ["UI", "End Card", "Pause", "Overlay", "End Game", "Banner", "AdPlaying"];

  async function loadProject() {
    const response = await fetch("data.js", { cache: "no-store" });
    const text = await response.text();
    return JSON.parse(text.replace(/^\uFEFF/, "")).project;
  }

  const data = loadProject();
  const find = (project, name) => project[5].find((level) => level[0] === name);

  async function read(number) {
    const project = await data;
    const source = find(project, "Level " + number);
    if (!source) throw Error("Level " + number + " was not found");
    return {
      format: "ovo-level-2",
      source: source[0],
      width: source[1],
      height: source[2],
      unbounded: source[3],
      order: source[6].map((layer) => layer[0]),
      nonworld: source[7].map((item) => [item[0], project[3][item[1]][0], ...item.slice(2)]),
      layers: source[6].filter((layer) => !UI.includes(layer[0])).map((layer) => {
        const copy = structuredClone(layer);
        copy[14] = copy[14].map((item) => [
          item[0],
          project[3][item[1]][0],
          ...item.slice(2),
        ]);
        return copy;
      }),
    };
  }

  async function install(layoutName, level) {
    if (!level || level.format !== "ovo-level-2") throw Error("Not an ovo-level-2 file");
    const project = await data;
    const runtime = cr_getC2Runtime();
    const target = runtime.layouts[layoutName];
    const source = find(project, layoutName);
    if (!target || !source) throw Error("No layout " + layoutName);

    const index = Object.fromEntries(project[3].map((type, i) => [type[0], i]));
    const inst = (item) => {
      const copy = structuredClone(item);
      if (!(copy[1] in index)) throw Error("Unknown object " + copy[1]);
      copy[1] = index[copy[1]];
      return copy;
    };
    const game = Object.fromEntries(level.layers.map((layer) => [
      layer[0],
      [...layer.slice(0, 14), layer[14].map(inst), layer[15]],
    ]));
    const layers = level.order
      .map((name) => game[name] || structuredClone(source[6].find((layer) => layer[0] === name)))
      .filter(Boolean);
    layers.forEach((layer, i) => (layer[1] = i));

    const built = new cr.layout(runtime, [
      layoutName,
      level.width,
      level.height,
      level.unbounded,
      source[4],
      source[5],
      layers,
      (level.nonworld || []).map(inst),
      source[8],
    ]);
    for (const key of [
      "layers",
      "initial_types",
      "initial_nonworld",
      "width",
      "height",
      "originalWidth",
      "originalHeight",
      "unbounded_scrolling",
    ]) target[key] = built[key];
    target.layers.forEach((layer) => (layer.layout = target));
  }

  async function leave(layoutName) {
    const runtime = cr_getC2Runtime();
    if (!layoutName || runtime.running_layout.name !== layoutName) return;
    runtime.changelayout = Object.values(runtime.layouts).find(
      (layout) => layout.name !== layoutName && !/^Level /.test(layout.name),
    );
    while (runtime.running_layout.name === layoutName) {
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
  }

  async function play(layoutName, level) {
    await leave(layoutName);
    await install(layoutName, level);
    const runtime = cr_getC2Runtime();
    const globals = runtime.types_by_index.find(
      (type) =>
        type.plugin instanceof cr.plugins_.Globals &&
        type.instvar_sids.length > 20,
    );
    globals.instances[0].instance_vars[3] = 1;
    runtime.changelayout = runtime.layouts[layoutName];
  }

  window.ovoLevels = { data, read, install, play, leave };
  if (!window.ovoLevelEditor?.startLevel && !window.ovoLevelEditor?.init) {
    window.ovoLevelEditor = { init() {} };
  }

  const get = (file) =>
    fetch(file, { cache: "no-store" }).then((response) =>
      response.ok ? response.json() : null,
    );
  const wait = setInterval(async () => {
    const runtime =
      window.cr_getC2Runtime && window.cr_getC2Runtime();
    if (!runtime || !runtime.running_layout || runtime.isloadingAssets) return;
    clearInterval(wait);
    for (const number of (await get("custom-levels.json").catch(() => null)) || []) {
      try {
        await install(
          "Level " + number,
          await get("level" + number + ".json"),
        );
      } catch (error) {
        console.error("custom level " + number + " was not loaded:", error);
      }
    }
  }, 100);
})();
