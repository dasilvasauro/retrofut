import { PlayerAppearance, PlayerAttributes, PlayerData, Position, TeamData } from './types';
import { pickFaceForCountry } from '../graphics/assetLoader';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface NamePool {
  first: string[];
  last: string[];
  skins: string[];
  hairs: string[];
}

const NAME_POOLS: Record<string, NamePool> = {
  PT_BR: {
    first: ['Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Bruno', 'Vinícius', 'Pedro', 'Thiago', 'Diego', 'Caio', 'Felipe', 'Gustavo', 'Danilo', 'Rodrigo', 'Luan', 'Igor', 'Vitor', 'André', 'Renan', 'Henrique', 'Kauã', 'Breno', 'Murilo', 'Yuri'],
    last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Ribeiro', 'Alves', 'Monteiro', 'Mendes', 'Teixeira', 'Barbosa', 'Cunha', 'Ferreira'],
    skins: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a66d3b'],
    hairs: ['#111827', '#271c15', '#4a3222', '#785630', '#1f2937'],
  },
  ES_LATAM: {
    first: ['Mateo', 'Santiago', 'Lautaro', 'Julián', 'Enzo', 'Nicolás', 'Martín', 'Tomás', 'Facundo', 'Sebastián', 'Agustín', 'Diego', 'Carlos', 'Alejandro', 'Emiliano', 'Cristian', 'Leandro', 'Franco', 'Ramiro', 'Ignacio', 'Pablo', 'Javier', 'Luis', 'Rodrigo'],
    last: ['Gómez', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Romero', 'Díaz', 'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Acosta', 'Medina', 'Herrera', 'Castro', 'Vargas', 'Morales', 'Rojas', 'Navarro', 'Ríos'],
    skins: ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#d9a06c'],
    hairs: ['#111827', '#2b1d14', '#4e3524', '#6b4c35'],
  },
  EN_UK: {
    first: ['Harry', 'Jack', 'Oliver', 'George', 'James', 'Liam', 'Callum', 'Marcus', 'Declan', 'Jude', 'Mason', 'Kyle', 'Luke', 'Ben', 'Sam', 'Connor', 'Nathan', 'Owen', 'Kieran', 'Adam', 'Reece', 'Jordan', 'Aaron', 'Ryan'],
    last: ['Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Johnson', 'Davies', 'Robinson', 'Wright', 'Thompson', 'Evans', 'Walker', 'White', 'Roberts', 'Green', 'Hall', 'Wood', 'Harris', 'Clarke', 'Cooper', 'Ward', 'Turner', 'Shaw'],
    skins: ['#ffdbac', '#f7cba0', '#f1c27d', '#c68642', '#8d5524'],
    hairs: ['#2b1d14', '#5c4033', '#b8860b', '#8b4513', '#111827', '#a0522d'],
  },
  IT: {
    first: ['Marco', 'Luca', 'Matteo', 'Andrea', 'Alessandro', 'Lorenzo', 'Federico', 'Davide', 'Simone', 'Nicolo', 'Giacomo', 'Francesco', 'Riccardo', 'Stefano', 'Gianluca', 'Edoardo', 'Filippo', 'Michele'],
    last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti'],
    skins: ['#ffdbac', '#f1c27d', '#e0ac69'],
    hairs: ['#111827', '#2b1d14', '#4a3222', '#6b4c35'],
  },
  DE_NL: {
    first: ['Lukas', 'Leon', 'Jonas', 'Felix', 'Max', 'Julian', 'Tim', 'Niklas', 'Florian', 'Kai', 'Daan', 'Bram', 'Sven', 'Lars', 'Timo', 'Jan', 'Stefan', 'Kevin', 'Jeroen', 'Niels'],
    last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'De Vries', 'Van Dijk', 'Bakker', 'Jansen', 'Visser', 'Smit', 'Meijer', 'De Boer', 'Brandt', 'Keller'],
    skins: ['#ffdbac', '#f7cba0', '#f1c27d', '#c68642'],
    hairs: ['#b8860b', '#8b6914', '#4a3222', '#2b1d14', '#111827'],
  },
  FR: {
    first: ['Lucas', 'Hugo', 'Théo', 'Antoine', 'Kylian', 'Jules', 'Raphaël', 'Clément', 'Romain', 'Adrien', 'Moussa', 'Ousmane', 'Youssef', 'Benoît', 'Maxime', 'Florian', 'Nolan', 'Aurélien'],
    last: ['Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefèvre', 'Leroy', 'Roux', 'Fournier', 'Diallo', 'Traoré', 'Konaté', 'Camara'],
    skins: ['#ffdbac', '#f1c27d', '#c68642', '#8d5524', '#5c3818'],
    hairs: ['#111827', '#2b1d14', '#4a3222', '#785630'],
  },
  ASIA: {
    first: ['Haruto', 'Yuto', 'Sota', 'Ren', 'Kaito', 'Takumi', 'Daichi', 'Riku', 'Min-jun', 'Ji-hoon', 'Hyun', 'Wei', 'Jun', 'Hao', 'Somchai', 'Chanathip', 'Supachai', 'Kenji', 'Shinji', 'Hiroshi'],
    last: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Kim', 'Lee', 'Park', 'Wang', 'Li', 'Zhang', 'Chen', 'Srisai', 'Boonmathan', 'Yoshida'],
    skins: ['#ffdbac', '#f1c27d', '#e5b887'],
    hairs: ['#111827', '#1a1a24', '#2b2018'],
  },
  AFRICA: {
    first: ['Sadio', 'Victor', 'Mohamed', 'Achraf', 'Hakim', 'Kalidou', 'Youssef', 'Ibrahim', 'Samuel', 'André', 'Kelechi', 'Wilfred', 'Riyad', 'Ismaël', 'Amadou', 'Sekou', 'Tarek', 'Karim'],
    last: ['Mané', 'Osimhen', 'Salah', 'Hakimi', 'Ziyech', 'Koulibaly', 'Diallo', 'Koné', 'Mensah', 'Boateng', 'Aboubakar', 'Mahrez', 'Bennacer', 'Mendy', 'Ndidi', 'Traoré', 'Sarr', 'Ndiaye'],
    skins: ['#8d5524', '#5c3818', '#4a2c12', '#c68642', '#e0ac69'],
    hairs: ['#111827', '#18181b', '#271c15'],
  },
  EAST_EU: {
    first: ['Ivan', 'Aleksandr', 'Dmitri', 'Luka', 'Marko', 'Nikola', 'Stefan', 'Piotr', 'Jakub', 'Tomasz', 'Emre', 'Kerem', 'Hakan', 'Burak', 'Arda', 'Marek', 'Filip', 'Viktor'],
    last: ['Ivanov', 'Petrov', 'Smirnov', 'Kowalski', 'Nowak', 'Modrić', 'Kovačić', 'Vlahović', 'Yilmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Novák', 'Dvořák', 'Sokolov', 'Horváth', 'Popović'],
    skins: ['#ffdbac', '#f7cba0', '#f1c27d', '#e0ac69'],
    hairs: ['#111827', '#2b1d14', '#5c4033', '#8b6914'],
  },
};

