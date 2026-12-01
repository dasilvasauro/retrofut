import { BALLS } from '../data/balls';
import {
  advanceTournamentRound,
  computeStandings,
  createTournament,
  getTeamById,
  getTeamsByLeague,
  getTournamentEligibleTeams,
  pickMatchStadiumId,
} from '../data/database';
import { LEAGUES } from '../data/leagues';
import { NATIONAL_TEAMS } from '../data/nationalTeams';
import { getStadiumById, STADIUMS } from '../data/stadiums';
import {
  CameraPreset,
  DifficultyLevel,
  FormationId,
  GameSettings,
  MatchConfig,
  PlayStyle,
  Position,
  ResolutionMode,
  TimeOfDay,
  TournamentState,
  TournamentType,
  TrainingSubMode,
  WeatherType,
} from '../data/types';
import { DIFFICULTY_PROFILES } from '../engine/ai';
import { MatchEngine, MatchResult } from '../engine/matchEngine';
import { FORMATIONS, PLAYSTYLE_MODIFIERS } from '../engine/tactics';
import { renderFlagSVG } from '../graphics/textures';
import { soundEngine } from '../audio/soundEngine';
import {
  deleteTournament,
  loadSavedTournaments,
  saveSettings,
  saveTournament,
} from '../storage/saveManager';

export type AppScreen =
  | 'main'
  | 'quick_match'
  | 'league_select'
  | 'cup_select'
  | 'tournament_hub'
  | 'training'
  | 'settings'
  | 'match'
  | 'post_match';

function posBadge(pos: Position): { code: string; cls: string } {
  if (pos === 'GK') return { code: 'GK', cls: 'pos-GK' };
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return { code: 'DF', cls: 'pos-DF' };
  if (pos === 'ST' || pos === 'LW' || pos === 'RW') return { code: 'FW', cls: 'pos-FW' };
  return { code: 'MF', cls: 'pos-MF' };
}

// 100% Winning Eleven 2002 / Classic PES Menus — Zero emojis, zero meta-buzzwords, clean minimal retro layout!
export class MenuController {
  private uiLayer: HTMLElement;
  private settings: GameSettings;
  private onStartMatch: (cfg: MatchConfig) => void;
  private onSettingsChanged: (s: GameSettings) => void;
  private getActiveEngine: () => MatchEngine | null;
  private onQuitMatch: () => void;

  private screen: AppScreen = 'main';
  private mainCursor = 0;
  private activeTournament: TournamentState | null = null;
  private lastMatchResult: { cfg: MatchConfig; result: MatchResult } | null = null;

  // Quick Match / Team Select State
  private qmActivePicker: 'home' | 'away' = 'home';
  private qmBrowseLeague = 'NATIONAL';
  private qmHomeTeamId = 'nat_br';
  private qmAwayTeamId = 'nat_ar';
  private qmHomeKit: 'home' | 'away' = 'home';
  private qmAwayKit: 'home' | 'away' = 'away';
  private qmStadiumCountry = 'ALL';
  private qmStadiumId = STADIUMS[0].id;
  private qmWeather: WeatherType = 'clear';
  private qmTime: TimeOfDay = 'afternoon';
  private qmBallId = BALLS[0].id;
  private qmMinutes = 5;
  private qmDifficulty: DifficultyLevel = 'regular';

  // League / Cup Draft State
  private trnType: TournamentType = 'world_cup';
  private trnLeagueId = 'eng_1';
  private trnTeamId = 'nat_br';
  private trnDiff: DifficultyLevel = 'regular';
  private trnMinutes = 5;

  // Training Draft State
  private trainLeague = 'NATIONAL';
  private trainTeamId = 'nat_br';
  private trainSubMode: TrainingSubMode = 'free_solo';
  private trainStadiumId = STADIUMS[0].id;
  private trainTime: TimeOfDay = 'day';
  private trainWeather: WeatherType = 'clear';

  // Pause Menu State (WE2002 Ref Image 4 & 5)
  private pauseMode: 'menu' | 'formation' | 'camera' | 'sound' = 'menu';
  private halftimeTacticsActive = false;
  private pauseDesc = 'Resume the match.';
  private selectedSubOutIdx: number | null = null;

