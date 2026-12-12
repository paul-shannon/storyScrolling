/* energy-levels.js -- a small energy-level diagram laid over a pinned stage: two levels, an electron, a photon, some heat.
 * NGL draws atoms, and energy is not a place in space, so "the electron is promoted to a higher energy level" is
 * shown here, beside the molecule, and not by moving anything in the 3D model.
 *   const levels = new EnergyLevels(stageElement);
 *   levels.set('ground')    // the electron sits on the lower level
 *   levels.set('excited')   // a photon arrives and the electron rises to the upper level
 *   levels.set('relaxed')   // it falls back and the energy leaves as heat
 *   levels.set('off')       // diagram hidden
 * In story.yaml a step's  view: {levels: ground | excited | relaxed}  drives it (a step without `levels` hides it). */
class EnergyLevels {
  constructor(el) {
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    this.box = document.createElement('div');
    this.box.className = 'levels';
    this.box.setAttribute('aria-hidden', 'true');          // the card text carries the meaning
    this.box.innerHTML = `
      <svg viewBox="0 0 180 260" class="is-off">
        <path class="lv-axis" d="M18 245 V18 M12 28 L18 16 L24 28" />
        <text class="lv-label" x="8" y="140" transform="rotate(-90 8 140)" text-anchor="middle">energy</text>
        <line class="lv-level" x1="48" y1="62" x2="150" y2="62" />
        <text class="lv-label" x="99" y="50" text-anchor="middle">higher level</text>
        <line class="lv-level" x1="48" y1="205" x2="150" y2="205" />
        <text class="lv-label" x="99" y="226" text-anchor="middle">ground level</text>
        <path class="lv-photon" d="M30 205 q6 -9 12 0 t12 0 t12 0 t12 0 l-4 -5 m4 5 l-4 5" />
        <g class="lv-heat">
          <path d="M122 190 q5 -8 10 0 t10 0" /><path d="M128 176 q5 -8 10 0 t10 0" /><path d="M118 162 q5 -8 10 0 t10 0" />
        </g>
        <circle class="lv-dot" cx="99" cy="205" r="8" />
      </svg>`;
    el.append(this.box);
    this.svg = this.box.firstElementChild;
  }

  set(state) {
    this.svg.setAttribute('class', `is-${state}`);
    // restart the one-shot animations (photon flash, heat) when the same state is entered again
    void this.svg.getBoundingClientRect();
  }
}