function getNamePoolForCountry(country: string): NamePool {
  if (country === 'BR' || country === 'PT') return NAME_POOLS.PT_BR;
  if (['AR', 'ES', 'MX', 'CO', 'CL', 'UY', 'EC', 'PY', 'PE', 'VE', 'BO', 'CR', 'PA', 'HN', 'GT'].includes(country)) return NAME_POOLS.ES_LATAM;
  if (['EN', 'SC', 'US', 'CA', 'AU', 'NZ', 'JM'].includes(country)) return NAME_POOLS.EN_UK;
  if (country === 'IT') return NAME_POOLS.IT;
  if (['DE', 'NL', 'BE', 'CH', 'DK', 'AT', 'SE', 'NO'].includes(country)) return NAME_POOLS.DE_NL;
  if (country === 'FR') return NAME_POOLS.FR;
  if (['JP', 'KR', 'CN', 'TH', 'UZ'].includes(country)) return NAME_POOLS.ASIA;
  if (['MA', 'SN', 'NG', 'EG', 'CI', 'DZ', 'CM', 'TN', 'GH', 'ZA', 'ML', 'SA', 'QA', 'IR', 'IQ', 'AE'].includes(country)) return NAME_POOLS.AFRICA;
  return NAME_POOLS.EAST_EU;
}

const SQUAD_POSITIONS: { pos: Position; num: number }[] = [
  // 11 Starters
  { pos: 'GK', num: 1 },
  { pos: 'RB', num: 2 },
  { pos: 'CB', num: 4 },
  { pos: 'CB', num: 5 },
  { pos: 'LB', num: 3 },
  { pos: 'CDM', num: 6 },
  { pos: 'CM', num: 8 },
  { pos: 'CAM', num: 10 },
  { pos: 'RW', num: 7 },
  { pos: 'ST', num: 9 },
  { pos: 'LW', num: 11 },
  // 7 Bench subs
  { pos: 'GK', num: 12 },
  { pos: 'CB', num: 14 },
  { pos: 'LB', num: 16 },
  { pos: 'CM', num: 18 },
  { pos: 'CAM', num: 20 },
  { pos: 'RW', num: 17 },
  { pos: 'ST', num: 19 },
];

function clampAttr(v: number): number {
  return Math.max(40, Math.min(99, Math.round(v)));
}

