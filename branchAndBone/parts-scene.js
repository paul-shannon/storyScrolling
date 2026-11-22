/* parts-scene.js -- a few of the molecules from stage/ on one stage, driven by scroll.
 * Same interface as NglScene and EtcScene: story.js calls scene.apply(view, reducedMotion) as each card becomes the
 * active one. The molecules are the classes in stage/ (the same ones the full ETC scene uses); this scene lets you
 * pick which of them are present, and say in each step what state each is in.
 *
 *   media:
 *     ngl:
 *       kind: parts
 *       background: "#f6f3ea"
 *       parts:                                 # photon, cla, pheo, plasto, cyt, pc
 *         - {name: photon, at: [26, 18, 0]}    # at: where the molecule's center goes (x, y, z; +x is to the right)
 *         - {name: cla,    at: [0, 0, 0]}      #   leave out `at` to use the part's place in the ETC scene
 *   steps:
 *     - {text: ..., view: {photon: waiting,  cla: ground,  levels: ground}}
 *     - {text: ..., view: {photon: absorbed, cla: excited, levels: excited}}    # the photon flies in; the ring lights up
 *     - {text: ..., view: {photon: absorbed, cla: relaxed, levels: relaxed}}    # no acceptor: energy leaves as heat
 *
 *   photon: waiting | absorbed      (absorbed = it has flown to the first molecule listed, and is gone)
 *   <part>: ground | excited | relaxed   (excited glows; relaxed = ground again, after a brief shake that is the heat)
 *   levels: ground | excited | relaxed   (the energy-level diagram, energy-levels.js; leave out to hide it)
 *   rotate: [x, y, z]  degrees, applied to every molecule except the photon
 * Every view describes the whole picture, so scrolling quickly, or back up, always lands in the right state. */
class PartsScene {
  // --- tuning ---------------------------------------------------------------------------------
  static PHOTON_MS = 1800;     // photon flight
  static SHAKE_MS = 1400;      // the shake that stands for heat
  static SHAKE_AMPLITUDE = 0.8; // angstroms, at its strongest
  static CAMERA_MS = 1500;
  // module file, class name, and where the part sits in the full ETC scene
  static REGISTRY = {
    photon: ['photon.js', 'Photon', [100, 0, 0]],
    cla: ['chlorophyll.js', 'Chlorophyll', [20, -43, -53.8]],
    pheo: ['pheophytin.js', 'Pheophytin', [0, 0, 2.12]],
    plasto: ['plastoquinone.js', 'Plastoquinone', [16, -20, 15]],
    cyt: ['cytochromeBF6.js', 'Cytochrome', [-147, -205, -178]],
    pc: ['plastocyanin.js', 'Plastocyanin', [40, -80, 8]],
  };
  // ----------------------------------------------------------------------------------------------

  constructor(el, cfg = {}) {
    this.el = el;
    this.cfg = cfg;
    this.step = -1;
    this.want = null;
    this.token = 0;                 // bumped on every change; a running animation stops when it no longer matches
    this.prev = {photon: null, states: {}};
    this.parts = {};
    this.stage = new NGL.Stage(el, {backgroundColor: cfg.background || '#f6f3ea'});
    this.stage.mouseControls.remove('clickPick-left');
    el.addEventListener('wheel', e => e.stopPropagation(), {capture: true, passive: true});
    new ResizeObserver(() => this.stage.handleResize()).observe(el);
    this.ready = this.load().catch(err => {
      console.error('PartsScene: could not load', err);
      el.insertAdjacentHTML('beforeend', '<p style="padding:1rem;color:#c33">Could not load the molecules.</p>');
      throw err;
    });
  }

