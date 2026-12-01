import { Position, TrainingSubMode } from '../data/types';
import { HudSnapshot, MatchEngine, PITCH_HALF_X, PITCH_HALF_Z, TeamLineupBroadcast } from '../engine/matchEngine';
import { FORMATIONS } from '../engine/tactics';
import { renderFlagSVG } from '../graphics/textures';

function posGroup(pos: Position): { code: string; cls: string } {
  if (pos === 'GK') return { code: 'GK', cls: 'pos-GK' };
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return { code: 'DF', cls: 'pos-DF' };
  if (pos === 'ST' || pos === 'LW' || pos === 'RW') return { code: 'FW', cls: 'pos-FW' };
  return { code: 'MF', cls: 'pos-MF' };
}

// 100% Winning Eleven 2002 / Classic PES Match HUD — Zero emojis, transparent wireframe radar,
// authentic [Flag] 0-0 [Flag], pre-match lineup broadcast cards, half-time summary & stats!
export class HudRenderer {
  private container: HTMLElement;
  private engine: MatchEngine | null = null;
  private showRadar = true;
  private onOpenHalftimeTactics: (() => void) | null = null;
  private lastReplayStateKey = '';
  private lastStaticOverlayKey = '';

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public bind(engine: MatchEngine, showRadar: boolean, onOpenHalftimeTactics?: () => void): void {
    this.engine = engine;
    this.showRadar = showRadar;
    if (onOpenHalftimeTactics) this.onOpenHalftimeTactics = onOpenHalftimeTactics;
    this.lastReplayStateKey = '';
    this.lastStaticOverlayKey = '';
  }

  public clear(): void {
    this.engine = null;
    this.lastReplayStateKey = '';
    this.lastStaticOverlayKey = '';
    this.container.innerHTML = '';
  }

