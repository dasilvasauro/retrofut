import * as THREE from 'three';
import {
  CameraPreset,
  FormationId,
  GameSettings,
  KitDesign,
  MatchConfig,
  PlayerData,
  PlayStyle,
  Position,
  StadiumData,
  TacticsConfig,
  TeamData,
  TrainingSubMode,
} from '../data/types';
import { getBallById } from '../data/balls';
import { getStadiumById } from '../data/stadiums';
import { getTeamById, getTeamSquad } from '../data/database';
import { createBallTexture } from '../graphics/textures';
import { TeammateGesture } from '../graphics/animationEngine';
import { PlayerAnimState, PlayerRig, RagdollState, RefereeRig } from '../graphics/playerMesh';
import { setPS1WobbleEnabled } from '../graphics/ps1Material';
import { buildStadium, BuiltStadium } from '../graphics/stadiumBuilder';
import { TurfParticleSystem } from '../graphics/turfParticles';
import { EnvironmentRig, setupEnvironment } from '../graphics/lighting';
import { CameraController } from '../graphics/cameraController';
import { InputManager, InputState } from '../input/inputManager';
import { soundEngine } from '../audio/soundEngine';
import { DIFFICULTY_PROFILES } from './ai';
import { FORMATIONS, PLAYSTYLE_MODIFIERS } from './tactics';
import { ReplayFrame, ReplayRecorder } from './replay';

export const PITCH_HALF_X = 52.5;
export const PITCH_HALF_Z = 34.0;
export const GOAL_HALF_W = 3.66;
export const GOAL_HEIGHT = 2.44;
// Authentic FIFA ball proportion (~25cm diameter relative to 1.80m players, matching Winning Eleven 2002!)
export const BALL_RADIUS = 0.128;
// Full responsive 1.0x PES 6 match speed
const LIVE_GAME_SPEED = 1.0;

export type MatchPhase =
  | 'intro_pan'
  | 'intro_entrance'
  | 'intro_lineups'
  | 'kickoff'
  | 'live'
  | 'out_of_play_fade'
  | 'goal_celebration'
  | 'replay'
  | 'foul_sequence'
  | 'set_piece_free_kick'
  | 'set_piece_corner'
  | 'set_piece_throw_in'
  | 'set_piece_goal_kick'
  | 'set_piece_penalty'
  | 'halftime_walkoff'
  | 'halftime_menu'
  | 'halftime'
  | 'fulltime';

export interface SimPlayer {
  index: number;
  side: 'home' | 'away';
  slotIndex: number;
  data: PlayerData;
  rig: PlayerRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facing: number;
  prevFacing: number;
  turnRate: number;
  headYaw: number;
  headPitch: number;
  scanTimer: number;
  scanTargetYaw: number;
  stamina: number; // 0..maxStamina
  maxStamina: number; // Cumulative match fatigue ceiling (erodes across 90 mins!)
  anim: PlayerAnimState;
  animPhase: number;
  actionTimer: number;
  actionDuration: number;
  slideTimer: number;
  slideDir: THREE.Vector3;
  slideHitPlayer: boolean;
  stunTimer: number;
  stumbleTimer: number;
  getUpTimer: number;
  gkDiveTimer: number;
  gkDiveVel: THREE.Vector3;
  gkHoldingBall: boolean;
  gkPuntTimer: number;
  gkPuntBallDropped: boolean;
  gkPuntKicked: boolean;
  gkPuntTargetDir: THREE.Vector3;
  gesture: TeammateGesture;
  gestureTimer: number;
  gestureDuration: number;
  gestureCooldown: number;
  prevSpeed: number;
  ragdoll: RagdollState;
  yellowCards: number;
  sentOff: boolean;
  aiThinkTimer: number;
  isWallMember: boolean;
  prepTarget?: THREE.Vector3;
}

export interface HudPlayerInfo {
  name: string;
  position: Position;
  number: number;
  stamina: number;
}

export interface GoalEvent {
  minute: number;
  scorerName: string;
  teamShort: string;
  side: 'home' | 'away';
  isOwnGoal: boolean;
}

export interface LineupPlayerSummary {
  number: number;
  name: string;
  position: Position;
}

export interface TeamLineupBroadcast {
  team: TeamData;
  formation: FormationId;
  starters: LineupPlayerSummary[];
  bench: LineupPlayerSummary[];
}

export interface HudSnapshot {
  homeTeam: TeamData;
  awayTeam: TeamData;
  stadium: StadiumData;
  homeScore: number;
  awayScore: number;
  matchClockMin: number;
  matchClockSecRem: number;
  half: 1 | 2;
  phase: MatchPhase;
  introLineupSide: 'home' | 'away' | null;
  homeLineup: TeamLineupBroadcast;
  awayLineup: TeamLineupBroadcast;
  goalEvents: GoalEvent[];
  bannerText: string;
  bannerSub: string;
  bannerColor: string;
  isGoalBanner: boolean;
  fadeAlpha: number; // 0..1 smooth black fade during out-of-play transitions
  homeHudPlayer: HudPlayerInfo;
  awayHudPlayer: HudPlayerInfo;
  setPieceDistanceM: number | null;
  chargeType: 'none' | 'shoot' | 'pass' | 'cross' | 'set_piece';
  chargeAmount: number;
  isOffense: boolean;
  isPaused: boolean;
  replayPlaying: boolean;
  replaySpeed: number;
  replayProgress: number;
  replayCamMode: 'replay_free' | 'replay_ball' | 'replay_scorer';
  radarPlayers: { x: number; z: number; side: 'home' | 'away'; controlled: boolean }[];
  radarBall: { x: number; z: number };
  setPieceHint: string;
  cardPopup: { type: 'yellow' | 'red'; playerName: string; teamShort: string } | null;
  trainingSubMode?: TrainingSubMode;
  stats: {
    homeShots: number;
    awayShots: number;
    homePasses: number;
    awayPasses: number;
    homePossession: number;
    awayPossession: number;
    homeFouls: number;
    awayFouls: number;
  };
}

export interface MatchResult {
  homeScore: number;
  awayScore: number;
  penaltiesHome?: number;
  penaltiesAway?: number;
  homeShots: number;
  awayShots: number;
  homePossession: number;
  awayPossession: number;
  homeFouls: number;
  awayFouls: number;
}

