import './styles.css';
import { soundEngine } from './audio/soundEngine';
import { getTeamById } from './data/database';
import { getStadiumById } from './data/stadiums';
import { GameSettings, MatchConfig } from './data/types';
import { MatchEngine } from './engine/matchEngine';
import { assetStore } from './graphics/assetLoader';
import { setPS1WobbleEnabled } from './graphics/ps1Material';
import { InputManager } from './input/inputManager';
import { loadSettings } from './storage/saveManager';
import { HudRenderer } from './ui/hudRenderer';
import { LoadingScreen } from './ui/loadingScreen';
import { MenuController } from './ui/menuController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer') as HTMLElement;
const touchLayer = document.getElementById('touch-layer') as HTMLElement;
const uiLayer = document.getElementById('ui-layer') as HTMLElement;

let settings: GameSettings = loadSettings();
let activeEngine: MatchEngine | null = null;

const inputManager = new InputManager();
inputManager.mountTouchControls(touchLayer);

const hudRenderer = new HudRenderer(hudLayer);
const loadingScreen = new LoadingScreen();

function applyGlobalSettings(s: GameSettings): void {
  settings = { ...s };
  document.body.classList.toggle('ps1-dither', s.ps1Dither);
  setPS1WobbleEnabled(s.ps1Wobble);
  soundEngine.setVolumes(s.musicVolume, s.sfxVolume);

  const inMatch = activeEngine !== null;
  const shouldShowTouch =
    inMatch && (s.showTouchControls === 'on' || (s.showTouchControls === 'auto' && inputManager.isTouchDevice()));
  inputManager.setTouchVisible(shouldShowTouch);

  if (activeEngine) {
    activeEngine.applySettings(s);
    hudRenderer.bind(activeEngine, s.showRadar);
  }
}

function quitMatch(): void {
  if (activeEngine) {
    activeEngine.dispose();
    activeEngine = null;
  }
  hudRenderer.clear();
  inputManager.setTouchVisible(false);
  soundEngine.setMusicMode('menu');
}

async function launchMatchWithLoading(cfg: MatchConfig, menu: MenuController): Promise<void> {
  quitMatch();
  soundEngine.unlock();

  const home = getTeamById(cfg.homeTeamId);
  const away = getTeamById(cfg.awayTeamId);
  const stadium = getStadiumById(cfg.stadiumId);
  const modeLabel =
    cfg.mode === 'training'
      ? 'TRAINING SESSION'
      : cfg.mode === 'tournament'
      ? 'COMPETITION MATCH'
      : 'EXHIBITION MATCH';

  loadingScreen.showMatchLoad({
    home,
    away,
    stadium,
    timeOfDay: cfg.timeOfDay,
    weather: cfg.weather,
    modeLabel,
    matchMinutes: cfg.matchMinutes,
    difficulty: cfg.difficulty,
    progressPct: 18,
    statusText: 'LOADING STADIUM & CROWD...',
  });

  // Ensure realistic Nano Banana assets are preloaded
  if (!assetStore.loaded) {
    await assetStore.preloadAll((pct) => {
      loadingScreen.showMatchLoad({
        home,
        away,
        stadium,
        timeOfDay: cfg.timeOfDay,
        weather: cfg.weather,
        modeLabel,
        matchMinutes: cfg.matchMinutes,
        difficulty: cfg.difficulty,
        progressPct: 18 + pct * 0.42,
        statusText: 'LOADING PLAYER FACES & TURF...',
      });
    });
  }

  // Smooth transition frame while building 3D stadium, grass, crowd & player rigs
  await new Promise((r) => setTimeout(r, 340));
  loadingScreen.showMatchLoad({
    home,
    away,
    stadium,
    timeOfDay: cfg.timeOfDay,
    weather: cfg.weather,
    modeLabel,
    matchMinutes: cfg.matchMinutes,
    difficulty: cfg.difficulty,
    progressPct: 68,
    statusText: 'PREPARING TEAMS & FORMATIONS...',
  });

  await new Promise((r) => requestAnimationFrame(() => r(undefined)));

  activeEngine = new MatchEngine({
    canvas,
    config: cfg,
    settings,
    input: inputManager,
    onHudUpdate: (snap) => {
      hudRenderer.render(snap);
      const isInteractivePlay =
        snap.phase !== 'replay' &&
        snap.phase !== 'intro_pan' &&
        snap.phase !== 'intro_entrance' &&
        snap.phase !== 'intro_lineups' &&
        snap.phase !== 'halftime_walkoff' &&
        snap.phase !== 'halftime_menu' &&
        !snap.isPaused;
      const showTouch =
        isInteractivePlay &&
        (settings.showTouchControls === 'on' ||
          (settings.showTouchControls === 'auto' && inputManager.isTouchDevice()));
      inputManager.setTouchVisible(showTouch);
    },
    onPauseToggle: (paused) => {
      menu.showPause(paused);
    },
    onMatchEnd: (res) => {
      inputManager.setTouchVisible(false);
      menu.handleMatchFinished(cfg, res);
    },
  });

  hudRenderer.bind(activeEngine, settings.showRadar, () => menu.openHalftimeFormation());
  applyGlobalSettings(settings);

  loadingScreen.showMatchLoad({
    home,
    away,
    stadium,
    timeOfDay: cfg.timeOfDay,
    weather: cfg.weather,
    modeLabel,
    matchMinutes: cfg.matchMinutes,
    difficulty: cfg.difficulty,
    progressPct: 100,
    statusText: 'ENTERING STADIUM...',
  });

  await new Promise((r) => setTimeout(r, 420));
  loadingScreen.hide();
}

async function boot(): Promise<void> {
  applyGlobalSettings(settings);
  loadingScreen.showBoot(10, 'LOADING ASSETS...');

  await assetStore.preloadAll((pct, status) => {
    loadingScreen.showBoot(pct, status);
  });

  await new Promise((r) => setTimeout(r, 220));
  loadingScreen.hide();

  const menu = new MenuController({
    uiLayer,
    settings,
    onStartMatch: (cfg: MatchConfig) => {
      void launchMatchWithLoading(cfg, menu);
    },
    onSettingsChanged: (s) => {
      applyGlobalSettings(s);
    },
    getActiveEngine: () => activeEngine,
    onQuitMatch: () => quitMatch(),
  });

  const unlockOnce = () => {
    soundEngine.unlock();
    if (!activeEngine) soundEngine.setMusicMode('menu');
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce);
  window.addEventListener('keydown', unlockOnce);
}

void boot();
