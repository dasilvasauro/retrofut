import { BallData } from './types';

export const BALLS: BallData[] = [
  {
    id: 'classic_hex',
    name: 'Retro Clássica 98',
    primaryColor: '#f4f5f7',
    secondaryColor: '#161b26',
    accentColor: '#d97706',
    pattern: 'classic_hex',
  },
  {
    id: 'tricolor_98',
    name: 'Tricolor Mundial',
    primaryColor: '#f8fafc',
    secondaryColor: '#1d4ed8',
    accentColor: '#dc2626',
    pattern: 'tricolor',
  },
  {
    id: 'retro_star',
    name: 'Estrela Continental',
    primaryColor: '#f1f5f9',
    secondaryColor: '#0f296b',
    accentColor: '#38bdf8',
    pattern: 'star',
  },
  {
    id: 'gold_cup',
    name: 'Ouro Copa Final',
    primaryColor: '#fef3c7',
    secondaryColor: '#b45309',
    accentColor: '#1e293b',
    pattern: 'gold_cup',
  },
  {
    id: 'retro_rings',
    name: 'Nova 2002 Retro',
    primaryColor: '#f5f5f4',
    secondaryColor: '#991b1b',
    accentColor: '#eab308',
    pattern: 'retro_rings',
  },
  {
    id: 'hi_vis',
    name: 'Hi-Vis Chuva Neon',
    primaryColor: '#facc15',
    secondaryColor: '#7c3aed',
    accentColor: '#0f172a',
    pattern: 'hi_vis',
  },
];

export function getBallById(id: string): BallData {
  return BALLS.find((b) => b.id === id) ?? BALLS[0];
}
