import { StadiumData, TeamData, TimeOfDay, WeatherType } from '../data/types';
import { renderFlagSVG } from '../graphics/textures';

const PES_TIPS = [
  'HOLD R1 / SHIFT ONLY WHEN YOU WANT TO SPRINT FASTER.',
  'PRESS L1 / Q ON DEFENSE TO INSTANTLY SWITCH TO THE CLOSEST DEFENDER.',
  'HOLD X / J ON DEFENSE TO PRESS AND CONTAIN WITHOUT FOULING.',
  'HOLD SQUARE / K ON DEFENSE TO CALL A SECOND TEAMMATE TO PRESS.',
  'FAKE SHOT: CHARGE SHOOT [K] AND CANCEL WITH PASS [J] TO FOOL DEFENDERS.',
  'HOLD R2 / E FOR TIGHT CLOSE-CONTROL DRIBBLING AND FINESSE TURNS.',
  'USE TRIANGLE / I FOR ASSISTED THROUGH BALLS INTO RUNNING TEAMMATES.',
];

export class LoadingScreen {
  private el: HTMLElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'loading-overlay';
    this.el.className = 'we-loading-overlay';
    this.el.style.display = 'none';
    document.body.appendChild(this.el);
  }

  public showBoot(progressPct: number, statusText: string): void {
    this.el.style.display = 'flex';
    this.el.innerHTML = `
      <div class="we-loading-frame">
        <div class="we-loading-brand">RETROFUT</div>
        <div class="we-loading-sub">INITIALIZING MATCH ENGINE & ASSETS</div>
        <div class="we-loading-bar-track">
          <div class="we-loading-bar-fill" style="width:${Math.max(4, Math.min(100, progressPct))}%"></div>
        </div>
        <div class="we-loading-status">
          <span>${statusText}</span>
          <span>${Math.round(progressPct)}%</span>
        </div>
      </div>
    `;
  }

  public showMatchLoad(params: {
    home: TeamData;
    away: TeamData;
    stadium: StadiumData;
    timeOfDay: TimeOfDay;
    weather: WeatherType;
    modeLabel: string;
    matchMinutes: number;
    difficulty: string;
    progressPct: number;
    statusText?: string;
  }): void {
    const tip = PES_TIPS[Math.floor((Date.now() / 4000) % PES_TIPS.length)];
    const timeLabels: Record<TimeOfDay, string> = {
      morning: 'MORNING',
      day: 'DAY',
      afternoon: 'AFTERNOON',
      dusk: 'DUSK',
      night: 'NIGHT',
    };
    const weatherLabels: Record<WeatherType, string> = {
      clear: 'FINE',
      cloudy: 'CLOUDY',
      rain: 'RAIN',
    };
    const capStr = params.stadium.capacity.toLocaleString('en-US');
    const status = params.statusText ?? (params.progressPct < 45 ? 'LOADING STADIUM & CROWD...' : params.progressPct < 85 ? 'PREPARING PITCH & KITS...' : 'ENTERING STADIUM...');

    this.el.style.display = 'flex';
    this.el.innerHTML = `
      <div class="we-loading-frame match-load">
        <div class="we-loading-mode">${params.modeLabel}</div>
        <div class="we-loading-matchup">
          <div class="we-loading-team">
            ${renderFlagSVG(params.home.flagColors, params.home.flagPattern, 64, 40)}
            <div class="we-loading-tname">${params.home.name.toUpperCase()}</div>
            <div class="we-loading-tovr">OVR ${params.home.rating.overall}  |  ATK ${params.home.rating.attack}  DEF ${params.home.rating.defense}</div>
            <div class="we-loading-kits">
              <span class="we-kit-swatch" style="background:${params.home.homeKit.shirtPrimary};border-color:${params.home.homeKit.shirtSecondary};"></span>
              <span class="we-kit-swatch" style="background:${params.home.homeKit.shorts};"></span>
              <span>${params.home.defaultFormation}</span>
            </div>
          </div>
          <div class="we-loading-vs">VS</div>
          <div class="we-loading-team">
            ${renderFlagSVG(params.away.flagColors, params.away.flagPattern, 64, 40)}
            <div class="we-loading-tname">${params.away.name.toUpperCase()}</div>
            <div class="we-loading-tovr">OVR ${params.away.rating.overall}  |  ATK ${params.away.rating.attack}  DEF ${params.away.rating.defense}</div>
            <div class="we-loading-kits">
              <span class="we-kit-swatch" style="background:${params.away.awayKit.shirtPrimary};border-color:${params.away.awayKit.shirtSecondary};"></span>
              <span class="we-kit-swatch" style="background:${params.away.awayKit.shorts};"></span>
              <span>${params.away.defaultFormation}</span>
            </div>
          </div>
        </div>

        <div class="we-loading-meta-grid">
          <div><span>STADIUM</span><strong>${params.stadium.name.toUpperCase()}</strong></div>
          <div><span>LOCATION</span><strong>${params.stadium.city.toUpperCase()}, ${params.stadium.countryName.toUpperCase()}</strong></div>
          <div><span>CAPACITY</span><strong>${capStr}</strong></div>
          <div><span>CONDITIONS</span><strong>${timeLabels[params.timeOfDay]} / ${weatherLabels[params.weather]}</strong></div>
          <div><span>MATCH TIME</span><strong>${params.matchMinutes} MIN</strong></div>
          <div><span>LEVEL</span><strong>${params.difficulty.toUpperCase()}</strong></div>
        </div>

        <div class="we-loading-bar-track">
          <div class="we-loading-bar-fill" style="width:${Math.max(8, Math.min(100, params.progressPct))}%"></div>
        </div>
        <div class="we-loading-status">
          <span>${status}</span>
          <span>${Math.round(params.progressPct)}%</span>
        </div>
        <div class="we-loading-tip">${tip}</div>
      </div>
    `;
  }

  public hide(): void {
    this.el.style.display = 'none';
  }
}
