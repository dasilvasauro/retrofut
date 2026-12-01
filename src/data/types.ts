export type Continent = 'UEFA' | 'CONMEBOL' | 'CONCACAF' | 'AFC' | 'CAF' | 'OFC';

export type Position = 'GK' | 'CB' | 'LB' | 'RB' | 'CDM' | 'CM' | 'CAM' | 'LW' | 'RW' | 'ST';

export type KitPattern =
  | 'solid'
  | 'vertical_stripes'
  | 'horizontal_hoops'
  | 'diagonal_sash'
  | 'halves'
  | 'chest_band'
  | 'sleeves'
  | 'chevron'
  | 'pinstripes';

export type FlagPattern =
  | 'vertical_tricolor'
  | 'horizontal_tricolor'
  | 'bicolor_v'
  | 'bicolor_h'
  | 'diagonal'
  | 'cross'
  | 'stripes'
  | 'quarters';

export interface KitDesign {
  shirtPrimary: string;
  shirtSecondary: string;
  shirtAccent: string;
  shorts: string;
  socks: string;
  pattern: KitPattern;
  numberColor: string;
}

export interface PlayerAttributes {
  attack: number;
  defense: number;
  stamina: number;
  topSpeed: number;
  acceleration: number;
  dribble: number;
  shortPass: number;
  longPass: number;
  shotPower: number;
  shotAccuracy: number;
  freeKick: number;
  curve: number;
  heading: number;
  goalkeeping: number;
}

export interface PlayerAppearance {
  faceId: number; // 0..11 Nano Banana realistic 2D face texture index
  skinColor: string;
  hairColor: string;
  hairStyle: number; // 0..6
  facialHair: number; // 0..3
  eyeColor: string;
  browStyle: number; // 0..2
  heightCm: number; // 168..198
  build: number; // 0.92..1.08
}

export interface PlayerData {
  id: string;
  name: string;
  shortName: string;
  number: number;
  position: Position;
  nationality: string; // ISO-like country code e.g. 'BR', 'AR', 'EN'
  overall: number;
  age: number;
  footedness: 'R' | 'L';
  attributes: PlayerAttributes;
  appearance: PlayerAppearance;
}

export interface TeamData {
  id: string;
  name: string;
  shortName: string; // 3-letter code
  country: string;
  continent: Continent;
  leagueId: string; // 'NATIONAL' for national teams
  isNational?: boolean;
  rating: {
    overall: number;
    attack: number;
    midfield: number;
    defense: number;
  };
  flagColors: [string, string, string];
  flagPattern: FlagPattern;
  homeKit: KitDesign;
  awayKit: KitDesign;
  gkKit: KitDesign;
  defaultFormation: FormationId;
  homeStadiumId?: string;
}

export interface LeagueData {
  id: string;
  name: string;
  country: string;
  countryName: string;
  continent: Continent;
  tier: 1 | 2;
  prestige: number; // 1..100
  teamIds: string[];
}

export type TurfPattern = 'stripes_h' | 'stripes_v' | 'checkered' | 'diagonal' | 'rings';

export type RoofStyle = 'full' | 'sides' | 'open' | 'bowl';

export interface StadiumData {
  id: string;
  name: string;
  city: string;
  country: string;
  countryName: string;
  continent: Continent;
  capacity: number;
  turfPattern: TurfPattern;
  grassTint: string;
  seatPrimary: string;
  seatSecondary: string;
  roofStyle: RoofStyle;
  hasTrack: boolean;
  tiers: 1 | 2 | 3;
  adColor: string;
  floodlightStyle: 'towers' | 'roof' | 'ring';
}

export interface BallData {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: 'classic_hex' | 'star' | 'tricolor' | 'hi_vis' | 'retro_rings' | 'gold_cup';
}

export type WeatherType = 'clear' | 'cloudy' | 'rain';
export type TimeOfDay = 'morning' | 'day' | 'afternoon' | 'dusk' | 'night';
export type DifficultyLevel = 'beginner' | 'amateur' | 'regular' | 'professional' | 'top_player' | 'superstar';
export type CameraPreset = 'wide' | 'dynamic_wide' | 'long' | 'broadcast' | 'vertical' | 'end_to_end';
export type FormationId = '4-4-2' | '4-3-3' | '4-2-3-1' | '3-5-2' | '5-3-2' | '4-1-2-1-2' | '3-4-3' | '4-5-1';
export type PlayStyle = 'balanced' | 'possession' | 'counter' | 'high_press' | 'park_the_bus';

export interface TacticsConfig {
  formation: FormationId;
  playStyle: PlayStyle;
  lineupIds: string[]; // 11 starter player IDs
  benchIds: string[]; // 7 bench player IDs
  subsUsed: number;
}

export type TrainingSubMode =
  | 'free_solo'
  | 'free_vs_reserves'
  | 'free_kick'
  | 'corner_left'
  | 'corner_right'
  | 'penalty'
  | 'throw_in';

export interface MatchConfig {
  mode: 'quick' | 'tournament' | 'training';
  homeTeamId: string;
  awayTeamId: string;
  homeKitChoice: 'home' | 'away';
  awayKitChoice: 'home' | 'away';
  stadiumId: string;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  ballId: string;
  matchMinutes: number; // real-time minutes (3, 5, 10, 15)
  difficulty: DifficultyLevel;
  extraTimeEnabled?: boolean;
  trainingSubMode?: TrainingSubMode;
  tournamentId?: string;
  fixtureId?: string;
  userSide?: 'home' | 'away';
}

export type TournamentType = 'world_cup' | 'libertadores' | 'champions' | 'afc' | 'league';

export interface TournamentFixture {
  id: string;
  round: number;
  stageName: string;
  groupName?: string;
  homeTeamId: string;
  awayTeamId: string;
  stadiumId: string;
  homeGoals?: number;
  awayGoals?: number;
  penaltiesHome?: number;
  penaltiesAway?: number;
  played: boolean;
}

export interface TournamentState {
  id: string;
  name: string;
  type: TournamentType;
  leagueId?: string;
  userTeamId: string;
  difficulty: DifficultyLevel;
  matchMinutes: number;
  ballId: string;
  teamIds: string[];
  groups?: { name: string; teamIds: string[] }[];
  stage: 'group' | 'knockout' | 'league' | 'finished';
  currentRound: number;
  fixtures: TournamentFixture[];
  championTeamId?: string;
  createdAt: number;
  updatedAt: number;
}

export type ResolutionMode = '240p' | '360p' | 'native';

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  cameraPreset: CameraPreset;
  resolutionMode: ResolutionMode; // '240p' | '360p' | 'native'
  ps1Wobble: boolean; // Authentic PSX vertex jitter ("efeito gelatinoso")
  ps1Dither: boolean; // CRT scanlines (ON by default)
  showTouchControls: 'auto' | 'on' | 'off';
  showRadar: boolean;
  showPlayerNames: boolean;
}
