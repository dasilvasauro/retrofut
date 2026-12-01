import { Continent, FlagPattern, FormationId, KitDesign, KitPattern, TeamData } from './types';
import { getStadiumsByCountry } from './stadiums';

interface NationalSpec {
  code: string;
  name: string;
  short: string;
  continent: Continent;
  ovr: number;
  flagColors: [string, string, string];
  flagPattern: FlagPattern;
  homePattern: KitPattern;
  awayPattern: KitPattern;
  formation?: FormationId;
}

function isLight(hex: string): boolean {
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

// 64 National Teams for the 64-team World Cup (16 groups of 4 -> Round of 32 -> Final!)
const NATIONAL_SPECS: NationalSpec[] = [
  // CONMEBOL (10)
  { code: 'BR', name: 'Brasil', short: 'BRA', continent: 'CONMEBOL', ovr: 86, flagColors: ['#facc15', '#15803d', '#1d4ed8'], flagPattern: 'diagonal', homePattern: 'solid', awayPattern: 'solid', formation: '4-3-3' },
  { code: 'AR', name: 'Argentina', short: 'ARG', continent: 'CONMEBOL', ovr: 87, flagColors: ['#38bdf8', '#f8fafc', '#1e3a8a'], flagPattern: 'horizontal_tricolor', homePattern: 'vertical_stripes', awayPattern: 'solid', formation: '4-3-3' },
  { code: 'UY', name: 'Uruguai', short: 'URU', continent: 'CONMEBOL', ovr: 82, flagColors: ['#38bdf8', '#f8fafc', '#111827'], flagPattern: 'stripes', homePattern: 'solid', awayPattern: 'solid', formation: '4-2-3-1' },
  { code: 'CO', name: 'Colômbia', short: 'COL', continent: 'CONMEBOL', ovr: 81, flagColors: ['#facc15', '#1d4ed8', '#dc2626'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid', formation: '4-2-3-1' },
  { code: 'EC', name: 'Equador', short: 'ECU', continent: 'CONMEBOL', ovr: 78, flagColors: ['#facc15', '#1d4ed8', '#dc2626'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'sleeves' },
  { code: 'CL', name: 'Chile', short: 'CHI', continent: 'CONMEBOL', ovr: 77, flagColors: ['#dc2626', '#f8fafc', '#1d4ed8'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'PY', name: 'Paraguai', short: 'PAR', continent: 'CONMEBOL', ovr: 76, flagColors: ['#dc2626', '#f8fafc', '#1d4ed8'], flagPattern: 'horizontal_tricolor', homePattern: 'vertical_stripes', awayPattern: 'solid' },
  { code: 'PE', name: 'Peru', short: 'PER', continent: 'CONMEBOL', ovr: 75, flagColors: ['#f8fafc', '#dc2626', '#111827'], flagPattern: 'vertical_tricolor', homePattern: 'diagonal_sash', awayPattern: 'diagonal_sash' },
  { code: 'VE', name: 'Venezuela', short: 'VEN', continent: 'CONMEBOL', ovr: 75, flagColors: ['#7f1d1d', '#facc15', '#1d4ed8'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'BO', name: 'Bolívia', short: 'BOL', continent: 'CONMEBOL', ovr: 72, flagColors: ['#15803d', '#facc15', '#dc2626'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },

  // UEFA (22)
  { code: 'FR', name: 'França', short: 'FRA', continent: 'UEFA', ovr: 87, flagColors: ['#1e3a8a', '#f8fafc', '#dc2626'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'pinstripes', formation: '4-3-3' },
  { code: 'ES', name: 'Espanha', short: 'ESP', continent: 'UEFA', ovr: 86, flagColors: ['#dc2626', '#facc15', '#1e3a8a'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid', formation: '4-3-3' },
  { code: 'EN', name: 'Inglaterra', short: 'ENG', continent: 'UEFA', ovr: 85, flagColors: ['#f8fafc', '#dc2626', '#1e3a8a'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid', formation: '4-2-3-1' },
  { code: 'DE', name: 'Alemanha', short: 'GER', continent: 'UEFA', ovr: 85, flagColors: ['#f8fafc', '#111827', '#dc2626'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'chest_band', formation: '4-2-3-1' },
  { code: 'PT', name: 'Portugal', short: 'POR', continent: 'UEFA', ovr: 84, flagColors: ['#b91c1c', '#15803d', '#facc15'], flagPattern: 'bicolor_v', homePattern: 'solid', awayPattern: 'solid', formation: '4-3-3' },
  { code: 'IT', name: 'Itália', short: 'ITA', continent: 'UEFA', ovr: 84, flagColors: ['#1d4ed8', '#f8fafc', '#15803d'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid', formation: '3-5-2' },
  { code: 'NL', name: 'Holanda', short: 'NED', continent: 'UEFA', ovr: 83, flagColors: ['#ea580c', '#1e3a8a', '#f8fafc'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid', formation: '4-3-3' },
  { code: 'BE', name: 'Bélgica', short: 'BEL', continent: 'UEFA', ovr: 82, flagColors: ['#dc2626', '#111827', '#facc15'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'HR', name: 'Croácia', short: 'CRO', continent: 'UEFA', ovr: 81, flagColors: ['#dc2626', '#f8fafc', '#1d4ed8'], flagPattern: 'quarters', homePattern: 'halves', awayPattern: 'solid' },
  { code: 'CH', name: 'Suíça', short: 'SUI', continent: 'UEFA', ovr: 80, flagColors: ['#dc2626', '#f8fafc', '#991b1b'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'DK', name: 'Dinamarca', short: 'DEN', continent: 'UEFA', ovr: 79, flagColors: ['#dc2626', '#f8fafc', '#991b1b'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'AT', name: 'Áustria', short: 'AUT', continent: 'UEFA', ovr: 79, flagColors: ['#dc2626', '#f8fafc', '#111827'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'TR', name: 'Turquia', short: 'TUR', continent: 'UEFA', ovr: 79, flagColors: ['#dc2626', '#f8fafc', '#991b1b'], flagPattern: 'bicolor_v', homePattern: 'chest_band', awayPattern: 'solid' },
  { code: 'RS', name: 'Sérvia', short: 'SRB', continent: 'UEFA', ovr: 78, flagColors: ['#b91c1c', '#f8fafc', '#1e3a8a'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'UA', name: 'Ucrânia', short: 'UKR', continent: 'UEFA', ovr: 78, flagColors: ['#facc15', '#1d4ed8', '#f8fafc'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'PL', name: 'Polônia', short: 'POL', continent: 'UEFA', ovr: 78, flagColors: ['#f8fafc', '#dc2626', '#991b1b'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'SE', name: 'Suécia', short: 'SWE', continent: 'UEFA', ovr: 78, flagColors: ['#facc15', '#1d4ed8', '#f8fafc'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'NO', name: 'Noruega', short: 'NOR', continent: 'UEFA', ovr: 79, flagColors: ['#dc2626', '#1e3a8a', '#f8fafc'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'SC', name: 'Escócia', short: 'SCO', continent: 'UEFA', ovr: 77, flagColors: ['#1e3a8a', '#f8fafc', '#dc2626'], flagPattern: 'cross', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CZ', name: 'República Tcheca', short: 'CZE', continent: 'UEFA', ovr: 77, flagColors: ['#dc2626', '#f8fafc', '#1d4ed8'], flagPattern: 'diagonal', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'HU', name: 'Hungria', short: 'HUN', continent: 'UEFA', ovr: 77, flagColors: ['#b91c1c', '#f8fafc', '#15803d'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'GR', name: 'Grécia', short: 'GRE', continent: 'UEFA', ovr: 76, flagColors: ['#0284c7', '#f8fafc', '#1e3a8a'], flagPattern: 'stripes', homePattern: 'solid', awayPattern: 'solid' },

  // CONCACAF (8)
  { code: 'US', name: 'Estados Unidos', short: 'USA', continent: 'CONCACAF', ovr: 79, flagColors: ['#f8fafc', '#1e3a8a', '#dc2626'], flagPattern: 'stripes', homePattern: 'solid', awayPattern: 'chest_band' },
  { code: 'MX', name: 'México', short: 'MEX', continent: 'CONCACAF', ovr: 79, flagColors: ['#15803d', '#f8fafc', '#dc2626'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CA', name: 'Canadá', short: 'CAN', continent: 'CONCACAF', ovr: 77, flagColors: ['#dc2626', '#f8fafc', '#111827'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'PA', name: 'Panamá', short: 'PAN', continent: 'CONCACAF', ovr: 74, flagColors: ['#dc2626', '#f8fafc', '#1d4ed8'], flagPattern: 'quarters', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CR', name: 'Costa Rica', short: 'CRC', continent: 'CONCACAF', ovr: 74, flagColors: ['#dc2626', '#1e3a8a', '#f8fafc'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'JM', name: 'Jamaica', short: 'JAM', continent: 'CONCACAF', ovr: 74, flagColors: ['#facc15', '#15803d', '#111827'], flagPattern: 'diagonal', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'HN', name: 'Honduras', short: 'HON', continent: 'CONCACAF', ovr: 71, flagColors: ['#f8fafc', '#0284c7', '#1e3a8a'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'GT', name: 'Guatemala', short: 'GUA', continent: 'CONCACAF', ovr: 70, flagColors: ['#f8fafc', '#38bdf8', '#1e3a8a'], flagPattern: 'vertical_tricolor', homePattern: 'diagonal_sash', awayPattern: 'diagonal_sash' },

  // CAF (11)
  { code: 'MA', name: 'Marrocos', short: 'MAR', continent: 'CAF', ovr: 81, flagColors: ['#b91c1c', '#15803d', '#f8fafc'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'SN', name: 'Senegal', short: 'SEN', continent: 'CAF', ovr: 80, flagColors: ['#f8fafc', '#15803d', '#facc15'], flagPattern: 'vertical_tricolor', homePattern: 'chevron', awayPattern: 'solid' },
  { code: 'NG', name: 'Nigéria', short: 'NGA', continent: 'CAF', ovr: 79, flagColors: ['#15803d', '#f8fafc', '#166534'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'pinstripes' },
  { code: 'EG', name: 'Egito', short: 'EGY', continent: 'CAF', ovr: 79, flagColors: ['#dc2626', '#f8fafc', '#111827'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CI', name: 'Costa do Marfim', short: 'CIV', continent: 'CAF', ovr: 79, flagColors: ['#ea580c', '#15803d', '#f8fafc'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'DZ', name: 'Argélia', short: 'ALG', continent: 'CAF', ovr: 78, flagColors: ['#f8fafc', '#15803d', '#dc2626'], flagPattern: 'bicolor_v', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CM', name: 'Camarões', short: 'CMR', continent: 'CAF', ovr: 77, flagColors: ['#15803d', '#dc2626', '#facc15'], flagPattern: 'vertical_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'TN', name: 'Tunísia', short: 'TUN', continent: 'CAF', ovr: 75, flagColors: ['#dc2626', '#f8fafc', '#991b1b'], flagPattern: 'bicolor_v', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'GH', name: 'Gana', short: 'GHA', continent: 'CAF', ovr: 76, flagColors: ['#f8fafc', '#dc2626', '#facc15'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'ZA', name: 'África do Sul', short: 'RSA', continent: 'CAF', ovr: 74, flagColors: ['#facc15', '#15803d', '#111827'], flagPattern: 'diagonal', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'ML', name: 'Mali', short: 'MLI', continent: 'CAF', ovr: 75, flagColors: ['#15803d', '#facc15', '#dc2626'], flagPattern: 'vertical_tricolor', homePattern: 'chevron', awayPattern: 'solid' },

  // AFC (11)
  { code: 'JP', name: 'Japão', short: 'JPN', continent: 'AFC', ovr: 81, flagColors: ['#1d4ed8', '#f8fafc', '#dc2626'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid', formation: '4-2-3-1' },
  { code: 'KR', name: 'Coreia do Sul', short: 'KOR', continent: 'AFC', ovr: 79, flagColors: ['#dc2626', '#f8fafc', '#1e3a8a'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'IR', name: 'Irã', short: 'IRN', continent: 'AFC', ovr: 78, flagColors: ['#f8fafc', '#15803d', '#dc2626'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'AU', name: 'Austrália', short: 'AUS', continent: 'AFC', ovr: 77, flagColors: ['#facc15', '#15803d', '#1e3a8a'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'SA', name: 'Arábia Saudita', short: 'KSA', continent: 'AFC', ovr: 76, flagColors: ['#15803d', '#f8fafc', '#166534'], flagPattern: 'bicolor_v', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'QA', name: 'Catar', short: 'QAT', continent: 'AFC', ovr: 74, flagColors: ['#7f1d1d', '#f8fafc', '#eab308'], flagPattern: 'bicolor_v', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'IQ', name: 'Iraque', short: 'IRQ', continent: 'AFC', ovr: 73, flagColors: ['#15803d', '#f8fafc', '#111827'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'UZ', name: 'Uzbequistão', short: 'UZB', continent: 'AFC', ovr: 73, flagColors: ['#f8fafc', '#0284c7', '#15803d'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'CN', name: 'China', short: 'CHN', continent: 'AFC', ovr: 72, flagColors: ['#dc2626', '#facc15', '#f8fafc'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'TH', name: 'Tailândia', short: 'THA', continent: 'AFC', ovr: 71, flagColors: ['#1d4ed8', '#dc2626', '#f8fafc'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'AE', name: 'Emirados Árabes', short: 'UAE', continent: 'AFC', ovr: 72, flagColors: ['#f8fafc', '#dc2626', '#15803d'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },

  // OFC & UEFA EXTRA to reach exactly 64 teams (2)
  { code: 'NZ', name: 'Nova Zelândia', short: 'NZL', continent: 'OFC', ovr: 72, flagColors: ['#f8fafc', '#111827', '#1e3a8a'], flagPattern: 'bicolor_h', homePattern: 'solid', awayPattern: 'solid' },
  { code: 'RU', name: 'Rússia', short: 'RUS', continent: 'UEFA', ovr: 77, flagColors: ['#b91c1c', '#f8fafc', '#1d4ed8'], flagPattern: 'horizontal_tricolor', homePattern: 'solid', awayPattern: 'solid' },
];

export const NATIONAL_TEAMS: TeamData[] = NATIONAL_SPECS.map((n, idx) => {
  const [c1, c2, c3] = n.flagColors;
  const homeKit: KitDesign = {
    shirtPrimary: c1,
    shirtSecondary: c2,
    shirtAccent: c3,
    shorts: c2,
    socks: c1,
    pattern: n.homePattern,
    numberColor: isLight(c1) ? '#111827' : '#f8fafc',
  };
  const awayKit: KitDesign = {
    shirtPrimary: c2,
    shirtSecondary: c3,
    shirtAccent: c1,
    shorts: c1,
    socks: c2,
    pattern: n.awayPattern,
    numberColor: isLight(c2) ? '#111827' : '#f8fafc',
  };
  const gkKit: KitDesign = {
    shirtPrimary: idx % 2 === 0 ? '#10b981' : '#f59e0b',
    shirtSecondary: '#111827',
    shirtAccent: '#f8fafc',
    shorts: '#111827',
    socks: idx % 2 === 0 ? '#10b981' : '#f59e0b',
    pattern: 'sleeves',
    numberColor: '#111827',
  };
  const stadiums = getStadiumsByCountry(n.code);

  return {
    id: `nat_${n.code.toLowerCase()}`,
    name: n.name,
    shortName: n.short,
    country: n.code,
    continent: n.continent,
    leagueId: 'NATIONAL',
    isNational: true,
    rating: {
      overall: n.ovr,
      attack: Math.min(92, n.ovr + (idx % 3 === 0 ? 2 : 0)),
      midfield: n.ovr,
      defense: Math.max(65, n.ovr - (idx % 4 === 0 ? 1 : 0)),
    },
    flagColors: n.flagColors,
    flagPattern: n.flagPattern,
    homeKit,
    awayKit,
    gkKit,
    defaultFormation: n.formation ?? '4-3-3',
    homeStadiumId: stadiums[0].id,
  };
});
