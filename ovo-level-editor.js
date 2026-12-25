// OvO custom levels: levels go through the game's own loader, exactly like built-in ones.
(() => {
  if (window.ovoLevels) return; // the game may load this file twice
  const UI = ["UI", "End Card", "Pause", "Overlay", "End Game", "Banner", "AdPlaying"];
  const data = fetch("data.js").then((r) => r.text()).then((t) => JSON.parse(t.replace(/^\uFEFF/, "")).project);
  const find = (d, name) => d[5].find((l) => l[0] === name);

  async function read(number) {
    const d = await data, m = find(d, "Level " + number);
    return {
      format: "ovo-level-2", source: m[0], width: m[1], height: m[2], unbounded: m[3],
      order: m[6].map((l) => l[0]),
      nonworld: m[7].map((i) => [i[0], d[3][i[1]][0], ...i.slice(2)]),
      layers: m[6].filter((l) => !UI.includes(l[0])).map((l) => {
        const c = structuredClone(l);
        c[14] = c[14].map((i) => [i[0], d[3][i[1]][0], ...i.slice(2)]);
        return c;
      }),
    };
  }

  // The game replays one ghost (stored in the level-name object). Extra ones, in level.ghosts, are driven here.
  const extra = {}, numbers = {};
  const driver = {
    made: [], start: 0,
    tick2() {
      const rt = cr_getC2Runtime(), list = extra[rt.running_layout.name] || [];
      const T = rt.types_by_index.find((t) => t.name === "t45");
      this.made = this.made.filter((i) => rt.objectsByUid[i.uid] === i);
      // the game writes the layout's number each start, so a custom one is applied afterwards
      const custom = numbers[rt.running_layout.name];
      if (custom) for (const t of rt.types_by_index) if (t.name === "t64") for (const i of t.instances)
        if (i.text !== custom) { i.text = custom; i.text_changed = true; rt.redraw = true; }
      if (!list.length) return;
      if (!this.made.length) {
        const lead = T.instances.find((i) => String(i.instance_vars[17]).length > 9);
        if (!lead) return;
        this.made = list.map(() => {
          const n = rt.createInstance(T, lead.layer, lead.x, lead.y);
          n.instance_vars = lead.instance_vars.slice();
          n.behavior_insts[0].enabled = false;
          n.opacity = lead.opacity;
          return n;
        });
        this.start = rt.kahanTime.sum;
      }
      this.made.forEach((n, k) => {
        const f = list[k], at = Math.floor((rt.kahanTime.sum - this.start) * 60) % (f.length + 60);
        const [[x], [y], [angle], [anim], , [side]] = f[Math.min(at, f.length - 1)];
        const dx = x - n.x, dy = y - n.y;
        for (const p of [n, ...(n.siblings || [])]) {
          p.x += dx; p.y += dy;
          if (p !== n) p.width = Math.abs(p.width) * (side < 0 ? -1 : 1);
          p.set_bbox_changed();
        }
        n.angle = angle; n.instance_vars[0] = anim; n.instance_vars[2] = side;
      });
      rt.redraw = true;
    },
  };
  let driving = false;

  async function install(layoutName, level) {
    const d = await data, rt = cr_getC2Runtime(), target = rt.layouts[layoutName], src = find(d, layoutName);
    if (!target || level.format !== "ovo-level-2") throw Error("Not an ovo-level-2 file, or no layout " + layoutName);
    const index = Object.fromEntries(d[3].map((t, i) => [t[0], i]));
    const inst = (i) => {
      const c = structuredClone(i);
      if (!(c[1] in index)) throw Error("Unknown object " + c[1]);
      c[1] = index[c[1]];
      return c;
    };
    const game = Object.fromEntries(level.layers.map((l) => [l[0], [...l.slice(0, 14), l[14].map(inst), l[15]]]));
    const layers = level.order.map((n) => game[n] || structuredClone(src[6].find((l) => l[0] === n))).filter(Boolean);
    layers.forEach((l, i) => (l[1] = i));
    const built = new cr.layout(rt, [layoutName, level.width, level.height, level.unbounded, src[4], src[5],
      layers, (level.nonworld || []).map(inst), src[8]]);
    for (const k of ["layers", "initial_types", "initial_nonworld", "width", "height", "originalWidth", "originalHeight", "unbounded_scrolling"])
      target[k] = built[k];
    target.layers.forEach((l) => (l.layout = target));
    extra[layoutName] = (level.ghosts || []).filter((f) => f.length);
    driver.made = [];
    numbers[layoutName] = level.numberText || "";
    if (!driving) { rt.tick2Me(driver); driving = true; }
  }

  // A running layout must be left before it is replaced, or its old objects are never destroyed.
  async function leave(layoutName) {
    const rt = cr_getC2Runtime();
    if (!layoutName || rt.running_layout.name !== layoutName) return;
    rt.changelayout = Object.values(rt.layouts).find((l) => l.name !== layoutName && !/^Level /.test(l.name));
    while (rt.running_layout.name === layoutName) await new Promise((r) => setTimeout(r, 30));
  }

  async function play(layoutName, level) {
    await leave(layoutName);
    await install(layoutName, level);
    const rt = cr_getC2Runtime();
    const globals = rt.types_by_index.find((t) => t.plugin instanceof cr.plugins_.Globals && t.instvar_sids.length > 20);
    globals.instances[0].instance_vars[3] = 1; // "started from the menu"
    rt.changelayout = rt.layouts[layoutName];
  }

  window.ovoLevels = { data, read, install, play, leave };
  window.ovoLevelEditor = { init() {} };

  // Replacing built-in levels: custom-levels.json holds numbers, e.g. [1, 27].
  // Level files (level1.json ...) sit beside index.html, so no folders are needed.
  const get = (f) => fetch(f, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
  const wait = setInterval(async () => {
    const rt = window.cr_getC2Runtime && cr_getC2Runtime();
    if (!rt || !rt.running_layout || rt.isloadingAssets) return;
    clearInterval(wait);
    for (const n of (await get("custom-levels.json").catch(() => null)) || []) {
      try { await install("Level " + n, await get("level" + n + ".json")); }
      catch (e) { console.error("custom level " + n + " was not loaded:", e); }
    }
  }, 100);
})();