function buildAttributes(pos: Position, ovr: number, rng: () => number): PlayerAttributes {
  const j = () => (rng() - 0.5) * 10;
  const isGK = pos === 'GK';
  const isDef = pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const isMid = pos === 'CM' || pos === 'CAM' || pos === 'CDM';
  const isWing = pos === 'LW' || pos === 'RW' || pos === 'LB' || pos === 'RB';
  const isAtt = pos === 'ST' || pos === 'LW' || pos === 'RW' || pos === 'CAM';

  return {
    attack: clampAttr(ovr + (isAtt ? 5 : isMid ? 0 : isDef ? -12 : -30) + j()),
    defense: clampAttr(ovr + (isDef ? 6 : isMid ? -2 : isAtt ? -18 : -15) + j()),
    stamina: clampAttr(ovr + (isGK ? -12 : isWing || isMid ? 4 : 1) + j()),
    topSpeed: clampAttr(ovr + (isWing ? 7 : isAtt ? 3 : isGK ? -16 : -1) + j()),
    acceleration: clampAttr(ovr + (isWing ? 7 : isAtt ? 4 : isGK ? -14 : 0) + j()),
    dribble: clampAttr(ovr + (isAtt || isMid ? 4 : isDef ? -9 : -28) + j()),
    shortPass: clampAttr(ovr + (isMid ? 6 : isGK ? -10 : 1) + j()),
    longPass: clampAttr(ovr + (isMid ? 5 : isDef ? 0 : isGK ? -4 : -2) + j()),
    shotPower: clampAttr(ovr + (isAtt ? 5 : isGK ? -6 : 0) + j()),
    shotAccuracy: clampAttr(ovr + (isAtt ? 6 : isMid ? 0 : isDef ? -14 : -32) + j()),
    freeKick: clampAttr(ovr + (pos === 'CAM' || isWing ? 4 : isGK ? -30 : -6) + j()),
    curve: clampAttr(ovr + (pos === 'CAM' || isWing ? 5 : -5) + j()),
    heading: clampAttr(ovr + (pos === 'CB' || pos === 'ST' ? 6 : -5) + j()),
    goalkeeping: clampAttr(isGK ? ovr + 4 + j() * 0.4 : 38 + rng() * 14),
  };
}

function buildAppearance(pos: Position, country: string, rng: () => number): PlayerAppearance {
  // Realistic football height variation: 1.60m nimble wingers/playmakers up to 1.92m CB/ST and 2.01m goalkeepers!
  let minH = 162;
  let maxH = 186;
  if (pos === 'GK') {
    minH = 185;
    maxH = 201;
  } else if (pos === 'CB') {
    minH = 178;
    maxH = 192;
  } else if (pos === 'ST') {
    minH = 170;
    maxH = 191;
  } else if (pos === 'LW' || pos === 'RW' || pos === 'CAM' || pos === 'LB' || pos === 'RB') {
    minH = 160;
    maxH = 183;
  } else {
    minH = 166;
    maxH = 188;
  }
  const heightCm = Math.round(minH + rng() * (maxH - minH));
  const face = pickFaceForCountry(country, rng);
  // Full rich variety of 7 hairstyles: 0=short, 1=topete/pompadour, 2=long 90s hair, 3=medium swept, 4=curly/afro, 5=buzz, 6=spiky topete!
  const hairStyle = Math.floor(rng() * 7);
  // Allow hair texture variation compatible with face
  const hairTexChoice = rng() < 0.72 ? face.hairTexId : Math.floor(rng() * 4);
  return {
    faceId: face.id,
    skinColor: face.skinColor,
    hairColor: face.hairColor,
    hairStyle,
    facialHair: hairTexChoice, // carries Nano Banana hair texture ID (0..3)
    eyeColor: '#1f1610',
    browStyle: 0,
    heightCm,
    build: 0.95 + rng() * 0.12,
  };
}

const FOREIGN_COUNTRIES = ['BR', 'AR', 'FR', 'ES', 'EN', 'DE', 'IT', 'PT', 'NL', 'UY', 'CO', 'NG', 'SN', 'MA', 'JP', 'KR', 'HR', 'BE', 'US', 'MX'];

const squadCache = new Map<string, PlayerData[]>();