export class MatchEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cameraCtrl: CameraController;
  private readonly input: InputManager;
  private readonly replayRecorder = new ReplayRecorder();

  public readonly config: MatchConfig;
  public settings: GameSettings;
  public readonly homeTeam: TeamData;
  public readonly awayTeam: TeamData;
  public readonly stadiumData: StadiumData;
  public homeTactics: TacticsConfig;
  public awayTactics: TacticsConfig;
  public homeSquad: PlayerData[];
  public awaySquad: PlayerData[];

  private stadiumRig: BuiltStadium;
  private envRig: EnvironmentRig;
  private turfParticles = new TurfParticleSystem(84);
  private refereeRig: RefereeRig;
  private refPos = new THREE.Vector3(0, 0, -8);
  private refFacing = 0;
  private refAnim: 'idle' | 'jog' | 'card_yellow' | 'card_red' = 'idle';
  private pendingRefCard: 'none' | 'yellow' | 'red' = 'none';
  private refCardShown = false;

  // Broadcast pre-match intro & halftime state
  private introLineupSide: 'home' | 'away' | null = null;
  private cinematicElapsed = 0;
  private cinematicDuration = 4.6;
  private goalEvents: GoalEvent[] = [];
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly tmpTorsoPos = new THREE.Vector3();

  // Out-of-play fade & natural set-piece preparation state
  private fadeAlpha = 0;
  private outFadeTimer = 0;
  private outFadeSwitched = false;
  private pendingOutAction: (() => void) | null = null;
  private setPiecePrepTimer = 0;
  private isGoalBanner = false;

  // True 30 FPS PS1 frame pacing accumulator
  private fpsAccum = 0;
  private readonly targetFrameStep = 1 / 30;

  // Ball state
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private aimArcGroup = new THREE.Group();
  private aimArcNodes: THREE.Mesh[] = [];
  private aimTargetRing!: THREE.Mesh;
  private ballPos = new THREE.Vector3(0, BALL_RADIUS, 0);
  private ballVel = new THREE.Vector3();
  private ballSpinY = 0;
  private ballOwner: SimPlayer | null = null;
  private passReceiver: SimPlayer | null = null;
  private passReceiverTimer = 0;
  private lastTouchPlayer: SimPlayer | null = null;
  private lastTouchSide: 'home' | 'away' = 'home';
  private pickupCooldown = 0;
  private kickImmunityPlayer: SimPlayer | null = null;
  private kickImmunityTimer = 0;

  // Offside tracking
  private offsideFlaggedIds = new Set<string>();
  private offsideSide: 'home' | 'away' | null = null;
  private offsideSpot = new THREE.Vector3();

  // Players
  private players: SimPlayer[] = [];
  private controlledHome: SimPlayer | null = null;
  private activeAwayHudPlayer: SimPlayer | null = null;
  private userSide: 'home' | 'away';

  // Match state
  private phase: MatchPhase = 'kickoff';
  private phaseTimer = 0;
  private half: 1 | 2 = 1;
  private matchClockSec = 0;
  private elapsedRealSec = 0;
  private homeScore = 0;
  private awayScore = 0;
  private isPaused = false;
  private disposed = false;
  private rafId = 0;
  private lastFrameTime = 0;
  private crowdAnimTimer = 0;
  private crowdFrame = 0;

  // Action charging & anti-accidental-kick lock when winning the ball while holding defense Pressure!
  private chargeType: 'none' | 'shoot' | 'pass' | 'cross' | 'set_piece' = 'none';
  private chargeAmount = 0;
  private suppressShootUntilRelease = false;
  private suppressPassUntilRelease = false;
  private suppressCrossUntilRelease = false;

  // Set piece state
  private setPieceTeam: 'home' | 'away' = 'home';
  private setPieceSpot = new THREE.Vector3();
  private setPieceTaker: SimPlayer | null = null;
  private setPieceAimYaw = 0;
  private setPieceCurve = 0;
  private trainingFreeKickSpot = new THREE.Vector3(27, 0, -5);

  // Foul / Card / Goal state
  private focusPos = new THREE.Vector3();
  private scorerPlayer: SimPlayer | null = null;
  private fouledPlayer: SimPlayer | null = null;
  private foulerPlayer: SimPlayer | null = null;
  private pendingSetPieceAfterFoul: 'free_kick' | 'penalty' = 'free_kick';
  private cardPopup: { type: 'yellow' | 'red'; playerName: string; teamShort: string } | null = null;
  private bannerText = '';
  private bannerSub = '';
  private bannerColor = '#facc15';
  private bannerTimer = 0;

  // Replay playback state
  private replayPlaying = true;
  private replaySpeed = 0.5;
  private replayProgress = 0;
  private replayCamMode: 'replay_free' | 'replay_ball' | 'replay_scorer' = 'replay_ball';
  private replayReturnPhase: MatchPhase = 'kickoff';
  private isDraggingReplay = false;
  private lastDragPos = { x: 0, y: 0 };

  // Stats
  private homeShots = 0;
  private awayShots = 0;
  private homePasses = 0;
  private awayPasses = 0;
  private homePossSec = 1;
  private awayPossSec = 1;
  private homeFouls = 0;
  private awayFouls = 0;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private onPauseToggle: (paused: boolean) => void;
  private onMatchEnd: (res: MatchResult) => void;
  private hudThrottle = 0;

  constructor(params: {
    canvas: HTMLCanvasElement;
    config: MatchConfig;
    settings: GameSettings;
    input: InputManager;
    onHudUpdate: (snap: HudSnapshot) => void;
    onPauseToggle: (paused: boolean) => void;
    onMatchEnd: (res: MatchResult) => void;
  }) {
    this.canvas = params.canvas;
    this.config = params.config;
    this.settings = { ...params.settings };
    this.input = params.input;
    this.onHudUpdate = params.onHudUpdate;
    this.onPauseToggle = params.onPauseToggle;
    this.onMatchEnd = params.onMatchEnd;
    this.userSide = params.config.userSide ?? 'home';

    this.homeTeam = getTeamById(params.config.homeTeamId);
    this.awayTeam = getTeamById(params.config.awayTeamId);
    this.homeSquad = getTeamSquad(this.homeTeam.id);
    this.awaySquad =
      params.config.mode === 'training' && params.config.trainingSubMode === 'free_vs_reserves'
        ? this.homeSquad
        : getTeamSquad(this.awayTeam.id);

    this.homeTactics = {
      formation: this.homeTeam.defaultFormation,
      playStyle: 'balanced',
      lineupIds: this.homeSquad.slice(0, 11).map((p) => p.id),
      benchIds: this.homeSquad.slice(11, 18).map((p) => p.id),
      subsUsed: 0,
    };
    this.awayTactics = {
      formation: this.awayTeam.defaultFormation,
      playStyle: 'balanced',
      lineupIds: this.awaySquad.slice(0, 11).map((p) => p.id),
      benchIds: this.awaySquad.slice(11, 18).map((p) => p.id),
      subsUsed: 0,
    };

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.cameraCtrl = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.cameraCtrl.preset = this.settings.cameraPreset;

    const stadium = getStadiumById(params.config.stadiumId);
    this.stadiumData = stadium;
    this.stadiumRig = buildStadium(stadium, params.config.weather, this.homeTeam, this.awayTeam);
    this.scene.add(this.stadiumRig.group);
    this.scene.add(this.turfParticles.group);
    this.envRig = setupEnvironment(this.scene, params.config.timeOfDay, params.config.weather, this.stadiumRig);
    setPS1WobbleEnabled(this.settings.ps1Wobble);

    this.refereeRig = new RefereeRig();
    this.scene.add(this.refereeRig.root);

    // Properly scaled FIFA ball (~25cm diameter)
    const ballData = getBallById(params.config.ballId);
    const ballTex = createBallTexture(ballData);
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 12, 10),
      new THREE.MeshLambertMaterial({ map: ballTex })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 10),
      new THREE.MeshBasicMaterial({ color: '#081007', transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.028;
    this.scene.add(this.ballShadow);

    this.buildAimArrow();
    this.spawnAllPlayers();

    this.applyResolution();
    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointermove', this.onWindowPointerMove);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    this.canvas.addEventListener('wheel', this.onCanvasWheel, { passive: false });

    soundEngine.startMatchAmbience(params.config.weather === 'rain');
    soundEngine.setMusicMode('match');

    if (params.config.mode === 'training') {
      this.setupTrainingMode(params.config.trainingSubMode ?? 'free_solo');
    } else {
      this.startBroadcastIntro();
    }

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  // Sleek modern-retro PES curved trajectory guide for Free Kicks, Corners, Penalties & Throw-ins!
  private buildAimArrow(): void {
    this.aimArcNodes = [];
    const nodeGeo = new THREE.ConeGeometry(0.11, 0.28, 6);
    nodeGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const frac = i / 13;
      const color = new THREE.Color().setHSL(0.55 - frac * 0.42, 0.92, 0.62);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92 - frac * 0.48,
        depthWrite: false,
      });
      const m = new THREE.Mesh(nodeGeo, mat);
      const s = 0.72 + (1 - frac) * 0.45;
      m.scale.set(s, s * 0.45, s);
      this.aimArcGroup.add(m);
      this.aimArcNodes.push(m);
    }

    const ringGeo = new THREE.RingGeometry(0.32, 0.48, 20);
    ringGeo.rotateX(-Math.PI / 2);
    this.aimTargetRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    this.aimArcGroup.add(this.aimTargetRing);

    this.aimArcGroup.visible = false;
    this.scene.add(this.aimArcGroup);
  }

  private updateAimArcVisual(aimDir: THREE.Vector3): void {
    const power = Math.max(0.28, this.chargeAmount);
    const isFK = this.phase === 'set_piece_free_kick';
    const isCorner = this.phase === 'set_piece_corner';
    const isPen = this.phase === 'set_piece_penalty';
    const len = isPen ? 11.2 : isCorner ? 16 + power * 10 : isFK ? 11 + power * 14 : 9 + power * 6;
    const peakY = isPen ? 0.5 + power * 1.4 : isCorner ? 4.5 + power * 2.5 : isFK ? 2.1 + power * 2.2 : 1.6;
    const perpX = -aimDir.z;
    const perpZ = aimDir.x;
    const curveAmp = this.setPieceCurve * (isPen ? 0.4 : 2.6);
    const pulse = (this.elapsedRealSec * 1.6) % 1;

    for (let i = 0; i < this.aimArcNodes.length; i++) {
      const t = ((i + pulse * 0.65) / this.aimArcNodes.length);
      const dist = 0.9 + t * len;
      const lateral = curveAmp * t * t;
      const y = BALL_RADIUS + Math.sin(t * Math.PI) * peakY * (isFK || isCorner ? 0.85 : 0.45);
      const px = this.ballPos.x + aimDir.x * dist + perpX * lateral;
      const pz = this.ballPos.z + aimDir.z * dist + perpZ * lateral;
      const node = this.aimArcNodes[i];
      node.position.set(px, Math.max(0.08, y), pz);

      // Point chevron along tangent of curved trajectory
      const tx = aimDir.x * len + perpX * (2 * curveAmp * t);
      const tz = aimDir.z * len + perpZ * (2 * curveAmp * t);
      node.rotation.y = Math.atan2(tx, tz);
    }

    const endX = this.ballPos.x + aimDir.x * (0.9 + len) + perpX * curveAmp;
    const endZ = this.ballPos.z + aimDir.z * (0.9 + len) + perpZ * curveAmp;
    this.aimTargetRing.position.set(endX, 0.06, endZ);
    const ringScale = 0.85 + Math.sin(this.elapsedRealSec * 6) * 0.12;
    this.aimTargetRing.scale.setScalar(ringScale);
  }

  private getKitForSide(side: 'home' | 'away'): KitDesign {
    if (side === 'home') {
      return this.config.homeKitChoice === 'away' ? this.homeTeam.awayKit : this.homeTeam.homeKit;
    }
    if (this.config.mode === 'training' && this.config.trainingSubMode === 'free_vs_reserves') {
      return this.homeTeam.awayKit;
    }
    return this.config.awayKitChoice === 'away' ? this.awayTeam.awayKit : this.awayTeam.homeKit;
  }

  private createFreshRagdoll(): RagdollState {
    return {
      active: false,
      time: 0,
      fallPitch: 0,
      fallRoll: 0,
      fallYaw: 0,
      impactHeight: 0.94,
      velY: 0,
      braceSide: 1,
    };
  }

  private spawnAllPlayers(): void {
    for (const p of this.players) {
      this.scene.remove(p.rig.root);
    }
    this.players = [];

    const createTeamPlayers = (side: 'home' | 'away', tactics: TacticsConfig, squad: PlayerData[], team: TeamData) => {
      const kit = this.getKitForSide(side);
      const isSoloTraining = this.config.mode === 'training' && this.config.trainingSubMode === 'free_solo';

      tactics.lineupIds.forEach((pid, slotIdx) => {
        if (isSoloTraining && side === 'away' && slotIdx > 0) return;

        const pData = squad.find((p) => p.id === pid) ?? squad[slotIdx];
        const useKit = slotIdx === 0 ? team.gkKit : kit;
        const rig = new PlayerRig(pData, useKit);
        this.scene.add(rig.root);

        this.players.push({
          index: this.players.length,
          side,
          slotIndex: slotIdx,
          data: pData,
          rig,
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          facing: side === 'home' ? Math.PI / 2 : -Math.PI / 2,
          prevFacing: side === 'home' ? Math.PI / 2 : -Math.PI / 2,
          turnRate: 0,
          headYaw: 0,
          headPitch: 0,
          scanTimer: Math.random() * 2.0,
          scanTargetYaw: 0,
          stamina: 100,
          maxStamina: 100,
          anim: slotIdx === 0 ? 'gk_idle' : 'idle',
          animPhase: Math.random() * 6,
          actionTimer: 0,
          actionDuration: 0.4,
          slideTimer: 0,
          slideDir: new THREE.Vector3(1, 0, 0),
          slideHitPlayer: false,
          stunTimer: 0,
          stumbleTimer: 0,
          getUpTimer: 0,
          gkDiveTimer: 0,
          gkDiveVel: new THREE.Vector3(),
          gkHoldingBall: false,
          gkPuntTimer: 0,
          gkPuntBallDropped: false,
          gkPuntKicked: false,
          gkPuntTargetDir: new THREE.Vector3(1, 0, 0),
          gesture: 'none',
          gestureTimer: 0,
          gestureDuration: 1.8,
          gestureCooldown: 2.0 + Math.random() * 5.0,
          prevSpeed: 0,
          ragdoll: this.createFreshRagdoll(),
          yellowCards: 0,
          sentOff: false,
          aiThinkTimer: Math.random() * 0.3,
          isWallMember: false,
        });
      });
    };

    createTeamPlayers('home', this.homeTactics, this.homeSquad, this.homeTeam);
    createTeamPlayers('away', this.awayTactics, this.awaySquad, this.awayTeam);
    this.controlledHome = this.players.find((p) => p.side === this.userSide && p.slotIndex === 9) ?? this.players[1] ?? null;
    this.activeAwayHudPlayer = this.players.find((p) => p.side !== this.userSide && p.slotIndex === 9) ?? this.players.find((p) => p.side !== this.userSide) ?? null;
  }

  public applySettings(newSettings: GameSettings): void {
    this.settings = { ...newSettings };
    this.cameraCtrl.preset = newSettings.cameraPreset;
    setPS1WobbleEnabled(newSettings.ps1Wobble);
    soundEngine.setVolumes(newSettings.musicVolume, newSettings.sfxVolume);
    this.applyResolution();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.settings.cameraPreset = preset;
    this.cameraCtrl.preset = preset;
  }

  public updateTactics(side: 'home' | 'away', formation: FormationId, playStyle: PlayStyle): void {
    const t = side === 'home' ? this.homeTactics : this.awayTactics;
    t.formation = formation;
    t.playStyle = playStyle;
  }

  public makeSubstitution(side: 'home' | 'away', starterIndex: number, benchIndex: number): boolean {
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const squad = side === 'home' ? this.homeSquad : this.awaySquad;
    const team = side === 'home' ? this.homeTeam : this.awayTeam;
    if (tactics.subsUsed >= 5) return false;
    if (starterIndex < 0 || starterIndex >= 11 || benchIndex < 0 || benchIndex >= tactics.benchIds.length) return false;

    const sim = this.players.find((p) => p.side === side && p.slotIndex === starterIndex);
    if (!sim || sim.sentOff) return false;

    const outId = tactics.lineupIds[starterIndex];
    const inId = tactics.benchIds[benchIndex];
    const inData = squad.find((p) => p.id === inId);
    if (!inData) return false;

    tactics.lineupIds[starterIndex] = inId;
    tactics.benchIds[benchIndex] = outId;
    tactics.subsUsed++;

    this.scene.remove(sim.rig.root);
    const kit = starterIndex === 0 ? team.gkKit : this.getKitForSide(side);
    sim.data = inData;
    sim.rig = new PlayerRig(inData, kit);
    sim.rig.root.position.copy(sim.pos);
    sim.rig.root.rotation.y = sim.facing;
    sim.stamina = 100;
    sim.maxStamina = 100;
    sim.yellowCards = 0;
    this.scene.add(sim.rig.root);
    return true;
  }

  // === PRE-MATCH BROADCAST INTRO SEQUENCE ===
  // 1. Stadium Panoramic Sweep (camera flashes + club-colored smoke)
  // 2. Cinematic Team Tunnel Entrance (players walk out, wave naturally, turn heads, warm-up hops!)
  // 3. Starting XI & Substitutes Formation Broadcast Cards (Home -> Away)
  public startBroadcastIntro(): void {
    this.resetPlayerStates();
    this.phase = 'intro_pan';
    this.cinematicElapsed = 0;
    this.cinematicDuration = 4.6;
    this.introLineupSide = null;
    this.ballPos.set(0, BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballOwner = null;
    this.aimArcGroup.visible = false;
    this.cameraCtrl.mode = 'intro_pan';

    // Park teams at bottom touchline tunnel entrance ready to march onto the pitch!
    for (const p of this.players) {
      if (p.sentOff) continue;
      const colX = p.side === 'home' ? -1.4 : 1.4;
      p.pos.set(colX, 0, PITCH_HALF_Z - 1.5 + p.slotIndex * 1.15);
      p.facing = Math.PI; // facing into pitch (-Z)
      p.anim = 'idle';
      p.animPhase = p.index * 0.7;
      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = p.facing;
      p.rig.setIndicator(false);
    }
    this.refPos.set(0, 0, PITCH_HALF_Z - 3.0);
    this.refFacing = Math.PI;
    this.refAnim = 'idle';

    this.showBanner(
      this.stadiumData.name.toUpperCase(),
      `${this.stadiumData.city.toUpperCase()}, ${this.stadiumData.countryName.toUpperCase()}  |  ${this.homeTeam.shortName} vs ${this.awayTeam.shortName}`,
      '#38bdf8',
      4.4
    );
    this.emitHud();
  }

  public skipIntro(): void {
    if (this.phase !== 'intro_pan' && this.phase !== 'intro_entrance' && this.phase !== 'intro_lineups') return;
    this.introLineupSide = null;
    this.fadeAlpha = 0;
    this.setupKickoff('home');
    this.showBanner('KICK OFF', `${this.homeTeam.name.toUpperCase()} vs ${this.awayTeam.name.toUpperCase()}`, '#facc15', 2.0);
    soundEngine.playWhistle('short');
    this.emitHud();
  }

  // === HALF-TIME WALK-OFF TO TUNNEL & INTERACTIVE HALF-TIME SUMMARY ===
  private startHalfTimeWalkOff(): void {
    this.phase = 'halftime_walkoff';
    this.cinematicElapsed = 0;
    this.cinematicDuration = 3.8;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.aimArcGroup.visible = false;
    this.cameraCtrl.mode = 'halftime_walkoff';

    for (const p of this.players) {
      p.gkHoldingBall = false;
      p.gkDiveTimer = 0;
      p.gkPuntTimer = 0;
      p.slideTimer = 0;
      p.ragdoll.active = false;
      p.gesture = 'none';
      p.vel.set(0, 0, 0);
    }

    this.showBanner('HALF TIME', `${this.homeTeam.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayTeam.shortName}`, '#38bdf8', 3.4);
    soundEngine.playWhistle('long');
    this.emitHud();
  }

  public startSecondHalf(): void {
    if (this.phase !== 'halftime_menu' && this.phase !== 'halftime') return;
    this.half = 2;
    this.matchClockSec = 2700;
    this.fadeAlpha = 0;
    // Partial half-time stamina recovery (cumulative fatigue still carries into 2nd half!)
    for (const p of this.players) {
      if (p.sentOff) continue;
      p.maxStamina = Math.min(100, p.maxStamina + 12);
      p.stamina = Math.min(p.maxStamina, p.stamina + 26);
    }
    this.setupKickoff('away');
    this.showBanner('2nd HALF', 'SEGUNDO TEMPO', '#38bdf8', 2.0);
    soundEngine.playWhistle('short');
    this.emitHud();
  }

  private buildTeamLineupBroadcast(side: 'home' | 'away'): TeamLineupBroadcast {
    const team = side === 'home' ? this.homeTeam : this.awayTeam;
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const squad = side === 'home' ? this.homeSquad : this.awaySquad;
    const byId = new Map(squad.map((p) => [p.id, p]));
    const starters = tactics.lineupIds
      .map((id) => byId.get(id))
      .filter((p): p is PlayerData => Boolean(p))
      .map((p) => ({ number: p.number, name: p.name, position: p.position }));
    const bench = tactics.benchIds
      .map((id) => byId.get(id))
      .filter((p): p is PlayerData => Boolean(p))
      .map((p) => ({ number: p.number, name: p.name, position: p.position }));
    return { team, formation: tactics.formation, starters, bench };
  }

  public setPaused(paused: boolean): void {
    if (this.phase === 'fulltime') return;
    this.isPaused = paused;
    this.onPauseToggle(paused);
    this.emitHud();
  }

  public startManualReplay(): void {
    if (this.replayRecorder.getLength() < 10) return;
    this.isPaused = false;
    this.onPauseToggle(false);
    this.enterReplayMode(this.phase === 'replay' ? this.replayReturnPhase : this.phase);
  }

  public setReplayPlaying(playing: boolean): void {
    this.replayPlaying = playing;
    this.emitHud();
  }
  public setReplaySpeed(speed: number): void {
    this.replaySpeed = speed;
    this.emitHud();
  }
  public setReplayProgress(t: number): void {
    this.replayProgress = Math.max(0, Math.min(1, t));
    this.applyReplayFrame(this.replayProgress);
    this.emitHud();
  }
  public setReplayCameraMode(mode: 'replay_free' | 'replay_ball' | 'replay_scorer'): void {
    this.replayCamMode = mode;
    this.cameraCtrl.mode = mode;
    this.emitHud();
  }
  public exitReplay(): void {
    if (this.phase !== 'replay') return;
    this.cameraCtrl.mode = 'match';
    if (this.config.mode === 'training') {
      this.setupTrainingMode(this.config.trainingSubMode ?? 'free_solo');
    } else if (this.replayReturnPhase === 'kickoff') {
      const kickoffSide = this.scorerPlayer?.side === 'home' ? 'away' : 'home';
      this.setupKickoff(kickoffSide);
    } else {
      this.phase = this.replayReturnPhase;
    }
    this.emitHud();
  }

  public setupTrainingMode(sub: TrainingSubMode): void {
    this.config.trainingSubMode = sub;
    this.spawnAllPlayers();
    this.ballOwner = null;
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.chargeType = 'none';
    this.chargeAmount = 0;

    if (sub === 'free_solo' || sub === 'free_vs_reserves') {
      this.setupKickoff('home');
      this.phase = 'live';
      this.cameraCtrl.mode = 'match';
      this.showBanner(
        sub === 'free_solo' ? 'FREE TRAINING' : 'MATCH TRAINING',
        sub === 'free_solo' ? 'SOMENTE SEU TIME EM CAMPO' : 'TITULARES VS RESERVAS',
        '#38bdf8',
        2.2
      );
    } else if (sub === 'free_kick') {
      this.setupFreeKick('home', this.trainingFreeKickSpot.clone(), false);
      this.showBanner('FREE KICK TRAINING', 'CLIQUE NO MINI-CAMPO PARA ESCOLHER O LOCAL DA BOLA', '#facc15', 2.4);
    } else if (sub === 'corner_left') {
      this.setupCorner('home', new THREE.Vector3(PITCH_HALF_X - 0.5, 0, -PITCH_HALF_Z + 0.5));
      this.showBanner('CORNER KICK (L)', 'MIRE NA AREA E SEGURE CRUZAMENTO OU CHUTE', '#facc15', 2.0);
    } else if (sub === 'corner_right') {
      this.setupCorner('home', new THREE.Vector3(PITCH_HALF_X - 0.5, 0, PITCH_HALF_Z - 0.5));
      this.showBanner('CORNER KICK (R)', 'MIRE NA AREA E SEGURE CRUZAMENTO OU CHUTE', '#facc15', 2.0);
    } else if (sub === 'penalty') {
      this.setupPenalty('home');
      this.showBanner('PENALTY KICK', 'ESCOLHA O CANTO E CARREGUE O CHUTE', '#facc15', 2.0);
    } else if (sub === 'throw_in') {
      this.setupThrowIn('home', new THREE.Vector3(24, 0, PITCH_HALF_Z));
      this.showBanner('THROW IN', 'MIRE NO COMPANHEIRO E APERTE PASSE', '#facc15', 2.0);
    }
    this.emitHud();
  }

  public setTrainingFreeKickSpot(pitchX: number, pitchZ: number): void {
    const cx = Math.max(-10, Math.min(PITCH_HALF_X - 6, pitchX));
    const cz = Math.max(-PITCH_HALF_Z + 4, Math.min(PITCH_HALF_Z - 4, pitchZ));
    this.trainingFreeKickSpot.set(cx, 0, cz);
    if (this.config.mode === 'training') {
      this.config.trainingSubMode = 'free_kick';
      this.setupFreeKick('home', this.trainingFreeKickSpot.clone(), false);
    }
  }

  private getAttackDir(side: 'home' | 'away'): number {
    const base = side === 'home' ? 1 : -1;
    return this.half === 1 ? base : -base;
  }

  private getFormationHomePos(p: SimPlayer): THREE.Vector3 {
    const tactics = p.side === 'home' ? this.homeTactics : this.awayTactics;
    const slots = FORMATIONS[tactics.formation] ?? FORMATIONS['4-3-3'];
    const slot = slots[p.slotIndex] ?? slots[0];
    const dir = this.getAttackDir(p.side);
    const mod = PLAYSTYLE_MODIFIERS[tactics.playStyle];

    const baseX = slot.x * (PITCH_HALF_X - 3) * dir;
    const baseZ = slot.z * (PITCH_HALF_Z - 4) * dir;

    if (p.slotIndex === 0) {
      return new THREE.Vector3(-dir * (PITCH_HALF_X - 2.0), 0, Math.max(-4.2, Math.min(4.2, this.ballPos.z * 0.25)));
    }

    const teamHasBall = this.ballOwner?.side === p.side;
    const ballInfluenceX = this.ballPos.x * 0.36;
    const ballInfluenceZ = this.ballPos.z * 0.28;
    const styleShift = (mod.lineHeight + (teamHasBall ? 7 * mod.supportForward : -6)) * dir;

    const tx = Math.max(-PITCH_HALF_X + 4, Math.min(PITCH_HALF_X - 4, baseX + ballInfluenceX + styleShift));
    const tz = Math.max(-PITCH_HALF_Z + 2.5, Math.min(PITCH_HALF_Z - 2.5, baseZ + ballInfluenceZ));
    return new THREE.Vector3(tx, 0, tz);
  }

  private resetPlayerStates(): void {
    for (const p of this.players) {
      p.isWallMember = false;
      p.vel.set(0, 0, 0);
      p.slideTimer = 0;
      p.stunTimer = 0;
      p.stumbleTimer = 0;
      p.getUpTimer = 0;
      p.gkDiveTimer = 0;
      p.gkHoldingBall = false;
      p.gkPuntTimer = 0;
      p.gkPuntBallDropped = false;
      p.gkPuntKicked = false;
      p.gesture = 'none';
      p.gestureTimer = 0;
      p.prevSpeed = 0;
      p.actionTimer = 0;
      p.actionDuration = 0.4;
      p.prepTarget = undefined;
      p.ragdoll = this.createFreshRagdoll();
    }
  }

  private positionTeamsForKickoff(kickoffSide: 'home' | 'away'): void {
    this.resetPlayerStates();
    for (const p of this.players) {
      if (p.sentOff) {
        p.rig.root.visible = false;
        continue;
      }
      p.rig.root.visible = true;
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';

      const tactics = p.side === 'home' ? this.homeTactics : this.awayTactics;
      const slots = FORMATIONS[tactics.formation] ?? FORMATIONS['4-3-3'];
      const slot = slots[p.slotIndex] ?? slots[0];
      const dir = this.getAttackDir(p.side);

      let kx = Math.min(-0.8, slot.x * 46 - 10) * dir;
      let kz = slot.z * 26 * dir;

      if (p.slotIndex === 0) {
        kx = -dir * (PITCH_HALF_X - 2.0);
        kz = 0;
      } else if (p.side === kickoffSide && p.slotIndex === 9) {
        kx = -dir * 0.65;
        kz = 0;
      } else if (p.side === kickoffSide && p.slotIndex === 7) {
        kx = -dir * 3.5;
        kz = 4.0;
      } else if (p.side !== kickoffSide) {
        const dist = Math.hypot(kx, kz);
        if (dist < 10.2) kx = -dir * 10.8;
      }

      p.pos.set(kx, 0, kz);
      p.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = p.facing;
    }

    this.refPos.set(0, 0, -11);
    this.refFacing = 0;
    this.refAnim = 'idle';
  }

  private setupKickoff(kickoffSide: 'home' | 'away'): void {
    this.phase = 'kickoff';
    this.phaseTimer = 0.65;
    this.setPieceTeam = kickoffSide;
    this.ballPos.set(0, BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.offsideFlaggedIds.clear();
    this.aimArcGroup.visible = false;
    this.cameraCtrl.mode = 'match';

    this.positionTeamsForKickoff(kickoffSide);
    const taker = this.players.find((p) => p.side === kickoffSide && p.slotIndex === 9 && !p.sentOff);
    if (taker) {
      this.ballOwner = taker;
      if (kickoffSide === this.userSide) this.controlledHome = taker;
    }
  }

  // Winning Eleven 2002 Free Kick: kicker breathing with hands on hips, 4-man wall 9.15m ahead, behind-kicker camera!
  private setupFreeKick(side: 'home' | 'away', spot: THREE.Vector3, isIndirect: boolean): void {
    this.resetPlayerStates();
    this.phase = 'set_piece_free_kick';
    this.phaseTimer = 0;
    this.setPieceTeam = side;
    this.setPieceSpot.set(spot.x, 0, spot.z);
    this.ballPos.set(spot.x, BALL_RADIUS, spot.z);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.offsideFlaggedIds.clear();

    const dir = this.getAttackDir(side);
    const targetGoal = new THREE.Vector3(dir * PITCH_HALF_X, 0, 0);
    const toGoal = targetGoal.clone().sub(this.setPieceSpot).setY(0);
    const distToGoal = toGoal.length();
    toGoal.normalize();

    this.setPieceAimYaw = Math.atan2(toGoal.x, toGoal.z);
    this.setPieceCurve = 0;

    const teamPlayers = this.players.filter((p) => p.side === side && !p.sentOff && p.slotIndex > 0);
    teamPlayers.sort((a, b) => b.data.attributes.freeKick - a.data.attributes.freeKick);
    const taker = teamPlayers[0] ?? this.players.find((p) => p.side === side && !p.sentOff)!;
    this.setPieceTaker = taker;
    if (side === this.userSide) this.controlledHome = taker;

    const oppOutfield = this.players.filter((p) => p.side !== side && !p.sentOff && p.slotIndex > 0);
    const wallCount = !isIndirect && distToGoal < 38 ? Math.min(4, oppOutfield.length) : 0;
    const wallPerp = new THREE.Vector3(-toGoal.z, 0, toGoal.x);

    for (const p of this.players) {
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
      if (p.sentOff) continue;

      if (p === taker) {
        p.pos.copy(this.setPieceSpot).addScaledVector(toGoal, -2.0);
        p.facing = this.setPieceAimYaw;
        p.anim = 'fk_breathe'; // Hands on hips + rhythmic pulsing chest breathing!
      } else if (p.slotIndex === 0) {
        const gkDir = this.getAttackDir(p.side);
        p.pos.set(-gkDir * (PITCH_HALF_X - 1.7), 0, p.side !== side ? Math.sign(-this.setPieceSpot.z || 1) * 1.4 : 0);
        p.facing = gkDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        const homePos = this.getFormationHomePos(p);
        if (p.side !== side && homePos.distanceTo(this.setPieceSpot) < 10.5) {
          homePos.copy(this.setPieceSpot).addScaledVector(toGoal, 11.5);
        }
        p.pos.copy(homePos);
        p.facing = Math.atan2(this.setPieceSpot.x - p.pos.x, this.setPieceSpot.z - p.pos.z);
      }
    }

    for (let i = 0; i < wallCount; i++) {
      const wp = oppOutfield[i];
      wp.isWallMember = true;
      const offset = (i - (wallCount - 1) / 2) * 0.68;
      wp.pos.copy(this.setPieceSpot).addScaledVector(toGoal, 9.15).addScaledVector(wallPerp, offset);
      wp.facing = Math.atan2(-toGoal.x, -toGoal.z);
    }

    this.refPos.copy(this.setPieceSpot).addScaledVector(wallPerp, 7.5);
    this.refFacing = Math.atan2(this.setPieceSpot.x - this.refPos.x, this.setPieceSpot.z - this.refPos.z);
    this.refAnim = 'idle';

    this.cameraCtrl.mode = 'free_kick';
    this.aimArcGroup.visible = side === this.userSide;
  }

  private setupCorner(side: 'home' | 'away', cornerPos: THREE.Vector3): void {
    this.resetPlayerStates();
    this.phase = 'set_piece_corner';
    this.phaseTimer = 0;
    this.setPieceTeam = side;
    const cx = Math.sign(cornerPos.x || 1) * (PITCH_HALF_X - 0.5);
    const cz = Math.sign(cornerPos.z || 1) * (PITCH_HALF_Z - 0.5);
    this.setPieceSpot.set(cx, 0, cz);
    this.ballPos.set(cx, BALL_RADIUS, cz);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.offsideFlaggedIds.clear();

    const dir = this.getAttackDir(side);
    const boxCenter = new THREE.Vector3(dir * (PITCH_HALF_X - 11), 0, 0);
    const toBox = boxCenter.clone().sub(this.setPieceSpot).normalize();
    this.setPieceAimYaw = Math.atan2(toBox.x, toBox.z);
    this.setPieceCurve = cz > 0 ? -0.45 : 0.45;

    const takers = this.players.filter((p) => p.side === side && !p.sentOff && p.slotIndex > 0);
    takers.sort((a, b) => b.data.attributes.longPass - a.data.attributes.longPass);
    const taker = takers[0]!;
    this.setPieceTaker = taker;
    if (side === this.userSide) this.controlledHome = taker;

    let attBoxIdx = 0;
    let defBoxIdx = 0;
    for (const p of this.players) {
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
      if (p.sentOff) continue;

      if (p === taker) {
        p.pos.copy(this.setPieceSpot).addScaledVector(toBox, -1.4);
        p.facing = this.setPieceAimYaw;
        p.anim = 'fk_breathe';
      } else if (p.slotIndex === 0) {
        const gDir = this.getAttackDir(p.side);
        p.pos.set(-gDir * (PITCH_HALF_X - 1.8), 0, 0);
        p.facing = gDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (p.side === side && attBoxIdx < 5) {
        p.pos.set(dir * (PITCH_HALF_X - 8 - (attBoxIdx % 2) * 4.5), 0, (attBoxIdx - 2) * 3.4);
        p.facing = Math.atan2(cx - p.pos.x, cz - p.pos.z);
        attBoxIdx++;
      } else if (p.side !== side && defBoxIdx < 6) {
        p.pos.set(dir * (PITCH_HALF_X - 6.5 - (defBoxIdx % 2) * 4), 0, (defBoxIdx - 2.5) * 3.2);
        p.facing = Math.atan2(cx - p.pos.x, cz - p.pos.z);
        defBoxIdx++;
      } else {
        p.pos.set(dir * 12, 0, (p.slotIndex - 5) * 4.5);
      }
    }

    this.cameraCtrl.mode = 'corner';
    this.aimArcGroup.visible = side === this.userSide;
  }

  private setupThrowIn(side: 'home' | 'away', spot: THREE.Vector3): void {
    this.resetPlayerStates();
    this.phase = 'set_piece_throw_in';
    this.phaseTimer = 0;
    this.setPieceTeam = side;
    const tx = Math.max(-PITCH_HALF_X + 2, Math.min(PITCH_HALF_X - 2, spot.x));
    const tz = Math.sign(spot.z || 1) * (PITCH_HALF_Z + 0.35);
    this.setPieceSpot.set(tx, 0, tz);
    this.ballPos.set(tx, 1.82, tz);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.offsideFlaggedIds.clear();

    const inward = new THREE.Vector3(0, 0, -Math.sign(tz || 1));
    this.setPieceAimYaw = Math.atan2(inward.x, inward.z);

    const candidates = this.players.filter((p) => p.side === side && !p.sentOff && p.slotIndex > 0);
    candidates.sort((a, b) => a.pos.distanceTo(this.setPieceSpot) - b.pos.distanceTo(this.setPieceSpot));
    const taker = candidates[0]!;
    this.setPieceTaker = taker;
    if (side === this.userSide) this.controlledHome = taker;

    let mateNear = 0;
    for (const p of this.players) {
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
      if (p.sentOff) continue;
      if (p === taker) {
        p.pos.set(tx, 0, tz);
        p.facing = this.setPieceAimYaw;
      } else if (p.side === side && mateNear < 2 && p.slotIndex > 0) {
        const dir = this.getAttackDir(side);
        p.pos.set(
          Math.max(-PITCH_HALF_X + 4, Math.min(PITCH_HALF_X - 4, tx + (mateNear === 0 ? dir * 7 : -dir * 5))),
          0,
          tz - Math.sign(tz) * (7 + mateNear * 4)
        );
        p.facing = Math.atan2(tx - p.pos.x, tz - p.pos.z);
        mateNear++;
      } else if (p.slotIndex > 0) {
        const hp = this.getFormationHomePos(p);
        if (hp.distanceTo(this.setPieceSpot) < 5) hp.z -= Math.sign(tz) * 6;
        p.pos.copy(hp);
      }
    }

    this.cameraCtrl.mode = 'throw_in';
    this.aimArcGroup.visible = side === this.userSide;
  }

  private setupGoalKick(side: 'home' | 'away'): void {
    this.resetPlayerStates();
    this.phase = 'set_piece_goal_kick';
    this.phaseTimer = 0;
    this.setPieceTeam = side;
    const dir = this.getAttackDir(side);
    const gx = -dir * (PITCH_HALF_X - 5.5);
    this.setPieceSpot.set(gx, 0, 2.2);
    this.ballPos.set(gx, BALL_RADIUS, 2.2);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.offsideFlaggedIds.clear();

    const gk = this.players.find((p) => p.side === side && p.slotIndex === 0)!;
    this.setPieceTaker = gk;
    this.setPieceAimYaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (side === this.userSide) this.controlledHome = gk;

    for (const p of this.players) {
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
      if (p.sentOff) continue;
      if (p === gk) {
        p.pos.set(gx - dir * 1.2, 0, 2.2);
        p.facing = this.setPieceAimYaw;
      } else {
        const hp = this.getFormationHomePos(p);
        if (p.side !== side && Math.abs(hp.x + dir * PITCH_HALF_X) < 18) {
          hp.x = -dir * (PITCH_HALF_X - 20);
        }
        p.pos.copy(hp);
      }
    }

    this.cameraCtrl.mode = 'match';
    this.aimArcGroup.visible = side === this.userSide;
  }

  private setupPenalty(side: 'home' | 'away'): void {
    this.resetPlayerStates();
    this.phase = 'set_piece_penalty';
    this.phaseTimer = 0;
    this.setPieceTeam = side;
    const dir = this.getAttackDir(side);
    const px = dir * (PITCH_HALF_X - 11.0);
    this.setPieceSpot.set(px, 0, 0);
    this.ballPos.set(px, BALL_RADIUS, 0);
    this.ballVel.set(0, 0, 0);
    this.ballSpinY = 0;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.offsideFlaggedIds.clear();

    this.setPieceAimYaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.setPieceCurve = 0;

    const takers = this.players.filter((p) => p.side === side && !p.sentOff && p.slotIndex > 0);
    takers.sort((a, b) => b.data.attributes.shotAccuracy - a.data.attributes.shotAccuracy);
    const taker = takers[0]!;
    this.setPieceTaker = taker;
    if (side === this.userSide) this.controlledHome = taker;

    let arcIdx = 0;
    for (const p of this.players) {
      p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
      if (p.sentOff) continue;
      if (p === taker) {
        p.pos.set(px - dir * 3.0, 0, 0);
        p.facing = this.setPieceAimYaw;
        p.anim = 'fk_breathe';
      } else if (p.slotIndex === 0 && p.side !== side) {
        p.pos.set(dir * (PITCH_HALF_X - 0.5), 0, 0);
        p.facing = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else if (p.slotIndex === 0 && p.side === side) {
        p.pos.set(-dir * (PITCH_HALF_X - 2.0), 0, 0);
      } else {
        const zOff = (arcIdx % 2 === 0 ? 1 : -1) * (3.5 + Math.floor(arcIdx / 2) * 2.4);
        p.pos.set(dir * (PITCH_HALF_X - 19.5), 0, zOff);
        p.facing = this.setPieceAimYaw;
        arcIdx++;
      }
    }

    this.cameraCtrl.mode = 'penalty';
    this.aimArcGroup.visible = side === this.userSide;
  }

  private showBanner(text: string, sub: string, color = '#facc15', duration = 2.2, isGoal = false): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerColor = color;
    this.bannerTimer = duration;
    this.isGoalBanner = isGoal;
  }

  // Smooth fade-out -> reposition -> players walk/jog naturally into set-piece spots while fading in!
  private beginOutOfPlayFade(setupFn: () => void): void {
    if (this.phase === 'out_of_play_fade') return;
    this.phase = 'out_of_play_fade';
    this.outFadeTimer = 0;
    this.outFadeSwitched = false;
    this.pendingOutAction = setupFn;
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;
  }

  private addSetPieceWalkInPrep(): void {
    this.setPiecePrepTimer = 1.05;
    for (const p of this.players) {
      if (p.sentOff) continue;
      p.prepTarget = p.pos.clone();
      // Offset players naturally 2.2m..3.8m away so they visibly walk/jog into position as screen fades in!
      const ang = Math.atan2(-p.pos.x, -p.pos.z) + (Math.random() - 0.5) * 1.2;
      const dist = p === this.setPieceTaker ? 2.4 : 2.8 + Math.random() * 1.4;
      p.pos.x += Math.sin(ang) * dist;
      p.pos.z += Math.cos(ang) * dist;
      this.clampToPitch(p.pos);
    }
  }

  // Launch protective physics ragdoll fall when a player is brought down by a slide tackle!
  private triggerRagdollFall(victim: SimPlayer, impactDir: THREE.Vector3): void {
    victim.anim = 'ragdoll_fall';
    victim.animPhase = 0;
    victim.vel.copy(impactDir).multiplyScalar(6.5);
    victim.ragdoll = {
      active: true,
      time: 0,
      fallPitch: 0,
      fallRoll: 0,
      fallYaw: (Math.random() - 0.5) * 0.5,
      impactHeight: 0.94,
      velY: 2.4, // slight upward pop from tackle sweep before gravity pulls them down
      braceSide: Math.random() < 0.5 ? 1 : -1,
    };
  }

  private updateRagdoll(p: SimPlayer, dt: number): void {
    const rd = p.ragdoll;
    if (!rd.active) return;
    rd.time += dt;
    // Ballistic gravity & turf slide
    rd.velY -= 12.5 * dt;
    rd.impactHeight += rd.velY * dt;
    if (rd.impactHeight <= 0.19) {
      rd.impactHeight = 0.19;
      if (rd.velY < -1.2) {
        rd.velY = -rd.velY * 0.24;
        // Flying grass blades & dirt clods on turf impact!
        this.turfParticles.burst(p.pos, p.vel.clone().normalize(), 12, 1.0);
      } else {
        rd.velY = 0;
      }
    }
    const targetPitch = -1.48;
    const targetRoll = rd.braceSide * 0.42;
    rd.fallPitch += (targetPitch - rd.fallPitch) * Math.min(1, dt * 6.5);
    rd.fallRoll += (targetRoll - rd.fallRoll) * Math.min(1, dt * 5.2);

    p.pos.addScaledVector(p.vel, dt);
    p.vel.multiplyScalar(Math.pow(0.05, dt));
    this.clampToPitch(p.pos);
  }

  private triggerFoul(fouler: SimPlayer, fouled: SimPlayer, tackleDir: THREE.Vector3): void {
    if (this.phase !== 'live') return;
    const attackingSide = fouled.side;
    const attackDir = this.getAttackDir(attackingSide);
    const spot = fouled.pos.clone();

    if (fouler.side === 'home') this.homeFouls++;
    else this.awayFouls++;

    const inOppBox = attackDir * spot.x > PITCH_HALF_X - 16.5 && Math.abs(spot.z) < 20.16;
    const fromBehind = Math.cos(fouler.facing - fouled.facing) > 0.35;
    const defendersAhead = this.players.filter(
      (p) => p.side === fouler.side && !p.sentOff && p.slotIndex > 0 && p !== fouler && p.pos.x * attackDir > fouled.pos.x * attackDir
    ).length;
    const lastMan = defendersAhead === 0 && fouled.pos.x * attackDir > 12;

    let card: 'none' | 'yellow' | 'red' = 'none';
    if (lastMan && fromBehind) {
      card = 'red';
    } else if (fromBehind || inOppBox || Math.random() < 0.62) {
      fouler.yellowCards++;
      card = fouler.yellowCards >= 2 ? 'red' : 'yellow';
    }

    this.phase = 'foul_sequence';
    this.phaseTimer = 3.8; // Extra time so referee visibly runs over and pulls out the card!
    this.fouledPlayer = fouled;
    this.foulerPlayer = fouler;
    this.pendingRefCard = card;
    this.refCardShown = false;
    this.pendingSetPieceAfterFoul = inOppBox ? 'penalty' : 'free_kick';
    this.setPieceTeam = attackingSide;
    this.setPieceSpot.copy(spot);
    this.focusPos.copy(fouled.pos);
    fouled.gkHoldingBall = false;
    fouled.gkPuntTimer = 0;
    this.ballOwner = null;
    this.ballVel.multiplyScalar(0.18);

    // Trigger protective ragdoll fall on fouled player & complaining gesture on fouler!
    this.triggerRagdollFall(fouled, tackleDir);
    fouler.anim = 'complain';
    fouler.animPhase = 0;

    // Referee starts from his actual position (clamped within 9m so run-over is crisp & dramatic) and RUNS to fouler!
    const toRef = this.refPos.clone().sub(fouler.pos);
    if (toRef.length() > 9.5) {
      toRef.normalize().multiplyScalar(9.5);
      this.refPos.copy(fouler.pos).add(toRef);
    } else if (toRef.length() < 4.5) {
      this.refPos.set(fouler.pos.x + 5.8, 0, fouler.pos.z + 4.4);
    }
    this.refAnim = 'jog';
    this.cardPopup = null;
    if (card === 'none') {
      this.showBanner(
        inOppBox ? 'PENALTY KICK' : 'FREE KICK',
        `${attackingSide === 'home' ? this.homeTeam.name : this.awayTeam.name}`,
        '#f97316',
        2.3
      );
    } else {
      this.showBanner(inOppBox ? 'PENALTY KICK!' : 'FOUL!', 'REFEREE APPROACHING...', '#f97316', 1.4);
    }

    soundEngine.playWhistle('foul');
    soundEngine.playCrowdReaction('foul_boo');
    this.cameraCtrl.mode = 'foul_ref';
  }

  private triggerGoal(scoringSide: 'home' | 'away', isOwnGoal = false): void {
    if (this.phase !== 'live') return;
    if (this.config.mode !== 'training') {
      if (scoringSide === 'home') this.homeScore++;
      else this.awayScore++;
    }

    const scorer =
      !isOwnGoal && this.lastTouchPlayer && this.lastTouchPlayer.side === scoringSide
        ? this.lastTouchPlayer
        : this.players.find((p) => p.side === scoringSide && p.slotIndex === 9)!;
    this.scorerPlayer = scorer;
    this.focusPos.copy(scorer.pos);
    this.ballOwner = null;
    this.chargeType = 'none';
    this.chargeAmount = 0;

    // Living celebration & non-frozen conceding team (GK laments in place with hands on hips!)
    for (const p of this.players) {
      if (p.sentOff) continue;
      p.gkHoldingBall = false;
      p.vel.set(0, 0, 0);
      if (p.side === scoringSide) {
        p.anim = p === scorer ? 'celebrate_run' : 'jog';
        p.animPhase = 0;
      } else if (p.slotIndex === 0) {
        // Conceding Goalkeeper stands in place, hands on hips, head bowed!
        p.anim = 'gk_lament';
        p.animPhase = 0;
      } else {
        // Conceding outfield players walk slowly back toward their half lamenting & talking!
        p.anim = p.slotIndex % 2 === 0 ? 'talk_disappointed' : 'walk_disappointed';
        p.animPhase = Math.random() * 4;
      }
    }

    const team = scoringSide === 'home' ? this.homeTeam : this.awayTeam;
    const goalMinute = Math.max(1, Math.min(90, Math.floor(this.matchClockSec / 60) + 1));
    if (this.config.mode !== 'training') {
      this.goalEvents.push({
        minute: goalMinute,
        scorerName: scorer.data.shortName,
        teamShort: team.shortName,
        side: scoringSide,
        isOwnGoal,
      });
    }
    const subText = isOwnGoal
      ? `OWN GOAL - ${team.name.toUpperCase()}`
      : `${scorer.data.name.toUpperCase()} #${scorer.data.number} - ${team.name.toUpperCase()}`;
    this.showBanner(isOwnGoal ? 'OWN GOAL!!' : 'GOAL!!', subText, '#facc15', 3.6, true);
    soundEngine.playCrowdReaction('goal');
    soundEngine.playWhistle('short');

    this.phase = 'goal_celebration';
    this.phaseTimer = 3.5;
    this.cameraCtrl.mode = 'celebration';
  }

  private enterReplayMode(returnPhase: MatchPhase): void {
    this.replayReturnPhase = returnPhase;
    this.phase = 'replay';
    this.replayPlaying = true;
    this.replaySpeed = 0.5;
    this.replayProgress = 0;
    this.replayCamMode = 'replay_ball';
    this.aimArcGroup.visible = false;
    this.cameraCtrl.enterReplay(this.ballPos);
    this.applyReplayFrame(0);
    this.emitHud();
  }

  private applyReplayFrame(normT: number): void {
    const f = this.replayRecorder.getFrameAt(normT);
    if (!f) return;
    this.ballPos.set(f.ballX, f.ballY, f.ballZ);
    this.ballMesh.position.copy(this.ballPos);
    this.ballMesh.rotation.x = f.ballRotX;
    this.ballMesh.rotation.z = f.ballRotZ;
    this.ballShadow.position.set(f.ballX, 0.028, f.ballZ);

    this.refPos.set(f.refX, 0, f.refZ);
    this.refereeRig.root.position.copy(this.refPos);
    this.refereeRig.root.rotation.y = f.refRotY;
    this.refereeRig.update(f.refAnim, normT * 18);

    for (let i = 0; i < this.players.length && i < f.players.length; i++) {
      const snap = f.players[i];
      const p = this.players[i];
      p.rig.root.visible = snap.visible;
      p.rig.root.position.set(snap.x, snap.y, snap.z);
      p.rig.root.rotation.y = snap.rotY;
      p.rig.updatePose({
        anim: snap.anim,
        phase: snap.phase,
        dt: 0.033,
        speedNorm: 0.7,
        turnRate: 0,
        headYaw: 0,
        headPitch: 0,
      });
      p.rig.setIndicator(false);
    }
  }

  private recordOffsideSnapshot(passer: SimPlayer): void {
    this.offsideFlaggedIds.clear();
    if (this.config.mode === 'training' && this.config.trainingSubMode === 'free_solo') return;

    const dir = this.getAttackDir(passer.side);
    const oppXs = this.players
      .filter((p) => p.side !== passer.side && !p.sentOff)
      .map((p) => p.pos.x * dir)
      .sort((a, b) => b - a);
    if (oppXs.length < 2) return;
    const secondLastOpp = oppXs[1];
    const ballLine = this.ballPos.x * dir;
    const offsideLine = Math.max(0, ballLine, secondLastOpp);

    for (const mate of this.players) {
      if (mate.side !== passer.side || mate === passer || mate.sentOff) continue;
      if (mate.pos.x * dir > offsideLine + 0.55) {
        this.offsideFlaggedIds.add(mate.data.id);
      }
    }
    this.offsideSide = passer.side;
  }

  private checkOffsideOnTouch(player: SimPlayer): boolean {
    if (!this.offsideSide || this.offsideFlaggedIds.size === 0) return false;
    if (player.side !== this.offsideSide) {
      this.offsideFlaggedIds.clear();
      this.offsideSide = null;
      return false;
    }
    if (this.offsideFlaggedIds.has(player.data.id)) {
      this.offsideFlaggedIds.clear();
      this.offsideSide = null;
      this.offsideSpot.copy(player.pos);
      soundEngine.playWhistle('foul');
      this.showBanner('OFFSIDE', `${player.data.name} - IMPEDIMENTO`, '#f97316', 2.0);
      const defendingSide = player.side === 'home' ? 'away' : 'home';
      this.setupFreeKick(defendingSide, this.offsideSpot, true);
      return true;
    }
    return false;
  }

  private kickBall(
    kicker: SimPlayer,
    dirXZ: THREE.Vector3,
    speed: number,
    loftY: number,
    spinY = 0,
    isShot = false,
    checkOffside = true
  ): void {
    if (checkOffside && !isShot) {
      this.recordOffsideSnapshot(kicker);
    } else if (isShot) {
      this.offsideFlaggedIds.clear();
      if (kicker.side === 'home') this.homeShots++;
      else this.awayShots++;
    }
    if (!isShot) {
      if (kicker.side === 'home') this.homePasses++;
      else this.awayPasses++;
    }

    const d = dirXZ.clone().setY(0);
    if (d.lengthSq() < 0.0001) {
      d.set(Math.sin(kicker.facing), 0, Math.cos(kicker.facing));
    } else {
      d.normalize();
    }

    const fatigueErr = kicker.stamina < 30 ? (1 - kicker.stamina / 30) * 0.08 : 0;
    const accFactor = isShot
      ? (1 - kicker.data.attributes.shotAccuracy / 120) * 0.11 + fatigueErr
      : (1 - kicker.data.attributes.shortPass / 130) * 0.065 + fatigueErr;
    const angleErr = (Math.random() - 0.5) * accFactor;
    const cosE = Math.cos(angleErr);
    const sinE = Math.sin(angleErr);
    const fx = d.x * cosE - d.z * sinE;
    const fz = d.x * sinE + d.z * cosE;

    this.ballOwner = null;
    this.lastTouchPlayer = kicker;
    this.lastTouchSide = kicker.side;
    this.kickImmunityPlayer = kicker;
    this.kickImmunityTimer = 0.24;
    this.pickupCooldown = 0.12;

    this.ballPos.set(kicker.pos.x + fx * 0.58, Math.max(BALL_RADIUS, this.ballPos.y), kicker.pos.z + fz * 0.58);
    this.ballVel.set(fx * speed, loftY, fz * speed);
    this.ballSpinY = spinY;

    kicker.facing = Math.atan2(fx, fz);
    kicker.anim = isShot ? 'shoot' : 'pass';
    kicker.animPhase = 0;
    kicker.actionDuration = isShot ? 0.46 : 0.40;
    kicker.actionTimer = kicker.actionDuration;
    soundEngine.playKick(Math.min(1, speed / 34));
  }

  // PES 6 Assisted Pass Target Finder (generous directional cone + open lane weighting!)
  private findPassTarget(passer: SimPlayer, aimDir: THREE.Vector3, preferAhead = false): SimPlayer | null {
    const dir = aimDir.clone().setY(0);
    if (dir.lengthSq() < 0.01) dir.set(Math.sin(passer.facing), 0, Math.cos(passer.facing));
    dir.normalize();

    let best: SimPlayer | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.side !== passer.side || mate === passer || mate.sentOff) continue;
      const toMate = mate.pos.clone().sub(passer.pos).setY(0);
      const dist = toMate.length();
      if (dist < 2.0 || dist > 56) continue;
      toMate.normalize();
      const dot = dir.dot(toMate);
      // Generous PES 6 assisted pass cone (~80 degrees half-angle) so passes feel crisp & reliable
      if (dot < 0.15) continue;
      const score =
        dot * 3.6 -
        dist * 0.028 +
        (preferAhead ? (mate.pos.x - passer.pos.x) * this.getAttackDir(passer.side) * 0.05 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  // PES 6 Defensive Cursor Change (L1 / Q / Tab): switches cleanly to best defender near ball!
  private switchControlledPlayer(): void {
    const team = this.players.filter((p) => p.side === this.userSide && !p.sentOff && p.slotIndex > 0);
    if (team.length === 0) return;
    // Score defenders favoring proximity to ball AND goal-side positioning
    const ownGoalX = -this.getAttackDir(this.userSide) * PITCH_HALF_X;
    team.sort((a, b) => {
      const da = a.pos.distanceTo(this.ballPos) + Math.abs(a.pos.x - ownGoalX) * 0.06;
      const db = b.pos.distanceTo(this.ballPos) + Math.abs(b.pos.x - ownGoalX) * 0.06;
      return da - db;
    });
    if (team[0] === this.controlledHome && team.length > 1) {
      this.controlledHome = team[1];
    } else {
      this.controlledHome = team[0];
    }
  }

  // Authentic PS1 30 FPS fixed-cadence main loop!
  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const deltaSec = Math.min(0.1, Math.max(0, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.fpsAccum += deltaSec;

    // Lock rendering & animation cadence cleanly to 30 FPS (authentic PlayStation 1 feel!)
    if (this.fpsAccum < this.targetFrameStep) return;
    const stepDt = Math.min(0.05, this.fpsAccum);
    this.fpsAccum %= this.targetFrameStep;

    const input = this.input.poll();
    if (
      input.pausePressed &&
      this.phase !== 'fulltime' &&
      this.phase !== 'replay' &&
      this.phase !== 'halftime_menu'
    ) {
      if (this.phase === 'intro_pan' || this.phase === 'intro_entrance' || this.phase === 'intro_lineups') {
        this.skipIntro();
        return;
      }
      this.setPaused(!this.isPaused);
      return;
    }

    if (!this.isPaused) {
      this.elapsedRealSec += stepDt;
      this.step(stepDt, input);
    }

    this.renderer.render(this.scene, this.cameraCtrl.camera);

    this.hudThrottle += stepDt;
    if (this.hudThrottle >= 0.066) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  };

  private step(dt: number, input: InputState): void {
    // Animate giant waving flags, crowd camera flashes, club-colored smoke plumes, goal nets & turf particles!
    const isHypeMoment =
      this.phase === 'intro_pan' ||
      this.phase === 'intro_entrance' ||
      this.phase === 'intro_lineups' ||
      this.phase === 'goal_celebration';
    this.stadiumRig.updateDynamicElements(dt, this.elapsedRealSec, isHypeMoment ? 1.0 : 0.42);
    this.turfParticles.update(dt);

    this.crowdAnimTimer += dt;
    const crowdPeriod = this.phase === 'goal_celebration' ? 0.14 : 0.52;
    if (this.crowdAnimTimer >= crowdPeriod) {
      this.crowdAnimTimer = 0;
      this.crowdFrame = 1 - this.crowdFrame;
      this.stadiumRig.homeCrowdMat.map = this.crowdFrame === 0 ? this.stadiumRig.homeCrowdTexA : this.stadiumRig.homeCrowdTexB;
      this.stadiumRig.homeCrowdMat.needsUpdate = true;
      this.stadiumRig.awayCrowdMat.map = this.crowdFrame === 0 ? this.stadiumRig.awayCrowdTexA : this.stadiumRig.awayCrowdTexB;
      this.stadiumRig.awayCrowdMat.needsUpdate = true;
    }
    const windT = this.elapsedRealSec * 4;
    for (const fl of this.stadiumRig.cornerFlags) {
      fl.rotation.y = Math.sin(windT) * 0.35;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = '';
        this.bannerSub = '';
        this.isGoalBanner = false;
      }
    }

    // Smooth Fade-Out -> Reposition -> Fade-In transition for Throw-in, Corner, Goal Kick!
    if (this.phase === 'out_of_play_fade') {
      this.outFadeTimer += dt;
      // 0..0.55s: natural slowdown; 0.55..0.95s: fade to black; 0.95s: switch; 0.95..1.35s: fade back in!
      if (this.outFadeTimer < 0.55) {
        this.fadeAlpha = 0;
        this.updateBallPhysics(dt, false);
        for (const p of this.players) {
          if (p.sentOff) continue;
          p.vel.multiplyScalar(Math.pow(0.18, dt));
          p.pos.addScaledVector(p.vel, dt);
          p.anim = p.vel.length() > 0.8 ? 'jog' : 'idle';
          p.animPhase += dt * (p.vel.length() * 1.05 + 0.65);
        }
        this.syncVisuals(dt);
      } else if (this.outFadeTimer < 0.95) {
        this.fadeAlpha = Math.min(1, (this.outFadeTimer - 0.55) / 0.4);
      } else if (!this.outFadeSwitched) {
        this.outFadeSwitched = true;
        this.fadeAlpha = 1;
        const action = this.pendingOutAction;
        this.pendingOutAction = null;
        if (action) action();
        this.addSetPieceWalkInPrep();
        this.syncVisuals(dt);
      }
      return;
    }

    // Smoothly clear fade alpha once back in set piece!
    if (this.fadeAlpha > 0) {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.4);
    }

    // Track nearest opponent for WE2002 right-side HUD nameplate
    let bestOpp: SimPlayer | null = null;
    let bestOppD = Infinity;
    for (const p of this.players) {
      if (p.side === this.userSide || p.sentOff) continue;
      const d = p.pos.distanceTo(this.ballPos);
      if (d < bestOppD) {
        bestOppD = d;
        bestOpp = p;
      }
    }
    if (bestOpp) this.activeAwayHudPlayer = bestOpp;

    // Replay Mode
    if (this.phase === 'replay') {
      if (this.replayCamMode === 'replay_free') {
        this.cameraCtrl.adjustFreeCamera(0, 0, 0, input.moveX * dt * 16, -input.moveZ * dt * 16);
      } else {
        this.cameraCtrl.adjustFreeCamera(input.moveX * dt * 1.4, input.moveZ * dt * 0.8, 0);
      }
      if (this.replayPlaying && this.replayRecorder.getLength() > 1) {
        const durSec = this.replayRecorder.getLength() / 30;
        this.replayProgress += (dt * this.replaySpeed) / Math.max(1, durSec);
        if (this.replayProgress >= 1) this.replayProgress = 0;
        this.applyReplayFrame(this.replayProgress);
      }
      const scorerSnapPos = this.scorerPlayer ? this.scorerPlayer.rig.root.position : this.ballPos;
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        scorerPos: scorerSnapPos,
        attackDirX: this.getAttackDir(this.userSide),
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
      return;
    }

    // === PRE-MATCH BROADCAST INTRO: 1. Stadium Pan -> 2. Tunnel Entrance -> 3. Starting XI & Bench ===
    if (this.phase === 'intro_pan') {
      this.cinematicElapsed += dt;
      if (input.passPressed || input.shootPressed) {
        this.skipIntro();
        return;
      }
      const u = Math.min(1, this.cinematicElapsed / this.cinematicDuration);
      this.cameraCtrl.mode = 'intro_pan';
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
        cinematicProgress: u,
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);

      if (this.cinematicElapsed >= this.cinematicDuration) {
        this.phase = 'intro_entrance';
        this.cinematicElapsed = 0;
        this.cinematicDuration = 7.2;
        this.cameraCtrl.mode = 'intro_entrance';
        this.showBanner('PLAYER ENTRANCE', `${this.homeTeam.name.toUpperCase()}  vs  ${this.awayTeam.name.toUpperCase()}`, '#facc15', 3.4);
        soundEngine.playCrowdReaction('goal');
      }
      return;
    }

    if (this.phase === 'intro_entrance') {
      this.cinematicElapsed += dt;
      if (input.passPressed || input.shootPressed) {
        this.skipIntro();
        return;
      }
      const u = Math.min(1, this.cinematicElapsed / this.cinematicDuration);

      // STAGE 1 (u < 0.44): Both teams march together in two parallel columns straight to midfield!
      // STAGE 2 (0.44..0.72): Teams peel off left & right from midfield into the classic horizontal lineup!
      // STAGE 3 (u >= 0.72): Lined up facing main stand — natural crowd waves, head turns, & warm-up hops!
      for (const p of this.players) {
        if (p.sentOff) continue;
        const colX = p.side === 'home' ? -1.25 : 1.25;
        const midStopZ = 1.6 + p.slotIndex * 1.05;
        const lineX = p.side === 'home' ? -(1.8 + p.slotIndex * 1.12) : 1.8 + p.slotIndex * 1.12;

        if (u < 0.44) {
          // Stage 1: March straight up in two neat columns toward center pitch
          const marchTarget = new THREE.Vector3(colX, 0, midStopZ);
          const toMarch = marchTarget.sub(p.pos);
          const dist = toMarch.length();
          if (dist > 0.25) {
            toMarch.normalize();
            const walkSpd = 8.4;
            p.pos.addScaledVector(toMarch, Math.min(dist, walkSpd * dt));
            p.facing = Math.atan2(toMarch.x, toMarch.z);
            p.anim = 'jog';
            p.animPhase += dt * 4.4;
          } else {
            p.anim = 'idle';
            p.animPhase += dt * 1.1;
          }
        } else if (u < 0.72) {
          // Stage 2: Fan out cleanly from the midfield columns into the horizontal pre-match line!
          const lineTarget = new THREE.Vector3(lineX, 0, 0.8);
          const toLine = lineTarget.sub(p.pos);
          const dist = toLine.length();
          if (dist > 0.25) {
            toLine.normalize();
            const fanSpd = 7.2;
            p.pos.addScaledVector(toLine, Math.min(dist, fanSpd * dt));
            p.facing = Math.atan2(toLine.x, toLine.z);
            p.anim = 'jog';
            p.animPhase += dt * 4.6;
          } else {
            let dF = 0 - p.facing;
            while (dF > Math.PI) dF -= Math.PI * 2;
            while (dF < -Math.PI) dF += Math.PI * 2;
            p.facing += dF * Math.min(1, dt * 8);
            p.anim = 'idle';
            p.animPhase += dt * 1.2;
          }
        } else {
          // Stage 3: Proudly lined up facing the main broadcast stand — waving, head scanning & warm-up hops!
          const lineTarget = new THREE.Vector3(lineX, 0, 0.8);
          p.pos.lerp(lineTarget, Math.min(1, dt * 6));
          let dF = 0 - p.facing;
          while (dF > Math.PI) dF -= Math.PI * 2;
          while (dF < -Math.PI) dF += Math.PI * 2;
          p.facing += dF * Math.min(1, dt * 7);
          const role = p.index % 3;
          p.anim = role === 0 ? 'intro_wave' : role === 1 ? 'warmup_hop' : 'idle';
          p.animPhase += dt * 1.35;
        }
        p.rig.root.position.copy(p.pos);
        p.rig.root.rotation.y = p.facing;
        p.rig.updatePose({
          anim: p.anim,
          phase: p.animPhase,
          dt,
          speedNorm: p.anim === 'jog' ? 0.36 : 0,
          turnRate: 0,
          headYaw: Math.sin(this.elapsedRealSec * 1.1 + p.index * 1.4) * 0.45,
          headPitch: -0.04,
        });
        p.rig.setIndicator(false);
      }

      // Referee leads the two columns to exact midfield center
      const refTarget = new THREE.Vector3(0, 0, 0.8);
      const toRef = refTarget.clone().sub(this.refPos);
      if (toRef.length() > 0.3) {
        toRef.normalize();
        this.refPos.addScaledVector(toRef, 8.6 * dt);
        this.refFacing = Math.atan2(toRef.x, toRef.z);
        this.refAnim = 'jog';
      } else {
        let dF = 0 - this.refFacing;
        while (dF > Math.PI) dF -= Math.PI * 2;
        while (dF < -Math.PI) dF += Math.PI * 2;
        this.refFacing += dF * Math.min(1, dt * 7);
        this.refAnim = 'idle';
      }
      this.refereeRig.root.position.copy(this.refPos);
      this.refereeRig.root.rotation.y = this.refFacing;
      this.refereeRig.update(this.refAnim, this.elapsedRealSec * 4.5, dt);

      this.cameraCtrl.mode = 'intro_entrance';
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
        cinematicProgress: u,
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);

      if (this.cinematicElapsed >= this.cinematicDuration) {
        this.phase = 'intro_lineups';
        this.cinematicElapsed = 0;
        this.cinematicDuration = 7.4;
        this.introLineupSide = 'home';
        this.cameraCtrl.mode = 'intro_lineups';
        this.positionTeamsForKickoff('home');
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'intro_lineups') {
      this.cinematicElapsed += dt;
      if (input.passPressed || input.shootPressed) {
        this.skipIntro();
        return;
      }
      const u = Math.min(1, this.cinematicElapsed / this.cinematicDuration);
      const nextSide: 'home' | 'away' = u < 0.5 ? 'home' : 'away';
      if (this.introLineupSide !== nextSide) {
        this.introLineupSide = nextSide;
        this.emitHud();
      }
      for (const p of this.players) {
        if (p.sentOff) continue;
        p.anim = p.slotIndex % 3 === 1 ? 'warmup_hop' : 'idle';
        p.animPhase += dt * 1.2;
        p.rig.updatePose({
          anim: p.anim,
          phase: p.animPhase,
          dt,
          speedNorm: 0,
          turnRate: 0,
          headYaw: Math.sin(this.elapsedRealSec * 0.9 + p.index) * 0.35,
          headPitch: 0,
        });
        p.rig.setIndicator(false);
      }
      this.cameraCtrl.mode = 'intro_lineups';
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
        cinematicProgress: u,
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);

      if (this.cinematicElapsed >= this.cinematicDuration) {
        this.skipIntro();
      }
      return;
    }

    // === HALF-TIME WALK-OFF: All players stop and walk down toward the bottom tunnel ===
    if (this.phase === 'halftime_walkoff') {
      this.cinematicElapsed += dt;
      const u = Math.min(1, this.cinematicElapsed / this.cinematicDuration);
      const tunnelTarget = new THREE.Vector3(0, 0, PITCH_HALF_Z + 8);

      for (const p of this.players) {
        if (p.sentOff) continue;
        // Players walk calmly downward toward the bottom dressing-room tunnel (+Z)!
        const personalTarget = new THREE.Vector3((p.index - 11) * 0.45, 0, PITCH_HALF_Z + 8);
        const toTunnel = personalTarget.sub(p.pos);
        if (toTunnel.length() > 0.6) {
          toTunnel.normalize();
          const walkSpd = 2.15 + (p.index % 3) * 0.25;
          p.pos.addScaledVector(toTunnel, walkSpd * dt);
          p.facing = Math.atan2(toTunnel.x, toTunnel.z);
        }
        p.anim = p.stamina < 30 ? 'walk_disappointed' : 'jog';
        p.animPhase += dt * 2.8;
        p.rig.root.position.copy(p.pos);
        p.rig.root.rotation.y = p.facing;
        p.rig.updatePose({
          anim: p.anim,
          phase: p.animPhase,
          dt,
          speedNorm: 0.28,
          turnRate: 0,
          headYaw: Math.sin(this.elapsedRealSec * 1.1 + p.index) * 0.35,
          headPitch: 0.12,
        });
        p.rig.setIndicator(false);
      }

      const refWalk = tunnelTarget.clone().sub(this.refPos);
      if (refWalk.length() > 0.6) {
        refWalk.normalize();
        this.refPos.addScaledVector(refWalk, 2.3 * dt);
        this.refFacing = Math.atan2(refWalk.x, refWalk.z);
        this.refAnim = 'jog';
      }
      this.refereeRig.root.position.copy(this.refPos);
      this.refereeRig.root.rotation.y = this.refFacing;
      this.refereeRig.update(this.refAnim, this.elapsedRealSec * 3.0, dt);

      if (u > 0.78) {
        this.fadeAlpha = Math.min(0.65, ((u - 0.78) / 0.22) * 0.65);
      }
      this.cameraCtrl.mode = 'halftime_walkoff';
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
        cinematicProgress: u,
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);

      if (this.cinematicElapsed >= this.cinematicDuration) {
        this.phase = 'halftime_menu';
        this.fadeAlpha = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'halftime_menu' || this.phase === 'halftime') {
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
        cinematicProgress: 1,
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
      return;
    }
    if (this.phase === 'fulltime') {
      this.cameraCtrl.update(dt, { ballPos: this.ballPos, attackDirX: this.getAttackDir(this.userSide) });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
      return;
    }

    // Living Goal Celebration: scorer runs to gather teammates; conceding team walks back slowly talking & lamenting!
    if (this.phase === 'goal_celebration') {
      this.phaseTimer -= dt;
      const scorer = this.scorerPlayer;
      const scoringSide = scorer?.side ?? 'home';
      // Celebration meeting spot slightly toward the sideline / corner
      const celebHub = scorer
        ? new THREE.Vector3(
            Math.max(-44, Math.min(44, scorer.pos.x)),
            0,
            Math.max(-24, Math.min(24, scorer.pos.z + (scorer.pos.z >= 0 ? 4 : -4)))
          )
        : new THREE.Vector3(0, 0, 0);

      for (const p of this.players) {
        if (p.sentOff) continue;
        if (p.side === scoringSide) {
          if (p === scorer) {
            const toHub = celebHub.clone().sub(p.pos);
            if (toHub.length() > 1.4 && this.phaseTimer > 1.3) {
              toHub.normalize();
              const runSpd = 5.0;
              p.pos.addScaledVector(toHub, runSpd * dt);
              p.facing = Math.atan2(toHub.x, toHub.z);
              p.anim = 'celebrate_run';
              // Ground-locked natural running cadence (NO cartoon hyperspeed legs!)
              p.animPhase += dt * (runSpd * 1.05 + 0.65);
            } else {
              p.anim = this.phaseTimer > 0.9 ? 'celebrate_slide' : 'celebrate_arms';
              p.animPhase += dt * 2.2;
            }
          } else if (p.slotIndex > 0) {
            // Teammates jog/run naturally to gather around the scorer!
            const toScorer = (scorer ? scorer.pos : celebHub).clone().sub(p.pos);
            const dist = toScorer.length();
            if (dist > 2.4 && dist < 34) {
              toScorer.normalize();
              const runSpd = 5.6;
              p.pos.addScaledVector(toScorer, runSpd * dt);
              p.facing = Math.atan2(toScorer.x, toScorer.z);
              p.anim = 'jog';
              p.animPhase += dt * (runSpd * 1.05 + 0.65);
            } else {
              p.facing = Math.atan2((scorer?.pos.x ?? 0) - p.pos.x, (scorer?.pos.z ?? 0) - p.pos.z);
              p.anim = 'celebrate_arms';
              p.animPhase += dt * 2.2;
            }
          }
        } else if (p.slotIndex === 0) {
          // Conceding Goalkeeper stands in place with hands on waist & head bowed!
          p.anim = 'gk_lament';
          p.animPhase += dt * 1.5;
          p.facing = this.getAttackDir(p.side) > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          // Conceding outfield players walk slowly back toward their own half lamenting & talking!
          const ownDir = -this.getAttackDir(p.side);
          const walkGoal = new THREE.Vector3(ownDir * (8 + p.slotIndex * 2.2), 0, (p.slotIndex - 5) * 3.5);
          const toWalk = walkGoal.sub(p.pos);
          if (toWalk.length() > 1.5) {
            toWalk.normalize();
            p.pos.addScaledVector(toWalk, 1.85 * dt);
            p.facing = Math.atan2(toWalk.x, toWalk.z);
          }
          p.anim = p.slotIndex % 2 === 0 ? 'talk_disappointed' : 'walk_disappointed';
          p.animPhase += dt * 2.6;
        }
        p.rig.root.position.copy(p.pos);
        p.rig.root.rotation.y = p.facing;
        p.rig.updatePose({
          anim: p.anim,
          phase: p.animPhase,
          dt,
          speedNorm: p.side === scoringSide ? (p.anim === 'celebrate_arms' ? 0 : 0.62) : p.slotIndex === 0 ? 0 : 0.28,
          turnRate: 0,
          headYaw: 0,
          headPitch: 0,
        });
      }
      if (scorer) this.focusPos.copy(scorer.pos);
      this.updateBallPhysics(dt, false);
      this.recordReplaySnapshot();
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        focusPos: this.focusPos,
        attackDirX: this.getAttackDir(this.userSide),
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
      if (this.phaseTimer <= 0) {
        this.enterReplayMode('kickoff');
      }
      return;
    }

    // Animated Foul Sequence: Referee visibly runs over to the fouler BEFORE pulling out Yellow/Red Card!
    if (this.phase === 'foul_sequence') {
      this.phaseTimer -= dt;
      const fouler = this.foulerPlayer;
      const fouled = this.fouledPlayer;

      // Referee runs toward fouler until ~2.0m away, then raises card!
      if (fouler) {
        const toFouler = new THREE.Vector3(fouler.pos.x - this.refPos.x, 0, fouler.pos.z - this.refPos.z);
        const dist = toFouler.length();
        if (dist > 2.15 && !this.refCardShown) {
          toFouler.normalize();
          this.refPos.addScaledVector(toFouler, 5.8 * dt);
          this.refFacing = Math.atan2(toFouler.x, toFouler.z);
          this.refAnim = 'jog';
          fouler.facing = Math.atan2(this.refPos.x - fouler.pos.x, this.refPos.z - fouler.pos.z);
        } else if (!this.refCardShown) {
          this.refCardShown = true;
          this.refFacing = Math.atan2(fouler.pos.x - this.refPos.x, fouler.pos.z - this.refPos.z);
          fouler.facing = Math.atan2(this.refPos.x - fouler.pos.x, this.refPos.z - fouler.pos.z);
          const team = fouler.side === 'home' ? this.homeTeam : this.awayTeam;
          if (this.pendingRefCard === 'red') {
            this.refAnim = 'card_red';
            fouler.sentOff = true;
            this.cardPopup = { type: 'red', playerName: fouler.data.name, teamShort: team.shortName };
            this.showBanner(
              this.pendingSetPieceAfterFoul === 'penalty' ? 'PENALTY + RED CARD' : 'RED CARD',
              `${fouler.data.name.toUpperCase()} (${team.shortName}) SENT OFF`,
              '#ef4444',
              2.2
            );
            soundEngine.playWhistle('short');
          } else if (this.pendingRefCard === 'yellow') {
            this.refAnim = 'card_yellow';
            this.cardPopup = { type: 'yellow', playerName: fouler.data.name, teamShort: team.shortName };
            this.showBanner(
              this.pendingSetPieceAfterFoul === 'penalty' ? 'PENALTY + YELLOW CARD' : 'YELLOW CARD',
              `${fouler.data.name.toUpperCase()} (${team.shortName})`,
              '#facc15',
              2.2
            );
            soundEngine.playWhistle('short');
          } else {
            this.refAnim = 'idle';
          }
        }
      }

      for (const p of this.players) {
        if (p.sentOff && p !== this.foulerPlayer) continue;
        if (p.ragdoll.active) {
          this.updateRagdoll(p, dt);
          // Near end of foul sequence, fouled player starts getting back up!
          if (p === fouled && this.phaseTimer < 0.85) {
            p.ragdoll.active = false;
            p.anim = 'get_up';
            p.animPhase = 0;
          }
        }
        p.animPhase += dt * (p.anim === 'get_up' ? 1.4 : 3.5);
        p.rig.root.position.copy(p.pos);
        p.rig.root.rotation.y = p.facing;
        p.rig.updatePose({ anim: p.anim, phase: p.animPhase, dt, speedNorm: 0, turnRate: 0, headYaw: 0, headPitch: 0, ragdoll: p.ragdoll });
      }
      this.refereeRig.root.position.copy(this.refPos);
      this.refereeRig.root.rotation.y = this.refFacing;
      this.refereeRig.update(this.refAnim, this.elapsedRealSec * 6, dt);

      if (fouler) this.focusPos.lerp(fouler.pos, Math.min(1, dt * 4));
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        focusPos: this.focusPos,
        attackDirX: this.getAttackDir(this.userSide),
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);

      if (this.phaseTimer <= 0) {
        this.cardPopup = null;
        if (this.foulerPlayer?.sentOff) this.foulerPlayer.rig.root.visible = false;
        this.refAnim = 'idle';
        this.pendingRefCard = 'none';
        if (this.pendingSetPieceAfterFoul === 'penalty') {
          this.setupPenalty(this.setPieceTeam);
        } else {
          this.setupFreeKick(this.setPieceTeam, this.setPieceSpot, false);
        }
      }
      return;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      this.syncVisuals(dt);
      if (this.phaseTimer <= 0) this.phase = 'live';
      return;
    }

    if (
      this.phase === 'set_piece_free_kick' ||
      this.phase === 'set_piece_corner' ||
      this.phase === 'set_piece_throw_in' ||
      this.phase === 'set_piece_goal_kick' ||
      this.phase === 'set_piece_penalty'
    ) {
      this.stepSetPiece(dt, input);
      this.syncVisuals(dt);
      this.recordReplaySnapshot();
      return;
    }

    // === LIVE SIMULATION ===
    if (this.config.mode !== 'training') {
      const realHalfSec = (this.config.matchMinutes * 60) / 2;
      const clockRate = 2700 / Math.max(30, realHalfSec);
      this.matchClockSec += dt * clockRate;

      if (this.half === 1 && this.matchClockSec >= 2700) {
        this.matchClockSec = 2700;
        this.startHalfTimeWalkOff();
        return;
      }
      if (this.half === 2 && this.matchClockSec >= 5400) {
        this.matchClockSec = 5400;
        this.finishMatch();
        return;
      }
    }

    if (this.ballOwner) {
      if (this.ballOwner.side === 'home') this.homePossSec += dt;
      else this.awayPossSec += dt;
    }

    // Authentic ~0.5x weighted PES 6 global match speed!
    const liveDt = dt * LIVE_GAME_SPEED;

    if (this.pickupCooldown > 0) this.pickupCooldown -= liveDt;
    if (this.kickImmunityTimer > 0) {
      this.kickImmunityTimer -= liveDt;
      if (this.kickImmunityTimer <= 0) this.kickImmunityPlayer = null;
    }

    if (this.ballOwner && this.ballOwner.side === this.userSide) {
      this.controlledHome = this.ballOwner;
    } else if (input.switchPressed) {
      this.switchControlledPlayer();
    } else if (!this.controlledHome || this.controlledHome.sentOff) {
      this.switchControlledPlayer();
    }

    this.input.setContextLabels(this.ballOwner?.side === this.userSide);

    this.stepPlayers(liveDt, input);
    this.updateBallPhysics(liveDt, true);

    // Referee movement (also synced to realistic liveDt pace)
    const refTarget = new THREE.Vector3(
      Math.max(-44, Math.min(44, this.ballPos.x * 0.85)),
      0,
      Math.max(-28, Math.min(28, this.ballPos.z + (this.ballPos.z > 0 ? -11 : 11)))
    );
    const toRef = refTarget.sub(this.refPos);
    if (toRef.length() > 1.5) {
      toRef.normalize();
      this.refPos.addScaledVector(toRef, 5.4 * liveDt);
      this.refFacing = Math.atan2(toRef.x, toRef.z);
      this.refAnim = 'jog';
    } else {
      this.refFacing = Math.atan2(this.ballPos.x - this.refPos.x, this.ballPos.z - this.refPos.z);
      this.refAnim = 'idle';
    }

    this.syncVisuals(dt);
    this.recordReplaySnapshot();
  }

  private stepSetPiece(dt: number, input: InputState): void {
    this.phaseTimer += dt;
    const isUser = this.setPieceTeam === this.userSide;
    const taker = this.setPieceTaker;
    if (!taker) {
      this.phase = 'live';
      return;
    }

    // Natural live preparation: players walk/jog into their set-piece spots as the fade clears!
    if (this.setPiecePrepTimer > 0) {
      this.setPiecePrepTimer -= dt;
      for (const p of this.players) {
        if (p.sentOff || !p.prepTarget) continue;
        const toT = p.prepTarget.clone().sub(p.pos);
        const dist = toT.length();
        if (dist > 0.12) {
          toT.normalize();
          const stepSpd = Math.min(dist / Math.max(0.05, dt), 4.2);
          p.pos.addScaledVector(toT, stepSpd * dt);
          p.facing = Math.atan2(toT.x, toT.z);
          p.anim = 'jog';
          p.animPhase += dt * (stepSpd * 1.05 + 0.65);
        } else {
          p.pos.copy(p.prepTarget);
          p.prepTarget = undefined;
          p.anim = p === taker && (this.phase === 'set_piece_free_kick' || this.phase === 'set_piece_penalty') ? 'fk_breathe' : p.slotIndex === 0 ? 'gk_idle' : 'idle';
        }
      }
      if (this.setPiecePrepTimer <= 0) {
        for (const p of this.players) {
          if (p.prepTarget) {
            p.pos.copy(p.prepTarget);
            p.prepTarget = undefined;
          }
          if (p === taker) {
            p.facing = this.setPieceAimYaw;
            p.anim = this.phase === 'set_piece_free_kick' || this.phase === 'set_piece_penalty' ? 'fk_breathe' : 'idle';
          } else if (p.slotIndex === 0) {
            p.anim = 'gk_idle';
          } else {
            p.anim = 'idle';
          }
        }
      }
      const prepAim = new THREE.Vector3(Math.sin(this.setPieceAimYaw), 0, Math.cos(this.setPieceAimYaw));
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        aimDir: prepAim,
        attackDirX: this.getAttackDir(this.userSide),
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
      return;
    }

    // Drive continuous rhythmic breathing animation on kicker & subtle idle on wall/players!
    for (const p of this.players) {
      if (p.sentOff) continue;
      p.animPhase += dt * (p === taker ? 1.0 : 1.5);
    }

    const aimDir = new THREE.Vector3(Math.sin(this.setPieceAimYaw), 0, Math.cos(this.setPieceAimYaw));

    if (isUser) {
      const turnRate = this.phase === 'set_piece_penalty' ? 0.52 : 1.1;
      this.setPieceAimYaw -= input.moveX * turnRate * dt;
      if (this.phase === 'set_piece_penalty') {
        const baseYaw = this.getAttackDir(this.setPieceTeam) > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.setPieceAimYaw = Math.max(baseYaw - 0.34, Math.min(baseYaw + 0.34, this.setPieceAimYaw));
      }
      this.setPieceCurve = Math.max(-1, Math.min(1, this.setPieceCurve - input.moveX * 0.4 * dt));
      taker.facing = this.setPieceAimYaw;

      this.aimArcGroup.visible = true;
      this.updateAimArcVisual(aimDir);

      const charging = input.shoot || input.cross || input.pass;
      if (charging) {
        this.chargeType = 'set_piece';
        this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.1);
      } else if (this.chargeType === 'set_piece' && this.chargeAmount > 0.05) {
        this.executeSetPieceKick(taker, aimDir, this.chargeAmount, input.passReleased && !input.shootReleased);
      }
    } else {
      this.aimArcGroup.visible = false;
      if (this.phaseTimer > 1.35) {
        const aiPower = 0.55 + Math.random() * 0.32;
        if (this.phase === 'set_piece_penalty') {
          const baseYaw = this.getAttackDir(this.setPieceTeam) > 0 ? Math.PI / 2 : -Math.PI / 2;
          this.setPieceAimYaw = baseYaw + (Math.random() - 0.5) * 0.46;
        }
        const aiDir = new THREE.Vector3(Math.sin(this.setPieceAimYaw), 0, Math.cos(this.setPieceAimYaw));
        this.executeSetPieceKick(taker, aiDir, aiPower, this.phase === 'set_piece_throw_in');
      }
    }

    const updatedAim = new THREE.Vector3(Math.sin(this.setPieceAimYaw), 0, Math.cos(this.setPieceAimYaw));
    this.cameraCtrl.update(dt, {
      ballPos: this.ballPos,
      aimDir: updatedAim,
      attackDirX: this.getAttackDir(this.userSide),
    });
    this.envRig.update(dt, this.cameraCtrl.camera.position);
  }

  private executeSetPieceKick(taker: SimPlayer, aimDir: THREE.Vector3, power: number, isShortPass: boolean): void {
    this.chargeType = 'none';
    this.chargeAmount = 0;
    this.aimArcGroup.visible = false;
    const prevPhase = this.phase;
    this.phase = 'live';
    this.cameraCtrl.mode = 'match';

    for (const p of this.players) p.isWallMember = false;

    // Move taker forward to strike the ball cleanly
    taker.pos.copy(this.setPieceSpot).addScaledVector(aimDir, -0.55);

    if (prevPhase === 'set_piece_free_kick') {
      const speed = isShortPass ? 15 + power * 10 : 21 + power * 18;
      const loft = isShortPass ? 1.0 : 5.2 + power * 5.8;
      const spin = isShortPass ? 0 : this.setPieceCurve * 7.8;
      this.kickBall(taker, aimDir, speed, loft, spin, !isShortPass, true);
    } else if (prevPhase === 'set_piece_corner') {
      this.kickBall(taker, aimDir, 18 + power * 13, 8.2 + power * 4.5, this.setPieceCurve * 6.0, false, false);
    } else if (prevPhase === 'set_piece_throw_in') {
      const mate = this.findPassTarget(taker, aimDir, false);
      const dir = mate ? mate.pos.clone().sub(taker.pos).normalize() : aimDir;
      this.ballPos.y = 1.6;
      this.kickBall(taker, dir, 12 + power * 8, 3.8 + power * 2.5, 0, false, false);
    } else if (prevPhase === 'set_piece_goal_kick') {
      this.kickBall(taker, aimDir, 22 + power * 14, 9.0 + power * 5.0, 0, false, false);
    } else if (prevPhase === 'set_piece_penalty') {
      const oppGk = this.players.find((p) => p.side !== taker.side && p.slotIndex === 0);
      if (oppGk) {
        const diveSide = Math.random() < 0.5 ? 1 : -1;
        this.launchGoalkeeperDive(oppGk, diveSide, 8.5);
      }
      this.kickBall(taker, aimDir, 24 + power * 14, 2.0 + power * 4.2, this.setPieceCurve * 2.5, true, false);
    }
  }

  private launchGoalkeeperDive(gk: SimPlayer, diveDirZ: number, speed: number): void {
    const dir = this.getAttackDir(gk.side);
    // Keep GK facing square toward the pitch when launching a lateral goal-line dive
    gk.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    gk.gkDiveTimer = 1.0;
    // Clamp lateral dive speed so GK dives explosively across the goalmouth without flying past the posts!
    gk.gkDiveVel.set(0, 0, diveDirZ * Math.min(7.8, speed));
    // Exact local-left dot product: GK local +X in world space is (cos(facing), 0, -sin(facing))!
    // If world diveDirZ aligns with local +X (left), play gk_dive_left; otherwise gk_dive_right!
    const localLeftDot = -Math.sin(gk.facing) * diveDirZ;
    gk.anim = localLeftDot > 0 ? 'gk_dive_left' : 'gk_dive_right';
    gk.animPhase = 0;
    gk.actionDuration = 1.0;
    gk.actionTimer = 1.0;
  }

  private stepPlayers(dt: number, input: InputState): void {
    if (this.passReceiverTimer > 0) {
      this.passReceiverTimer -= dt;
      if (this.passReceiverTimer <= 0) this.passReceiver = null;
    }

    const diff = DIFFICULTY_PROFILES[this.config.difficulty];
    const rainPenalty = this.config.weather === 'rain' ? 0.94 : 1.0;
    const userCallingTeammatePress =
      (!this.ballOwner || this.ballOwner.side !== this.userSide) && input.shoot;

    const nearestDef = new Map<'home' | 'away', SimPlayer>();
    const secondDef = new Map<'home' | 'away', SimPlayer>();
    for (const side of ['home', 'away'] as const) {
      const cands = this.players
        .filter((p) => p.side === side && !p.sentOff && p.slotIndex > 0 && p !== this.controlledHome)
        .sort((a, b) => a.pos.distanceTo(this.ballPos) - b.pos.distanceTo(this.ballPos));
      if (cands[0]) nearestDef.set(side, cands[0]);
      if (cands[1]) secondDef.set(side, cands[1]);
    }

    for (const p of this.players) {
      if (p.sentOff) continue;

      if (p.actionTimer > 0) p.actionTimer -= dt;
      if (p.stunTimer > 0) p.stunTimer -= dt;
      if (p.stumbleTimer > 0) p.stumbleTimer -= dt;

      // Active ragdoll recovery -> transitions smoothly into get_up!
      if (p.ragdoll.active) {
        this.updateRagdoll(p, dt);
        p.anim = 'ragdoll_fall';
        p.animPhase += dt;
        if (p.ragdoll.time > 1.25) {
          p.ragdoll.active = false;
          p.getUpTimer = 0.76;
          p.anim = 'get_up';
          p.animPhase = 0;
        }
        continue;
      }

      // Smooth getting up from the grass (pushing off turf with hands & knees)
      if (p.getUpTimer > 0) {
        p.getUpTimer -= dt;
        p.vel.multiplyScalar(0.8);
        p.anim = 'get_up';
        p.animPhase = Math.min(1, (0.76 - p.getUpTimer) / 0.76);
        if (p.getUpTimer <= 0) p.anim = p.slotIndex === 0 ? 'gk_idle' : 'idle';
        continue;
      }

      // Active Goalkeeper Drop-Kick / Punt Sequence: Hold -> Extend & Drop Ball -> Volley Foot Impact -> Follow-Through!
      if (p.gkPuntTimer > 0) {
        p.gkPuntTimer -= dt;
        const puntDur = 0.96;
        const u = Math.min(1, (puntDur - p.gkPuntTimer) / puntDur);
        p.anim = 'gk_punt';
        p.animPhase = u;
        p.facing = Math.atan2(p.gkPuntTargetDir.x, p.gkPuntTargetDir.z);

        // Gentle forward step during approach before planting foot
        if (u < 0.35) {
          p.vel.set(p.gkPuntTargetDir.x * 1.6, 0, p.gkPuntTargetDir.z * 1.6);
        } else {
          p.vel.multiplyScalar(0.75);
        }
        p.pos.addScaledVector(p.vel, dt);
        this.clampToPitch(p.pos);

        if (u < 0.28) {
          // Ball stays visibly inside BOTH of the GK's gloved hands as arms extend forward!
          p.rig.getGkHandBallWorldPos(this.ballPos);
          this.ballVel.set(0, 0, 0);
        } else if (!p.gkPuntBallDropped) {
          // Exact release moment: GK opens his hands and drops the ball under gravity toward his kicking foot!
          p.gkPuntBallDropped = true;
          p.gkHoldingBall = false;
          this.ballOwner = null;
          p.rig.getGkHandBallWorldPos(this.ballPos);
          this.ballPos.x += p.gkPuntTargetDir.x * 0.14;
          this.ballPos.z += p.gkPuntTargetDir.z * 0.14;
          this.ballVel.set(p.gkPuntTargetDir.x * 1.25, -1.5, p.gkPuntTargetDir.z * 1.25);
          this.kickImmunityPlayer = p;
          this.kickImmunityTimer = 0.45;
          this.pickupCooldown = 0.35;
        } else if (u >= 0.56 && !p.gkPuntKicked) {
          // Exact volley impact frame (Frame 34 of CLIP_GK_PUNT_60): boot strikes falling ball cleanly!
          p.gkPuntKicked = true;
          this.ballOwner = null;
          this.lastTouchPlayer = p;
          this.lastTouchSide = p.side;
          this.kickImmunityPlayer = p;
          this.kickImmunityTimer = 0.4;
          this.pickupCooldown = 0.22;
          this.ballPos.set(
            p.pos.x + p.gkPuntTargetDir.x * 0.58,
            0.36,
            p.pos.z + p.gkPuntTargetDir.z * 0.58
          );
          this.ballVel.set(p.gkPuntTargetDir.x * 26, 9.2, p.gkPuntTargetDir.z * 26);
          this.ballSpinY = 0;
          this.turfParticles.burst(p.pos, p.gkPuntTargetDir, 6, 0.7);
          soundEngine.playKick(0.85);
        }

        if (p.gkPuntTimer <= 0) {
          p.anim = 'gk_idle';
          p.animPhase = 0;
        }
        continue;
      }

      // Active Goalkeeper Lateral Dive: Beginning (crouch coil) -> Middle (airborne flight) -> End (turf slide & get-up)!
      if (p.gkDiveTimer > 0) {
        const diveDur = 1.0;
        const prevU = Math.min(1, (diveDur - p.gkDiveTimer) / diveDur);
        p.gkDiveTimer -= dt;
        const u = Math.min(1, (diveDur - p.gkDiveTimer) / diveDur);
        p.animPhase = u;

        // Smooth acceleration on push-off -> full flight -> grass slide braking, clamped strictly inside goalmouth!
        const speedMult =
          u < 0.14
            ? 0.25 + (u / 0.14) * 0.75
            : u < 0.64
            ? 1.0
            : Math.max(0.06, 1.0 - (u - 0.64) / 0.36);
        p.pos.addScaledVector(p.gkDiveVel, dt * speedMult);
        // Never dive outside the goalframe!
        const ownGoalX = -this.getAttackDir(p.side) * (PITCH_HALF_X - 1.35);
        p.pos.x += (ownGoalX - p.pos.x) * Math.min(1, dt * 6);
        p.pos.z = Math.max(-GOAL_HALF_W - 0.35, Math.min(GOAL_HALF_W + 0.35, p.pos.z));
        this.clampToPitch(p.pos);

        // Kick up turf grass clods on landing impact!
        if (prevU < 0.72 && u >= 0.72) {
          this.turfParticles.burst(p.pos, p.gkDiveVel.clone().normalize(), 11, 0.95);
        }

        // Sync rig transform right before querying exact 3D gloved-hand & torso hitboxes!
        p.rig.root.position.copy(p.pos);
        p.rig.root.rotation.y = p.facing;
        p.rig.getGkHandBallWorldPos(this.tmpHandPos);
        p.rig.getTorsoWorldPos(this.tmpTorsoPos);

        // Tight, responsive 3D contact hitbox (gloves/forearms <= 0.62m or torso <= 0.68m!)
        const handDist = this.tmpHandPos.distanceTo(this.ballPos);
        const torsoDist = this.tmpTorsoPos.distanceTo(this.ballPos);
        const canContact = this.ballOwner !== p && (handDist < 0.62 || torsoDist < 0.68);

        if (u >= 0.06 && canContact && this.pickupCooldown <= 0) {
          const shotSpd = this.ballVel.length();
          // Goalkeeper catches MOST shots cleanly into both hands; only thunderbolts (> 27.5 m/s) force a parry!
          if (shotSpd > 27.5) {
            const deflectDir = new THREE.Vector3(
              this.getAttackDir(p.side) * 0.78,
              0,
              Math.sign(p.gkDiveVel.z || this.ballPos.z || 1) * 0.82
            ).normalize();
            this.ballOwner = null;
            this.lastTouchPlayer = p;
            this.lastTouchSide = p.side;
            this.ballVel.set(deflectDir.x * 10.5, 3.6, deflectDir.z * 10.5);
            this.pickupCooldown = 0.42;
            soundEngine.playKick(0.55);
            soundEngine.playCrowdReaction('near_miss');
          } else {
            // Clean diving catch securely into BOTH gloved hands!
            this.ballOwner = p;
            p.gkHoldingBall = true;
            p.aiThinkTimer = 1.25;
            this.lastTouchPlayer = p;
            this.lastTouchSide = p.side;
            this.ballVel.set(0, 0, 0);
            this.ballSpinY = 0;
            this.pickupCooldown = 0.28;
            soundEngine.playKick(0.22);
          }
        }

        if (p.gkDiveTimer <= 0) {
          p.getUpTimer = 0.76;
          p.anim = 'get_up';
          p.animPhase = 0;
        }
        continue;
      }

      // Active Slide Tackle with flying grass clods!
      if (p.slideTimer > 0) {
        p.slideTimer -= dt;
        p.pos.addScaledVector(p.slideDir, 10.8 * dt);
        p.anim = 'slide_tackle';
        p.animPhase += dt * 4;
        this.clampToPitch(p.pos);
        if (Math.random() < 0.45) {
          this.turfParticles.burst(p.pos, p.slideDir, 2, 0.75);
        }

        if (!p.slideHitPlayer && p.pos.distanceTo(this.ballPos) < 1.45 && this.ballPos.y < 1.0) {
          this.ballOwner = null;
          this.ballVel.copy(p.slideDir).multiplyScalar(13.5).setY(1.3);
          this.lastTouchPlayer = p;
          this.lastTouchSide = p.side;
          this.pickupCooldown = 0.25;
          p.slideHitPlayer = true;
          soundEngine.playKick(0.55);
        }

        if (!p.slideHitPlayer) {
          for (const opp of this.players) {
            if (opp.side === p.side || opp.sentOff) continue;
            if (p.pos.distanceTo(opp.pos) < 1.18) {
              p.slideHitPlayer = true;
              soundEngine.playSlideTackle(true);
              if (this.config.mode !== 'training' || this.config.trainingSubMode === 'free_vs_reserves') {
                this.triggerFoul(p, opp, p.slideDir);
                return;
              } else {
                this.triggerRagdollFall(opp, p.slideDir);
              }
            }
          }
        }
        continue;
      }

      if (p.stunTimer > 0) {
        p.vel.multiplyScalar(0.86);
        p.pos.addScaledVector(p.vel, dt);
        p.anim = p.stumbleTimer > 0 ? 'stumble' : 'idle';
        p.animPhase += dt * 3;
        continue;
      }

      const isUserControlled = p === this.controlledHome;
      const staminaFactor = 0.76 + (p.stamina / 100) * 0.24;
      // PES 6 Dash pacing: base jog/dribble speed ~6.1 m/s; Dash (R1/Shift) unlocks full sprint (~9.5 m/s)!
      const baseJogSpeed = (5.4 + (p.data.attributes.topSpeed / 99) * 1.4) * staminaFactor * rainPenalty;
      const baseSprintSpeed = (7.4 + (p.data.attributes.topSpeed / 99) * 2.5) * staminaFactor * rainPenalty;

      if (p.slotIndex === 0 && !isUserControlled) {
        this.stepGoalkeeperAI(p, dt, diff.gkReflex, input.through && p.side === this.userSide);
      } else if (isUserControlled) {
        this.stepUserPlayer(p, dt, input, baseJogSpeed, baseSprintSpeed);
      } else if (p === this.passReceiver && !this.ballOwner) {
        // Assisted pass receiver runs smoothly onto the incoming ball!
        const intercept = this.ballPos.clone().addScaledVector(this.ballVel, 0.22).setY(0);
        const toInt = intercept.sub(p.pos);
        const d = toInt.length();
        if (d > 0.35) {
          toInt.normalize();
          const recSpd = baseSprintSpeed * 0.92;
          p.vel.x += (toInt.x * recSpd - p.vel.x) * Math.min(1, dt * 11);
          p.vel.z += (toInt.z * recSpd - p.vel.z) * Math.min(1, dt * 11);
          p.facing = Math.atan2(toInt.x, toInt.z);
          p.anim = 'jog';
          p.animPhase += dt * (p.vel.length() * 1.05 + 0.65);
        } else {
          p.vel.multiplyScalar(0.8);
          p.facing = Math.atan2(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z);
          p.anim = 'idle';
        }
      } else {
        // Opposing AI players NEVER rush/press a goalkeeper holding or punting the ball!
        const oppGkProtected =
          this.ballOwner !== null &&
          this.ballOwner.side !== p.side &&
          this.ballOwner.slotIndex === 0 &&
          (this.ballOwner.gkHoldingBall || this.ballOwner.gkPuntTimer > 0);
        // Hungrier AI defense: primary presser + second support defender closes down in dangerous areas!
        const isPrimary = nearestDef.get(p.side) === p;
        const isSecondPress =
          secondDef.get(p.side) === p &&
          p.side !== this.userSide &&
          p.pos.distanceTo(this.ballPos) < 13 &&
          diff.pressAggression >= 0.62;
        const shouldPress =
          !oppGkProtected &&
          ((isPrimary && (p.side !== this.userSide || userCallingTeammatePress)) || isSecondPress);
        this.stepOutfieldAI(p, dt, baseSprintSpeed, shouldPress, diff);
      }

      p.pos.addScaledVector(p.vel, dt);
      this.clampToPitch(p.pos);

      // Dribble, Goalkeeper Hand-Hold, & Tight Ball Pickup with Steal Lunge animation!
      if (this.ballOwner === p) {
        if (p.slotIndex === 0 && p.gkHoldingBall) {
          this.ballVel.copy(p.vel);
          this.lastTouchPlayer = p;
          this.lastTouchSide = p.side;
        } else {
          const dribbleOffset = p.anim === 'sprint' ? 0.68 : 0.48;
          const targetBX = p.pos.x + Math.sin(p.facing) * dribbleOffset;
          const targetBZ = p.pos.z + Math.cos(p.facing) * dribbleOffset;
          this.ballPos.x += (targetBX - this.ballPos.x) * Math.min(1, dt * 19);
          this.ballPos.z += (targetBZ - this.ballPos.z) * Math.min(1, dt * 19);
          this.ballPos.y = BALL_RADIUS;
          this.ballVel.copy(p.vel);
          this.lastTouchPlayer = p;
          this.lastTouchSide = p.side;
        }
      } else if (
        this.pickupCooldown <= 0 &&
        !(this.kickImmunityPlayer === p && this.kickImmunityTimer > 0) &&
        this.ballPos.y < (p.slotIndex === 0 ? 2.15 : 1.04)
      ) {
        // Tight realistic reach hitbox (0.95m for GK arms/body, 0.86m for outfield feet!)
        const pickupDist = p.slotIndex === 0 ? 0.95 : 0.86;
        const distToBallXZ = Math.hypot(p.pos.x - this.ballPos.x, p.pos.z - this.ballPos.z);
        if (distToBallXZ < pickupDist) {
          if (this.checkOffsideOnTouch(p)) return;

          if (!this.ballOwner) {
            const ownDir = -this.getAttackDir(p.side);
            const inOwnBox = p.pos.x * ownDir > PITCH_HALF_X - 16.5 && Math.abs(p.pos.z) < 20.16;
            const shotSpd = this.ballVel.length();

            // Standing GK catches almost all shots cleanly; parries only extreme rockets (> 27.5 m/s)!
            if (p.slotIndex === 0 && inOwnBox && shotSpd > 27.5) {
              const deflectDir = new THREE.Vector3(
                this.getAttackDir(p.side) * 0.8,
                0,
                Math.sign(this.ballPos.z || 1) * 0.6
              ).normalize();
              this.lastTouchPlayer = p;
              this.lastTouchSide = p.side;
              this.ballVel.set(deflectDir.x * 10.5, 3.4, deflectDir.z * 10.5);
              this.pickupCooldown = 0.36;
              soundEngine.playKick(0.55);
              soundEngine.playCrowdReaction('near_miss');
            } else {
              this.ballOwner = p;
              if (p.slotIndex === 0 && inOwnBox) {
                p.gkHoldingBall = true;
                p.aiThinkTimer = 1.45;
                p.anim = 'gk_hold';
                this.ballVel.set(0, 0, 0);
              }
              this.lastTouchPlayer = p;
              this.lastTouchSide = p.side;
              this.ballSpinY = 0;
              soundEngine.playKick(0.2);
              if (p.side === this.userSide && p.slotIndex > 0) {
                this.controlledHome = p;
                // Cancel any held defense Pressure / Shoot / Cross button so winning possession NEVER causes accidental shots!
                this.chargeType = 'none';
                this.chargeAmount = 0;
                this.suppressShootUntilRelease = true;
                this.suppressPassUntilRelease = true;
                this.suppressCrossUntilRelease = true;
              }
            }
          } else if (this.ballOwner.side !== p.side && !this.ballOwner.gkHoldingBall && this.ballOwner.gkPuntTimer <= 0) {
            const aiAggroBonus = p.side !== this.userSide ? diff.pressAggression * 0.24 : 0;
            const stealChance =
              (p.anim === 'press' ? 0.66 : 0.34) +
              aiAggroBonus +
              (p.data.attributes.defense - this.ballOwner.data.attributes.dribble) * 0.009;
            if (Math.random() < stealChance * dt * 6.5) {
              this.ballOwner.stunTimer = 0.30;
              this.ballOwner.stumbleTimer = 0.30;
              this.ballOwner = p;
              // Explicit standing ball-steal lunge animation (60FPS Start->Middle->End clip)!
              p.anim = 'steal_lunge';
              p.animPhase = 0;
              p.actionDuration = 0.40;
              p.actionTimer = 0.40;
              this.lastTouchPlayer = p;
              this.lastTouchSide = p.side;
              this.pickupCooldown = 0.24;
              soundEngine.playKick(0.32);
              if (p.side === this.userSide) {
                this.controlledHome = p;
                // Cancel held defense Pressure / Shoot / Cross button immediately on winning the ball!
                this.chargeType = 'none';
                this.chargeAmount = 0;
                this.suppressShootUntilRelease = true;
                this.suppressPassUntilRelease = true;
                this.suppressCrossUntilRelease = true;
              }
            }
          }
        }
      }
    }

    // === DYNAMIC PLAYER-TO-PLAYER PHYSICAL COLLISIONS & MOMENTUM EXCHANGE ===
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (a.sentOff || a.ragdoll.active) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (b.sentOff || b.ragdoll.active) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dSq = dx * dx + dz * dz;
        const minDist = 0.74;
        if (dSq > 0.0001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          const overlap = minDist - d;

          // FIFA Rule: Goalkeeper holding/punting the ball CANNOT be pushed into his goal!
          // If an opponent tries to shove/charge a protected GK, push ONLY the attacker away & call a FOUL!
          const aProtectedGk = a.slotIndex === 0 && (a.gkHoldingBall || a.gkPuntTimer > 0);
          const bProtectedGk = b.slotIndex === 0 && (b.gkHoldingBall || b.gkPuntTimer > 0);
          if ((aProtectedGk || bProtectedGk) && a.side !== b.side) {
            const gk = aProtectedGk ? a : b;
            const attacker = aProtectedGk ? b : a;
            const pushSign = aProtectedGk ? 1 : -1;
            attacker.pos.x += pushSign * nx * (overlap + 0.12);
            attacker.pos.z += pushSign * nz * (overlap + 0.12);
            attacker.vel.set(0, 0, 0);

            const rvx = b.vel.x - a.vel.x;
            const rvz = b.vel.z - a.vel.z;
            const closing = rvx * nx + rvz * nz;
            if (closing < -0.75 || overlap > 0.08) {
              const foulDir = new THREE.Vector3(gk.pos.x - attacker.pos.x, 0, gk.pos.z - attacker.pos.z).normalize();
              soundEngine.playSlideTackle(true);
              this.triggerFoul(attacker, gk, foulDir);
              return;
            }
            continue;
          }

          // Weight ratio from player build & height
          const massA = a.data.appearance.build * (a.data.appearance.heightCm / 180);
          const massB = b.data.appearance.build * (b.data.appearance.heightCm / 180);
          const totalM = massA + massB;

          a.pos.x -= nx * overlap * (massB / totalM);
          a.pos.z -= nz * overlap * (massB / totalM);
          b.pos.x += nx * overlap * (massA / totalM);
          b.pos.z += nz * overlap * (massA / totalM);

          // Relative closing speed -> dynamic shoulder-to-shoulder physical impact!
          const rvx = b.vel.x - a.vel.x;
          const rvz = b.vel.z - a.vel.z;
          const closing = rvx * nx + rvz * nz;
          if (closing < -2.6 && a.side !== b.side) {
            const impulse = Math.min(5.2, -closing * 0.55);
            a.vel.x -= nx * impulse * (massB / totalM);
            a.vel.z -= nz * impulse * (massB / totalM);
            b.vel.x += nx * impulse * (massA / totalM);
            b.vel.z += nz * impulse * (massA / totalM);

            // Lighter/off-balance player visibly stumbles on heavy collision
            if (-closing > 5.4) {
              const weaker = massA < massB ? a : b;
              weaker.stumbleTimer = 0.32;
              weaker.actionTimer = 0.32;
              weaker.anim = 'stumble';
              weaker.animPhase = 0;
              soundEngine.playKick(0.28);
            }
          }
        }
      }
    }
  }

  private stepUserPlayer(p: SimPlayer, dt: number, input: InputState, jogSpeed: number, sprintSpeed: number): void {
    const hasBall = this.ballOwner === p;
    const inputMag = Math.hypot(input.moveX, input.moveZ);
    const inputDir = new THREE.Vector3(input.moveX, 0, input.moveZ);
    if (inputMag > 0.08) inputDir.normalize();

    // Release-latch anti-accidental-kick: buttons held from defense Pressure stay locked until released!
    if (!input.shoot) this.suppressShootUntilRelease = false;
    if (!input.pass) this.suppressPassUntilRelease = false;
    if (!input.cross) this.suppressCrossUntilRelease = false;
    const allowShoot = !this.suppressShootUntilRelease;
    const allowPass = !this.suppressPassUntilRelease;
    const allowCross = !this.suppressCrossUntilRelease;

    // PES 6 Dash rule: player ONLY accelerates into full sprint WHILE holding R1 / Shift!
    const sprinting = input.sprint && p.stamina > 6 && !input.dribble;
    const activeTopSpeed = sprinting ? sprintSpeed : input.dribble ? jogSpeed * 0.74 : jogSpeed;

    if (sprinting && inputMag > 0.1) {
      const drain = dt * (12.8 - p.data.attributes.stamina * 0.055);
      p.stamina = Math.max(0, p.stamina - drain);
      // Cumulative match fatigue slowly lowers maxStamina across the match!
      p.maxStamina = Math.max(20, p.maxStamina - dt * 1.15);
    } else if (inputMag < 0.1) {
      p.stamina = Math.min(p.maxStamina, p.stamina + dt * 4.2);
    } else {
      p.maxStamina = Math.max(20, p.maxStamina - dt * 0.22);
      p.stamina = Math.min(p.maxStamina, p.stamina + dt * 0.9);
    }

    if (hasBall) {
      const targetSpeed = activeTopSpeed * (sprinting ? 0.94 : 0.98) * Math.min(1, inputMag);
      if (inputMag > 0.08) {
        const accel = input.dribble ? 14.5 : sprinting ? 8.2 : 11.2;
        p.vel.x += (inputDir.x * targetSpeed - p.vel.x) * Math.min(1, dt * accel);
        p.vel.z += (inputDir.z * targetSpeed - p.vel.z) * Math.min(1, dt * accel);
        // Smooth realistic turning instead of instant 180-degree snap!
        const desiredFacing = Math.atan2(inputDir.x, inputDir.z);
        let diffAngle = desiredFacing - p.facing;
        while (diffAngle > Math.PI) diffAngle -= Math.PI * 2;
        while (diffAngle < -Math.PI) diffAngle += Math.PI * 2;
        p.facing += diffAngle * Math.min(1, dt * (input.dribble ? 16 : sprinting ? 9.5 : 13));
      } else {
        p.vel.multiplyScalar(Math.pow(0.06, dt));
      }

      // FAKE SHOT SKILL (Charge Shoot + Press Pass)
      if (this.chargeType === 'shoot' && input.passPressed) {
        this.chargeType = 'none';
        this.chargeAmount = 0;
        const cutDir = inputMag > 0.15 ? inputDir : new THREE.Vector3(-Math.cos(p.facing), 0, Math.sin(p.facing));
        p.facing = Math.atan2(cutDir.x, cutDir.z);
        p.vel.copy(cutDir).multiplyScalar(sprintSpeed * 0.95);
        p.anim = 'fake_shot';
        p.animPhase = 0;
        p.actionDuration = 0.42;
        p.actionTimer = 0.42;
        soundEngine.playKick(0.28);
        for (const opp of this.players) {
          if (opp.side !== p.side && !opp.sentOff && opp.pos.distanceTo(p.pos) < 4.5) {
            opp.stunTimer = 0.72;
            opp.stumbleTimer = 0.45;
          }
        }
        return;
      }

      if (input.shoot && allowShoot) {
        this.chargeType = 'shoot';
        this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.55);
      } else if (this.chargeType === 'shoot' && (!input.shoot || !allowShoot)) {
        if (!allowShoot) {
          this.chargeType = 'none';
          this.chargeAmount = 0;
        } else {
          const atkDir = this.getAttackDir(p.side);
          const goalTarget = new THREE.Vector3(atkDir * PITCH_HALF_X, 0, input.moveZ * 3.3);
          const shootDir = goalTarget.sub(p.pos).normalize();
          const power = 20 + this.chargeAmount * (14 + p.data.attributes.shotPower * 0.08);
          const loft = 1.3 + this.chargeAmount * 5.6;
          const spin = input.moveZ * -3.5;
          this.passReceiver = null;
          this.kickBall(p, shootDir, power, loft, spin, true, false);
          this.chargeType = 'none';
          this.chargeAmount = 0;
          return;
        }
      }

      // PES 6 Assisted Short Pass (X / J / Z / Space)
      if (allowPass && input.passPressed && this.chargeType === 'none') {
        const aim = inputMag > 0.12 ? inputDir : new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
        const mate = this.findPassTarget(p, aim, false);
        let dir = aim;
        let passSpeed = 16;
        if (mate) {
          const dist = mate.pos.distanceTo(p.pos);
          const travelTime = Math.min(0.85, dist / 18);
          const targetPt = mate.pos.clone().addScaledVector(mate.vel, travelTime * 0.55);
          dir = targetPt.sub(p.pos).normalize();
          passSpeed = Math.max(13, Math.min(25, dist * 1.18 + 6.5));
          this.passReceiver = mate;
          this.passReceiverTimer = 1.6;
          this.controlledHome = mate; // Seamless PES 6 cursor switch to receiver!
        }
        this.kickBall(p, dir, passSpeed, 0.32, 0, false, true);
        return;
      }

      // PES 6 Assisted Through Ball (Triangle / I / V)
      if (input.throughPressed && this.chargeType === 'none') {
        const aim = inputMag > 0.12 ? inputDir : new THREE.Vector3(this.getAttackDir(p.side), 0, 0);
        const mate = this.findPassTarget(p, aim, true);
        const leadPoint = mate
          ? mate.pos.clone().add(new THREE.Vector3(this.getAttackDir(p.side) * 8.0, 0, mate.vel.z * 0.55))
          : p.pos.clone().addScaledVector(aim, 20);
        if (mate) {
          this.passReceiver = mate;
          this.passReceiverTimer = 1.9;
          this.controlledHome = mate;
        }
        this.kickBall(p, leadPoint.sub(p.pos).normalize(), 21.5, 0.55, 0, false, true);
        return;
      }

      // PES 6 Assisted Lofted Pass / Cross (Circle / L / C)
      if (input.cross && allowCross) {
        this.chargeType = 'cross';
        this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.4);
      } else if (this.chargeType === 'cross' && (!input.cross || !allowCross)) {
        if (!allowCross) {
          this.chargeType = 'none';
          this.chargeAmount = 0;
        } else {
          const aim = inputMag > 0.12 ? inputDir : new THREE.Vector3(this.getAttackDir(p.side), 0, -Math.sign(p.pos.z || 1) * 0.7);
          const mate = this.findPassTarget(p, aim, true);
          const dir = mate ? mate.pos.clone().addScaledVector(mate.vel, 0.65).sub(p.pos).normalize() : aim;
          if (mate) {
            this.passReceiver = mate;
            this.passReceiverTimer = 2.1;
          }
          this.kickBall(p, dir, 16 + this.chargeAmount * 14, 6.2 + this.chargeAmount * 5.2, -Math.sign(p.pos.z || 1) * 4.5, false, true);
          this.chargeType = 'none';
          this.chargeAmount = 0;
          return;
        }
      }

      if (p.actionTimer <= 0) {
        const spd = p.vel.length();
        // Start-run launch animation when accelerating explosively from low speed!
        if (p.prevSpeed < 1.3 && spd > 2.6 && sprinting) {
          p.anim = 'start_run';
          p.actionDuration = 0.30;
          p.actionTimer = 0.30;
        } else {
          p.anim = spd < 0.45 ? 'idle' : sprinting && spd > jogSpeed * 1.05 ? 'sprint' : input.dribble ? 'dribble' : 'jog';
        }
        p.prevSpeed = spd;
        p.animPhase += dt * (spd * 1.05 + 0.65);
      } else {
        // Normalized 0..1 progress for Start->Middle->End 60FPS keyframe clips (shoot/pass/fake_shot/steal_lunge)!
        p.animPhase = p.anim === 'start_run'
          ? p.animPhase + dt * (p.vel.length() * 1.05 + 0.65)
          : Math.min(1, 1 - p.actionTimer / Math.max(0.05, p.actionDuration));
      }
    } else {
      this.chargeType = 'none';
      this.chargeAmount = 0;

      // PES 6 Hold Pass (X / J) = Press / Contain without fouling
      if (input.pass) {
        const target = this.ballOwner ? this.ballOwner.pos : this.ballPos;
        const toTarget = new THREE.Vector3(target.x - p.pos.x, 0, target.z - p.pos.z);
        const dist = toTarget.length();
        if (dist > 0.55) {
          toTarget.normalize();
          const pressSpd = sprinting ? sprintSpeed * 0.96 : jogSpeed * 1.08;
          p.vel.x += (toTarget.x * pressSpd - p.vel.x) * Math.min(1, dt * 11);
          p.vel.z += (toTarget.z * pressSpd - p.vel.z) * Math.min(1, dt * 11);
          p.facing = Math.atan2(toTarget.x, toTarget.z);
          p.stamina = Math.max(0, p.stamina - dt * 5.5);
        } else {
          p.vel.multiplyScalar(0.8);
        }
        p.anim = 'press';
        p.animPhase += dt * (p.vel.length() * 1.05 + 0.9);
      } else {
        const targetSpeed = activeTopSpeed * Math.min(1, inputMag);
        if (inputMag > 0.08) {
          p.vel.x += (inputDir.x * targetSpeed - p.vel.x) * Math.min(1, dt * 10.5);
          p.vel.z += (inputDir.z * targetSpeed - p.vel.z) * Math.min(1, dt * 10.5);
          const desiredFacing = Math.atan2(inputDir.x, inputDir.z);
          let diffAngle = desiredFacing - p.facing;
          while (diffAngle > Math.PI) diffAngle -= Math.PI * 2;
          while (diffAngle < -Math.PI) diffAngle += Math.PI * 2;
          p.facing += diffAngle * Math.min(1, dt * 13);
        } else {
          p.vel.multiplyScalar(Math.pow(0.06, dt));
        }
        if (p.actionTimer <= 0) {
          const spd = p.vel.length();
          // Exhausted player off the ball bends over panting with hands on knees!
          if (spd < 0.85 && p.stamina < 24 && !hasBall) {
            p.anim = 'exhausted_pant';
            p.animPhase += dt * 1.6;
          } else {
            p.anim = spd < 0.45 ? 'idle' : sprinting && spd > jogSpeed * 1.05 ? 'sprint' : 'jog';
            p.animPhase += dt * (spd * 1.05 + 0.65);
          }
        } else {
          p.animPhase = Math.min(1, 1 - p.actionTimer / Math.max(0.05, p.actionDuration));
        }
      }

      // PES 6 Slide Tackle (Circle / L / C)
      if (input.crossPressed) {
        const dir =
          inputMag > 0.12
            ? inputDir
            : new THREE.Vector3(this.ballPos.x - p.pos.x, 0, this.ballPos.z - p.pos.z).normalize();
        p.slideDir.copy(dir);
        p.facing = Math.atan2(dir.x, dir.z);
        p.slideTimer = 0.42;
        p.slideHitPlayer = false;
        p.stamina = Math.max(0, p.stamina - 6);
        soundEngine.playSlideTackle(false);
        return;
      }
    }
  }

  private stepGoalkeeperAI(gk: SimPlayer, dt: number, reflex: number, rushOut: boolean): void {
    const dir = this.getAttackDir(gk.side);
    const ownGoalX = -dir * (PITCH_HALF_X - 1.6);

    if (this.ballOwner === gk) {
      // Goalkeeper walks forward holding the ball in BOTH gloved hands, then performs a full Drop-Kick / Punt!
      gk.aiThinkTimer -= dt;
      gk.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const boxEdgeX = -dir * (PITCH_HALF_X - 11.5);
      const canStepFwd = (boxEdgeX - gk.pos.x) * dir > 0.5;
      if (canStepFwd && gk.aiThinkTimer > 0.25) {
        gk.vel.x += (dir * 2.4 - gk.vel.x) * Math.min(1, dt * 7);
        gk.vel.z *= 0.85;
      } else {
        gk.vel.multiplyScalar(0.82);
      }
      gk.anim = gk.gkHoldingBall ? 'gk_hold' : 'jog';
      gk.animPhase += dt * (gk.vel.length() * 1.05 + 0.65);

      if (gk.aiThinkTimer <= 0) {
        gk.aiThinkTimer = 1.4;
        const target = new THREE.Vector3(dir, 0, (Math.random() - 0.5) * 0.68).normalize();
        if (gk.gkHoldingBall) {
          // Execute real 60FPS-keyframed Drop-Kick: extend arms -> release ball -> wind-up -> volley foot strike!
          gk.gkPuntTimer = 0.96;
          gk.gkPuntBallDropped = false;
          gk.gkPuntKicked = false;
          gk.gkPuntTargetDir.copy(target);
          gk.anim = 'gk_punt';
          gk.animPhase = 0;
        } else {
          this.kickBall(gk, target, 25, 8.8, 0, false, false);
        }
      }
      return;
    }

    gk.gkHoldingBall = false;
    const distBallToGoalX = Math.abs(this.ballPos.x - ownGoalX);
    const ballMovingTowardGoal = this.ballVel.x * -dir > 3.4 && distBallToGoalX < 48;
    let targetX = ownGoalX;
    let targetZ = Math.max(-GOAL_HALF_W + 0.3, Math.min(GOAL_HALF_W - 0.3, this.ballPos.z * 0.56));

    // Smart Goalkeeper 1v1 Angle-Closing: steps out slightly off the line to shrink the target when attacker enters box!
    if (!rushOut && !ballMovingTowardGoal && this.ballOwner && this.ballOwner.side !== gk.side && distBallToGoalX < 22) {
      const advance = Math.max(0.8, Math.min(4.6, (22 - distBallToGoalX) * 0.25));
      targetX = ownGoalX + dir * advance;
      targetZ = Math.max(-GOAL_HALF_W + 0.45, Math.min(GOAL_HALF_W - 0.45, this.ballPos.z * 0.44));
    }

    if (rushOut) {
      targetX = Math.max(-PITCH_HALF_X + 1.5, Math.min(PITCH_HALF_X - 1.5, this.ballPos.x));
      targetZ = this.ballPos.z;
    } else if (ballMovingTowardGoal) {
      const timeToLine = Math.max(0.04, Math.min(2.2, (ownGoalX - this.ballPos.x) / (this.ballVel.x || -dir)));
      // Curve-aware lateral prediction (accounts for Magnus spin on free kicks & curled shots!)
      const curveAccelZ = this.ballVel.x * this.ballSpinY * 0.14;
      const predZ = this.ballPos.z + this.ballVel.z * timeToLine + 0.5 * curveAccelZ * timeToLine * timeToLine;
      targetZ = Math.max(-GOAL_HALF_W + 0.12, Math.min(GOAL_HALF_W - 0.12, predZ));

      // Sharp, proactive shot-stopping dive (stays inside goalframe and dives cleanly TOWARD the ball!)
      const zDiff = targetZ - gk.pos.z;
      if (
        timeToLine < 1.15 &&
        Math.abs(zDiff) > 0.48 &&
        Math.abs(predZ) < GOAL_HALF_W + 1.15 &&
        gk.actionTimer <= 0
      ) {
        const diveDir = Math.sign(zDiff);
        const neededSpd = Math.min(8.6, Math.max(4.4, Math.abs(zDiff) / Math.max(0.28, timeToLine) + reflex * 1.8));
        this.launchGoalkeeperDive(gk, diveDir, neededSpd);
        return;
      }
    }

    const toT = new THREE.Vector3(targetX - gk.pos.x, 0, targetZ - gk.pos.z);
    if (toT.length() > 0.18) {
      toT.normalize();
      const spd = 7.6 + reflex * 4.4;
      gk.vel.x += (toT.x * spd - gk.vel.x) * Math.min(1, dt * 13);
      gk.vel.z += (toT.z * spd - gk.vel.z) * Math.min(1, dt * 13);
    } else {
      gk.vel.multiplyScalar(0.8);
    }
    // Anchor GK cleanly inside goalmouth width while tracking shots
    if (!rushOut) {
      gk.pos.z = Math.max(-GOAL_HALF_W + 0.1, Math.min(GOAL_HALF_W - 0.1, gk.pos.z));
    }
    gk.facing = Math.atan2(this.ballPos.x - gk.pos.x, this.ballPos.z - gk.pos.z);
    if (gk.actionTimer <= 0) {
      gk.anim = gk.vel.length() > 1.0 ? 'jog' : 'gk_idle';
      gk.animPhase += dt * (gk.vel.length() * 1.05 + 1.2);
    } else {
      gk.animPhase = Math.min(1, 1 - gk.actionTimer / Math.max(0.05, gk.actionDuration));
    }
  }

  private stepOutfieldAI(
    p: SimPlayer,
    dt: number,
    maxSpeed: number,
    isPrimaryPresser: boolean,
    diff: (typeof DIFFICULTY_PROFILES)[keyof typeof DIFFICULTY_PROFILES]
  ): void {
    const dir = this.getAttackDir(p.side);
    const hasBall = this.ballOwner === p;
    const teamHasBall = this.ballOwner?.side === p.side;
    const isEnemy = p.side !== this.userSide;
    const spdScale = isEnemy ? diff.speedMult : 1.0;

    if (hasBall) {
      p.aiThinkTimer -= dt;
      const goalPos = new THREE.Vector3(dir * PITCH_HALF_X, 0, 0);
      const distToGoal = p.pos.distanceTo(goalPos);

      const toGoal = goalPos.clone().sub(p.pos).normalize();
      const nearestOpp = this.findNearestOpponent(p);
      const oppDist = nearestOpp ? nearestOpp.pos.distanceTo(p.pos) : 99;

      if (oppDist < 4.5 && nearestOpp) {
        const away = p.pos.clone().sub(nearestOpp.pos).setY(0).normalize();
        toGoal.addScaledVector(away, 0.65 * diff.dribbleSkill).normalize();
      }

      const dribbleSpeed = maxSpeed * spdScale * 0.92;
      p.vel.x += (toGoal.x * dribbleSpeed - p.vel.x) * Math.min(1, dt * 8);
      p.vel.z += (toGoal.z * dribbleSpeed - p.vel.z) * Math.min(1, dt * 8);
      p.facing = Math.atan2(p.vel.x, p.vel.z);
      p.stamina = Math.max(0, p.stamina - dt * 3.5);

      if (p.aiThinkTimer <= 0) {
        p.aiThinkTimer = diff.reactionDelay + Math.random() * 0.22;

        // CPU shoots decisively from medium & long range (14m..35m) instead of walking into the goal!
        const inLongRange = distToGoal < 35 && distToGoal >= 21 && Math.abs(p.pos.z) < 15;
        const inBoxRange = distToGoal < 21 && Math.abs(p.pos.z) < 16;

        if (inBoxRange || (inLongRange && (oppDist > 2.6 || Math.random() < 0.58))) {
          const aimZ = (Math.random() < 0.5 ? 1 : -1) * (GOAL_HALF_W * (0.52 + Math.random() * 0.36));
          const errZ = (1 - diff.shotAccuracy) * (Math.random() - 0.5) * 4.4;
          const shootDir = new THREE.Vector3(dir * PITCH_HALF_X - p.pos.x, 0, aimZ + errZ - p.pos.z).normalize();
          const power = inLongRange ? 28 + Math.random() * 8 : 23 + Math.random() * 8;
          const loft = inLongRange ? 3.2 + Math.random() * 3.4 : 1.5 + Math.random() * 2.8;
          this.turfParticles.burst(p.pos, shootDir, 6, 0.7);
          this.kickBall(p, shootDir, power, loft, (Math.random() - 0.5) * 4.5, true, false);
          return;
        }
        if (p.pos.x * dir > 32 && Math.abs(p.pos.z) > 19) {
          const boxTarget = new THREE.Vector3(dir * (PITCH_HALF_X - 10), 0, (Math.random() - 0.5) * 8);
          this.kickBall(p, boxTarget.sub(p.pos).normalize(), 21, 7.6, -Math.sign(p.pos.z) * 4, false, true);
          return;
        }
        if (oppDist < 5.5 || Math.random() < 0.42) {
          const mate = this.findPassTarget(p, toGoal, Math.random() < 0.4);
          if (mate) {
            const lead = mate.pos.clone().addScaledVector(mate.vel, 0.35);
            const passDir = lead.sub(p.pos).normalize();
            const dist = mate.pos.distanceTo(p.pos);
            this.kickBall(p, passDir, Math.max(13, Math.min(24, dist * 1.1 + 6)), 0.4, 0, false, true);
            return;
          }
        }
      }
    } else if (isPrimaryPresser && !teamHasBall) {
      const toBall = new THREE.Vector3(this.ballPos.x - p.pos.x, 0, this.ballPos.z - p.pos.z);
      const dist = toBall.length();
      if (dist > 0.28) {
        toBall.normalize();
        // Hungrier, faster defensive closing speed!
        const pressSpeed = maxSpeed * spdScale * (0.94 + diff.pressAggression * 0.24);
        p.vel.x += (toBall.x * pressSpeed - p.vel.x) * Math.min(1, dt * 11);
        p.vel.z += (toBall.z * pressSpeed - p.vel.z) * Math.min(1, dt * 11);
        p.facing = Math.atan2(toBall.x, toBall.z);
        p.stamina = Math.max(0, p.stamina - dt * 4.2);
      }

      // Aggressive AI tackling: hungrier lunges & realistic slide tackles that generate real fouls/cards!
      if (this.ballOwner && this.ballOwner.side !== p.side && dist > 1.25 && dist < 4.2) {
        p.aiThinkTimer -= dt;
        if (p.aiThinkTimer <= 0) {
          p.aiThinkTimer = 0.42 + Math.random() * 0.62;
          const lungeChance = diff.tackleTiming * 0.58 + (dist < 2.3 ? 0.16 : 0);
          if (Math.random() < lungeChance) {
            p.slideDir.copy(toBall).normalize();
            p.facing = Math.atan2(p.slideDir.x, p.slideDir.z);
            p.slideTimer = 0.44;
            p.slideHitPlayer = false;
            soundEngine.playSlideTackle(false);
            return;
          }
        }
      }
    } else {
      const home = this.getFormationHomePos(p);
      if (teamHasBall && (p.data.position === 'ST' || p.data.position === 'LW' || p.data.position === 'RW')) {
        home.x += dir * 6.5;
        const oppXs = this.players
          .filter((o) => o.side !== p.side && !o.sentOff)
          .map((o) => o.pos.x * dir)
          .sort((a, b) => b - a);
        if (oppXs.length >= 2) {
          const maxSafe = oppXs[1] - 0.8;
          if (home.x * dir > maxSafe) home.x = maxSafe * dir;
        }
      }

      // ALL 22 AI players stay continuously alive & tactically organizing (micro-runs, shifting lines, checking angles!)
      const tacticalPulseX = Math.sin(this.elapsedRealSec * 0.85 + p.index * 1.7) * 3.2;
      const tacticalPulseZ = Math.cos(this.elapsedRealSec * 0.72 + p.index * 2.3) * 2.8;
      home.x = Math.max(-PITCH_HALF_X + 4, Math.min(PITCH_HALF_X - 4, home.x + tacticalPulseX));
      home.z = Math.max(-PITCH_HALF_Z + 2.5, Math.min(PITCH_HALF_Z - 2.5, home.z + tacticalPulseZ));

      // Back off respectfully when opposing GK is holding or punting the ball!
      if (
        this.ballOwner &&
        this.ballOwner.side !== p.side &&
        this.ballOwner.slotIndex === 0 &&
        (this.ballOwner.gkHoldingBall || this.ballOwner.gkPuntTimer > 0)
      ) {
        const awayFromGk = home.clone().sub(this.ballOwner.pos).setY(0);
        if (awayFromGk.length() < 6.5) {
          if (awayFromGk.lengthSq() < 0.01) awayFromGk.set(-dir, 0, 0);
          awayFromGk.normalize();
          home.copy(this.ballOwner.pos).addScaledVector(awayFromGk, 7.2);
        }
      }

      const toHome = home.sub(p.pos);
      const d = toHome.length();
      if (d > 0.65) {
        toHome.normalize();
        const jogSpd = maxSpeed * spdScale * Math.min(0.95, 0.36 + d * 0.065);
        p.vel.x += (toHome.x * jogSpd - p.vel.x) * Math.min(1, dt * 7);
        p.vel.z += (toHome.z * jogSpd - p.vel.z) * Math.min(1, dt * 7);
        p.facing = Math.atan2(p.vel.x, p.vel.z);
        p.maxStamina = Math.max(20, p.maxStamina - dt * 0.24);
        p.stamina = Math.min(p.maxStamina, p.stamina + dt * 0.65);
      } else {
        p.vel.multiplyScalar(0.84);
        p.facing = Math.atan2(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z);
        p.stamina = Math.min(p.maxStamina, p.stamina + dt * 3.2);
      }
    }

    // Off-ball AI players actively point to teammates, call for passes into space, and direct the back line!
    if (!hasBall && !isPrimaryPresser && p.actionTimer <= 0 && p.stamina >= 24) {
      if (p.gestureTimer > 0) {
        p.gestureTimer -= dt;
        if (p.gestureTimer <= 0) {
          p.gesture = 'none';
          p.gestureCooldown = 2.6 + Math.random() * 4.5;
        }
      } else {
        p.gestureCooldown -= dt;
        if (p.gestureCooldown <= 0 && p.pos.distanceTo(this.ballPos) > 4.5 && p.pos.distanceTo(this.ballPos) < 38) {
          p.gestureDuration = 1.6 + Math.random() * 0.9;
          p.gestureTimer = p.gestureDuration;
          if (teamHasBall) {
            const isFwd = p.data.position === 'ST' || p.data.position === 'LW' || p.data.position === 'RW';
            p.gesture = isFwd
              ? Math.random() < 0.55 ? 'call_ball' : (p.pos.z >= 0 ? 'point_left' : 'point_right')
              : Math.random() < 0.5 ? 'point_right' : 'point_left';
          } else {
            const isDef = p.data.position === 'CB' || p.data.position === 'LB' || p.data.position === 'RB' || p.data.position === 'CDM';
            p.gesture = isDef && Math.random() < 0.55
              ? 'direct_line'
              : Math.random() < 0.5 ? 'point_right' : 'point_left';
          }
        }
      }
    } else {
      p.gesture = 'none';
      p.gestureTimer = 0;
    }

    if (p.actionTimer <= 0) {
      const spd = p.vel.length();
      if (!hasBall && p.stamina < 24 && spd < 1.1) {
        // Exhausted AI player stops to catch breath with hands on knees!
        p.anim = 'exhausted_pant';
        p.animPhase += dt * 1.6;
      } else {
        p.anim =
          spd < 0.5
            ? 'idle'
            : isPrimaryPresser && !teamHasBall && p.pos.distanceTo(this.ballPos) < 4.5
            ? 'press'
            : spd > maxSpeed * 0.92
            ? 'sprint'
            : 'jog';
        p.animPhase += dt * (spd * 1.05 + 0.65);
      }
    } else {
      p.animPhase = Math.min(1, 1 - p.actionTimer / Math.max(0.05, p.actionDuration));
    }
  }

  private findNearestOpponent(p: SimPlayer): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestD = Infinity;
    for (const o of this.players) {
      if (o.side === p.side || o.sentOff) continue;
      const d = o.pos.distanceTo(p.pos);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private clampToPitch(pos: THREE.Vector3): void {
    pos.x = Math.max(-PITCH_HALF_X - 2.5, Math.min(PITCH_HALF_X + 2.5, pos.x));
    pos.z = Math.max(-PITCH_HALF_Z - 2.5, Math.min(PITCH_HALF_Z + 2.5, pos.z));
    pos.y = 0;
  }

  private updateBallPhysics(dt: number, checkRules: boolean): void {
    if (this.ballOwner) {
      this.ballMesh.rotation.z -= this.ballVel.x * dt * 3.6;
      this.ballMesh.rotation.x += this.ballVel.z * dt * 3.6;

      // CRITICAL BUG FIX: Check Goal Line & Own Goal EVEN WHEN a player or Goalkeeper is carrying/holding the ball!
      if (checkRules && Math.abs(this.ballPos.x) > PITCH_HALF_X + BALL_RADIUS * 0.4) {
        const endSign = Math.sign(this.ballPos.x);
        const insideMouth = Math.abs(this.ballPos.z) < GOAL_HALF_W - 0.1 && this.ballPos.y < GOAL_HEIGHT - 0.05;
        if (insideMouth) {
          const scoringSide: 'home' | 'away' = this.getAttackDir('home') === endSign ? 'home' : 'away';
          const isOwnGoal = this.ballOwner.side !== scoringSide;
          this.ballOwner.gkHoldingBall = false;
          this.stadiumRig.applyNetImpact(
            new THREE.Vector3(endSign * (PITCH_HALF_X + 2.2), this.ballPos.y, this.ballPos.z),
            this.ballVel
          );
          this.triggerGoal(scoringSide, isOwnGoal);
          return;
        }
      }
      return;
    }

    const isRain = this.config.weather === 'rain';
    this.ballVel.y -= 18.5 * dt;

    if (Math.abs(this.ballSpinY) > 0.05) {
      const perpX = -this.ballVel.z;
      const perpZ = this.ballVel.x;
      this.ballVel.x += perpX * this.ballSpinY * 0.14 * dt;
      this.ballVel.z += perpZ * this.ballSpinY * 0.14 * dt;
      this.ballSpinY *= Math.pow(0.55, dt);
    }

    const drag = Math.pow(0.86, dt);
    this.ballVel.x *= drag;
    this.ballVel.z *= drag;

    const prevX = this.ballPos.x;
    this.ballPos.addScaledVector(this.ballVel, dt);

    const inGoalBox =
      Math.abs(this.ballPos.x) > PITCH_HALF_X + 0.08 &&
      Math.abs(this.ballPos.z) < GOAL_HALF_W + 0.15 &&
      this.ballPos.y < GOAL_HEIGHT + 0.15;

    if (this.ballPos.y <= BALL_RADIUS) {
      this.ballPos.y = BALL_RADIUS;
      if (this.ballVel.y < -1.8) {
        // Inside goal net pocket, turf + hanging net deaden the bounce so ball stays in the goal!
        const bounceRest = inGoalBox ? 0.16 : isRain ? 0.56 : 0.64;
        this.ballVel.y = -this.ballVel.y * bounceRest;
      } else {
        this.ballVel.y = 0;
      }
      const rollFriction = Math.pow(inGoalBox ? 0.09 : isRain ? 0.36 : 0.44, dt);
      this.ballVel.x *= rollFriction;
      this.ballVel.z *= rollFriction;
    }

    this.ballMesh.rotation.z -= this.ballVel.x * dt * 4.2;
    this.ballMesh.rotation.x += this.ballVel.z * dt * 4.2;

    // Goalpost & Crossbar collisions
    for (const side of [-1, 1] as const) {
      const gx = side * PITCH_HALF_X;
      if (Math.abs(this.ballPos.x - gx) < 0.38) {
        for (const pz of [-GOAL_HALF_W, GOAL_HALF_W]) {
          if (Math.abs(this.ballPos.z - pz) < 0.28 && this.ballPos.y < GOAL_HEIGHT + 0.12) {
            this.ballVel.x = -this.ballVel.x * 0.72;
            this.ballVel.z += (this.ballPos.z - pz) * 14;
            soundEngine.playPostHit();
            soundEngine.playCrowdReaction('near_miss');
          }
        }
        if (Math.abs(this.ballPos.z) < GOAL_HALF_W && Math.abs(this.ballPos.y - GOAL_HEIGHT) < 0.25) {
          this.ballVel.x = -this.ballVel.x * 0.65;
          this.ballVel.y = Math.abs(this.ballVel.y) * 0.6 + 2.5;
          soundEngine.playPostHit();
          soundEngine.playCrowdReaction('near_miss');
        }
      }
    }

    // Authentic Goal Net Ball-Trap Physics: net absorbs 95% of energy, ripples, and catches the ball inside the goal!
    if (inGoalBox) {
      const endSign = Math.sign(this.ballPos.x);
      const backNetX = endSign * (PITCH_HALF_X + 2.18);

      // Back net collision: billow mesh & trap ball gently dropping to the bottom of the net!
      if (Math.abs(this.ballPos.x) >= Math.abs(backNetX) - 0.28) {
        this.stadiumRig.applyNetImpact(this.ballPos, this.ballVel);
        this.ballPos.x = backNetX - endSign * 0.22;
        this.ballVel.x = -endSign * Math.min(0.42, Math.abs(this.ballVel.x) * 0.035);
        this.ballVel.z *= 0.28;
        this.ballVel.y = Math.min(0.4, this.ballVel.y * 0.15);
      }
      // Roof net collision: absorb rising top-corner shots straight down into the net!
      if (this.ballPos.y >= GOAL_HEIGHT - 0.16) {
        this.stadiumRig.applyNetImpact(this.ballPos, this.ballVel);
        this.ballPos.y = GOAL_HEIGHT - 0.17;
        this.ballVel.y = -Math.min(0.85, Math.abs(this.ballVel.y) * 0.12);
        this.ballVel.x *= 0.35;
        this.ballVel.z *= 0.35;
      }
      // Side net collision: absorb lateral velocity cleanly!
      if (Math.abs(this.ballPos.z) > GOAL_HALF_W - 0.16) {
        this.stadiumRig.applyNetImpact(this.ballPos, this.ballVel);
        this.ballPos.z = Math.sign(this.ballPos.z) * (GOAL_HALF_W - 0.17);
        this.ballVel.z *= -0.04;
        this.ballVel.x *= 0.35;
      }
      // Prevent a trapped goal ball from rolling back out past the goal line!
      if (this.phase === 'goal_celebration' && Math.abs(this.ballPos.x) < PITCH_HALF_X + 0.45 && this.ballVel.x * endSign < 0) {
        this.ballPos.x = endSign * (PITCH_HALF_X + 0.45);
        this.ballVel.x = 0;
      }
    }

    if (!checkRules) return;

    if (Math.abs(this.ballPos.x) > PITCH_HALF_X + BALL_RADIUS * 0.5) {
      const endSign = Math.sign(this.ballPos.x);
      const insideMouth = Math.abs(this.ballPos.z) < GOAL_HALF_W - 0.1 && this.ballPos.y < GOAL_HEIGHT - 0.06;

      if (insideMouth && Math.abs(prevX) <= PITCH_HALF_X + 0.5) {
        this.stadiumRig.applyNetImpact(
          new THREE.Vector3(endSign * (PITCH_HALF_X + 2.2), this.ballPos.y, this.ballPos.z),
          this.ballVel
        );
        const scoringSide: 'home' | 'away' = this.getAttackDir('home') === endSign ? 'home' : 'away';
        this.triggerGoal(scoringSide);
        return;
      }

      if (this.config.mode === 'training' && this.config.trainingSubMode && this.config.trainingSubMode !== 'free_solo' && this.config.trainingSubMode !== 'free_vs_reserves') {
        this.setupTrainingMode(this.config.trainingSubMode);
        return;
      }

      const defendingSide: 'home' | 'away' = this.getAttackDir('home') === endSign ? 'away' : 'home';
      const attackingSide: 'home' | 'away' = defendingSide === 'home' ? 'away' : 'home';
      const outPos = this.ballPos.clone();

      soundEngine.playWhistle('short');
      if (this.lastTouchSide === defendingSide) {
        this.showBanner('CORNER KICK', `${attackingSide === 'home' ? this.homeTeam.shortName : this.awayTeam.shortName}`, '#38bdf8', 1.8);
        this.beginOutOfPlayFade(() => this.setupCorner(attackingSide, outPos));
      } else {
        if (Math.abs(this.ballPos.z) < 7.5) soundEngine.playCrowdReaction('near_miss');
        this.showBanner('GOAL KICK', `${defendingSide === 'home' ? this.homeTeam.shortName : this.awayTeam.shortName}`, '#e2e8f0', 1.6);
        this.beginOutOfPlayFade(() => this.setupGoalKick(defendingSide));
      }
      return;
    }

    if (Math.abs(this.ballPos.z) > PITCH_HALF_Z + BALL_RADIUS * 0.8) {
      if (this.config.mode === 'training' && this.config.trainingSubMode === 'free_kick') {
        this.setupFreeKick('home', this.trainingFreeKickSpot.clone(), false);
        return;
      }
      const throwSide: 'home' | 'away' = this.lastTouchSide === 'home' ? 'away' : 'home';
      const outPos = this.ballPos.clone();
      soundEngine.playWhistle('short');
      this.showBanner('THROW IN', `${throwSide === 'home' ? this.homeTeam.shortName : this.awayTeam.shortName}`, '#38bdf8', 1.5);
      this.beginOutOfPlayFade(() => this.setupThrowIn(throwSide, outPos));
    }
  }

  private syncVisuals(dt: number): void {
    this.ballMesh.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, 0.028, this.ballPos.z);
    const shadowScale = Math.max(0.4, 1 - this.ballPos.y * 0.055);
    this.ballShadow.scale.setScalar(shadowScale);

    for (const p of this.players) {
      if (p.sentOff) {
        p.rig.root.visible = false;
        continue;
      }

      // Compute angular turn rate for realistic body banking into turns!
      let dFacing = p.facing - p.prevFacing;
      while (dFacing > Math.PI) dFacing -= Math.PI * 2;
      while (dFacing < -Math.PI) dFacing += Math.PI * 2;
      const instantTurnRate = dt > 0.001 ? dFacing / dt : 0;
      p.turnRate += (instantTurnRate - p.turnRate) * Math.min(1, dt * 10);
      p.prevFacing = p.facing;

      // Dynamic head look-at: ball carrier actively scans for open teammates; off-ball players track ball!
      let targetHeadYaw = 0;
      let targetHeadPitch = 0;
      if (this.ballOwner === p) {
        p.scanTimer -= dt;
        if (p.scanTimer <= 0) {
          p.scanTimer = 0.9 + Math.random() * 1.1;
          // Pick an open forward/lateral teammate to glance at!
          const mates = this.players.filter(
            (m) => m.side === p.side && m !== p && !m.sentOff && m.slotIndex > 0 && m.pos.distanceTo(p.pos) < 32
          );
          if (mates.length > 0 && Math.random() < 0.78) {
            const lookMate = mates[Math.floor(Math.random() * mates.length)];
            const angleToMate = Math.atan2(lookMate.pos.x - p.pos.x, lookMate.pos.z - p.pos.z);
            let rel = angleToMate - p.facing;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            p.scanTargetYaw = THREE.MathUtils.clamp(rel, -0.82, 0.82);
          } else {
            p.scanTargetYaw = 0;
          }
        }
        targetHeadYaw = p.scanTargetYaw;
        targetHeadPitch = Math.abs(p.scanTargetYaw) < 0.15 ? 0.14 : 0.02; // glance down at ball when looking ahead
      } else {
        const angleToBall = Math.atan2(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z);
        let rel = angleToBall - p.facing;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetHeadYaw = THREE.MathUtils.clamp(rel, -0.85, 0.85);
        targetHeadPitch = this.ballPos.y > 2.2 ? -0.22 : 0.04;
      }

      p.headYaw += (targetHeadYaw - p.headYaw) * Math.min(1, dt * 6.5);
      p.headPitch += (targetHeadPitch - p.headPitch) * Math.min(1, dt * 6.5);

      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = p.facing;
      const gestureProgress =
        p.gesture !== 'none' && p.gestureDuration > 0
          ? Math.max(0, Math.min(1, 1 - p.gestureTimer / p.gestureDuration))
          : 0;
      p.rig.updatePose({
        anim: p.anim,
        phase: p.animPhase,
        dt,
        speedNorm: Math.min(1.15, p.vel.length() / 8.8),
        turnRate: p.turnRate,
        headYaw: p.headYaw,
        headPitch: p.headPitch,
        ragdoll: p.ragdoll,
        gesture: p.gesture,
        gestureProgress,
      });

      // ZERO-LAG BALL-IN-HANDS LOCK: update ball position AFTER rig pose & matrices are finalized!
      // Keeps the ball physically gripped between BOTH gloved palms with zero floating!
      if (
        this.ballOwner === p &&
        p.slotIndex === 0 &&
        p.gkHoldingBall &&
        !p.gkPuntBallDropped
      ) {
        p.rig.getGkHandBallWorldPos(this.ballPos);
        this.ballMesh.position.copy(this.ballPos);
        this.ballShadow.position.set(this.ballPos.x, 0.028, this.ballPos.z);
        const sScale = Math.max(0.4, 1 - this.ballPos.y * 0.055);
        this.ballShadow.scale.setScalar(sScale);
      }

      const isCtrl = p === this.controlledHome && this.cameraCtrl.mode !== 'free_kick' && this.cameraCtrl.mode !== 'penalty';
      p.rig.setIndicator(isCtrl, '#38bdf8');
    }

    this.refereeRig.root.position.copy(this.refPos);
    this.refereeRig.root.rotation.y = this.refFacing;
    this.refereeRig.update(this.refAnim, this.elapsedRealSec * 5.2, dt);

    if (this.phase === 'live' || this.phase === 'kickoff' || this.phase === 'set_piece_goal_kick') {
      this.cameraCtrl.update(dt, {
        ballPos: this.ballPos,
        attackDirX: this.getAttackDir(this.userSide),
      });
      this.envRig.update(dt, this.cameraCtrl.camera.position);
    }
  }

  private recordReplaySnapshot(): void {
    this.replayRecorder.record(1 / 30, (): ReplayFrame => ({
      time: this.matchClockSec,
      ballX: this.ballPos.x,
      ballY: this.ballPos.y,
      ballZ: this.ballPos.z,
      ballRotX: this.ballMesh.rotation.x,
      ballRotZ: this.ballMesh.rotation.z,
      refX: this.refPos.x,
      refZ: this.refPos.z,
      refRotY: this.refFacing,
      refAnim: this.refAnim,
      players: this.players.map((p) => ({
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        rotY: p.facing,
        anim: p.anim,
        phase: p.animPhase,
        visible: !p.sentOff,
      })),
    }));
  }

  private finishMatch(): void {
    this.phase = 'fulltime';
    soundEngine.playWhistle('fulltime');
    this.showBanner('FULL TIME', `${this.homeTeam.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayTeam.shortName}`, '#facc15', 5);

    const totalPoss = Math.max(1, this.homePossSec + this.awayPossSec);
    const homePoss = Math.round((this.homePossSec / totalPoss) * 100);
    let penH: number | undefined;
    let penA: number | undefined;
    if (this.config.extraTimeEnabled && this.homeScore === this.awayScore) {
      penH = 4 + Math.floor(Math.random() * 2);
      penA = 3 + Math.floor(Math.random() * 3);
      if (penH === penA) penH++;
    }

    this.emitHud();
    setTimeout(() => {
      if (!this.disposed) {
        this.onMatchEnd({
          homeScore: this.homeScore,
          awayScore: this.awayScore,
          penaltiesHome: penH,
          penaltiesAway: penA,
          homeShots: this.homeShots,
          awayShots: this.awayShots,
          homePossession: homePoss,
          awayPossession: 100 - homePoss,
          homeFouls: this.homeFouls,
          awayFouls: this.awayFouls,
        });
      }
    }, 1800);
  }

  private emitHud(): void {
    const ctrl = this.controlledHome;
    const opp = this.activeAwayHudPlayer;
    const totalPoss = Math.max(1, this.homePossSec + this.awayPossSec);
    const homePoss = Math.round((this.homePossSec / totalPoss) * 100);

    let setPieceDistanceM: number | null = null;
    if (this.phase === 'set_piece_free_kick' || this.phase === 'set_piece_penalty') {
      const dir = this.getAttackDir(this.setPieceTeam);
      const goalPt = new THREE.Vector3(dir * PITCH_HALF_X, 0, 0);
      setPieceDistanceM = Math.round(this.setPieceSpot.distanceTo(goalPt));
    }

    let setPieceHint = '';
    if (this.setPieceTeam === this.userSide) {
      if (this.phase === 'set_piece_free_kick') setPieceHint = 'FREE KICK: LEFT/RIGHT AIM & CURVE  |  HOLD SHOOT OR PASS';
      else if (this.phase === 'set_piece_corner') setPieceHint = 'CORNER KICK: LEFT/RIGHT AIM  |  HOLD CROSS OR SHOOT';
      else if (this.phase === 'set_piece_throw_in') setPieceHint = 'THROW IN: LEFT/RIGHT AIM  |  PRESS PASS';
      else if (this.phase === 'set_piece_penalty') setPieceHint = 'PENALTY: LEFT/RIGHT CORNER  |  HOLD SHOOT';
      else if (this.phase === 'set_piece_goal_kick') setPieceHint = 'GOAL KICK: LEFT/RIGHT AIM  |  HOLD SHOOT OR PASS';
    }

    const totalSec = Math.floor(this.matchClockSec);
    const dispMin = Math.floor(totalSec / 60);
    const dispSec = totalSec % 60;

    this.onHudUpdate({
      homeTeam: this.homeTeam,
      awayTeam: this.awayTeam,
      stadium: this.stadiumData,
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      matchClockMin: dispMin,
      matchClockSecRem: dispSec,
      half: this.half,
      phase: this.phase,
      introLineupSide: this.introLineupSide,
      homeLineup: this.buildTeamLineupBroadcast('home'),
      awayLineup: this.buildTeamLineupBroadcast('away'),
      goalEvents: this.goalEvents,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerColor: this.bannerColor,
      isGoalBanner: this.isGoalBanner,
      fadeAlpha: this.fadeAlpha,
      homeHudPlayer: {
        name: ctrl?.data.shortName ?? '',
        position: ctrl?.data.position ?? 'CM',
        number: ctrl?.data.number ?? 0,
        stamina: ctrl?.stamina ?? 100,
      },
      awayHudPlayer: {
        name: opp?.data.shortName ?? '',
        position: opp?.data.position ?? 'ST',
        number: opp?.data.number ?? 0,
        stamina: opp?.stamina ?? 100,
      },
      setPieceDistanceM,
      chargeType: this.chargeType,
      chargeAmount: this.chargeAmount,
      isOffense: this.ballOwner?.side === this.userSide,
      isPaused: this.isPaused,
      replayPlaying: this.replayPlaying,
      replaySpeed: this.replaySpeed,
      replayProgress: this.replayProgress,
      replayCamMode: this.replayCamMode,
      radarPlayers: this.players
        .filter((p) => !p.sentOff)
        .map((p) => ({
          x: p.pos.x / PITCH_HALF_X,
          z: p.pos.z / PITCH_HALF_Z,
          side: p.side,
          controlled: p === this.controlledHome,
        })),
      radarBall: {
        x: Math.max(-1, Math.min(1, this.ballPos.x / PITCH_HALF_X)),
        z: Math.max(-1, Math.min(1, this.ballPos.z / PITCH_HALF_Z)),
      },
      setPieceHint,
      cardPopup: this.cardPopup,
      trainingSubMode: this.config.trainingSubMode,
      stats: {
        homeShots: this.homeShots,
        awayShots: this.awayShots,
        homePasses: this.homePasses,
        awayPasses: this.awayPasses,
        homePossession: homePoss,
        awayPossession: 100 - homePoss,
        homeFouls: this.homeFouls,
        awayFouls: this.awayFouls,
      },
    });
  }

  private applyResolution(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);

    if (this.settings.resolutionMode === '240p') {
      // True authentic PSX 240p resolution!
      const rw = Math.max(320, Math.round(240 * aspect));
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(rw, 240, false);
      this.canvas.classList.add('ps1-pixelated');
    } else if (this.settings.resolutionMode === '360p') {
      const rw = Math.max(480, Math.round(360 * aspect));
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(rw, 360, false);
      this.canvas.classList.add('ps1-pixelated');
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.setSize(w, h, false);
      this.canvas.classList.remove('ps1-pixelated');
    }
    this.cameraCtrl.setAspect(aspect);
  }

  private onResize = () => this.applyResolution();

  private onCanvasPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'replay') return;
    this.isDraggingReplay = true;
    this.lastDragPos = { x: e.clientX, y: e.clientY };
  };

  private onWindowPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingReplay || this.phase !== 'replay') return;
    const dx = e.clientX - this.lastDragPos.x;
    const dy = e.clientY - this.lastDragPos.y;
    this.lastDragPos = { x: e.clientX, y: e.clientY };
    this.cameraCtrl.adjustFreeCamera(-dx * 0.008, dy * 0.006, 0);
  };

  private onWindowPointerUp = () => {
    this.isDraggingReplay = false;
  };

  private onCanvasWheel = (e: WheelEvent) => {
    if (this.phase !== 'replay') return;
    e.preventDefault();
    this.cameraCtrl.adjustFreeCamera(0, 0, e.deltaY * 0.02);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    soundEngine.stopMatchAmbience();
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    this.canvas.removeEventListener('wheel', this.onCanvasWheel);
    this.stadiumRig.dispose();
    this.envRig.dispose();
    this.renderer.dispose();
  }
}
