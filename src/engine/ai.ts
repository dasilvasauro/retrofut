import { DifficultyLevel } from '../data/types';

export interface DifficultyProfile {
  label: string;
  reactionDelay: number; // seconds between AI tactical decisions
  passAccuracy: number; // 0..1
  shotAccuracy: number; // 0..1
  dribbleSkill: number; // 0..1
  pressAggression: number; // 0..1
  tackleTiming: number; // 0..1
  gkReflex: number; // 0..1
  speedMult: number; // slight AI pacing balance
}

export const DIFFICULTY_PROFILES: Record<DifficultyLevel, DifficultyProfile> = {
  beginner: {
    label: 'Iniciante',
    reactionDelay: 0.58,
    passAccuracy: 0.64,
    shotAccuracy: 0.48,
    dribbleSkill: 0.34,
    pressAggression: 0.46,
    tackleTiming: 0.38,
    gkReflex: 0.58,
    speedMult: 0.80,
  },
  amateur: {
    label: 'Amador',
    reactionDelay: 0.42,
    passAccuracy: 0.74,
    shotAccuracy: 0.60,
    dribbleSkill: 0.48,
    pressAggression: 0.64,
    tackleTiming: 0.54,
    gkReflex: 0.74,
    speedMult: 0.89,
  },
  regular: {
    label: 'Regular',
    reactionDelay: 0.28,
    passAccuracy: 0.82,
    shotAccuracy: 0.72,
    dribbleSkill: 0.64,
    pressAggression: 0.80,
    tackleTiming: 0.72,
    gkReflex: 0.88,
    speedMult: 0.96,
  },
  professional: {
    label: 'Profissional',
    reactionDelay: 0.20,
    passAccuracy: 0.89,
    shotAccuracy: 0.82,
    dribbleSkill: 0.78,
    pressAggression: 0.90,
    tackleTiming: 0.82,
    gkReflex: 0.94,
    speedMult: 1.01,
  },
  top_player: {
    label: 'Craque',
    reactionDelay: 0.14,
    passAccuracy: 0.94,
    shotAccuracy: 0.88,
    dribbleSkill: 0.88,
    pressAggression: 0.96,
    tackleTiming: 0.90,
    gkReflex: 0.98,
    speedMult: 1.05,
  },
  superstar: {
    label: 'Lenda',
    reactionDelay: 0.10,
    passAccuracy: 0.97,
    shotAccuracy: 0.94,
    dribbleSkill: 0.95,
    pressAggression: 1.0,
    tackleTiming: 0.95,
    gkReflex: 1.0,
    speedMult: 1.09,
  },
};
