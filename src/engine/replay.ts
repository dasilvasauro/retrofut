import { PlayerAnimState } from '../graphics/playerMesh';

export interface ReplayPlayerSnap {
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: PlayerAnimState;
  phase: number;
  visible: boolean;
}

export interface ReplayFrame {
  time: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballRotX: number;
  ballRotZ: number;
  refX: number;
  refZ: number;
  refRotY: number;
  refAnim: 'idle' | 'jog' | 'card_yellow' | 'card_red';
  players: ReplayPlayerSnap[];
}

export class ReplayRecorder {
  private frames: ReplayFrame[] = [];
  private readonly maxFrames = 300; // 10 seconds @ 30Hz
  private accum = 0;
  private readonly interval = 1 / 30;

  public clear(): void {
    this.frames = [];
    this.accum = 0;
  }

  public record(dt: number, capture: () => ReplayFrame): void {
    this.accum += dt;
    if (this.accum < this.interval) return;
    this.accum -= this.interval;
    this.frames.push(capture());
    if (this.frames.length > this.maxFrames) {
      this.frames.shift();
    }
  }

  public getFrames(): ReplayFrame[] {
    return this.frames;
  }

  public getLength(): number {
    return this.frames.length;
  }

  public getFrameAt(normalizedT: number): ReplayFrame | null {
    if (this.frames.length === 0) return null;
    const idx = Math.max(0, Math.min(this.frames.length - 1, Math.floor(normalizedT * (this.frames.length - 1))));
    return this.frames[idx];
  }
}