  constructor(params: {
    uiLayer: HTMLElement;
    settings: GameSettings;
    onStartMatch: (cfg: MatchConfig) => void;
    onSettingsChanged: (s: GameSettings) => void;
    getActiveEngine: () => MatchEngine | null;
    onQuitMatch: () => void;
  }) {
    this.uiLayer = params.uiLayer;
    this.settings = params.settings;
    this.onStartMatch = params.onStartMatch;
    this.onSettingsChanged = params.onSettingsChanged;
    this.getActiveEngine = params.getActiveEngine;
    this.onQuitMatch = params.onQuitMatch;

    window.addEventListener('keydown', this.onKeyDown);
    this.render();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.screen !== 'main') return;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      this.mainCursor = (this.mainCursor + 1) % 5;
      soundEngine.playUI('move');
      this.renderMainMenu();
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      this.mainCursor = (this.mainCursor + 4) % 5;
      soundEngine.playUI('move');
      this.renderMainMenu();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      const targets: AppScreen[] = ['quick_match', 'league_select', 'cup_select', 'training', 'settings'];
      soundEngine.unlock();
      soundEngine.setMusicMode('menu');
      soundEngine.playUI('confirm');
      this.showScreen(targets[this.mainCursor]);
    }
  };

  public showScreen(scr: AppScreen): void {
    this.screen = scr;
    if (scr === 'league_select') this.trnType = 'league';
    if (scr === 'cup_select' && this.trnType === 'league') this.trnType = 'world_cup';
    this.render();
  }

  public showPause(paused: boolean): void {
    this.halftimeTacticsActive = false;
    if (!paused) {
      this.uiLayer.innerHTML = '';
      return;
    }
    this.pauseMode = 'menu';
    this.pauseDesc = 'Resume the match.';
    this.selectedSubOutIdx = null;
    this.renderPauseMenu();
  }

  public openHalftimeFormation(): void {
    const engine = this.getActiveEngine();
    if (!engine) return;
    this.halftimeTacticsActive = true;
    this.pauseMode = 'formation';
    this.selectedSubOutIdx = null;
    this.renderPauseMenu();
  }

  public handleMatchFinished(cfg: MatchConfig, result: MatchResult): void {
    this.lastMatchResult = { cfg, result };
    if (cfg.mode === 'tournament' && this.activeTournament && cfg.fixtureId) {
      const fix = this.activeTournament.fixtures.find((f) => f.id === cfg.fixtureId);
      if (fix) {
        fix.homeGoals = result.homeScore;
        fix.awayGoals = result.awayScore;
        fix.penaltiesHome = result.penaltiesHome;
        fix.penaltiesAway = result.penaltiesAway;
        fix.played = true;
      }
      advanceTournamentRound(this.activeTournament);
      saveTournament(this.activeTournament);
    }
    this.screen = 'post_match';
    this.render();
  }

  private render(): void {
    if (this.screen === 'match') {
      this.uiLayer.innerHTML = '';
      return;
    }
    if (this.screen === 'main') this.renderMainMenu();
    else if (this.screen === 'quick_match') this.renderQuickMatch();
    else if (this.screen === 'league_select' || this.screen === 'cup_select') this.renderTournamentSetup();
    else if (this.screen === 'tournament_hub') this.renderTournamentHub();
    else if (this.screen === 'training') this.renderTrainingMenu();
    else if (this.screen === 'settings') this.renderSettingsMenu();
    else if (this.screen === 'post_match') this.renderPostMatch();
  }

  // =========================================================
  // MAIN MENU — EXACT WINNING ELEVEN 2002 LAYOUT (REF IMAGE 2)
  // =========================================================
  private renderMainMenu(): void {
    const items: { label: string; screen: AppScreen; desc: string }[] = [
      { label: 'KICK OFF', screen: 'quick_match', desc: 'Play friendly exhibition match.' },
      { label: 'LEAGUE', screen: 'league_select', desc: 'Play national league season with saved progress.' },
      { label: 'CUP', screen: 'cup_select', desc: 'World Cup (64 teams), Libertadores, Champions and AFC.' },
      { label: 'TRAINING', screen: 'training', desc: 'Free training, set pieces, free kicks and corners.' },
      { label: 'GAME OPTION', screen: 'settings', desc: 'Sound, camera, scanlines and controller options.' },
    ];

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-ball-orb"></div>

        <div class="we-topbar" style="justify-content:center;">
          <div class="we-logo-box"><span class="we-logo-text">RETROFUT</span></div>
        </div>

        <div class="we-main-body">
          <ul class="we-vertical-menu">
            ${items
              .map(
                (it, idx) => `
                <li>
                  <button class="we-menu-item ${this.mainCursor === idx ? 'active' : ''}" data-mm-idx="${idx}">
                    ${it.label}
                  </button>
                </li>
              `
              )
              .join('')}
          </ul>
        </div>

        <div class="we-desc-bar">
          <span id="we-mm-desc">${items[this.mainCursor].desc}</span>
          <span style="font-size:0.75rem;color:#94a3b8;">RETROFUT</span>
        </div>
      </div>
    `;

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-mm-idx]').forEach((btn) => {
      const idx = parseInt(btn.dataset.mmIdx!, 10);
      btn.addEventListener('mouseenter', () => {
        if (this.mainCursor !== idx) {
          this.mainCursor = idx;
          soundEngine.playUI('move');
          this.uiLayer.querySelectorAll('.we-menu-item').forEach((el, i) => el.classList.toggle('active', i === idx));
          const descEl = this.uiLayer.querySelector('#we-mm-desc');
          if (descEl) descEl.textContent = items[idx].desc;
        }
      });
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.setMusicMode('menu');
        soundEngine.playUI('confirm');
        this.showScreen(items[idx].screen);
      });
    });
  }

  private renderLeagueOptions(selectedId: string): string {
    return (
      `<option value="NATIONAL" ${selectedId === 'NATIONAL' ? 'selected' : ''}>NATIONAL TEAMS (${NATIONAL_TEAMS.length})</option>` +
      LEAGUES.map(
        (l) => `<option value="${l.id}" ${l.id === selectedId ? 'selected' : ''}>${l.countryName.toUpperCase()} - ${l.name.toUpperCase()}</option>`
      ).join('')
    );
  }

  // =========================================================
  // KICK OFF / TEAM SELECT — EXACT WE2002 FLAG GRID + 5-BAR STATS (REF IMAGE 6)
  // =========================================================
  private renderQuickMatch(): void {
    const home = getTeamById(this.qmHomeTeamId);
    const away = getTeamById(this.qmAwayTeamId);
    const browseTeams = getTeamsByLeague(this.qmBrowseLeague);

    const countryMap = new Map<string, string>();
    for (const s of STADIUMS) countryMap.set(s.country, s.countryName);
    const filteredStadiums =
      this.qmStadiumCountry === 'ALL'
        ? STADIUMS
        : STADIUMS.filter((s) => s.country === this.qmStadiumCountry);
    if (!filteredStadiums.some((s) => s.id === this.qmStadiumId)) {
      this.qmStadiumId = filteredStadiums[0]?.id ?? STADIUMS[0].id;
    }

    const statBar = (label: string, hVal: number, aVal: number) => `
      <div class="we-stat-row">
        <div class="we-stat-bar-track"><div class="we-stat-fill-l" style="width:${Math.min(100, hVal)}%"></div></div>
        <div style="text-align:center;color:#e2e8f0;">${label}</div>
        <div class="we-stat-bar-track"><div class="we-stat-fill-r" style="width:${Math.min(100, aVal)}%"></div></div>
      </div>
    `;

    const hPow = Math.round((home.rating.overall + home.rating.defense) / 2);
    const aPow = Math.round((away.rating.overall + away.rating.defense) / 2);
    const hSpd = Math.min(99, home.rating.attack + 2);
    const aSpd = Math.min(99, away.rating.attack + 2);

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-ball-orb" style="opacity:0.25;"></div>

        <div class="we-topbar">
          <button class="we-btn small" id="btn-back">BACK</button>
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.15rem;">TEAM SELECT / MATCH SETUP</span></div>
          <button class="we-btn primary" id="qm-kickoff">KICK OFF</button>
        </div>

        <div class="we-content">
          <div class="we-ts-compare">
            <div>
              <div class="we-team-tag home">
                <span>HOME TEAM</span>
                <button class="we-btn small ${this.qmActivePicker === 'home' ? 'primary' : ''}" id="pick-home-btn">${this.qmActivePicker === 'home' ? 'SELECTING' : 'CHANGE'}</button>
              </div>
              <div class="we-team-name-row">
                ${renderFlagSVG(home.flagColors, home.flagPattern, 32, 20)}
                <span style="flex:1;">${home.name.toUpperCase()}</span>
                <button class="we-btn small" id="qm-home-kit">KIT: ${this.qmHomeKit.toUpperCase()}</button>
              </div>
            </div>

            <div class="we-stat-box">
              ${statBar('OFFENSE', home.rating.attack, away.rating.attack)}
              ${statBar('DEFENSE', home.rating.defense, away.rating.defense)}
              ${statBar('POWER', hPow, aPow)}
              ${statBar('SPEED', hSpd, aSpd)}
              ${statBar('TECHNIQUE', home.rating.midfield, away.rating.midfield)}
            </div>

            <div>
              <div class="we-team-tag away">
                <button class="we-btn small ${this.qmActivePicker === 'away' ? 'primary' : ''}" id="pick-away-btn">${this.qmActivePicker === 'away' ? 'SELECTING' : 'CHANGE'}</button>
                <span>AWAY TEAM</span>
              </div>
              <div class="we-team-name-row">
                <button class="we-btn small" id="qm-away-kit">KIT: ${this.qmAwayKit.toUpperCase()}</button>
                <span style="flex:1;text-align:right;">${away.name.toUpperCase()}</span>
                ${renderFlagSVG(away.flagColors, away.flagPattern, 32, 20)}
              </div>
            </div>
          </div>

          <div class="we-box">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px;">
              <span style="font-family:'Courier New',monospace;font-size:0.76rem;color:#f0e130;">
                SELECT ${this.qmActivePicker === 'home' ? 'HOME' : 'AWAY'} FLAG:
              </span>
              <select class="we-select" id="qm-browse-league" style="max-width:360px;">
                ${this.renderLeagueOptions(this.qmBrowseLeague)}
              </select>
            </div>
            <div class="we-flag-grid">
              ${browseTeams
                .map((t) => {
                  const cls =
                    t.id === this.qmHomeTeamId ? 'sel-home' : t.id === this.qmAwayTeamId ? 'sel-away' : '';
                  return `<button class="we-flag-cell ${cls}" data-flag-team="${t.id}" title="${t.name} (${t.rating.overall})">
                    ${renderFlagSVG(t.flagColors, t.flagPattern, 36, 22)}
                    <span>${t.shortName}</span>
                  </button>`;
                })
                .join('')}
            </div>
          </div>

          <div class="we-box">
            <div class="we-settings-strip">
              <div>
                <label class="we-label">STADIUM COUNTRY (${STADIUMS.length})</label>
                <select class="we-select" id="qm-st-country">
                  <option value="ALL" ${this.qmStadiumCountry === 'ALL' ? 'selected' : ''}>ALL COUNTRIES</option>
                  ${Array.from(countryMap.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([code, name]) => `<option value="${code}" ${this.qmStadiumCountry === code ? 'selected' : ''}>${name.toUpperCase()}</option>`)
                    .join('')}
                </select>
              </div>
              <div>
                <label class="we-label">STADIUM</label>
                <select class="we-select" id="qm-stadium">
                  ${filteredStadiums
                    .map((s) => `<option value="${s.id}" ${s.id === this.qmStadiumId ? 'selected' : ''}>${s.name} (${s.countryName})</option>`)
                    .join('')}
                </select>
              </div>
              <div>
                <label class="we-label">TIME</label>
                <select class="we-select" id="qm-time">
                  <option value="morning" ${this.qmTime === 'morning' ? 'selected' : ''}>MORNING</option>
                  <option value="day" ${this.qmTime === 'day' ? 'selected' : ''}>FINE / DAY</option>
                  <option value="afternoon" ${this.qmTime === 'afternoon' ? 'selected' : ''}>EVENING SUN</option>
                  <option value="dusk" ${this.qmTime === 'dusk' ? 'selected' : ''}>DUSK</option>
                  <option value="night" ${this.qmTime === 'night' ? 'selected' : ''}>NIGHT</option>
                </select>
              </div>
              <div>
                <label class="we-label">WEATHER</label>
                <select class="we-select" id="qm-weather">
                  <option value="clear" ${this.qmWeather === 'clear' ? 'selected' : ''}>CLEAR</option>
                  <option value="cloudy" ${this.qmWeather === 'cloudy' ? 'selected' : ''}>CLOUDY</option>
                  <option value="rain" ${this.qmWeather === 'rain' ? 'selected' : ''}>RAIN</option>
                </select>
              </div>
              <div>
                <label class="we-label">BALL</label>
                <select class="we-select" id="qm-ball">
                  ${BALLS.map((b) => `<option value="${b.id}" ${b.id === this.qmBallId ? 'selected' : ''}>${b.name.toUpperCase()}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="we-label">TIME / LEVEL</label>
                <div style="display:flex;gap:4px;">
                  <select class="we-select" id="qm-mins" style="width:42%">
                    ${[3, 5, 10, 15].map((m) => `<option value="${m}" ${this.qmMinutes === m ? 'selected' : ''}>${m}M</option>`).join('')}
                  </select>
                  <select class="we-select" id="qm-diff" style="width:58%">
                    ${(Object.keys(DIFFICULTY_PROFILES) as DifficultyLevel[])
                      .map((d) => `<option value="${d}" ${this.qmDifficulty === d ? 'selected' : ''}>${DIFFICULTY_PROFILES[d].label.toUpperCase()}</option>`)
                      .join('')}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="we-desc-bar">
          <span>Select Home and Away teams from the flag grid, then press KICK OFF.</span>
          <span>STADIUM: ${getStadiumById(this.qmStadiumId).name.toUpperCase()}</span>
        </div>
      </div>
    `;

    this.uiLayer.querySelector('#btn-back')?.addEventListener('click', () => {
      soundEngine.playUI('back');
      this.showScreen('main');
    });
    this.uiLayer.querySelector('#pick-home-btn')?.addEventListener('click', () => {
      this.qmActivePicker = 'home';
      this.render();
    });
    this.uiLayer.querySelector('#pick-away-btn')?.addEventListener('click', () => {
      this.qmActivePicker = 'away';
      this.render();
    });
    this.uiLayer.querySelector('#qm-home-kit')?.addEventListener('click', () => {
      this.qmHomeKit = this.qmHomeKit === 'home' ? 'away' : 'home';
      this.render();
    });
    this.uiLayer.querySelector('#qm-away-kit')?.addEventListener('click', () => {
      this.qmAwayKit = this.qmAwayKit === 'home' ? 'away' : 'home';
      this.render();
    });
    this.uiLayer.querySelector('#qm-browse-league')?.addEventListener('change', (e) => {
      this.qmBrowseLeague = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-flag-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playUI('move');
        const tid = btn.dataset.flagTeam!;
        if (this.qmActivePicker === 'home') {
          this.qmHomeTeamId = tid;
          const t = getTeamById(tid);
          this.qmStadiumId = pickMatchStadiumId(t, t.isNational ? 'world_cup' : 'league');
          this.qmActivePicker = 'away';
        } else {
          this.qmAwayTeamId = tid;
        }
        this.render();
      });
    });

    this.uiLayer.querySelector('#qm-st-country')?.addEventListener('change', (e) => {
      this.qmStadiumCountry = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.uiLayer.querySelector('#qm-stadium')?.addEventListener('change', (e) => {
      this.qmStadiumId = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.uiLayer.querySelector('#qm-time')?.addEventListener('change', (e) => {
      this.qmTime = (e.target as HTMLSelectElement).value as TimeOfDay;
    });
    this.uiLayer.querySelector('#qm-weather')?.addEventListener('change', (e) => {
      this.qmWeather = (e.target as HTMLSelectElement).value as WeatherType;
    });
    this.uiLayer.querySelector('#qm-ball')?.addEventListener('change', (e) => {
      this.qmBallId = (e.target as HTMLSelectElement).value;
    });
    this.uiLayer.querySelector('#qm-mins')?.addEventListener('change', (e) => {
      this.qmMinutes = parseInt((e.target as HTMLSelectElement).value, 10);
    });
    this.uiLayer.querySelector('#qm-diff')?.addEventListener('change', (e) => {
      this.qmDifficulty = (e.target as HTMLSelectElement).value as DifficultyLevel;
    });

    this.uiLayer.querySelector('#qm-kickoff')?.addEventListener('click', () => {
      soundEngine.playUI('confirm');
      this.showScreen('match');
      this.onStartMatch({
        mode: 'quick',
        homeTeamId: this.qmHomeTeamId,
        awayTeamId: this.qmAwayTeamId,
        homeKitChoice: this.qmHomeKit,
        awayKitChoice: this.qmAwayKit,
        stadiumId: this.qmStadiumId,
        weather: this.qmWeather,
        timeOfDay: this.qmTime,
        ballId: this.qmBallId,
        matchMinutes: this.qmMinutes,
        difficulty: this.qmDifficulty,
      });
    });
  }

  // =========================================================
  // LEAGUE & CUP SETUP + SAVED PROGRESS
  // =========================================================
  private renderTournamentSetup(): void {
    const isLeagueScreen = this.screen === 'league_select';
    if (isLeagueScreen) this.trnType = 'league';

    const saved = loadSavedTournaments();
    const eligible = getTournamentEligibleTeams(this.trnType, this.trnLeagueId);
    if (!eligible.some((t) => t.id === this.trnTeamId)) {
      this.trnTeamId = eligible[0]?.id ?? 'nat_br';
    }

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-ball-orb" style="opacity:0.22;"></div>

        <div class="we-topbar">
          <button class="we-btn small" id="btn-back">BACK</button>
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.15rem;">${isLeagueScreen ? 'LEAGUE MODE' : 'CUP MODE'}</span></div>
          <div style="width:68px;"></div>
        </div>

        <div class="we-content">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;">
            <div class="we-box">
              <div class="we-section-title">${isLeagueScreen ? 'NEW NATIONAL LEAGUE' : 'NEW CUP COMPETITION'}</div>
              ${
                !isLeagueScreen
                  ? `<label class="we-label">TOURNAMENT</label>
                     <select class="we-select" id="trn-type">
                       <option value="world_cup" ${this.trnType === 'world_cup' ? 'selected' : ''}>WORLD CUP (64 NATIONAL TEAMS - 16 GROUPS)</option>
                       <option value="libertadores" ${this.trnType === 'libertadores' ? 'selected' : ''}>COPA LIBERTADORES RETRO (32 CLUBS)</option>
                       <option value="champions" ${this.trnType === 'champions' ? 'selected' : ''}>CHAMPIONS CUP RETRO (32 CLUBS)</option>
                       <option value="afc" ${this.trnType === 'afc' ? 'selected' : ''}>AFC CHAMPIONS RETRO (32 CLUBS)</option>
                     </select>`
                  : `<label class="we-label">SELECT LEAGUE (${LEAGUES.length} AVAILABLE)</label>
                     <select class="we-select" id="trn-league">
                       ${LEAGUES.map(
                         (l) => `<option value="${l.id}" ${l.id === this.trnLeagueId ? 'selected' : ''}>${l.countryName.toUpperCase()} - ${l.name.toUpperCase()} (${l.teamIds.length})</option>`
                       ).join('')}
                     </select>`
              }

              <label class="we-label">YOUR TEAM</label>
              <select class="we-select" id="trn-team">
                ${eligible
                  .map((t) => `<option value="${t.id}" ${t.id === this.trnTeamId ? 'selected' : ''}>${t.name.toUpperCase()} [${t.rating.overall}]</option>`)
                  .join('')}
              </select>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div>
                  <label class="we-label">DIFFICULTY</label>
                  <select class="we-select" id="trn-diff">
                    ${(Object.keys(DIFFICULTY_PROFILES) as DifficultyLevel[])
                      .map((d) => `<option value="${d}" ${this.trnDiff === d ? 'selected' : ''}>${DIFFICULTY_PROFILES[d].label.toUpperCase()}</option>`)
                      .join('')}
                  </select>
                </div>
                <div>
                  <label class="we-label">MATCH TIME</label>
                  <select class="we-select" id="trn-mins">
                    ${[3, 5, 10].map((m) => `<option value="${m}" ${this.trnMinutes === m ? 'selected' : ''}>${m} MIN</option>`).join('')}
                  </select>
                </div>
              </div>

              <button class="we-btn primary" style="width:100%;margin-top:14px;" id="btn-create-trn">START COMPETITION</button>
            </div>

            <div class="we-box">
              <div class="we-section-title">SAVED COMPETITIONS (${saved.length})</div>
              ${
                saved.length === 0
                  ? `<div style="font-family:'Courier New',monospace;font-size:0.8rem;color:#94a3b8;padding:24px 0;text-align:center;">NO SAVED DATA.</div>`
                  : `<div style="display:flex;flex-direction:column;gap:6px;max-height:290px;overflow-y:auto;">
                       ${saved
                         .map((s) => {
                           const ut = getTeamById(s.userTeamId);
                           return `
                             <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#040820;border:1px solid #2e4ca6;padding:7px;">
                               <div style="display:flex;align-items:center;gap:8px;">
                                 ${renderFlagSVG(ut.flagColors, ut.flagPattern, 28, 18)}
                                 <div style="font-family:'Courier New',monospace;">
                                   <div style="font-size:0.78rem;color:#f0e130;">${s.name.toUpperCase()}</div>
                                   <div style="font-size:0.68rem;color:#93c5fd;">${ut.name} | ROUND ${s.currentRound}</div>
                                 </div>
                               </div>
                               <div style="display:flex;gap:4px;">
                                 <button class="we-btn small" data-load-trn="${s.id}">LOAD</button>
                                 <button class="we-btn small primary" data-del-trn="${s.id}">DEL</button>
                               </div>
                             </div>
                           `;
                         })
                         .join('')}
                     </div>`
              }
            </div>
          </div>
        </div>

        <div class="we-desc-bar">
          <span>${isLeagueScreen ? 'National league matches are played exclusively in stadiums of that country.' : 'Progress is automatically saved after every round.'}</span>
        </div>
      </div>
    `;

    this.uiLayer.querySelector('#btn-back')?.addEventListener('click', () => {
      soundEngine.playUI('back');
      this.showScreen('main');
    });
    this.uiLayer.querySelector('#trn-type')?.addEventListener('change', (e) => {
      this.trnType = (e.target as HTMLSelectElement).value as TournamentType;
      this.render();
    });
    this.uiLayer.querySelector('#trn-league')?.addEventListener('change', (e) => {
      this.trnLeagueId = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.uiLayer.querySelector('#trn-team')?.addEventListener('change', (e) => {
      this.trnTeamId = (e.target as HTMLSelectElement).value;
    });
    this.uiLayer.querySelector('#trn-diff')?.addEventListener('change', (e) => {
      this.trnDiff = (e.target as HTMLSelectElement).value as DifficultyLevel;
    });
    this.uiLayer.querySelector('#trn-mins')?.addEventListener('change', (e) => {
      this.trnMinutes = parseInt((e.target as HTMLSelectElement).value, 10);
    });
    this.uiLayer.querySelector('#btn-create-trn')?.addEventListener('click', () => {
      soundEngine.playUI('confirm');
      const state = createTournament({
        type: this.trnType,
        leagueId: this.trnType === 'league' ? this.trnLeagueId : undefined,
        userTeamId: this.trnTeamId,
        difficulty: this.trnDiff,
        matchMinutes: this.trnMinutes,
        ballId: BALLS[0].id,
      });
      saveTournament(state);
      this.activeTournament = state;
      this.showScreen('tournament_hub');
    });

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-load-trn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = saved.find((s) => s.id === btn.dataset.loadTrn);
        if (found) {
          this.activeTournament = found;
          this.showScreen('tournament_hub');
        }
      });
    });
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-del-trn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteTournament(btn.dataset.delTrn!);
        this.render();
      });
    });
  }

  private renderTournamentHub(): void {
    const trn = this.activeTournament;
    if (!trn) {
      this.showScreen('cup_select');
      return;
    }

    const roundFixtures = trn.fixtures.filter((f) => f.round === trn.currentRound);
    const userFixture = roundFixtures.find(
      (f) => !f.played && (f.homeTeamId === trn.userTeamId || f.awayTeamId === trn.userTeamId)
    );
    const champ = trn.championTeamId ? getTeamById(trn.championTeamId) : null;

    let bodyHtml = '';
    if (trn.stage === 'league') {
      const table = computeStandings(trn.teamIds, trn.fixtures);
      bodyHtml = `
        <div class="we-box" style="max-height:330px;overflow-y:auto;">
          <table class="we-table">
            <thead><tr><th>POS</th><th>TEAM</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>PTS</th></tr></thead>
            <tbody>
              ${table
                .map((r, i) => {
                  const t = getTeamById(r.teamId);
                  return `<tr class="${r.teamId === trn.userTeamId ? 'user-row' : ''}">
                    <td>${i + 1}</td>
                    <td>${renderFlagSVG(t.flagColors, t.flagPattern, 20, 13)} ${t.name}</td>
                    <td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td><td>${r.gd}</td>
                    <td><strong>${r.points}</strong></td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (trn.stage === 'group' && trn.groups) {
      bodyHtml = `
        <div class="we-groups-grid">
          ${trn.groups
            .map((g) => {
              const gFix = trn.fixtures.filter((f) => f.groupName === g.name);
              const rows = computeStandings(g.teamIds, gFix);
              return `
                <div class="we-box" style="padding:7px;">
                  <div style="font-family:'Courier New',monospace;font-size:0.75rem;color:#f0e130;margin-bottom:4px;">${g.name.toUpperCase()}</div>
                  <table class="we-table" style="font-size:0.72rem;">
                    <thead><tr><th>TEAM</th><th>P</th><th>GD</th><th>PT</th></tr></thead>
                    <tbody>
                      ${rows
                        .map((r) => {
                          const t = getTeamById(r.teamId);
                          return `<tr class="${r.teamId === trn.userTeamId ? 'user-row' : ''}">
                            <td>${renderFlagSVG(t.flagColors, t.flagPattern, 18, 12)} ${t.shortName}</td>
                            <td>${r.played}</td><td>${r.gd}</td><td>${r.points}</td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else {
      const koFixtures = trn.fixtures.filter((f) => !f.groupName);
      bodyHtml = `
        <div style="max-height:330px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px;">
          ${koFixtures
            .map((f) => {
              const h = getTeamById(f.homeTeamId);
              const a = getTeamById(f.awayTeamId);
              const isUser = f.homeTeamId === trn.userTeamId || f.awayTeamId === trn.userTeamId;
              return `
                <div class="we-box" style="padding:7px;border-color:${isUser ? '#f0e130' : '#3558c4'};font-family:'Courier New',monospace;font-size:0.76rem;">
                  <div style="font-size:0.66rem;color:#93c5fd;margin-bottom:3px;">${f.stageName.toUpperCase()}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span>${renderFlagSVG(h.flagColors, h.flagPattern, 20, 13)} ${h.shortName}</span>
                    <strong>${f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}</strong>
                    <span>${a.shortName} ${renderFlagSVG(a.flagColors, a.flagPattern, 20, 13)}</span>
                  </div>
                  ${f.penaltiesHome !== undefined ? `<div style="text-align:center;font-size:0.68rem;color:#f0e130;">PK: ${f.penaltiesHome}-${f.penaltiesAway}</div>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    let nextMatchCard = '';
    if (champ) {
      nextMatchCard = `
        <div class="we-box" style="border-color:#f0e130;text-align:center;">
          <div style="font-family:Impact,sans-serif;font-size:1.3rem;letter-spacing:2px;color:#f0e130;">CHAMPION: ${champ.name.toUpperCase()}</div>
          <div style="margin-top:6px;">${renderFlagSVG(champ.flagColors, champ.flagPattern, 54, 34)}</div>
        </div>
      `;
    } else if (userFixture) {
      const h = getTeamById(userFixture.homeTeamId);
      const a = getTeamById(userFixture.awayTeamId);
      const st = getStadiumById(userFixture.stadiumId);
      nextMatchCard = `
        <div class="we-box" style="border-color:#f0e130;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div style="font-family:'Courier New',monospace;">
            <div style="font-size:0.7rem;color:#93c5fd;">NEXT MATCH | ${userFixture.stageName.toUpperCase()}</div>
            <div style="font-size:0.98rem;font-weight:700;margin:4px 0;">
              ${renderFlagSVG(h.flagColors, h.flagPattern, 26, 17)} ${h.name.toUpperCase()} <span style="color:#f0e130;">VS</span> ${a.name.toUpperCase()} ${renderFlagSVG(a.flagColors, a.flagPattern, 26, 17)}
            </div>
            <div style="font-size:0.74rem;color:#cbd5e1;">STADIUM: ${st.name.toUpperCase()} (${st.city}, ${st.countryName})</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="we-btn" id="btn-sim-round">SIMULATE ROUND</button>
            <button class="we-btn primary" id="btn-play-fix">PLAY MATCH</button>
          </div>
        </div>
      `;
    } else {
      nextMatchCard = `
        <div class="we-box" style="display:flex;justify-content:space-between;align-items:center;font-family:'Courier New',monospace;font-size:0.8rem;">
          <span>ADVANCE TO NEXT ROUND.</span>
          <button class="we-btn primary" id="btn-sim-round">NEXT ROUND</button>
        </div>
      `;
    }

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-topbar">
          <button class="we-btn small" id="btn-back">BACK</button>
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.05rem;">${trn.name.toUpperCase()}</span></div>
          <div style="width:60px;"></div>
        </div>
        <div class="we-content">
          ${nextMatchCard}
          ${bodyHtml}
        </div>
        <div class="we-desc-bar">
          <span>ROUND ${trn.currentRound} | PROGRESS SAVED AUTOMATICALLY</span>
        </div>
      </div>
    `;

    this.uiLayer.querySelector('#btn-back')?.addEventListener('click', () =>
      this.showScreen(trn.type === 'league' ? 'league_select' : 'cup_select')
    );
    this.uiLayer.querySelector('#btn-sim-round')?.addEventListener('click', () => {
      advanceTournamentRound(trn);
      saveTournament(trn);
      this.render();
    });
    this.uiLayer.querySelector('#btn-play-fix')?.addEventListener('click', () => {
      if (!userFixture) return;
      soundEngine.playUI('confirm');
      const times: TimeOfDay[] = ['day', 'afternoon', 'dusk', 'night'];
      const weathers: WeatherType[] = ['clear', 'clear', 'cloudy', 'rain'];
      this.showScreen('match');
      this.onStartMatch({
        mode: 'tournament',
        tournamentId: trn.id,
        fixtureId: userFixture.id,
        homeTeamId: userFixture.homeTeamId,
        awayTeamId: userFixture.awayTeamId,
        homeKitChoice: 'home',
        awayKitChoice: 'away',
        stadiumId: userFixture.stadiumId,
        timeOfDay: times[trn.currentRound % times.length],
        weather: weathers[(trn.currentRound * 3) % weathers.length],
        ballId: trn.ballId,
        matchMinutes: trn.matchMinutes,
        difficulty: trn.difficulty,
        extraTimeEnabled: trn.stage === 'knockout',
        userSide: userFixture.homeTeamId === trn.userTeamId ? 'home' : 'away',
      });
    });
  }

  // =========================================================
  // TRAINING MENU
  // =========================================================
  private renderTrainingMenu(): void {
    const teams = getTeamsByLeague(this.trainLeague);
    if (!teams.some((t) => t.id === this.trainTeamId)) this.trainTeamId = teams[0].id;

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-ball-orb" style="opacity:0.25;"></div>
        <div class="we-topbar">
          <button class="we-btn small" id="btn-back">BACK</button>
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.15rem;">TRAINING</span></div>
          <button class="we-btn primary" id="btn-start-train">START TRAINING</button>
        </div>

        <div class="we-content">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;">
            <div class="we-box">
              <div class="we-section-title">TEAM & STADIUM</div>
              <label class="we-label">LEAGUE / NATIONAL</label>
              <select class="we-select" id="tr-league">${this.renderLeagueOptions(this.trainLeague)}</select>
              <label class="we-label">TEAM</label>
              <select class="we-select" id="tr-team">
                ${teams.map((t) => `<option value="${t.id}" ${t.id === this.trainTeamId ? 'selected' : ''}>${t.name.toUpperCase()} [${t.rating.overall}]</option>`).join('')}
              </select>
              <label class="we-label">STADIUM</label>
              <select class="we-select" id="tr-stadium">
                ${STADIUMS.map((s) => `<option value="${s.id}" ${s.id === this.trainStadiumId ? 'selected' : ''}>${s.name} (${s.countryName})</option>`).join('')}
              </select>
            </div>

            <div class="we-box">
              <div class="we-section-title">SESSION TYPE</div>
              <label class="we-label">TRAINING MODE</label>
              <select class="we-select" id="tr-submode">
                <option value="free_solo" ${this.trainSubMode === 'free_solo' ? 'selected' : ''}>FREE TRAINING (OWN TEAM ONLY)</option>
                <option value="free_vs_reserves" ${this.trainSubMode === 'free_vs_reserves' ? 'selected' : ''}>MATCH PRACTICE (VS RESERVES)</option>
                <option value="free_kick" ${this.trainSubMode === 'free_kick' ? 'selected' : ''}>FREE KICK (CHOOSE BALL POSITION)</option>
                <option value="corner_left" ${this.trainSubMode === 'corner_left' ? 'selected' : ''}>CORNER KICK LEFT</option>
                <option value="corner_right" ${this.trainSubMode === 'corner_right' ? 'selected' : ''}>CORNER KICK RIGHT</option>
                <option value="penalty" ${this.trainSubMode === 'penalty' ? 'selected' : ''}>PENALTY KICK</option>
                <option value="throw_in" ${this.trainSubMode === 'throw_in' ? 'selected' : ''}>THROW IN</option>
              </select>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div>
                  <label class="we-label">TIME</label>
                  <select class="we-select" id="tr-time">
                    <option value="morning" ${this.trainTime === 'morning' ? 'selected' : ''}>MORNING</option>
                    <option value="day" ${this.trainTime === 'day' ? 'selected' : ''}>DAY</option>
                    <option value="afternoon" ${this.trainTime === 'afternoon' ? 'selected' : ''}>AFTERNOON</option>
                    <option value="night" ${this.trainTime === 'night' ? 'selected' : ''}>NIGHT</option>
                  </select>
                </div>
                <div>
                  <label class="we-label">WEATHER</label>
                  <select class="we-select" id="tr-weather">
                    <option value="clear" ${this.trainWeather === 'clear' ? 'selected' : ''}>CLEAR</option>
                    <option value="rain" ${this.trainWeather === 'rain' ? 'selected' : ''}>RAIN</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="we-desc-bar">
          <span>Practice free play, free kicks from any spot on the pitch, corners and penalties.</span>
        </div>
      </div>
    `;

    this.uiLayer.querySelector('#btn-back')?.addEventListener('click', () => this.showScreen('main'));
    this.uiLayer.querySelector('#tr-league')?.addEventListener('change', (e) => {
      this.trainLeague = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.uiLayer.querySelector('#tr-team')?.addEventListener('change', (e) => {
      this.trainTeamId = (e.target as HTMLSelectElement).value;
    });
    this.uiLayer.querySelector('#tr-stadium')?.addEventListener('change', (e) => {
      this.trainStadiumId = (e.target as HTMLSelectElement).value;
    });
    this.uiLayer.querySelector('#tr-submode')?.addEventListener('change', (e) => {
      this.trainSubMode = (e.target as HTMLSelectElement).value as TrainingSubMode;
    });
    this.uiLayer.querySelector('#tr-time')?.addEventListener('change', (e) => {
      this.trainTime = (e.target as HTMLSelectElement).value as TimeOfDay;
    });
    this.uiLayer.querySelector('#tr-weather')?.addEventListener('change', (e) => {
      this.trainWeather = (e.target as HTMLSelectElement).value as WeatherType;
    });
    this.uiLayer.querySelector('#btn-start-train')?.addEventListener('click', () => {
      soundEngine.playUI('confirm');
      this.showScreen('match');
      this.onStartMatch({
        mode: 'training',
        trainingSubMode: this.trainSubMode,
        homeTeamId: this.trainTeamId,
        awayTeamId: this.trainTeamId,
        homeKitChoice: 'home',
        awayKitChoice: 'away',
        stadiumId: this.trainStadiumId,
        timeOfDay: this.trainTime,
        weather: this.trainWeather,
        ballId: BALLS[0].id,
        matchMinutes: 10,
        difficulty: 'regular',
      });
    });
  }

  // =========================================================
  // GAME OPTION SCREEN
  // =========================================================
  private renderSettingsMenu(): void {
    const s = this.settings;
    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-topbar">
          <button class="we-btn small" id="btn-back">BACK</button>
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.15rem;">GAME OPTION</span></div>
          <div style="width:60px;"></div>
        </div>

        <div class="we-content">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;">
            <div class="we-box">
              <div class="we-section-title">SOUND</div>
              <label class="we-label">BGM VOLUME (${Math.round(s.musicVolume * 100)}%)</label>
              <input type="range" min="0" max="100" value="${Math.round(s.musicVolume * 100)}" id="set-music" class="we-range"/>
              <label class="we-label">SFX & CROWD (${Math.round(s.sfxVolume * 100)}%)</label>
              <input type="range" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" id="set-sfx" class="we-range"/>
            </div>

            <div class="we-box">
              <div class="we-section-title">DISPLAY & CAMERA</div>
              <label class="we-label">DEFAULT CAMERA</label>
              <select class="we-select" id="set-cam">
                <option value="wide" ${s.cameraPreset === 'wide' ? 'selected' : ''}>WIDE</option>
                <option value="dynamic_wide" ${s.cameraPreset === 'dynamic_wide' ? 'selected' : ''}>DYNAMIC WIDE</option>
                <option value="long" ${s.cameraPreset === 'long' ? 'selected' : ''}>LONG</option>
                <option value="broadcast" ${s.cameraPreset === 'broadcast' ? 'selected' : ''}>BROADCAST</option>
                <option value="vertical" ${s.cameraPreset === 'vertical' ? 'selected' : ''}>VERTICAL</option>
                <option value="end_to_end" ${s.cameraPreset === 'end_to_end' ? 'selected' : ''}>END TO END</option>
              </select>

              <label class="we-label">RESOLUTION</label>
              <select class="we-select" id="set-res">
                <option value="240p" ${s.resolutionMode === '240p' ? 'selected' : ''}>240P (AUTHENTIC PSX)</option>
                <option value="360p" ${s.resolutionMode === '360p' ? 'selected' : ''}>360P (RETRO WIDE)</option>
                <option value="native" ${s.resolutionMode === 'native' ? 'selected' : ''}>NATIVE</option>
              </select>

              <label class="we-label">TOUCH CONTROLS</label>
              <select class="we-select" id="set-touch">
                <option value="auto" ${s.showTouchControls === 'auto' ? 'selected' : ''}>AUTO</option>
                <option value="on" ${s.showTouchControls === 'on' ? 'selected' : ''}>ON</option>
                <option value="off" ${s.showTouchControls === 'off' ? 'selected' : ''}>OFF</option>
              </select>

              <div style="margin-top:10px;display:flex;flex-direction:column;gap:5px;font-family:'Courier New',monospace;font-size:0.78rem;">
                <label><input type="checkbox" id="set-wobble" ${s.ps1Wobble ? 'checked' : ''}/> PSX VERTEX WOBBLE (JITTER)</label>
                <label><input type="checkbox" id="set-dither" ${s.ps1Dither ? 'checked' : ''}/> CRT SCANLINES</label>
                <label><input type="checkbox" id="set-radar" ${s.showRadar ? 'checked' : ''}/> SHOW RADAR</label>
              </div>
            </div>
          </div>

          <div class="we-box" style="font-family:'Courier New',monospace;font-size:0.76rem;line-height:1.65;">
            <div class="we-section-title">CONTROLS</div>
            MOVE: WASD / ARROWS / ANALOG STICK<br/>
            OFFENSE: [J / Z / SPACE] SHORT PASS  |  [K / X] SHOOT  |  [L / C] LONG PASS / CROSS  |  [I / V] THROUGH BALL  |  [SHIFT] DASH  |  [E] CLOSE DRIBBLE<br/>
            FAKE SHOT: CHARGE SHOOT [K] + PRESS PASS [J] TO CANCEL WITH FEINT<br/>
            DEFENSE: HOLD [J / Z] PRESSING (NO FOUL)  |  [L / C] SLIDE TACKLE  |  [Q / TAB] CURSOR CHANGE  |  [I] GK RUSH  |  [ESC / P] PAUSE
          </div>
        </div>

        <div class="we-desc-bar">
          <span>Adjust sound, display, scanlines, camera and touch controller settings.</span>
        </div>
      </div>
    `;

    const commit = () => {
      saveSettings(this.settings);
      this.onSettingsChanged(this.settings);
    };

    this.uiLayer.querySelector('#btn-back')?.addEventListener('click', () => this.showScreen('main'));
    this.uiLayer.querySelector('#set-music')?.addEventListener('input', (e) => {
      this.settings.musicVolume = parseInt((e.target as HTMLInputElement).value, 10) / 100;
      commit();
    });
    this.uiLayer.querySelector('#set-sfx')?.addEventListener('input', (e) => {
      this.settings.sfxVolume = parseInt((e.target as HTMLInputElement).value, 10) / 100;
      commit();
    });
    this.uiLayer.querySelector('#set-cam')?.addEventListener('change', (e) => {
      this.settings.cameraPreset = (e.target as HTMLSelectElement).value as CameraPreset;
      commit();
    });
    this.uiLayer.querySelector('#set-touch')?.addEventListener('change', (e) => {
      this.settings.showTouchControls = (e.target as HTMLSelectElement).value as 'auto' | 'on' | 'off';
      commit();
    });
    this.uiLayer.querySelector('#set-res')?.addEventListener('change', (e) => {
      this.settings.resolutionMode = (e.target as HTMLSelectElement).value as ResolutionMode;
      commit();
    });
    this.uiLayer.querySelector('#set-wobble')?.addEventListener('change', (e) => {
      this.settings.ps1Wobble = (e.target as HTMLInputElement).checked;
      commit();
    });
    this.uiLayer.querySelector('#set-dither')?.addEventListener('change', (e) => {
      this.settings.ps1Dither = (e.target as HTMLInputElement).checked;
      commit();
    });
    this.uiLayer.querySelector('#set-radar')?.addEventListener('change', (e) => {
      this.settings.showRadar = (e.target as HTMLInputElement).checked;
      commit();
    });
  }

  // =========================================================
  // PAUSE MENU & FORMATION SCREEN (EXACT REF IMAGES 4 & 5)
  // =========================================================
  private renderPauseMenu(): void {
    const engine = this.getActiveEngine();
    if (!engine) return;
    const userSide = engine.config.userSide ?? 'home';

    if (this.pauseMode === 'formation') {
      this.renderFormationScreen(engine, userSide);
      return;
    }

    if (this.pauseMode === 'camera') {
      const cams: { id: CameraPreset; label: string; desc: string }[] = [
        { id: 'wide', label: 'WIDE', desc: 'Classic wide broadcast angle.' },
        { id: 'dynamic_wide', label: 'DYNAMIC WIDE', desc: 'Closer dynamic pitch view.' },
        { id: 'long', label: 'LONG', desc: 'High tactical overview.' },
        { id: 'broadcast', label: 'BROADCAST', desc: 'TV grandstand camera.' },
        { id: 'vertical', label: 'VERTICAL', desc: 'Behind your team attacking forward.' },
        { id: 'end_to_end', label: 'END TO END', desc: 'Fixed behind goal perspective.' },
      ];
      this.uiLayer.innerHTML = `
        <div class="we-pause-overlay">
          <div class="we-pause-top">
            <div class="we-pause-header">CAMERA SELECT</div>
            <div class="we-pause-list">
              ${cams
                .map(
                  (c) => `<button class="we-pause-bar ${this.settings.cameraPreset === c.id ? 'active' : ''}" data-cam="${c.id}" data-desc="${c.desc}">${c.label}</button>`
                )
                .join('')}
              <button class="we-pause-bar" id="pm-back">BACK</button>
            </div>
          </div>
          <div class="we-pause-desc" id="pm-desc-text">Select match camera angle.</div>
        </div>
      `;
      this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
        btn.addEventListener('mouseenter', () => {
          const d = this.uiLayer.querySelector('#pm-desc-text');
          if (d) d.textContent = btn.dataset.desc!;
        });
        btn.addEventListener('click', () => {
          const cam = btn.dataset.cam as CameraPreset;
          this.settings.cameraPreset = cam;
          engine.setCameraPreset(cam);
          saveSettings(this.settings);
          this.onSettingsChanged(this.settings);
          this.renderPauseMenu();
        });
      });
      this.uiLayer.querySelector('#pm-back')?.addEventListener('click', () => {
        this.pauseMode = 'menu';
        this.renderPauseMenu();
      });
      return;
    }

    if (this.pauseMode === 'sound') {
      this.uiLayer.innerHTML = `
        <div class="we-pause-overlay">
          <div class="we-pause-top" style="width:360px;">
            <div class="we-pause-header">SOUND & DISPLAY</div>
            <div class="we-box" style="margin:8px 0 0 18px;">
              <label class="we-label">BGM VOLUME (${Math.round(this.settings.musicVolume * 100)}%)</label>
              <input type="range" min="0" max="100" value="${Math.round(this.settings.musicVolume * 100)}" id="pm-bgm" class="we-range"/>
              <label class="we-label">SFX VOLUME (${Math.round(this.settings.sfxVolume * 100)}%)</label>
              <input type="range" min="0" max="100" value="${Math.round(this.settings.sfxVolume * 100)}" id="pm-sfx" class="we-range"/>
              <label class="we-label">RESOLUTION</label>
              <select class="we-select" id="pm-res">
                <option value="240p" ${this.settings.resolutionMode === '240p' ? 'selected' : ''}>240P (PSX)</option>
                <option value="360p" ${this.settings.resolutionMode === '360p' ? 'selected' : ''}>360P (RETRO)</option>
                <option value="native" ${this.settings.resolutionMode === 'native' ? 'selected' : ''}>NATIVE</option>
              </select>
              <label style="display:block;margin-top:8px;font-family:'Courier New',monospace;font-size:0.75rem;">
                <input type="checkbox" id="pm-wobble" ${this.settings.ps1Wobble ? 'checked' : ''}/> PSX VERTEX WOBBLE
              </label>
              <label class="we-label">TOUCH CONTROLS</label>
              <select class="we-select" id="pm-touch">
                <option value="auto" ${this.settings.showTouchControls === 'auto' ? 'selected' : ''}>AUTO</option>
                <option value="on" ${this.settings.showTouchControls === 'on' ? 'selected' : ''}>ON</option>
                <option value="off" ${this.settings.showTouchControls === 'off' ? 'selected' : ''}>OFF</option>
              </select>
              <button class="we-btn" style="margin-top:10px;width:100%;" id="pm-back">BACK</button>
            </div>
          </div>
          <div class="we-pause-desc">Adjust BGM, stadium SFX and touch controls.</div>
        </div>
      `;
      const commit = () => {
        saveSettings(this.settings);
        this.onSettingsChanged(this.settings);
      };
      this.uiLayer.querySelector('#pm-bgm')?.addEventListener('input', (e) => {
        this.settings.musicVolume = parseInt((e.target as HTMLInputElement).value, 10) / 100;
        commit();
      });
      this.uiLayer.querySelector('#pm-sfx')?.addEventListener('input', (e) => {
        this.settings.sfxVolume = parseInt((e.target as HTMLInputElement).value, 10) / 100;
        commit();
      });
      this.uiLayer.querySelector('#pm-res')?.addEventListener('change', (e) => {
        this.settings.resolutionMode = (e.target as HTMLSelectElement).value as ResolutionMode;
        commit();
      });
      this.uiLayer.querySelector('#pm-wobble')?.addEventListener('change', (e) => {
        this.settings.ps1Wobble = (e.target as HTMLInputElement).checked;
        commit();
      });
      this.uiLayer.querySelector('#pm-touch')?.addEventListener('change', (e) => {
        this.settings.showTouchControls = (e.target as HTMLSelectElement).value as 'auto' | 'on' | 'off';
        commit();
      });
      this.uiLayer.querySelector('#pm-back')?.addEventListener('click', () => {
        this.pauseMode = 'menu';
        this.renderPauseMenu();
      });
      return;
    }

    // Main WE2002 Pause Menu directly over paused 3D pitch (Ref Image 5!)
    const menuItems = [
      { id: 'continue', label: 'CONTINUE', desc: 'Resume the match.' },
      { id: 'formation', label: 'FORMATION', desc: 'Formation select, playstyle and substitutions.' },
      { id: 'camera', label: 'CAMERA', desc: 'Change match camera angle.' },
      { id: 'replay', label: 'REPLAY', desc: 'Watch instant replay with free camera.' },
      { id: 'sound', label: 'SOUND ADJ', desc: 'Adjust music, sound effects and controls.' },
      { id: 'exit', label: 'EXIT MATCH', desc: 'Return to menu.' },
    ];

    this.uiLayer.innerHTML = `
      <div class="we-pause-overlay">
        <div class="we-pause-top">
          <div class="we-pause-header">PAUSE  PLAYER 1</div>
          <div class="we-pause-list">
            ${menuItems
              .map(
                (m, idx) => `<button class="we-pause-bar ${idx === 0 ? 'active' : ''}" data-pm-act="${m.id}" data-pm-desc="${m.desc}">${m.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="we-pause-desc" id="pm-desc-text">${this.pauseDesc}</div>
      </div>
    `;

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-pm-act]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        this.uiLayer.querySelectorAll('.we-pause-bar').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.pauseDesc = btn.dataset.pmDesc!;
        const d = this.uiLayer.querySelector('#pm-desc-text');
        if (d) d.textContent = this.pauseDesc;
      });
      btn.addEventListener('click', () => {
        const act = btn.dataset.pmAct!;
        if (act === 'continue') engine.setPaused(false);
        else if (act === 'formation') {
          this.pauseMode = 'formation';
          this.renderPauseMenu();
        } else if (act === 'camera') {
          this.pauseMode = 'camera';
          this.renderPauseMenu();
        } else if (act === 'sound') {
          this.pauseMode = 'sound';
          this.renderPauseMenu();
        } else if (act === 'replay') {
          engine.startManualReplay();
        } else if (act === 'exit') {
          this.onQuitMatch();
          this.showScreen(this.activeTournament && engine.config.mode === 'tournament' ? 'tournament_hub' : 'main');
        }
      });
    });
  }

  // Exact Winning Eleven 2002 Dual-Roster Formation Screen (Ref Image 4!)
  private renderFormationScreen(engine: MatchEngine, userSide: 'home' | 'away'): void {
    const hTac = engine.homeTactics;
    const aTac = engine.awayTactics;
    const uTac = userSide === 'home' ? hTac : aTac;
    const uSquad = userSide === 'home' ? engine.homeSquad : engine.awaySquad;

    const renderMiniPitch = (formId: FormationId, color: string) => {
      const slots = FORMATIONS[formId];
      return `
        <div class="we-mini-pitch">
          <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.5);"></div>
          <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,0.5);"></div>
          ${slots
            .map((sl) => {
              const lx = ((sl.x + 1) / 2) * 86 + 7;
              const ty = ((sl.z + 1) / 2) * 82 + 9;
              return `<div class="we-mini-dot" style="left:${lx}%;top:${ty}%;background:${color};"></div>`;
            })
            .join('')}
        </div>
      `;
    };

    this.uiLayer.innerHTML = `
      <div class="we-formation-screen">
        <div>
          <div style="font-family:'Courier New',monospace;font-size:0.74rem;color:#cbd5e1;margin-bottom:3px;">
            ${engine.homeTeam.shortName}  FORMATION: ${hTac.formation}  (SUBS ${hTac.subsUsed}/5)
          </div>
          ${renderMiniPitch(hTac.formation, '#34d399')}
        </div>

        <div class="we-tmenu">
          <div class="we-tmenu-hdr">HOME T-MENU</div>
          <button class="we-btn primary" id="fm-exit">EXIT</button>

          <label class="we-label">FORMATION</label>
          <select class="we-select" id="fm-form">
            ${(Object.keys(FORMATIONS) as FormationId[])
              .map((f) => `<option value="${f}" ${f === uTac.formation ? 'selected' : ''}>${f}</option>`)
              .join('')}
          </select>

          <label class="we-label">PLAYSTYLE</label>
          <select class="we-select" id="fm-style">
            ${(Object.keys(PLAYSTYLE_MODIFIERS) as PlayStyle[])
              .map((st) => `<option value="${st}" ${st === uTac.playStyle ? 'selected' : ''}>${PLAYSTYLE_MODIFIERS[st].label.toUpperCase()}</option>`)
              .join('')}
          </select>

          <div style="font-family:'Courier New',monospace;font-size:0.68rem;color:#f0e130;margin-top:6px;line-height:1.4;">
            ${
              this.selectedSubOutIdx !== null
                ? 'SELECT BENCH PLAYER ON RIGHT TO SUBSTITUTE.'
                : 'CLICK ANY STARTER ON LEFT THEN CLICK BENCH PLAYER ON RIGHT.'
            }
          </div>
        </div>

        <div>
          <div style="font-family:'Courier New',monospace;font-size:0.74rem;color:#cbd5e1;margin-bottom:3px;text-align:right;">
            ${engine.awayTeam.shortName}  FORMATION: ${aTac.formation}
          </div>
          ${renderMiniPitch(aTac.formation, '#f472b6')}
        </div>

        <div class="we-roster-table">
          <div style="background:#3b0764;color:#f0e130;font-family:'Courier New',monospace;font-size:0.72rem;padding:4px 8px;">STARTING XI (${engine.homeTeam.name.toUpperCase()})</div>
          ${uTac.lineupIds
            .map((pid, idx) => {
              const pl = uSquad.find((x) => x.id === pid)!;
              const pb = posBadge(pl.position);
              return `<div class="we-roster-row ${this.selectedSubOutIdx === idx ? 'selected' : ''}" data-sub-out="${idx}">
                <span>${pl.name}</span>
                <span style="text-align:center;">${pl.number}</span>
                <span class="we-pos-badge ${pb.cls}" style="text-align:center;">${pl.position}</span>
              </div>`;
            })
            .join('')}
        </div>

        <div class="we-roster-table">
          <div style="background:#3b0764;color:#4ade80;font-family:'Courier New',monospace;font-size:0.72rem;padding:4px 8px;">SUBSTITUTES BENCH</div>
          ${uTac.benchIds
            .map((pid, bIdx) => {
              const pl = uSquad.find((x) => x.id === pid)!;
              const pb = posBadge(pl.position);
              return `<div class="we-roster-row" data-sub-in="${bIdx}">
                <span>${pl.name}</span>
                <span style="text-align:center;">${pl.number}</span>
                <span class="we-pos-badge ${pb.cls}" style="text-align:center;">${pl.position}</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    `;

    this.uiLayer.querySelector('#fm-exit')?.addEventListener('click', () => {
      this.pauseMode = 'menu';
      this.selectedSubOutIdx = null;
      if (this.halftimeTacticsActive) {
        this.halftimeTacticsActive = false;
        this.uiLayer.innerHTML = '';
        return;
      }
      this.renderPauseMenu();
    });
    this.uiLayer.querySelector('#fm-form')?.addEventListener('change', (e) => {
      engine.updateTactics(userSide, (e.target as HTMLSelectElement).value as FormationId, uTac.playStyle);
      this.renderPauseMenu();
    });
    this.uiLayer.querySelector('#fm-style')?.addEventListener('change', (e) => {
      engine.updateTactics(userSide, uTac.formation, (e.target as HTMLSelectElement).value as PlayStyle);
      this.renderPauseMenu();
    });
    this.uiLayer.querySelectorAll<HTMLElement>('[data-sub-out]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedSubOutIdx = parseInt(el.dataset.subOut!, 10);
        this.renderPauseMenu();
      });
    });
    this.uiLayer.querySelectorAll<HTMLElement>('[data-sub-in]').forEach((el) => {
      el.addEventListener('click', () => {
        if (this.selectedSubOutIdx === null) return;
        const bIdx = parseInt(el.dataset.subIn!, 10);
        if (engine.makeSubstitution(userSide, this.selectedSubOutIdx, bIdx)) {
          soundEngine.playUI('confirm');
          this.selectedSubOutIdx = null;
          this.renderPauseMenu();
        }
      });
    });
  }

  private renderPostMatch(): void {
    const info = this.lastMatchResult;
    if (!info) {
      this.showScreen('main');
      return;
    }
    const home = getTeamById(info.cfg.homeTeamId);
    const away = getTeamById(info.cfg.awayTeamId);
    const r = info.result;

    this.uiLayer.innerHTML = `
      <div class="we-screen">
        <div class="we-frame-lines"></div>
        <div class="we-topbar" style="justify-content:center;">
          <div class="we-logo-box"><span class="we-logo-text" style="font-size:1.2rem;">MATCH RESULT</span></div>
        </div>

        <div class="we-content" style="align-items:center;justify-content:center;">
          <div class="we-box" style="width:100%;max-width:560px;text-align:center;padding:18px;">
            <div style="display:flex;align-items:center;justify-content:center;gap:22px;margin-bottom:16px;">
              <div>
                ${renderFlagSVG(home.flagColors, home.flagPattern, 50, 32)}
                <div style="font-family:'Courier New',monospace;font-weight:700;margin-top:4px;">${home.name.toUpperCase()}</div>
              </div>
              <div style="font-family:Impact,sans-serif;font-size:2.8rem;color:#f0e130;">
                ${r.homeScore} - ${r.awayScore}
              </div>
              <div>
                ${renderFlagSVG(away.flagColors, away.flagPattern, 50, 32)}
                <div style="font-family:'Courier New',monospace;font-weight:700;margin-top:4px;">${away.name.toUpperCase()}</div>
              </div>
            </div>

            ${r.penaltiesHome !== undefined ? `<div style="font-family:'Courier New',monospace;color:#f0e130;margin-bottom:10px;">PENALTIES: ${r.penaltiesHome} - ${r.penaltiesAway}</div>` : ''}

            <table class="we-table">
              <tbody>
                <tr><td>${r.homePossession}%</td><td style="text-align:center;color:#93c5fd;">POSSESSION</td><td style="text-align:right;">${r.awayPossession}%</td></tr>
                <tr><td>${r.homeShots}</td><td style="text-align:center;color:#93c5fd;">SHOTS</td><td style="text-align:right;">${r.awayShots}</td></tr>
                <tr><td>${r.homeFouls}</td><td style="text-align:center;color:#93c5fd;">FOULS</td><td style="text-align:right;">${r.awayFouls}</td></tr>
              </tbody>
            </table>

            <div style="display:flex;justify-content:center;gap:10px;margin-top:16px;">
              ${
                info.cfg.mode === 'tournament'
                  ? `<button class="we-btn primary" id="pm-to-trn">RETURN TO TOURNAMENT</button>`
                  : `<button class="we-btn primary" id="pm-rematch">REMATCH</button>
                     <button class="we-btn" id="pm-to-main">MAIN MENU</button>`
              }
            </div>
          </div>
        </div>

        <div class="we-desc-bar"><span>FULL TIME</span></div>
      </div>
    `;

    this.uiLayer.querySelector('#pm-to-trn')?.addEventListener('click', () => {
      this.onQuitMatch();
      this.showScreen('tournament_hub');
    });
    this.uiLayer.querySelector('#pm-to-main')?.addEventListener('click', () => {
      this.onQuitMatch();
      this.showScreen('main');
    });
    this.uiLayer.querySelector('#pm-rematch')?.addEventListener('click', () => {
      this.onQuitMatch();
      this.showScreen('match');
      this.onStartMatch(info.cfg);
    });
  }
}