  async load() {
    const wanted = (this.cfg.parts || []).map(p => (typeof p === 'string' ? {name: p} : p));
    for (const p of wanted) if (!PartsScene.REGISTRY[p.name]) throw new Error(`unknown part "${p.name}"`);
    const mods = await Promise.all(wanted.map(p => import(`./stage/${PartsScene.REGISTRY[p.name][0]}`)));
    wanted.forEach((p, i) => {
      const [, cls, home] = PartsScene.REGISTRY[p.name];
      const mol = new mods[i][cls](this.stage);
      this.parts[p.name] = {mol, base: p.at || home, explicit: !!p.at, name: p.name};
    });
    await Promise.all(Object.values(this.parts).map(p => p.mol.load()));
    for (const p of Object.values(this.parts)) {
      p.mol.buildRepresentations();
      p.mol.setLocation(...p.base);
      p.mol.afterLoad();
      const comp = p.mol.component;
      comp.setVisibility(true);
      if (p.explicit) {                      // `at` is where the molecule's CENTER goes (the classes place themselves for the ETC scene)
        comp.setPosition([0, 0, 0]);
        const c = comp.getCenter();
        comp.setPosition([p.base[0] - c.x, p.base[1] - c.y, p.base[2] - c.z]);
      }
      p.pos = comp.position.toArray();       // the component's position, which the animations move
      const c = comp.getCenter();            // its center in the scene, and how far that is from `pos`
      p.offset = [c.x - p.pos[0], c.y - p.pos[1], c.z - p.pos[2]];
    }
    this.target = Object.values(this.parts).find(p => p.name !== 'photon');   // what the photon flies to
    this.stage.autoView();
  }

  apply(view, reduce = false) {
    this.want = view;
    this.reduce = reduce;
    this.ready.then(() => { if (this.want === view) this.go(view); }).catch(() => {});
  }

  go(view) {
    const token = ++this.token, first = this.step < 0, camMs = this.reduce ? 0 : PartsScene.CAMERA_MS;
    this.step++;
    const photon = this.parts.photon;
    const nextPhoton = photon ? (view.photon || 'waiting') : null;
    const flying = photon && !first && !this.reduce && this.prev.photon === 'waiting' && nextPhoton === 'absorbed';
    const states = {};
    for (const p of Object.values(this.parts)) if (p.name !== 'photon') states[p.name] = view[p.name] || 'ground';

    if (view.rotate) {
      const r = view.rotate.map(d => d * Math.PI / 180);
      for (const p of Object.values(this.parts)) if (p.name !== 'photon') p.mol.component.setRotation(r);
    }

    // what happens once the photon (if there is one) has arrived
    const settle = () => {
      for (const [name, st] of Object.entries(states)) {
        const p = this.parts[name], was = this.prev.states[name];
        if (st === 'excited') p.mol.excite(); else p.mol.relax();
        if (st === 'relaxed' && was === 'excited' && !this.reduce) this.shake(p, token);
      }
      this.energy?.set(view.levels || 'off');
      this.prev = {photon: nextPhoton, states};
      this.stage.viewer.requestRender();
      this.stage.autoView(camMs);
    };
    if (view.levels && !this.energy) this.energy = new EnergyLevels(this.el);

    if (!photon) return settle();
    if (nextPhoton === 'waiting') { photon.mol.component.setPosition(photon.pos); photon.mol.show(); settle(); return; }
    if (!flying) { photon.mol.hide(); settle(); return; }

    // the photon flies to the target molecule; the ring lights up on arrival
    for (const p of Object.values(this.parts)) if (p.name !== 'photon') p.mol.relax();
    this.energy?.set('ground');
    const c = this.target.mol.component.getCenter();                 // the photon ends up centered on the target molecule
    const end = [c.x - photon.offset[0], c.y - photon.offset[1], c.z - photon.offset[2]];
    this.tween(photon.mol.component, photon.pos, end, PartsScene.PHOTON_MS, token).then(done => {
      if (!done) return;
      photon.mol.hide();
      settle();
    });
  }

  // heat: the molecule shakes a little, and the shaking dies away
  shake(part, token) {
    const comp = part.mol.component, base = part.pos, t0 = performance.now(), A = PartsScene.SHAKE_AMPLITUDE;
    const tick = now => {
      const t = Math.min(1, (now - t0) / PartsScene.SHAKE_MS);
      if (token !== this.token || t === 1) { comp.setPosition(base); this.stage.viewer.requestRender(); return; }
      const a = A * (1 - t) * (1 - t);
      comp.setPosition(base.map(v => v + (Math.random() - 0.5) * 2 * a));
      this.stage.viewer.requestRender();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // move a component between two points; resolves true at the end, false if something else took over
  tween(comp, from, to, ms, token) {
    const t0 = performance.now();
    return new Promise(resolve => {
      const tick = now => {
        if (token !== this.token) return resolve(false);
        const t = Math.min(1, (now - t0) / ms);
        comp.setPosition(from.map((a, i) => a + (to[i] - a) * t));
        this.stage.viewer.requestRender();
        t < 1 ? requestAnimationFrame(tick) : resolve(true);
      };
      requestAnimationFrame(tick);
    });
  }
}
