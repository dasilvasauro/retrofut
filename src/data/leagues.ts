import {
  Continent,
  FlagPattern,
  FormationId,
  KitDesign,
  KitPattern,
  LeagueData,
  TeamData,
} from './types';
import { getStadiumsByCountry } from './stadiums';

interface ClubSpec {
  name: string;
  short: string;
  ovr: number;
  colors: [string, string, string]; // Flag colors [primary, secondary, accent]
  flag: FlagPattern;
  homePattern: KitPattern;
  awayPattern: KitPattern;
  formation?: FormationId;
}

interface LeagueSpec {
  id: string;
  name: string;
  country: string;
  countryName: string;
  continent: Continent;
  tier: 1 | 2;
  prestige: number;
  clubs: ClubSpec[];
}

function isLight(hex: string): boolean {
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

function buildKitsFromFlag(
  colors: [string, string, string],
  homePattern: KitPattern,
  awayPattern: KitPattern,
  seed: number
): { homeKit: KitDesign; awayKit: KitDesign; gkKit: KitDesign } {
  const [c1, c2, c3] = colors;

  // Home kit: primarily c1 + c2 with c3 accent (strictly flag colors)
  const homeKit: KitDesign = {
    shirtPrimary: c1,
    shirtSecondary: c2,
    shirtAccent: c3,
    shorts: homePattern === 'solid' ? c2 : (seed % 2 === 0 ? c2 : c1),
    socks: seed % 3 === 0 ? c3 : c1,
    pattern: homePattern,
    numberColor: isLight(c1) ? '#111827' : '#f8fafc',
  };

  // Away kit: flips flag colors so it always matches the team flag while offering clear visual contrast!
  const awayPrimary = c2;
  const awaySecondary = c3 !== c2 ? c3 : c1;
  const awayAccent = c1;
  const awayKit: KitDesign = {
    shirtPrimary: awayPrimary,
    shirtSecondary: awaySecondary,
    shirtAccent: awayAccent,
    shorts: awayPrimary === c1 ? c3 : c1,
    socks: awayPrimary,
    pattern: awayPattern,
    numberColor: isLight(awayPrimary) ? '#111827' : '#f8fafc',
  };

  const gkPalettes: [string, string, string][] = [
    ['#10b981', '#064e3b', '#ecfdf5'],
    ['#f59e0b', '#78350f', '#111827'],
    ['#a855f7', '#3b0764', '#faf5ff'],
    ['#06b6d4', '#164e63', '#ecfeff'],
    ['#f43f5e', '#881337', '#fff1f2'],
  ];
  const gkp = gkPalettes[seed % gkPalettes.length];
  const gkKit: KitDesign = {
    shirtPrimary: gkp[0],
    shirtSecondary: gkp[1],
    shirtAccent: gkp[2],
    shorts: gkp[1],
    socks: gkp[0],
    pattern: 'sleeves',
    numberColor: isLight(gkp[0]) ? '#111827' : '#f8fafc',
  };

  return { homeKit, awayKit, gkKit };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Color palettes for procedural mid/lower-tier club variety while keeping real-inspired giants bespoke
const RICH_PALETTES: [string, string, string][] = [
  ['#dc2626', '#f8fafc', '#111827'],
  ['#1d4ed8', '#f8fafc', '#facc15'],
  ['#15803d', '#f8fafc', '#111827'],
  ['#facc15', '#111827', '#1d4ed8'],
  ['#7c3aed', '#f8fafc', '#facc15'],
  ['#ea580c', '#111827', '#f8fafc'],
  ['#0284c7', '#f8fafc', '#1e3a8a'],
  ['#991b1b', '#facc15', '#1e3a8a'],
  ['#0f766e', '#f8fafc', '#f59e0b'],
  ['#111827', '#f8fafc', '#dc2626'],
  ['#be123c', '#f8fafc', '#1e293b'],
  ['#1e3a8a', '#dc2626', '#f8fafc'],
  ['#166534', '#facc15', '#f8fafc'],
  ['#b45309', '#f8fafc', '#111827'],
  ['#4f46e5', '#f8fafc', '#38bdf8'],
  ['#0369a1', '#facc15', '#f8fafc'],
  ['#881337', '#38bdf8', '#f8fafc'],
  ['#3f6212', '#f8fafc', '#facc15'],
  ['#1e293b', '#38bdf8', '#f8fafc'],
  ['#c2410c', '#f8fafc', '#1e3a8a'],
];

const FLAG_PATTERNS: FlagPattern[] = [
  'vertical_tricolor',
  'horizontal_tricolor',
  'bicolor_v',
  'bicolor_h',
  'diagonal',
  'cross',
  'stripes',
  'quarters',
];

const KIT_PATTERNS: KitPattern[] = [
  'vertical_stripes',
  'solid',
  'horizontal_hoops',
  'diagonal_sash',
  'halves',
  'chest_band',
  'sleeves',
  'chevron',
  'pinstripes',
];

const FORMATIONS: FormationId[] = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2', '4-1-2-1-2', '3-4-3', '4-5-1'];

function makeLeagueClubs(
  entries: [string, string, number, [string, string, string]?, KitPattern?, FlagPattern?][]
): ClubSpec[] {
  return entries.map(([name, short, ovr, customColors, customPat, customFlag], idx) => {
    const h = hashStr(name + short);
    const colors = customColors ?? RICH_PALETTES[(h + idx * 3) % RICH_PALETTES.length];
    const homePattern = customPat ?? KIT_PATTERNS[(h + idx) % KIT_PATTERNS.length];
    const awayPattern = KIT_PATTERNS[(h + idx + 4) % KIT_PATTERNS.length];
    const flag = customFlag ?? FLAG_PATTERNS[(h + idx) % FLAG_PATTERNS.length];
    const formation = FORMATIONS[h % FORMATIONS.length];
    return { name, short, ovr, colors, flag, homePattern, awayPattern, formation };
  });
}

// 26 leagues (exceeding PES 2021's ~21 leagues) with realistic fictitious names and OVR calibrated to real football leagues!
const LEAGUE_SPECS: LeagueSpec[] = [
  // 1. England 1st (Premier League equiv) - 20 teams
  {
    id: 'eng_1',
    name: 'Premier Division Inglesa',
    country: 'EN',
    countryName: 'Inglaterra',
    continent: 'UEFA',
    tier: 1,
    prestige: 98,
    clubs: makeLeagueClubs([
      ['Manchester Azul', 'MCA', 86, ['#38bdf8', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['North London Gunners', 'NLG', 85, ['#dc2626', '#f8fafc', '#1e3a8a'], 'sleeves', 'bicolor_v'],
      ['Merseyside Reds', 'MSR', 85, ['#b91c1c', '#f8fafc', '#facc15'], 'solid', 'stripes'],
      ['Manchester Vermelho', 'MCV', 82, ['#dc2626', '#111827', '#f8fafc'], 'solid', 'horizontal_tricolor'],
      ['West London Blues', 'WLB', 82, ['#1d4ed8', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['North London Lilywhites', 'NLL', 81, ['#f8fafc', '#1e293b', '#38bdf8'], 'solid', 'bicolor_h'],
      ['Tyneside Magpies', 'TYN', 80, ['#111827', '#f8fafc', '#0284c7'], 'vertical_stripes', 'stripes'],
      ['Birmingham Lions', 'BIR', 80, ['#7f1d1d', '#38bdf8', '#facc15'], 'sleeves', 'bicolor_v'],
      ['East London Hammers', 'ELH', 78, ['#881337', '#38bdf8', '#f8fafc'], 'sleeves', 'cross'],
      ['Sussex Seagulls', 'SSX', 78, ['#0284c7', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
      ['South London Eagles', 'SLE', 77, ['#1d4ed8', '#dc2626', '#facc15'], 'vertical_stripes', 'bicolor_v'],
      ['Thames Cottagers', 'THM', 76, ['#f8fafc', '#111827', '#dc2626'], 'solid', 'horizontal_tricolor'],
      ['West London Bees', 'WBE', 76, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Merseyside Toffees', 'MTO', 76, ['#1e40af', '#f8fafc', '#facc15'], 'solid', 'bicolor_h'],
      ['Midlands Wolves', 'MWO', 76, ['#f59e0b', '#111827', '#f8fafc'], 'solid', 'diagonal'],
      ['Dorset Cherries', 'DOR', 76, ['#dc2626', '#111827', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Sherwood Foresters', 'SHF', 76, ['#dc2626', '#f8fafc', '#166534'], 'solid', 'bicolor_v'],
      ['East Midlands Foxes', 'EMF', 74, ['#1d4ed8', '#f8fafc', '#eab308'], 'solid', 'bicolor_h'],
      ['Suffolk Tractors', 'SUF', 73, ['#2563eb', '#f8fafc', '#dc2626'], 'pinstripes', 'vertical_tricolor'],
      ['Hampshire Saints', 'HAM', 73, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
    ]),
  },
  // 2. England 2nd (Championship equiv) - 18 teams
  {
    id: 'eng_2',
    name: 'Championship Inglesa',
    country: 'EN',
    countryName: 'Inglaterra',
    continent: 'UEFA',
    tier: 2,
    prestige: 76,
    clubs: makeLeagueClubs([
      ['Yorkshire Whites', 'YKW', 74], ['Lancashire Clarets', 'LCL', 74], ['Steel City Blades', 'SCB', 73],
      ['Wearside Cats', 'WSC', 73], ['Norfolk Canaries', 'NFC', 72], ['Teesside Boro', 'TSB', 72],
      ['Black Country Baggies', 'BCB', 72], ['Coventry Sky Blues', 'CSB', 71], ['Hertford Hornets', 'HFH', 71],
      ['Bristol Robins', 'BRR', 71], ['South Wales Swans', 'SWS', 70], ['South Wales Dragons', 'SWD', 70],
      ['Potteries Potters', 'PTP', 70], ['East Riding Tigers', 'ERT', 70], ['Lancashire Rovers', 'LCR', 70],
      ['Docklands Lions', 'DKL', 69], ['Deepdale North End', 'DNE', 69], ['Devon Pilgrims', 'DVP', 68],
    ]),
  },
  // 3. Spain 1st (La Liga equiv) - 20 teams
  {
    id: 'esp_1',
    name: 'Liga Ibérica Suprema',
    country: 'ES',
    countryName: 'Espanha',
    continent: 'UEFA',
    tier: 1,
    prestige: 95,
    clubs: makeLeagueClubs([
      ['Real Castela', 'RCA', 86, ['#f8fafc', '#1e3a8a', '#eab308'], 'solid', 'diagonal'],
      ['FC Catalunha', 'CAT', 85, ['#1d4ed8', '#991b1b', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Atlético Madri Sul', 'AMS', 83, ['#dc2626', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Bilbao Leões', 'BIL', 80, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['San Sebastián Real', 'SSR', 80, ['#0284c7', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'bicolor_v'],
      ['Sevilha Verde', 'SVV', 79, ['#16a34a', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Submarino Levante', 'SBL', 79, ['#facc15', '#1e3a8a', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Girona Pirineus', 'GIR', 78, ['#dc2626', '#f8fafc', '#1d4ed8'], 'vertical_stripes', 'stripes'],
      ['Sevilha Nervión', 'SVN', 78, ['#f8fafc', '#dc2626', '#111827'], 'solid', 'bicolor_v'],
      ['Valência Morcegos', 'VAL', 77, ['#f8fafc', '#111827', '#f97316'], 'solid', 'horizontal_tricolor'],
      ['Galícia Atlântico', 'GAL', 76, ['#38bdf8', '#f8fafc', '#dc2626'], 'solid', 'cross'],
      ['Navarra Rojillos', 'NAV', 76, ['#b91c1c', '#1e3a8a', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Baleares Ilha', 'BAL', 76, ['#dc2626', '#111827', '#facc15'], 'solid', 'bicolor_v'],
      ['Madri Vallecas', 'MVA', 75, ['#f8fafc', '#dc2626', '#111827'], 'diagonal_sash', 'diagonal'],
      ['Madri Sul Azul', 'MSA', 75, ['#1d4ed8', '#f8fafc', '#dc2626'], 'solid', 'bicolor_h'],
      ['Canárias Amarelo', 'CAN', 74, ['#facc15', '#1d4ed8', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Álava Babazorros', 'ALA', 74, ['#1d4ed8', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Barcelona Periquitos', 'BPE', 74, ['#0284c7', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Madri Pepineros', 'MPE', 73, ['#1d4ed8', '#f8fafc', '#16a34a'], 'vertical_stripes', 'stripes'],
      ['Castela Violeta', 'CVI', 73, ['#7c3aed', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
    ]),
  },
  // 4. Spain 2nd - 16 teams
  {
    id: 'esp_2',
    name: 'Segunda Divisão Ibérica',
    country: 'ES',
    countryName: 'Espanha',
    continent: 'UEFA',
    tier: 2,
    prestige: 71,
    clubs: makeLeagueClubs([
      ['Granada Alhambra', 'GRA', 72], ['Almería Sol', 'ALM', 72], ['Cádiz Baía', 'CAD', 71],
      ['Astúrias Oviedo', 'OVD', 71], ['Gijón Vermelho', 'GIJ', 71], ['Aragão Leões', 'ARA', 70],
      ['Cantábria Racing', 'CNT', 70], ['Levante Granota', 'LEV', 71], ['Elche Palmeiras', 'ELC', 70],
      ['Málaga Costa', 'MLG', 69], ['Tenerife Vulcão', 'TEN', 69], ['Coruña Atlântico', 'COR', 69],
      ['Eibar Armeiros', 'EIB', 70], ['Burgos Muralha', 'BUR', 68], ['Albacete Mancha', 'ALB', 68],
      ['Huesca Alto', 'HUE', 68],
    ]),
  },
  // 5. Italy 1st (Serie A equiv) - 20 teams
  {
    id: 'ita_1',
    name: 'Serie Calciatore A',
    country: 'IT',
    countryName: 'Itália',
    continent: 'UEFA',
    tier: 1,
    prestige: 93,
    clubs: makeLeagueClubs([
      ['Lombardia Nerazzurri', 'LNR', 85, ['#1d4ed8', '#111827', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Milão Diavoli', 'MDI', 83, ['#dc2626', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Piemonte Zebre', 'PZB', 83, ['#111827', '#f8fafc', '#eab308'], 'vertical_stripes', 'stripes'],
      ['Partenope Azzurri', 'PAZ', 82, ['#0284c7', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Bérgamo Deusa', 'BGD', 82, ['#1e40af', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Lazio Águias', 'LAZ', 80, ['#38bdf8', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Roma Loba', 'RML', 80, ['#991b1b', '#f59e0b', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Toscana Viola', 'TVI', 79, ['#7c3aed', '#f8fafc', '#dc2626'], 'solid', 'bicolor_v'],
      ['Emília Bolonha', 'EMB', 79, ['#991b1b', '#1e3a8a', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Turim Granata', 'TGR', 77, ['#7f1d1d', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Friuli Bianconeri', 'FRI', 76, ['#111827', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Gênova Grifone', 'GEN', 76, ['#991b1b', '#1e3a8a', '#facc15'], 'halves', 'bicolor_v'],
      ['Lombardia Monza', 'MNZ', 75, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'bicolor_v'],
      ['Vêneto Verona', 'VER', 75, ['#1e3a8a', '#facc15', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Sardenha Isola', 'SAR', 74, ['#991b1b', '#1e3a8a', '#f8fafc'], 'halves', 'quarters'],
      ['Toscana Empoli', 'EMP', 74, ['#2563eb', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Salento Lecce', 'LEC', 74, ['#facc15', '#dc2626', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Emília Parma', 'PAR', 74, ['#f8fafc', '#111827', '#facc15'], 'chest_band', 'cross'],
      ['Lago Como', 'COM', 74, ['#0284c7', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_v'],
      ['Laguna Veneza', 'VEN', 73, ['#111827', '#ea580c', '#15803d'], 'chest_band', 'horizontal_tricolor'],
    ]),
  },
  // 6. Italy 2nd - 16 teams
  {
    id: 'ita_2',
    name: 'Serie Calciatore B',
    country: 'IT',
    countryName: 'Itália',
    continent: 'UEFA',
    tier: 2,
    prestige: 69,
    clubs: makeLeagueClubs([
      ['Emília Verde', 'EMV', 73], ['Sicília Rosa', 'SIC', 71], ['Ligúria Marinheiros', 'LIG', 71],
      ['Lombardia Cremona', 'CRE', 71], ['Pisa Torre', 'PIS', 70], ['Puglia Bari', 'BAR', 70],
      ['Lombardia Bréscia', 'BRE', 70], ['Campânia Salernitana', 'SAL', 70], ['Lácio Frosinone', 'FRO', 70],
      ['Ligúria Spezia', 'SPE', 69], ['Calábria Catanzaro', 'CATZ', 69], ['Emília Módena', 'MOD', 69],
      ['Romagna Cesena', 'CES', 68], ['Tirol Sul', 'TIR', 68], ['Vêneto Cittadella', 'CIT', 68],
      ['Lombardia Mântua', 'MAN', 68],
    ]),
  },
  // 7. Germany 1st (Bundesliga equiv) - 18 teams
  {
    id: 'ger_1',
    name: 'Liga Germânia 1',
    country: 'DE',
    countryName: 'Alemanha',
    continent: 'UEFA',
    tier: 1,
    prestige: 92,
    clubs: makeLeagueClubs([
      ['Baviera Munique', 'BVM', 86, ['#dc2626', '#f8fafc', '#1e3a8a'], 'solid', 'quarters'],
      ['Renânia Farmácia', 'RNF', 84, ['#111827', '#dc2626', '#facc15'], 'chest_band', 'bicolor_h'],
      ['Ruhr Amarelo', 'RHR', 83, ['#facc15', '#111827', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Saxônia Touros', 'SXT', 82, ['#f8fafc', '#dc2626', '#1e3a8a'], 'sleeves', 'bicolor_v'],
      ['Suábia Estugarda', 'EST', 80, ['#f8fafc', '#dc2626', '#111827'], 'chest_band', 'bicolor_h'],
      ['Meno Águias', 'MEN', 80, ['#111827', '#dc2626', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Floresta Negra SC', 'FLN', 78, ['#dc2626', '#111827', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Baixa Saxônia Lobos', 'BSL', 78, ['#16a34a', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Renânia Potros', 'RNP', 77, ['#f8fafc', '#111827', '#15803d'], 'solid', 'vertical_tricolor'],
      ['Hanseático Bremen', 'BRM', 77, ['#15803d', '#f8fafc', '#ea580c'], 'solid', 'bicolor_v'],
      ['Berlim União', 'BUN', 76, ['#dc2626', '#f8fafc', '#facc15'], 'solid', 'bicolor_h'],
      ['Baden Vila', 'BDV', 76, ['#1d4ed8', '#f8fafc', '#0ea5e9'], 'solid', 'bicolor_v'],
      ['Reno Carnaval', 'RNC', 76, ['#dc2626', '#f8fafc', '#facc15'], 'sleeves', 'bicolor_h'],
      ['Suábia Augsburgo', 'AUG', 75, ['#f8fafc', '#dc2626', '#15803d'], 'vertical_stripes', 'vertical_tricolor'],
      ['Alps Heidenheim', 'HEI', 75, ['#dc2626', '#1e3a8a', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Ruhr Bochum', 'BOC', 73, ['#1d4ed8', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Hamburgo Piratas', 'HBP', 73, ['#78350f', '#f8fafc', '#dc2626'], 'solid', 'bicolor_h'],
      ['Báltico Kiel', 'KIE', 72, ['#1d4ed8', '#f8fafc', '#dc2626'], 'solid', 'horizontal_tricolor'],
    ]),
  },
  // 8. France 1st (Ligue 1 equiv) - 18 teams
  {
    id: 'fra_1',
    name: 'Ligue Hexagone 1',
    country: 'FR',
    countryName: 'França',
    continent: 'UEFA',
    tier: 1,
    prestige: 88,
    clubs: makeLeagueClubs([
      ['Paris Estrela Azul', 'PEA', 85, ['#1e3a8a', '#dc2626', '#f8fafc'], 'vertical_stripes', 'vertical_tricolor'],
      ['Principado Mônaco', 'MON', 81, ['#dc2626', '#f8fafc', '#facc15'], 'diagonal_sash', 'diagonal'],
      ['Porto Marselha', 'MAR', 80, ['#f8fafc', '#0ea5e9', '#1e3a8a'], 'solid', 'cross'],
      ['Flandres Lille', 'LIL', 80, ['#dc2626', '#1e3a8a', '#f8fafc'], 'chevron', 'bicolor_h'],
      ['Ródano Lyon', 'LYO', 79, ['#f8fafc', '#1d4ed8', '#dc2626'], 'vertical_stripes', 'vertical_tricolor'],
      ['Riviera Nice', 'NIC', 78, ['#dc2626', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Bretanha Rennes', 'REN', 77, ['#dc2626', '#111827', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Norte Lens', 'LEN', 77, ['#facc15', '#dc2626', '#111827'], 'vertical_stripes', 'stripes'],
      ['Bretanha Brest', 'BRET', 77, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'bicolor_v'],
      ['Alsácia Estrasburgo', 'ESTB', 75, ['#0284c7', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Champagne Reims', 'REI', 75, ['#dc2626', '#f8fafc', '#111827'], 'sleeves', 'bicolor_v'],
      ['Occitânia Toulouse', 'TOU', 75, ['#7c3aed', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Atlântico Nantes', 'NAN', 74, ['#facc15', '#15803d', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Languedoc Montpellier', 'MTP', 74, ['#1e3a8a', '#ea580c', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Borgonha Auxerre', 'AUX', 73, ['#f8fafc', '#1d4ed8', '#eab308'], 'solid', 'bicolor_v'],
      ['Normandia Havre', 'HAV', 72, ['#1e3a8a', '#38bdf8', '#f8fafc'], 'halves', 'bicolor_v'],
      ['Loire Verdes', 'LOI', 73, ['#16a34a', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Anjou Angers', 'ANG', 72, ['#111827', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
    ]),
  },
  // 9. France 2nd - 16 teams
  {
    id: 'fra_2',
    name: 'Ligue Hexagone 2',
    country: 'FR',
    countryName: 'França',
    continent: 'UEFA',
    tier: 2,
    prestige: 66,
    clubs: makeLeagueClubs([
      ['Bretanha Lorient', 'LOR', 72], ['Lorena Metz', 'MET', 72], ['Paris FC Sul', 'PFS', 71],
      ['Auvergne Clermont', 'CLE', 70], ['Normandia Caen', 'CAE', 70], ['Bretanha Guingamp', 'GUI', 70],
      ['Picardia Amiens', 'AMI', 69], ['Alpes Grenoble', 'GRE', 69], ['Córsega Bastia', 'BAS', 69],
      ['Córsega Ajaccio', 'AJA', 69], ['Béarn Pau', 'PAU', 68], ['Aveyron Rodez', 'ROD', 68],
      ['Mayenne Laval', 'LAV', 68], ['Champagne Troyes', 'TRO', 68], ['Norte Dunquerque', 'DUN', 67],
      ['Alpes Annecy', 'ANN', 67],
    ]),
  },
  // 10. Brazil 1st (Brasileirão Série A equiv) - 20 teams
  {
    id: 'bra_1',
    name: 'Brasileirão Série A',
    country: 'BR',
    countryName: 'Brasil',
    continent: 'CONMEBOL',
    tier: 1,
    prestige: 86,
    clubs: makeLeagueClubs([
      ['Rubro-Negro Carioca', 'RNC', 81, ['#dc2626', '#111827', '#f8fafc'], 'horizontal_hoops', 'stripes'],
      ['Alviverde Paulista', 'AVP', 81, ['#15803d', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Estrela Solitária Rio', 'ESR', 80, ['#111827', '#f8fafc', '#eab308'], 'vertical_stripes', 'stripes'],
      ['Galo das Gerais', 'GALO', 79, ['#111827', '#f8fafc', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Colorado Gaúcho', 'COLG', 79, ['#dc2626', '#f8fafc', '#991b1b'], 'solid', 'bicolor_h'],
      ['Tricolor do Morumbi', 'TRM', 79, ['#f8fafc', '#dc2626', '#111827'], 'chest_band', 'horizontal_tricolor'],
      ['Leão do Pici Norte', 'LPC', 78, ['#1d4ed8', '#dc2626', '#f8fafc'], 'horizontal_hoops', 'horizontal_tricolor'],
      ['Celeste Mineira', 'CELM', 78, ['#1d4ed8', '#f8fafc', '#38bdf8'], 'solid', 'bicolor_v'],
      ['Esquadrão Baiano', 'ESQB', 77, ['#1d4ed8', '#dc2626', '#f8fafc'], 'vertical_stripes', 'vertical_tricolor'],
      ['Timão Alvinegro SP', 'TMA', 78, ['#f8fafc', '#111827', '#dc2626'], 'solid', 'bicolor_h'],
      ['Imortal Tricolor Sul', 'IMT', 77, ['#0284c7', '#111827', '#f8fafc'], 'vertical_stripes', 'vertical_tricolor'],
      ['Tricolor das Laranjeiras', 'TRL', 77, ['#991b1b', '#15803d', '#f8fafc'], 'vertical_stripes', 'vertical_tricolor'],
      ['Gigante da Colina', 'GIG', 76, ['#f8fafc', '#111827', '#dc2626'], 'diagonal_sash', 'diagonal'],
      ['Furacão Paranaense', 'FUR', 76, ['#dc2626', '#111827', '#f8fafc'], 'diagonal_sash', 'diagonal'],
      ['Peixe da Vila', 'PXV', 76, ['#f8fafc', '#111827', '#eab308'], 'solid', 'bicolor_h'],
      ['Massa Bruta Interior', 'MBI', 75, ['#f8fafc', '#dc2626', '#1e3a8a'], 'solid', 'bicolor_v'],
      ['Rubro-Negro Baiano', 'RNB', 74, ['#dc2626', '#111827', '#f8fafc'], 'horizontal_hoops', 'stripes'],
      ['Serra Verde Gaúcha', 'SVG', 73, ['#16a34a', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Leão da Ilha Recife', 'LIR', 74, ['#dc2626', '#111827', '#facc15'], 'horizontal_hoops', 'horizontal_tricolor'],
      ['Vozão Alvinegro CE', 'VOZ', 73, ['#111827', '#f8fafc', '#64748b'], 'vertical_stripes', 'stripes'],
    ]),
  },
  // 11. Brazil 2nd (Brasileirão Série B equiv) - 16 teams
  {
    id: 'bra_2',
    name: 'Brasileirão Série B',
    country: 'BR',
    countryName: 'Brasil',
    continent: 'CONMEBOL',
    tier: 2,
    prestige: 68,
    clubs: makeLeagueClubs([
      ['Esmeraldino Goiás', 'ESM', 72], ['Coxa Branca PR', 'CXB', 72], ['Coelho Mineiro', 'COE', 72],
      ['Tigre Catarinense', 'TIG', 72], ['Dragão Goiano', 'DRA', 71], ['Dourado Pantanal', 'DOU', 71],
      ['Leão da Ilha SC', 'LSC', 70], ['Verdão do Oeste', 'VDO', 70], ['Macaca Campineira', 'MAC', 70],
      ['Bugre de Campinas', 'BUG', 69], ['Tigre do Vale SP', 'TVS', 71], ['Leão do Interior SP', 'LISP', 70],
      ['Papão da Curuzu PA', 'PAP', 69], ['Leão Azul Pará', 'LAP', 69], ['Galo da Praia AL', 'GPA', 69],
      ['Fantasma Campos PR', 'FAN', 69],
    ]),
  },
  // 12. Argentina 1st (Liga Profesional equiv) - 20 teams
  {
    id: 'arg_1',
    name: 'Liga Platina Primera',
    country: 'AR',
    countryName: 'Argentina',
    continent: 'CONMEBOL',
    tier: 1,
    prestige: 83,
    clubs: makeLeagueClubs([
      ['Milionários da Prata', 'MDP', 80, ['#f8fafc', '#dc2626', '#111827'], 'diagonal_sash', 'diagonal'],
      ['Xeneizes do Porto', 'XEN', 79, ['#1e3a8a', '#facc15', '#f8fafc'], 'chest_band', 'horizontal_tricolor'],
      ['Academia Avellaneda', 'AAV', 79, ['#38bdf8', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Leão de La Plata', 'LLP', 78, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Fortim de Liniers', 'FDL', 78, ['#f8fafc', '#1d4ed8', '#38bdf8'], 'chevron', 'bicolor_v'],
      ['Ciclone de Boedo', 'CBD', 77, ['#1e3a8a', '#dc2626', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Rei de Copas Sul', 'RCS', 77, ['#dc2626', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Matador de Córdoba', 'MCO', 77, ['#1e3a8a', '#f8fafc', '#38bdf8'], 'vertical_stripes', 'stripes'],
      ['Canalla de Rosário', 'CANR', 76, ['#1e3a8a', '#facc15', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Granate do Sul', 'GRS', 76, ['#881337', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Bicho de Paternal', 'BPA', 75, ['#dc2626', '#f8fafc', '#111827'], 'diagonal_sash', 'diagonal'],
      ['Balão de Parque', 'BDP', 75, ['#f8fafc', '#dc2626', '#111827'], 'solid', 'bicolor_h'],
      ['Leproso de Rosário', 'LEP', 75, ['#dc2626', '#111827', '#f8fafc'], 'halves', 'bicolor_v'],
      ['Falcão de Varela', 'FDV', 75, ['#facc15', '#15803d', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Pirata de Córdoba', 'PCO', 74, ['#38bdf8', '#111827', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Tigre do Delta', 'TGD', 74, ['#1e3a8a', '#dc2626', '#f8fafc'], 'chest_band', 'bicolor_h'],
      ['Vinha de Mendoza', 'VDM', 74, ['#1d4ed8', '#f8fafc', '#38bdf8'], 'vertical_stripes', 'stripes'],
      ['Tatengue Santa Fe', 'TSF', 74, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Lobo de La Plata', 'LOB', 73, ['#f8fafc', '#1e3a8a', '#38bdf8'], 'chest_band', 'bicolor_h'],
      ['Taladro do Sul', 'TAL', 73, ['#16a34a', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
    ]),
  },
  // 13. Portugal 1st (Primeira Liga equiv) - 18 teams
  {
    id: 'por_1',
    name: 'Liga Lusitana Primeira',
    country: 'PT',
    countryName: 'Portugal',
    continent: 'UEFA',
    tier: 1,
    prestige: 84,
    clubs: makeLeagueClubs([
      ['Águias de Lisboa', 'AGL', 81, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Leões de Alvalade', 'LAL', 81, ['#15803d', '#f8fafc', '#facc15'], 'horizontal_hoops', 'stripes'],
      ['Dragões do Norte', 'DNO', 81, ['#1d4ed8', '#f8fafc', '#eab308'], 'vertical_stripes', 'stripes'],
      ['Guerreiros do Minho', 'GDM', 78, ['#dc2626', '#f8fafc', '#111827'], 'sleeves', 'bicolor_v'],
      ['Conquistadores Guimarães', 'CGU', 76, ['#f8fafc', '#111827', '#eab308'], 'solid', 'bicolor_h'],
      ['Famalicão Azul', 'FAM', 74], ['Gil Vicente Minho', 'GVM', 73], ['Rio Ave Vila', 'RAV', 73],
      ['Moreira Cónegos', 'MCN', 74], ['Estoril Praia Sol', 'EPS', 73], ['Arouca Serra', 'ARO', 73],
      ['Casa Pia Lisboa', 'CPL', 73], ['Panteras Porto', 'PPR', 72], ['Algarve Leões', 'ALG', 72],
      ['Açores Santa Clara', 'ASC', 73], ['Madeira Nacional', 'MNA', 72], ['Estrela Amadora', 'EAM', 72],
      ['Vila das Aves', 'VDA', 71],
    ]),
  },
  // 14. Netherlands 1st (Eredivisie equiv) - 18 teams
  {
    id: 'ned_1',
    name: 'Eredivisie Oranje',
    country: 'NL',
    countryName: 'Holanda',
    continent: 'UEFA',
    tier: 1,
    prestige: 83,
    clubs: makeLeagueClubs([
      ['Eindhoven Luz', 'EIN', 81, ['#dc2626', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Roterdã Sul', 'ROT', 80, ['#dc2626', '#f8fafc', '#111827'], 'halves', 'bicolor_v'],
      ['Amsterdã Lancers', 'AMSX', 80, ['#f8fafc', '#dc2626', '#111827'], 'vertical_stripes', 'vertical_tricolor'],
      ['Alkmaar Queijo', 'ALK', 77, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Enschede Cavalos', 'ENS', 77, ['#dc2626', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Utrecht Dom', 'UTR', 76], ['Nijmegen Águias', 'NIJ', 74], ['Deventer Águias', 'DEV', 74],
      ['Frísia Corações', 'FRI2', 74], ['Roterdã Castelo', 'RTC', 73], ['Limburgo Fortuna', 'LBF', 73],
      ['Zwolle Azul', 'ZWO', 73], ['Groningen Verde', 'GRO', 73], ['Breda Amarelo', 'BRE2', 72],
      ['Tilburg Tricolor', 'TIL', 72], ['Almelo Preto', 'ALM2', 72], ['Waalwijk Leões', 'WAA', 71],
      ['Flevoland Almere', 'FLE', 71],
    ]),
  },
  // 15. Belgium 1st - 16 teams
  {
    id: 'bel_1',
    name: 'Pro Liga Bélgica',
    country: 'BE',
    countryName: 'Bélgica',
    continent: 'UEFA',
    tier: 1,
    prestige: 79,
    clubs: makeLeagueClubs([
      ['Flandres Bruges', 'FBR', 78, ['#1d4ed8', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Bruxelas Violeta', 'BXV', 77, ['#7c3aed', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Bruxelas União', 'BXU', 77, ['#facc15', '#1d4ed8', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Limburgo Genk', 'GNK', 77, ['#1d4ed8', '#f8fafc', '#38bdf8'], 'solid', 'bicolor_v'],
      ['Antuérpia Vermelho', 'ANT', 76], ['Gante Búfalos', 'GAN', 76], ['Liège Vermelhos', 'LIE', 75],
      ['Bruges Verde', 'BRV', 74], ['Mechelen Amarelo', 'MEC', 74], ['Charleroi Zebras', 'CHA', 73],
      ['Leuven Branco', 'LEU', 73], ['Sint-Truiden Canários', 'STC', 73], ['Westerlo Galos', 'WES', 73],
      ['Denderleeuw Azul', 'DEN', 71], ['Kortrijk Flandres', 'KOR', 71], ['Antuérpia Urso', 'ANU', 71],
    ]),
  },
  // 16. Scotland 1st - 12 teams
  {
    id: 'sco_1',
    name: 'Highland Premiership',
    country: 'SC',
    countryName: 'Escócia',
    continent: 'UEFA',
    tier: 1,
    prestige: 76,
    clubs: makeLeagueClubs([
      ['Glasgow Trevos', 'GLT', 78, ['#15803d', '#f8fafc', '#facc15'], 'horizontal_hoops', 'stripes'],
      ['Glasgow Azuis', 'GLA', 77, ['#1d4ed8', '#f8fafc', '#dc2626'], 'solid', 'horizontal_tricolor'],
      ['Edimburgo Coração', 'EDC', 74, ['#881337', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Aberdeen Dons', 'ABD', 74, ['#dc2626', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Edimburgo Verde', 'EDV', 73], ['Ayrshire Kilmarnock', 'KIL', 72], ['Lanarkshire Aço', 'LAN', 72],
      ['Paisley Santos', 'PAI', 72], ['Dundee Escuros', 'DUN2', 71], ['Dundee Laranja', 'DUNL', 71],
      ['Highland Cervo', 'HGC', 70], ['Perth Santos', 'PER', 70],
    ]),
  },
  // 17. Turkey 1st - 16 teams
  {
    id: 'tur_1',
    name: 'Süper Liga Anatólia',
    country: 'TR',
    countryName: 'Turquia',
    continent: 'UEFA',
    tier: 1,
    prestige: 80,
    clubs: makeLeagueClubs([
      ['Istambul Leões', 'ISL', 80, ['#b91c1c', '#facc15', '#111827'], 'halves', 'bicolor_v'],
      ['Istambul Canários', 'ISC', 80, ['#1e3a8a', '#facc15', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Istambul Águias', 'ISA', 78, ['#111827', '#f8fafc', '#dc2626'], 'vertical_stripes', 'stripes'],
      ['Mar Negro Tempestade', 'MNT', 76, ['#881337', '#38bdf8', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Istambul Coruja', 'ISO', 75], ['Samsun Norte', 'SAM', 74], ['Esmirna Leão', 'ESM2', 74],
      ['Istambul Kasimpasa', 'ISK', 73], ['Anatólia Konya', 'KON', 73], ['Sivas Vermelho', 'SIV', 73],
      ['Antália Sol', 'ANTA', 73], ['Alanya Laranja', 'ALA2', 73], ['Rize Chá', 'RIZ', 72],
      ['Gaziantep Falcão', 'GAZ', 72], ['Kayseri Estrela', 'KAY', 72], ['Istambul Eyup', 'EYU', 73],
    ]),
  },
  // 18. Russia 1st - 16 teams
  {
    id: 'rus_1',
    name: 'Liga Eurásia Premier',
    country: 'RU',
    countryName: 'Rússia',
    continent: 'UEFA',
    tier: 1,
    prestige: 76,
    clubs: makeLeagueClubs([
      ['Neva Azuis SPB', 'NEV', 78, ['#0284c7', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Moscou Gladiadores', 'MGL', 77, ['#dc2626', '#f8fafc', '#111827'], 'chest_band', 'bicolor_h'],
      ['Krasnodar Touros', 'KRA', 77, ['#15803d', '#111827', '#facc15'], 'solid', 'bicolor_v'],
      ['Moscou Dinamite', 'MDI2', 76], ['Moscou Exército', 'MEX', 76], ['Moscou Ferrovia', 'MFE', 76],
      ['Don Rostov', 'ROS', 74], ['Tartaristão Rubi', 'RUB', 74], ['Volga Asas', 'VAS', 73],
      ['Cáucaso Grozny', 'GRO2', 73], ['Nizhny Volga', 'NVL', 72], ['Moscou Khimki', 'KHI', 72],
      ['Urais Orenburgo', 'ORE', 72], ['Voronezh Tocha', 'VOR', 71], ['Cáucaso Makhachkala', 'MAK', 71],
      ['Volga Tolyatti', 'TOL', 71],
    ]),
  },
  // 19. Switzerland 1st - 12 teams
  {
    id: 'sui_1',
    name: 'Helvétia Super Liga',
    country: 'CH',
    countryName: 'Suíça',
    continent: 'UEFA',
    tier: 1,
    prestige: 74,
    clubs: makeLeagueClubs([
      ['Berna Jovens', 'BNJ', 76, ['#facc15', '#111827', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Basileia Reno', 'BSR', 75, ['#dc2626', '#1d4ed8', '#facc15'], 'halves', 'bicolor_v'],
      ['Genebra Grenat', 'GNG', 75, ['#881337', '#f8fafc', '#eab308'], 'solid', 'bicolor_h'],
      ['Ticino Lugano', 'LUG', 75], ['Zurique Leões', 'ZUR', 74], ['São Galo Verdes', 'SGA', 74],
      ['Lucerna Lago', 'LUC', 73], ['Lausanne Azul', 'LAU', 72], ['Valais Sion', 'SIO', 72],
      ['Zurique Gafanhotos', 'ZGA', 72], ['Winterthur Vermelho', 'WIN', 71], ['Vaud Yverdon', 'YVE', 71],
    ]),
  },
  // 20. Denmark 1st - 12 teams
  {
    id: 'den_1',
    name: 'Nordic Superliga',
    country: 'DK',
    countryName: 'Dinamarca',
    continent: 'UEFA',
    tier: 1,
    prestige: 74,
    clubs: makeLeagueClubs([
      ['Copenhague Leões', 'CPL2', 76, ['#f8fafc', '#1d4ed8', '#dc2626'], 'solid', 'bicolor_h'],
      ['Jutlândia Lobos', 'JTL', 76, ['#111827', '#dc2626', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Brondby Amarelos', 'BRN', 75, ['#facc15', '#1e3a8a', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Nordsjaelland Tigres', 'NST', 74], ['Aarhus Brancos', 'AAR', 74], ['Silkeborg Vermelhos', 'SIL', 73],
      ['Randers Cavalos', 'RAN', 72], ['Viborg Trevo', 'VIB', 72], ['Aalborg Norte', 'AAL', 71],
      ['Lyngby Vikings', 'LYN', 71], ['Vejle Rubis', 'VEJ', 70], ['Sonderjyske Sul', 'SON', 70],
    ]),
  },
  // 21. Mexico 1st (Liga MX equiv) - 18 teams
  {
    id: 'mex_1',
    name: 'Liga Azteca MX',
    country: 'MX',
    countryName: 'México',
    continent: 'CONCACAF',
    tier: 1,
    prestige: 80,
    clubs: makeLeagueClubs([
      ['Águias Aztecas', 'AGA', 79, ['#facc15', '#1e3a8a', '#dc2626'], 'chevron', 'horizontal_tricolor'],
      ['Monterrey Raiados', 'MTR', 78, ['#1e3a8a', '#f8fafc', '#38bdf8'], 'vertical_stripes', 'stripes'],
      ['Tigres da Serra', 'TGS', 78, ['#facc15', '#1d4ed8', '#f8fafc'], 'chest_band', 'bicolor_h'],
      ['Máquina Celeste MX', 'MCM', 78, ['#1d4ed8', '#f8fafc', '#dc2626'], 'solid', 'bicolor_v'],
      ['Diabos de Toluca', 'DTO', 77, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Rebanho de Guadalajara', 'RGU', 77, ['#dc2626', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Pumas da Capital', 'PUC', 76, ['#f8fafc', '#eab308', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Tuzos de Hidalgo', 'TUZ', 76, ['#f8fafc', '#1e3a8a', '#facc15'], 'vertical_stripes', 'stripes'],
      ['Fera de León', 'FDL2', 75], ['Raposas de Jalisco', 'RAJ', 74], ['Tijuana Fronteira', 'TIJ', 74],
      ['San Luis Potosí', 'SLP', 74], ['Guerreiros Laguna', 'GLG', 74], ['Raios de Aguascalientes', 'RAY', 73],
      ['Puebla Faixa', 'PUE', 73], ['Mazatlán Pacífico', 'MAZ', 72], ['Juárez Bravos', 'JUA', 72],
      ['Querétaro Galos', 'QUE', 72],
    ]),
  },
  // 22. Colombia 1st - 16 teams
  {
    id: 'col_1',
    name: 'Liga Cafetera A',
    country: 'CO',
    countryName: 'Colômbia',
    continent: 'CONMEBOL',
    tier: 1,
    prestige: 76,
    clubs: makeLeagueClubs([
      ['Verdolaga Medellín', 'VDM2', 76, ['#16a34a', '#f8fafc', '#111827'], 'vertical_stripes', 'stripes'],
      ['Embaixadores Bogotá', 'EMB2', 76, ['#1d4ed8', '#f8fafc', '#facc15'], 'solid', 'bicolor_h'],
      ['Tubarões Barranquilla', 'TUB', 76, ['#dc2626', '#f8fafc', '#1e3a8a'], 'vertical_stripes', 'stripes'],
      ['Escarlates de Cali', 'ESC', 75, ['#dc2626', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Cardeais de Bogotá', 'CAR', 75, ['#dc2626', '#f8fafc', '#111827'], 'sleeves', 'bicolor_h'],
      ['Pijao Tolima', 'PIJ', 75], ['Poderoso Medellín', 'POD', 75], ['Açucareiros Cali', 'ACU', 73],
      ['Manizales Branco', 'MNZ2', 73], ['Leopardos Bucaramanga', 'BUC', 74], ['Matecaña Pereira', 'PER2', 73],
      ['Vulcão Pasto', 'PAS', 72], ['Seguradores Bogotá', 'SEG', 72], ['Águias Rionegro', 'AGR', 72],
      ['Aliança Valledupar', 'VAL2', 71], ['Envigado Laranja', 'ENV', 71],
    ]),
  },
  // 23. Chile 1st - 16 teams
  {
    id: 'chi_1',
    name: 'Liga Andina Primera',
    country: 'CL',
    countryName: 'Chile',
    continent: 'CONMEBOL',
    tier: 1,
    prestige: 75,
    clubs: makeLeagueClubs([
      ['Cacique Andino', 'CAC', 76, ['#f8fafc', '#111827', '#dc2626'], 'solid', 'bicolor_h'],
      ['Leão Azul Santiago', 'LAS', 76, ['#1d4ed8', '#dc2626', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Cruzados da Cordilheira', 'CRU', 75, ['#f8fafc', '#1d4ed8', '#dc2626'], 'chest_band', 'horizontal_tricolor'],
      ['Hispanos Santiago', 'HIS', 74], ['Árabes de Santiago', 'ARA2', 74], ['Piratas Coquimbo', 'COQ', 73],
      ['Dragões de Iquique', 'IQU', 73], ['Viña del Mar Ouro', 'VDM3', 73], ['Aço de Talcahuano', 'ACO', 73],
      ['Mineros de Atacama', 'MIN', 72], ['Diabos de Chillán', 'CHI', 72], ['Itálicos Santiago', 'ITA', 72],
      ['Rancagua Celeste', 'RAN2', 72], ['Calera Vermelha', 'CAL', 71], ['Norte Cobreloa', 'COB', 71],
      ['Copiapó Leão', 'COP', 70],
    ]),
  },
  // 24. USA 1st (MLS equiv) - 18 teams
  {
    id: 'usa_1',
    name: 'Major Soccer North',
    country: 'US',
    countryName: 'Estados Unidos',
    continent: 'CONCACAF',
    tier: 1,
    prestige: 77,
    clubs: makeLeagueClubs([
      ['Miami Flamingo Rosa', 'MFR', 78, ['#f472b6', '#111827', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Los Angeles Dourado', 'LAD', 77, ['#111827', '#eab308', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Columbus Tripulação', 'CLB', 77, ['#facc15', '#111827', '#f8fafc'], 'solid', 'bicolor_h'],
      ['Los Angeles Galáxia', 'LAG', 77, ['#f8fafc', '#1e3a8a', '#facc15'], 'diagonal_sash', 'diagonal'],
      ['Cincinnati Laranja', 'CIN', 76], ['Seattle Esmeralda', 'SEA', 76], ['Nova York Touros', 'NYT', 75],
      ['Nova York Celeste', 'NYC', 75], ['Orlando Leões', 'ORL', 75], ['Atlanta Cinco Faixas', 'ATL', 75],
      ['Houston Dinamite', 'HOU', 74], ['Filadélfia União', 'PHI', 74], ['Portland Madeireiros', 'POR2', 74],
      ['Salt Lake Real', 'SLR', 75], ['Minnesota Estrela', 'MNS', 74], ['Texas Dallas', 'DAL', 73],
      ['Kansas Esporte', 'KAN', 73], ['Chicago Fogo', 'CHG', 72],
    ]),
  },
  // 25. Japan 1st (J1 League equiv) - 18 teams
  {
    id: 'jpn_1',
    name: 'J-Retro League 1',
    country: 'JP',
    countryName: 'Japão',
    continent: 'AFC',
    tier: 1,
    prestige: 77,
    clubs: makeLeagueClubs([
      ['Kobe Carmesim', 'KOB', 77, ['#991b1b', '#f8fafc', '#111827'], 'solid', 'bicolor_h'],
      ['Hiroshima Arqueiros', 'HIR', 77, ['#7c3aed', '#f8fafc', '#facc15'], 'solid', 'bicolor_v'],
      ['Yokohama Marinheiros', 'YOK', 76, ['#1d4ed8', '#dc2626', '#f8fafc'], 'solid', 'horizontal_tricolor'],
      ['Kawasaki Fronteira', 'KAW', 76, ['#0284c7', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Saitama Diamantes', 'SAI', 76, ['#dc2626', '#f8fafc', '#111827'], 'solid', 'horizontal_tricolor'],
      ['Kashima Cervos', 'KAS', 76, ['#991b1b', '#1e3a8a', '#facc15'], 'solid', 'bicolor_h'],
      ['Osaka Azul-Preto', 'OSA', 75], ['Osaka Cerejeira', 'OSC', 75], ['Tóquio Azul-Vermelho', 'TOK', 75],
      ['Nagoya Orcas', 'NAG', 75], ['Machida Zelvia', 'MAC2', 75], ['Fukuoka Avispa', 'FUK', 73],
      ['Tóquio Verdy', 'TKV', 73], ['Kashiwa Sol', 'KSW', 73], ['Niigata Cisnes', 'NII', 73],
      ['Kyoto Roxo', 'KYO', 72], ['Shonan Ondas', 'SHO', 72], ['Sapporo Corujas', 'SAP', 72],
    ]),
  },
  // 26. China 1st - 16 teams
  {
    id: 'chn_1',
    name: 'Super Liga Dragão',
    country: 'CN',
    countryName: 'China',
    continent: 'AFC',
    tier: 1,
    prestige: 71,
    clubs: makeLeagueClubs([
      ['Xangai Porto Vermelho', 'XPV', 75, ['#dc2626', '#1e3a8a', '#facc15'], 'solid', 'bicolor_h'],
      ['Xangai Flor Azul', 'XFA', 75, ['#1d4ed8', '#f8fafc', '#dc2626'], 'solid', 'bicolor_v'],
      ['Shandong Laranja', 'SHA', 74, ['#ea580c', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_h'],
      ['Pequim Guarda Verde', 'PGV', 74, ['#15803d', '#facc15', '#f8fafc'], 'solid', 'bicolor_v'],
      ['Chengdu Panda', 'CHE', 74], ['Zhejiang Verde', 'ZHE', 73], ['Tianjin Tigres', 'TIA', 72],
      ['Henan Dragões', 'HEN', 71], ['Wuhan Três Cidades', 'WUH', 71], ['Changchun Norte', 'CHA2', 71],
      ['Qingdao Costa', 'QIN', 70], ['Qingdao Baía', 'QIB', 70], ['Shenzhen Peng', 'SHZ', 70],
      ['Cangzhou Leões', 'CAN2', 70], ['Meizhou Hakka', 'MEI', 69], ['Nantong Filial', 'NAN2', 69],
    ]),
  },
  // 27. Thailand 1st - 16 teams
  {
    id: 'tha_1',
    name: 'Liga Sião Premier',
    country: 'TH',
    countryName: 'Tailândia',
    continent: 'AFC',
    tier: 1,
    prestige: 68,
    clubs: makeLeagueClubs([
      ['Buriram Trovão', 'BURT', 73, ['#1e3a8a', '#f8fafc', '#facc15'], 'solid', 'bicolor_h'],
      ['Bangkok Anjos', 'BKA', 72, ['#dc2626', '#111827', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Pathum Coelhos', 'PAT', 72, ['#0284c7', '#f8fafc', '#1e3a8a'], 'solid', 'bicolor_v'],
      ['Porto Bangkok', 'PBK', 72, ['#ea580c', '#1e3a8a', '#f8fafc'], 'vertical_stripes', 'stripes'],
      ['Muangthong Kirins', 'MUA', 71], ['Ratchaburi Dragões', 'RAT', 70], ['Chiangrai Besouros', 'CHI2', 70],
      ['Lamphun Guerreiros', 'LAM', 69], ['Uthai Floresta', 'UTH', 69], ['Sukhothai Morcegos', 'SUK', 69],
      ['Prachuap Vespas', 'PRA', 69], ['Khon Kaen Reis', 'KHO', 68], ['Nakhon Gatos', 'NAK', 68],
      ['Nongbua Galos', 'NON', 68], ['Rayong Cavalos', 'RAY2', 68], ['Nakhon Pathom Tigres', 'NPT', 68],
    ]),
  },
];

export const LEAGUES: LeagueData[] = [];
export const CLUB_TEAMS: TeamData[] = [];

for (const lspec of LEAGUE_SPECS) {
  const countryStadiums = getStadiumsByCountry(lspec.country);
  const teamIds: string[] = [];

  lspec.clubs.forEach((club, idx) => {
    const id = `${lspec.id}_${idx + 1}`;
    teamIds.push(id);
    const seed = hashStr(id + club.name);
    const { homeKit, awayKit, gkKit } = buildKitsFromFlag(
      club.colors,
      club.homePattern,
      club.awayPattern,
      seed
    );
    const variance = (seed % 5) - 2;
    const attack = Math.min(92, Math.max(60, club.ovr + variance));
    const defense = Math.min(92, Math.max(60, club.ovr - Math.floor(variance / 2)));
    const midfield = Math.min(92, Math.max(60, Math.round((club.ovr * 3 - attack - defense))));

    CLUB_TEAMS.push({
      id,
      name: club.name,
      shortName: club.short.slice(0, 3).toUpperCase(),
      country: lspec.country,
      continent: lspec.continent,
      leagueId: lspec.id,
      rating: {
        overall: club.ovr,
        attack,
        midfield,
        defense,
      },
      flagColors: club.colors,
      flagPattern: club.flag,
      homeKit,
      awayKit,
      gkKit,
      defaultFormation: club.formation ?? '4-3-3',
      homeStadiumId: countryStadiums[idx % countryStadiums.length].id,
    });
  });

  LEAGUES.push({
    id: lspec.id,
    name: lspec.name,
    country: lspec.country,
    countryName: lspec.countryName,
    continent: lspec.continent,
    tier: lspec.tier,
    prestige: lspec.prestige,
    teamIds,
  });
}