  private renderLineupBroadcastCard(lineup: TeamLineupBroadcast, sideLabel: string): string {
    const slots = FORMATIONS[lineup.formation] ?? FORMATIONS['4-3-3'];
    const dotsHtml = slots
      .map((sl, idx) => {
        const pl = lineup.starters[idx];
        const lx = ((sl.x + 1) / 2) * 84 + 8;
        const ty = ((sl.z + 1) / 2) * 80 + 10;
        return `<div class="we-lineup-dot" style="left:${lx}%;top:${ty}%;background:${lineup.team.homeKit.shirtPrimary};color:${lineup.team.homeKit.numberColor};">${pl?.number ?? idx + 1}</div>`;
      })
      .join('');

    return `
      <div class="we-lineup-broadcast">
        <div class="we-lineup-hdr">
          <div style="display:flex;align-items:center;gap:10px;">
            ${renderFlagSVG(lineup.team.flagColors, lineup.team.flagPattern, 44, 28)}
            <div>
              <div class="we-lineup-side">${sideLabel}  |  FORMATION ${lineup.formation}</div>
              <div class="we-lineup-tname">${lineup.team.name.toUpperCase()}</div>
            </div>
          </div>
          <div class="we-lineup-ovr">OVR ${lineup.team.rating.overall}</div>
        </div>
        <div class="we-lineup-body">
          <div class="we-lineup-pitch-wrap">
            <div class="we-lineup-pitch">
              <div class="we-lp-midline"></div>
              <div class="we-lp-circle"></div>
              <div class="we-lp-box left"></div>
              <div class="we-lp-box right"></div>
              ${dotsHtml}
            </div>
          </div>
          <div class="we-lineup-col">
            <div class="we-lineup-col-title">STARTING XI</div>
            ${lineup.starters
              .map((pl) => {
                const g = posGroup(pl.position);
                return `<div class="we-lineup-row"><span class="we-pos-badge ${g.cls}">${pl.position}</span><span class="we-lnum">${pl.number}</span><span class="we-lname">${pl.name}</span></div>`;
              })
              .join('')}
          </div>
          <div class="we-lineup-col">
            <div class="we-lineup-col-title">SUBSTITUTES</div>
            ${lineup.bench
              .map((pl) => {
                const g = posGroup(pl.position);
                return `<div class="we-lineup-row bench"><span class="we-pos-badge ${g.cls}">${pl.position}</span><span class="we-lnum">${pl.number}</span><span class="we-lname">${pl.name}</span></div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  public render(snap: HudSnapshot): void {
    if (!this.engine) return;
    const isTraining = this.engine.config.mode === 'training';
    const isReplay = snap.phase === 'replay';
    const isIntro = snap.phase === 'intro_pan' || snap.phase === 'intro_entrance' || snap.phase === 'intro_lineups';
    const isHalfWalk = snap.phase === 'halftime_walkoff';
    const isHalfMenu = snap.phase === 'halftime_menu';

    const homeFlag = renderFlagSVG(snap.homeTeam.flagColors, snap.homeTeam.flagPattern, 28, 18);
    const awayFlag = renderFlagSVG(snap.awayTeam.flagColors, snap.awayTeam.flagPattern, 28, 18);

    // === PRE-MATCH BROADCAST INTRO OVERLAYS (Stadium Pan -> Entrance -> Starting XI & Bench) ===
    if (isIntro) {
      const staticKey = `intro_${snap.phase}_${snap.introLineupSide ?? 'none'}_${snap.bannerText}`;
      if (this.lastStaticOverlayKey === staticKey) return;
      this.lastStaticOverlayKey = staticKey;
      this.lastReplayStateKey = '';

      const lineupCard =
        snap.phase === 'intro_lineups' && snap.introLineupSide
          ? this.renderLineupBroadcastCard(
              snap.introLineupSide === 'home' ? snap.homeLineup : snap.awayLineup,
              snap.introLineupSide === 'home' ? 'HOME STARTING LINEUP' : 'AWAY STARTING LINEUP'
            )
          : '';

      const introBanner =
        snap.phase !== 'intro_lineups' && snap.bannerText
          ? `<div class="we-intro-lower-third">
               <div class="we-intro-lt-title">${snap.bannerText}</div>
               <div class="we-intro-lt-sub">${snap.bannerSub}</div>
             </div>`
          : '';

      this.container.innerHTML = `
        <div class="we-intro-bug">
          ${homeFlag}
          <span>${snap.homeTeam.shortName}</span>
          <span style="color:#f0e130;">VS</span>
          <span>${snap.awayTeam.shortName}</span>
          ${awayFlag}
        </div>
        ${lineupCard}
        ${introBanner}
        <button class="we-btn small we-intro-skip" id="btn-skip-intro">SKIP INTRO [PASS / SPACE]</button>
      `;
      this.container.querySelector('#btn-skip-intro')?.addEventListener('click', () => {
        this.engine?.skipIntro();
      });
      return;
    }

    // === HALF-TIME SUMMARY & TACTICS/SUBSTITUTIONS SCREEN ===
    if (isHalfMenu) {
      const staticKey = `ht_${snap.homeScore}_${snap.awayScore}_${snap.stats.homePasses}_${snap.stats.awayPasses}_${snap.goalEvents.length}`;
      if (this.lastStaticOverlayKey === staticKey) return;
      this.lastStaticOverlayKey = staticKey;
      this.lastReplayStateKey = '';

      const statRow = (label: string, hVal: number, aVal: number, suffix = '') => {
        const tot = Math.max(1, hVal + aVal);
        const hpct = Math.round((hVal / tot) * 100);
        return `
          <div class="we-ht-stat-row">
            <span class="we-ht-val left">${hVal}${suffix}</span>
            <div class="we-ht-bar-wrap">
              <div class="we-ht-label">${label}</div>
              <div class="we-ht-bar">
                <div class="we-ht-bar-h" style="width:${hpct}%"></div>
                <div class="we-ht-bar-a" style="width:${100 - hpct}%"></div>
              </div>
            </div>
            <span class="we-ht-val right">${aVal}${suffix}</span>
          </div>
        `;
      };

      const homeGoals = snap.goalEvents.filter((g) => g.side === 'home');
      const awayGoals = snap.goalEvents.filter((g) => g.side === 'away');

      this.container.innerHTML = `
        <div class="we-halftime-backdrop">
          <div class="we-halftime-modal">
            <div class="we-ht-title">HALF TIME SUMMARY</div>
            <div class="we-ht-score-row">
              <div class="we-ht-team">
                ${renderFlagSVG(snap.homeTeam.flagColors, snap.homeTeam.flagPattern, 50, 32)}
                <span>${snap.homeTeam.name.toUpperCase()}</span>
              </div>
              <div class="we-ht-score">${snap.homeScore} - ${snap.awayScore}</div>
              <div class="we-ht-team right">
                <span>${snap.awayTeam.name.toUpperCase()}</span>
                ${renderFlagSVG(snap.awayTeam.flagColors, snap.awayTeam.flagPattern, 50, 32)}
              </div>
            </div>

            ${
              snap.goalEvents.length > 0
                ? `<div class="we-ht-scorers">
                     <div>${homeGoals.map((g) => `${g.minute}' ${g.scorerName}${g.isOwnGoal ? ' (OG)' : ''}`).join('  |  ') || '-'}</div>
                     <div style="text-align:right;">${awayGoals.map((g) => `${g.minute}' ${g.scorerName}${g.isOwnGoal ? ' (OG)' : ''}`).join('  |  ') || '-'}</div>
                   </div>`
                : ''
            }

            <div class="we-ht-stats">
              ${statRow('POSSESSION', snap.stats.homePossession, snap.stats.awayPossession, '%')}
              ${statRow('SHOTS', snap.stats.homeShots, snap.stats.awayShots)}
              ${statRow('PASSES', snap.stats.homePasses, snap.stats.awayPasses)}
              ${statRow('FOULS', snap.stats.homeFouls, snap.stats.awayFouls)}
            </div>

            <div class="we-ht-actions">
              <button class="we-btn" id="btn-ht-tactics">FORMATION / SUBSTITUTIONS</button>
              <button class="we-btn primary" id="btn-ht-start2">START 2ND HALF</button>
            </div>
          </div>
        </div>
      `;

      this.container.querySelector('#btn-ht-tactics')?.addEventListener('click', () => {
        this.onOpenHalftimeTactics?.();
      });
      this.container.querySelector('#btn-ht-start2')?.addEventListener('click', () => {
        this.lastStaticOverlayKey = '';
        this.engine?.startSecondHalf();
      });
      return;
    }

    this.lastStaticOverlayKey = '';

    // Half-time walk-off cinematic: clean scoreboard + banner + fade only
    if (isHalfWalk) {
      const fadeHtml =
        snap.fadeAlpha > 0.01
          ? `<div class="we-fade-curtain" style="opacity:${snap.fadeAlpha.toFixed(2)}"></div>`
          : '';
      this.container.innerHTML = `
        <div class="we-hud-score">
          ${homeFlag}
          <span class="we-hud-score-tag">${snap.homeTeam.shortName}</span>
          <span>${snap.homeScore}-${snap.awayScore}</span>
          <span class="we-hud-score-tag">${snap.awayTeam.shortName}</span>
          ${awayFlag}
        </div>
        <div class="we-banner" style="color:#38bdf8">
          <div class="we-banner-title">HALF TIME</div>
          <div class="we-banner-sub">PLAYERS HEADING TO DRESSING ROOMS</div>
        </div>
        ${fadeHtml}
      `;
      return;
    }

    const halfLabel = snap.half === 1 ? '1st' : '2nd';
    const clockStr = isTraining
      ? 'TRAINING'
      : `${halfLabel}  ${snap.matchClockMin}:${String(snap.matchClockSecRem).padStart(2, '0')}`;

    // Transparent wireframe radar (exact Ref Images 1 & 3)
    let radarHtml = '';
    if (this.showRadar && !isReplay) {
      const dots = snap.radarPlayers
        .map((p) => {
          const cx = ((p.x + 1) / 2) * 168 + 3;
          const cy = ((p.z + 1) / 2) * 102 + 3;
          const fill = p.side === 'home' ? '#facc15' : '#38bdf8';
          const r = p.controlled ? 3.3 : 2.5;
          return `<rect x="${(cx - r).toFixed(1)}" y="${(cy - r).toFixed(1)}" width="${(r * 2).toFixed(1)}" height="${(r * 2).toFixed(1)}" fill="${fill}" stroke="#000" stroke-width="0.8"/>`;
        })
        .join('');
      const bx = ((snap.radarBall.x + 1) / 2) * 168 + 3;
      const by = ((snap.radarBall.z + 1) / 2) * 102 + 3;
      radarHtml = `
        <div class="we-radar">
          <svg viewBox="0 0 174 108" width="100%" height="100%">
            <rect x="3" y="3" width="168" height="102" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.2"/>
            <line x1="87" y1="3" x2="87" y2="105" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            <circle cx="87" cy="54" r="14" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            <rect x="3" y="25" width="24" height="58" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            <rect x="3" y="40" width="9" height="28" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            <rect x="147" y="25" width="24" height="58" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            <rect x="162" y="40" width="9" height="28" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
            ${dots}
            <rect x="${(bx - 3).toFixed(1)}" y="${(by - 3).toFixed(1)}" width="6" height="6" fill="#ef4444" stroke="#ffffff" stroke-width="1"/>
          </svg>
        </div>
      `;
    }

    const bannerHtml = snap.bannerText
      ? snap.isGoalBanner
        ? `<div class="we-goal-banner">
             <div class="we-goal-burst"></div>
             <div class="we-goal-title">${snap.bannerText}</div>
             ${snap.bannerSub ? `<div class="we-goal-sub">${snap.bannerSub}</div>` : ''}
           </div>`
        : `<div class="we-banner" style="color:${snap.bannerColor}">
             <div class="we-banner-title">${snap.bannerText}</div>
             ${snap.bannerSub ? `<div class="we-banner-sub">${snap.bannerSub}</div>` : ''}
           </div>`
      : '';

    const fadeHtml =
      snap.fadeAlpha > 0.01
        ? `<div class="we-fade-curtain" style="opacity:${snap.fadeAlpha.toFixed(2)}"></div>`
        : '';

    const cardHtml = snap.cardPopup
      ? `<div class="we-card-popup">
           <div class="we-ref-card" style="background:${snap.cardPopup.type === 'red' ? '#dc2626' : '#facc15'}"></div>
           <div>
             <div style="font-size:0.78rem;font-weight:700;color:${snap.cardPopup.type === 'red' ? '#f87171' : '#f0e130'}">
               ${snap.cardPopup.type === 'red' ? 'RED CARD' : 'YELLOW CARD'}
             </div>
             <div style="font-size:0.74rem;color:#f1f5f9">${snap.cardPopup.playerName} (${snap.cardPopup.teamShort})</div>
           </div>
         </div>`
      : '';

    // Training toolbar (zero emojis!)
    let trainingHtml = '';
    if (isTraining && !isReplay) {
      const modes: { id: TrainingSubMode; label: string }[] = [
        { id: 'free_solo', label: 'LIVRE' },
        { id: 'free_vs_reserves', label: 'VS RESERVAS' },
        { id: 'free_kick', label: 'FALTA' },
        { id: 'corner_left', label: 'ESC. ESQ' },
        { id: 'corner_right', label: 'ESC. DIR' },
        { id: 'penalty', label: 'PENALTI' },
        { id: 'throw_in', label: 'LATERAL' },
      ];
      trainingHtml = `
        <div class="training-bar">
          <div style="font-family:'Courier New',monospace;font-size:0.72rem;color:#f0e130;letter-spacing:1.5px;">TRAINING MODE</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;">
            ${modes
              .map(
                (m) =>
                  `<button class="we-btn small ${snap.trainingSubMode === m.id ? 'primary' : ''}" data-train-mode="${m.id}">${m.label}</button>`
              )
              .join('')}
          </div>
          ${
            snap.trainingSubMode === 'free_kick'
              ? `<div style="font-family:'Courier New',monospace;font-size:0.68rem;color:#cbd5e1;">CLIQUE NO CAMPO PARA POSICIONAR A FALTA:</div>
                 <div class="training-spot-picker" id="fk-spot-picker">
                   <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.55);"></div>
                   <div style="position:absolute;right:0;top:24%;bottom:24%;width:18%;border:1px solid rgba(255,255,255,0.7);border-right:none;"></div>
                   <div style="position:absolute;right:4px;top:45%;font-family:'Courier New',monospace;font-size:0.62rem;color:#f0e130;">GOAL</div>
                 </div>`
              : ''
          }
          <button class="we-btn small" id="btn-train-reset">RESET BALL</button>
        </div>
      `;
    }

    // Goal Replay overlay (zero emojis!)
    let replayHtml = '';
    if (isReplay) {
      replayHtml = `
        <div class="replay-bar">
          <div class="replay-row">
            <span style="font-family:'Courier New',monospace;font-weight:700;color:#f0e130;letter-spacing:2px;">GOAL REPLAY</span>
            <div style="display:flex;gap:4px;">
              <button class="we-btn small ${snap.replayCamMode === 'replay_ball' ? 'primary' : ''}" data-rcam="replay_ball">BALL CAM</button>
              <button class="we-btn small ${snap.replayCamMode === 'replay_scorer' ? 'primary' : ''}" data-rcam="replay_scorer">PLAYER CAM</button>
              <button class="we-btn small ${snap.replayCamMode === 'replay_free' ? 'primary' : ''}" data-rcam="replay_free">FREE CAM</button>
            </div>
          </div>
          <div class="replay-row">
            <button class="we-btn small" id="btn-rplay">${snap.replayPlaying ? 'PAUSE' : 'PLAY'}</button>
            <div style="display:flex;gap:4px;">
              ${[0.25, 0.5, 1, 2]
                .map(
                  (s) =>
                    `<button class="we-btn small ${snap.replaySpeed === s ? 'primary' : ''}" data-rspeed="${s}">${s}X</button>`
                )
                .join('')}
            </div>
            <button class="we-btn small primary" id="btn-rexit">CONTINUE</button>
          </div>
          <div class="replay-row">
            <input type="range" min="0" max="1000" value="${Math.round(snap.replayProgress * 1000)}" id="replay-scrub" class="we-range" style="flex:1"/>
          </div>
          <div style="font-family:'Courier New',monospace;font-size:0.68rem;color:#93c5fd;text-align:center;">
            DRAG: ORBIT CAMERA  |  WHEEL: ZOOM  |  WASD/ARROWS: MOVE FREE CAM
          </div>
        </div>
      `;
    }

    if (isReplay) {
      const key = `${snap.replayPlaying}_${snap.replaySpeed}_${snap.replayCamMode}`;
      const existingScrub = this.container.querySelector('#replay-scrub') as HTMLInputElement | null;
      if (existingScrub && key === this.lastReplayStateKey) {
        if (document.activeElement !== existingScrub) {
          existingScrub.value = String(Math.round(snap.replayProgress * 1000));
        }
        return;
      }
      this.lastReplayStateKey = key;
    } else {
      this.lastReplayStateKey = '';
    }

    const hp = posGroup(snap.homeHudPlayer.position);
    const ap = posGroup(snap.awayHudPlayer.position);

    this.container.innerHTML = `
      <div class="we-hud-score">
        ${homeFlag}
        <span class="we-hud-score-tag">${snap.homeTeam.shortName}</span>
        <span>${snap.homeScore}-${snap.awayScore}</span>
        <span class="we-hud-score-tag">${snap.awayTeam.shortName}</span>
        ${awayFlag}
      </div>

      ${snap.setPieceDistanceM !== null && !isReplay ? `<div class="we-hud-dist">${snap.setPieceDistanceM}M</div>` : ''}

      <div class="we-hud-clock">${clockStr}</div>

      ${
        !isReplay
          ? `<div class="we-hud-mini-actions">
               <button class="we-btn small" id="btn-hud-replay">REPLAY</button>
               <button class="we-btn small" id="btn-hud-pause">PAUSE</button>
             </div>`
          : ''
      }

      ${trainingHtml}
      ${bannerHtml}
      ${cardHtml}
      ${snap.setPieceHint && !isReplay ? `<div class="we-setpiece-hint">${snap.setPieceHint}</div>` : ''}

      ${
        !isReplay
          ? `<div class="we-nameplate left">
               <div class="we-nameplate-top">
                 <span class="we-pos-badge ${hp.cls}">${hp.code}</span>
                 <span>${snap.homeHudPlayer.name}</span>
               </div>
               <div class="we-gauge-shell">
                 <div class="we-stamina-fill" style="width:${Math.round(snap.homeHudPlayer.stamina)}%"></div>
                 ${
                   snap.chargeType !== 'none'
                     ? `<div class="we-power-fill" style="width:${Math.round(snap.chargeAmount * 100)}%"></div>`
                     : ''
                 }
               </div>
             </div>

             <div class="we-nameplate right">
               <div class="we-nameplate-top">
                 <span>${snap.awayHudPlayer.name}</span>
                 <span class="we-pos-badge ${ap.cls}">${ap.code}</span>
               </div>
               <div class="we-gauge-shell">
                 <div class="we-stamina-fill" style="width:${Math.round(snap.awayHudPlayer.stamina)}%;margin-left:auto;"></div>
               </div>
             </div>`
          : ''
      }

      ${radarHtml}
      ${replayHtml}
      ${fadeHtml}
    `;

    this.container.querySelector('#btn-hud-pause')?.addEventListener('click', () => this.engine?.setPaused(true));
    this.container.querySelector('#btn-hud-replay')?.addEventListener('click', () => this.engine?.startManualReplay());

    this.container.querySelectorAll<HTMLButtonElement>('[data-train-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.engine?.setupTrainingMode(btn.dataset.trainMode as TrainingSubMode));
    });
    this.container.querySelector('#btn-train-reset')?.addEventListener('click', () => {
      this.engine?.setupTrainingMode(this.engine.config.trainingSubMode ?? 'free_solo');
    });
    this.container.querySelector('#fk-spot-picker')?.addEventListener('click', (e) => {
      const el = e.currentTarget as HTMLElement;
      const rect = el.getBoundingClientRect();
      const nx = ((e as MouseEvent).clientX - rect.left) / rect.width;
      const nz = ((e as MouseEvent).clientY - rect.top) / rect.height;
      this.engine?.setTrainingFreeKickSpot((nx * 2 - 1) * PITCH_HALF_X, (nz * 2 - 1) * PITCH_HALF_Z);
    });

    this.container.querySelector('#btn-rplay')?.addEventListener('click', () => this.engine?.setReplayPlaying(!snap.replayPlaying));
    this.container.querySelector('#btn-rexit')?.addEventListener('click', () => this.engine?.exitReplay());
    this.container.querySelectorAll<HTMLButtonElement>('[data-rspeed]').forEach((btn) => {
      btn.addEventListener('click', () => this.engine?.setReplaySpeed(parseFloat(btn.dataset.rspeed!)));
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-rcam]').forEach((btn) => {
      btn.addEventListener('click', () =>
        this.engine?.setReplayCameraMode(btn.dataset.rcam as 'replay_free' | 'replay_ball' | 'replay_scorer')
      );
    });
    this.container.querySelector('#replay-scrub')?.addEventListener('input', (e) => {
      const val = parseInt((e.target as HTMLInputElement).value, 10) / 1000;
      this.engine?.setReplayPlaying(false);
      this.engine?.setReplayProgress(val);
    });
  }
}