export function generateClubSquad(team: TeamData): PlayerData[] {
  const cached = squadCache.get(team.id);
  if (cached) return cached;

  const rng = mulberry32(hashString(team.id + '_' + team.name));
  const usedNames = new Set<string>();
  const players: PlayerData[] = [];

  SQUAD_POSITIONS.forEach((slot, idx) => {
    const isBench = idx >= 11;
    // Top European leagues have ~30% international players so smaller nations also have elite club players!
    const foreignChance = team.rating.overall >= 80 ? 0.35 : team.rating.overall >= 75 ? 0.2 : 0.1;
    const nationality =
      !team.isNational && rng() < foreignChance
        ? FOREIGN_COUNTRIES[Math.floor(rng() * FOREIGN_COUNTRIES.length)]
        : team.country;

    const pool = getNamePoolForCountry(nationality);
    let fullName = '';
    let lastName = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const f = pool.first[Math.floor(rng() * pool.first.length)];
      const l = pool.last[Math.floor(rng() * pool.last.length)];
      fullName = `${f} ${l}`;
      lastName = l;
      if (!usedNames.has(fullName)) {
        usedNames.add(fullName);
        break;
      }
    }

    const starBoost = idx === 7 || idx === 9 ? 3 : idx === 8 || idx === 10 ? 2 : 0;
    const benchPenalty = isBench ? -3 - Math.floor(rng() * 4) : 0;
    const ovr = clampAttr(team.rating.overall + starBoost + benchPenalty + (rng() - 0.5) * 5);

    players.push({
      id: `${team.id}_p${idx + 1}`,
      name: fullName,
      shortName: lastName.toUpperCase().slice(0, 12),
      number: slot.num,
      position: slot.pos,
      nationality,
      overall: ovr,
      age: 19 + Math.floor(rng() * 16),
      footedness: slot.pos === 'LB' || slot.pos === 'LW' ? (rng() < 0.72 ? 'L' : 'R') : rng() < 0.2 ? 'L' : 'R',
      attributes: buildAttributes(slot.pos, ovr, rng),
      appearance: buildAppearance(slot.pos, nationality, rng),
    });
  });

  squadCache.set(team.id, players);
  return players;
}

// Assemble a National Team from the BEST players of that nationality across all clubs!
export function generateNationalSquad(
  nationalTeam: TeamData,
  allClubs: TeamData[]
): PlayerData[] {
  const cached = squadCache.get(nationalTeam.id);
  if (cached) return cached;

  // Gather candidate club players matching this nationality from the top clubs
  const sameCountryClubs = allClubs.filter((c) => c.country === nationalTeam.country);
  const eliteWorldClubs = allClubs.filter((c) => c.rating.overall >= 79 && c.country !== nationalTeam.country);
  const candidateClubs = [...sameCountryClubs, ...eliteWorldClubs];

  const poolByPos = new Map<Position, PlayerData[]>();
  for (const club of candidateClubs) {
    const squad = generateClubSquad(club);
    for (const p of squad) {
      if (p.nationality === nationalTeam.country) {
        const list = poolByPos.get(p.position) ?? [];
        list.push(p);
        poolByPos.set(p.position, list);
      }
    }
  }

  for (const list of poolByPos.values()) {
    list.sort((a, b) => b.overall - a.overall);
  }

  const rng = mulberry32(hashString(nationalTeam.id + '_nat_squad'));
  const namePool = getNamePoolForCountry(nationalTeam.country);
  const usedIds = new Set<string>();
  const usedNames = new Set<string>();
  const result: PlayerData[] = [];

  SQUAD_POSITIONS.forEach((slot, idx) => {
    const candidates = poolByPos.get(slot.pos) ?? [];
    const picked = candidates.find((p) => !usedIds.has(p.id) && !usedNames.has(p.name));

    if (picked) {
      usedIds.add(picked.id);
      usedNames.add(picked.name);
      // Clone with national squad jersey number & slight national call-up calibration
      const calibratedOvr = Math.max(picked.overall, nationalTeam.rating.overall - (idx >= 11 ? 3 : 1));
      result.push({
        ...picked,
        id: `${nationalTeam.id}_p${idx + 1}`,
        number: slot.num,
        overall: calibratedOvr,
      });
    } else {
      // Synthesize elite player of this country when country has fewer clubs in database
      const f = namePool.first[Math.floor(rng() * namePool.first.length)];
      const l = namePool.last[Math.floor(rng() * namePool.last.length)];
      const ovr = clampAttr(nationalTeam.rating.overall + (idx < 11 ? (rng() - 0.35) * 6 : -4));
      result.push({
        id: `${nationalTeam.id}_p${idx + 1}`,
        name: `${f} ${l}`,
        shortName: l.toUpperCase().slice(0, 12),
        number: slot.num,
        position: slot.pos,
        nationality: nationalTeam.country,
        overall: ovr,
        age: 20 + Math.floor(rng() * 13),
        footedness: slot.pos === 'LB' || slot.pos === 'LW' ? 'L' : 'R',
        attributes: buildAttributes(slot.pos, ovr, rng),
        appearance: buildAppearance(slot.pos, nationalTeam.country, rng),
      });
    }
  });

  squadCache.set(nationalTeam.id, result);
  return result;
}
