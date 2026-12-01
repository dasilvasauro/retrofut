import { GameSettings, TournamentState } from '../data/types';

const SETTINGS_KEY = 'retrofut_settings_v1';
const TOURNAMENTS_KEY = 'retrofut_tournaments_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.45,
  sfxVolume: 0.78,
  cameraPreset: 'wide',
  resolutionMode: '360p',
  ps1Wobble: false,
  ps1Dither: true,
  showTouchControls: 'auto',
  showRadar: true,
  showPlayerNames: true,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

export function loadSavedTournaments(): TournamentState[] {
  try {
    const raw = localStorage.getItem(TOURNAMENTS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as TournamentState[];
    return Array.isArray(list) ? list.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

export function saveTournament(state: TournamentState): void {
  const list = loadSavedTournaments().filter((t) => t.id !== state.id);
  list.unshift({ ...state, updatedAt: Date.now() });
  try {
    localStorage.setItem(TOURNAMENTS_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {}
}

export function deleteTournament(id: string): void {
  const list = loadSavedTournaments().filter((t) => t.id !== id);
  try {
    localStorage.setItem(TOURNAMENTS_KEY, JSON.stringify(list));
  } catch {}
}
