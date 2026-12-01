export interface InputState {
  moveX: number; // -1..1 (screen right = +1)
  moveZ: number; // -1..1 (screen down = +1)
  pass: boolean; // Holdable (Defense: press/contain; Offense: charge pass / cancel shoot = fake shot!)
  passPressed: boolean; // Rising edge
  passReleased: boolean; // Falling edge
  shoot: boolean;
  shootPressed: boolean;
  shootReleased: boolean;
  cross: boolean; // Offense: lofted pass/cross; Defense: Slide Tackle!
  crossPressed: boolean;
  crossReleased: boolean;
  through: boolean; // Offense: through ball; Defense: GK rush
  throughPressed: boolean;
  sprint: boolean;
  dribble: boolean;
  switchPressed: boolean;
  pausePressed: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private touchButtons = {
    pass: false,
    shoot: false,
    cross: false,
    through: false,
    sprint: false,
    dribble: false,
    switch: false,
    pause: false,
  };
  private prev = {
    pass: false,
    shoot: false,
    cross: false,
    through: false,
    switch: false,
    pause: false,
  };

  private joyX = 0;
  private joyZ = 0;
  private joyPointerId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };

  private touchLayer: HTMLElement | null = null;
  private touchVisible = false;
  private btnLabels: { pass?: HTMLElement; shoot?: HTMLElement; cross?: HTMLElement; through?: HTMLElement } = {};

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      if (document.activeElement === document.body || document.activeElement?.tagName === 'CANVAS') {
        e.preventDefault();
      }
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.joyX = 0;
    this.joyZ = 0;
    for (const k of Object.keys(this.touchButtons) as (keyof typeof this.touchButtons)[]) {
      this.touchButtons[k] = false;
    }
  };

  public mountTouchControls(container: HTMLElement): void {
    this.touchLayer = container;
    container.innerHTML = `
      <div class="touch-hud" id="retrofut-touch-hud">
        <div class="touch-stick-zone" id="touch-stick-zone">
          <div class="touch-stick-base" id="touch-stick-base">
            <div class="touch-stick-knob" id="touch-stick-knob"></div>
          </div>
        </div>
        <div class="touch-top-right">
          <button class="touch-mini-btn" data-btn="switch">L1 TROCAR</button>
        </div>
        <div class="touch-actions">
          <button class="touch-btn touch-sprint" data-btn="sprint">R1 CORRER</button>
          <button class="touch-btn touch-dribble" data-btn="dribble">R2 DRIBLE</button>
          <div class="touch-diamond">
            <button class="touch-btn t-top" data-btn="through"><span class="t-icon">T</span><span class="t-lbl" id="tl-through">ENFIADA</span></button>
            <button class="touch-btn t-left" data-btn="shoot"><span class="t-icon">S</span><span class="t-lbl" id="tl-shoot">CHUTE</span></button>
            <button class="touch-btn t-right" data-btn="cross"><span class="t-icon">O</span><span class="t-lbl" id="tl-cross">CRUZAM.</span></button>
            <button class="touch-btn t-bottom" data-btn="pass"><span class="t-icon">X</span><span class="t-lbl" id="tl-pass">PASSE</span></button>
          </div>
        </div>
      </div>
    `;

    this.btnLabels = {
      pass: container.querySelector('#tl-pass') as HTMLElement,
      shoot: container.querySelector('#tl-shoot') as HTMLElement,
      cross: container.querySelector('#tl-cross') as HTMLElement,
      through: container.querySelector('#tl-through') as HTMLElement,
    };

    const stickZone = container.querySelector('#touch-stick-zone') as HTMLElement;
    const knob = container.querySelector('#touch-stick-knob') as HTMLElement;
    const maxR = 46;

    const updateStick = (clientX: number, clientY: number) => {
      const dx = clientX - this.joyOrigin.x;
      const dy = clientY - this.joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      const nx = dist > 4 ? (Math.cos(angle) * clamped) / maxR : 0;
      const ny = dist > 4 ? (Math.sin(angle) * clamped) / maxR : 0;
      this.joyX = nx;
      this.joyZ = ny;
      knob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
    };

    stickZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickZone.setPointerCapture(e.pointerId);
      this.joyPointerId = e.pointerId;
      const rect = (container.querySelector('#touch-stick-base') as HTMLElement).getBoundingClientRect();
      this.joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateStick(e.clientX, e.clientY);
    });

    stickZone.addEventListener('pointermove', (e) => {
      if (this.joyPointerId !== e.pointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });

    const resetStick = (e: PointerEvent) => {
      if (this.joyPointerId !== e.pointerId) return;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyZ = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    stickZone.addEventListener('pointerup', resetStick);
    stickZone.addEventListener('pointercancel', resetStick);

    const buttons = container.querySelectorAll<HTMLButtonElement>('[data-btn]');
    buttons.forEach((btn) => {
      const key = btn.dataset.btn as keyof typeof this.touchButtons;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        this.touchButtons[key] = true;
        btn.classList.add('active');
      });
      const release = () => {
        this.touchButtons[key] = false;
        btn.classList.remove('active');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    });

    this.setTouchVisible(false);
  }

  public setTouchVisible(visible: boolean): void {
    this.touchVisible = visible;
    if (this.touchLayer) {
      this.touchLayer.style.display = visible ? 'block' : 'none';
    }
  }

  public isTouchDevice(): boolean {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  public setContextLabels(isOffense: boolean): void {
    if (!this.touchVisible) return;
    if (this.btnLabels.pass) this.btnLabels.pass.textContent = isOffense ? 'PASSE' : 'PRESSÃO';
    if (this.btnLabels.shoot) this.btnLabels.shoot.textContent = isOffense ? 'CHUTE' : 'ISOLAR';
    if (this.btnLabels.cross) this.btnLabels.cross.textContent = isOffense ? 'CRUZAR' : 'CARRINHO';
    if (this.btnLabels.through) this.btnLabels.through.textContent = isOffense ? 'ENFIADA' : 'GOLEIRO';
  }

  public poll(): InputState {
    // Keyboard movement
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
    if (kx !== 0 && kz !== 0) {
      const inv = 1 / Math.SQRT2;
      kx *= inv;
      kz *= inv;
    }

    // Gamepad API (standard DualShock / Xbox PES mapping!)
    let gx = 0;
    let gz = 0;
    let gpPass = false, gpShoot = false, gpCross = false, gpThrough = false;
    let gpSprint = false, gpDribble = false, gpSwitch = false, gpPause = false;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (pad) {
      if (Math.abs(pad.axes[0]) > 0.18) gx = pad.axes[0];
      if (Math.abs(pad.axes[1]) > 0.18) gz = pad.axes[1];
      gpPass = !!pad.buttons[0]?.pressed; // X / A
      gpCross = !!pad.buttons[1]?.pressed; // Circle / B
      gpShoot = !!pad.buttons[2]?.pressed; // Square / X
      gpThrough = !!pad.buttons[3]?.pressed; // Triangle / Y
      gpSwitch = !!pad.buttons[4]?.pressed; // L1
      gpSprint = !!pad.buttons[5]?.pressed; // R1
      gpDribble = !!pad.buttons[7]?.pressed; // R2
      gpPause = !!pad.buttons[9]?.pressed; // Start
    }

    const moveX = Math.max(-1, Math.min(1, kx + gx + this.joyX));
    const moveZ = Math.max(-1, Math.min(1, kz + gz + this.joyZ));

    const pass = this.keys.has('KeyJ') || this.keys.has('KeyZ') || this.keys.has('Space') || this.touchButtons.pass || gpPass;
    const shoot = this.keys.has('KeyK') || this.keys.has('KeyX') || this.touchButtons.shoot || gpShoot;
    const cross = this.keys.has('KeyL') || this.keys.has('KeyC') || this.touchButtons.cross || gpCross;
    const through = this.keys.has('KeyI') || this.keys.has('KeyV') || this.touchButtons.through || gpThrough;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchButtons.sprint || gpSprint;
    const dribble = this.keys.has('KeyE') || this.keys.has('KeyU') || this.touchButtons.dribble || gpDribble;
    const sw = this.keys.has('KeyQ') || this.keys.has('Tab') || this.touchButtons.switch || gpSwitch;
    const pause = this.keys.has('Escape') || this.keys.has('KeyP') || this.touchButtons.pause || gpPause;

    const state: InputState = {
      moveX,
      moveZ,
      pass,
      passPressed: pass && !this.prev.pass,
      passReleased: !pass && this.prev.pass,
      shoot,
      shootPressed: shoot && !this.prev.shoot,
      shootReleased: !shoot && this.prev.shoot,
      cross,
      crossPressed: cross && !this.prev.cross,
      crossReleased: !cross && this.prev.cross,
      through,
      throughPressed: through && !this.prev.through,
      sprint,
      dribble,
      switchPressed: sw && !this.prev.switch,
      pausePressed: pause && !this.prev.pause,
    };

    this.prev = { pass, shoot, cross, through, switch: sw, pause };
    return state;
  }
}
