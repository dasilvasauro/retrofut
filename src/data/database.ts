import { CLUB_TEAMS, LEAGUES } from './leagues';
import { NATIONAL_TEAMS } from './nationalTeams';
import { generateClubSquad, generateNationalSquad } from './playerGenerator';
import { getStadiumsByCountry, STADIUMS } from './stadiums';
import {
  DifficultyLevel,
  LeagueData,
  PlayerData,
  TeamData,
  TournamentFixture,
  TournamentState,
  TournamentType,
} from './types';

export const ALL_TEAMS: TeamData[] = [...CLUB_TEAMS, ...NATIONAL_TEAMS];

const teamMap = new Map<string, TeamData>();
for (const t of ALL_TEAMS) teamMap.set(t.id, t);

const leagueMap = new Map<string, LeagueData>();
for (const l of LEAGUES) leagueMap.set(l.id, l);

export function getTeamById(id: string): TeamData {
  return teamMap.get(id) ?? CLUB_TEAMS[0];
}

export function getLeagueById(id: string): LeagueData | undefined {
  return leagueMap.get(id);
}

export function getTeamsByLeague(leagueId: string): TeamData[] {
  if (leagueId === 'NATIONAL') return NATIONAL_TEAMS;
  const league = leagueMap.get(leagueId);
  if (!league) return [];
  return league.teamIds.map((id) => getTeamById(id));
}

export function getTeamSquad(teamId: string): PlayerData[] {
  const team = getTeamById(teamId);
  if (team.isNational) {
    return generateNationalSquad(team, CLUB_TEAMS);
  }
  return generateClubSquad(team);
}

// Pick stadium enforcing the user's rule:
// League matches of country X occur in stadiums of country X. Mixed tournaments vary across appropriate venues!
export function pickMatchStadiumId(
  homeTeam: TeamData,
  tournamentType?: TournamentType,
  seed = 0
): string {
  if (tournamentType === 'league' || (!tournamentType && !homeTeam.isNational)) {
    const countryStadiums = getStadiumsByCountry(homeTeam.country);
    return countryStadiums[Math.abs(seed) % countryStadiums.length].id;
  }
  if (tournamentType === 'world_cup') {
    return STADIUMS[Math.abs(seed) % STADIUMS.length].id;
  }
  if (tournamentType === 'libertadores') {
    const pool = STADIUMS.filter((s) => s.continent === 'CONMEBOL');
    return pool[Math.abs(seed) % pool.length].id;
  }
  if (tournamentType === 'champions') {
    const pool = STADIUMS.filter((s) => s.continent === 'UEFA');
    return pool[Math.abs(seed) % pool.length].id;
  }
  if (tournamentType === 'afc') {
    const pool = STADIUMS.filter((s) => s.continent === 'AFC');
    return pool[Math.abs(seed) % pool.length].id;
  }
  return homeTeam.homeStadiumId ?? STADIUMS[0].id;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getTournamentEligibleTeams(type: TournamentType, leagueId?: string): TeamData[] {
  if (type === 'world_cup') {
    // All 64 National Teams!
    return NATIONAL_TEAMS.slice(0, 64);
  }
  if (type === 'libertadores') {
    const saClubs = CLUB_TEAMS.filter((t) => t.continent === 'CONMEBOL')
      .sort((a, b) => b.rating.overall - a.rating.overall);
    return saClubs.slice(0, 32);
  }
  if (type === 'champions') {
    const euClubs = CLUB_TEAMS.filter((t) => t.continent === 'UEFA')
      .sort((a, b) => b.rating.overall - a.rating.overall);
    return euClubs.slice(0, 32);
  }
  if (type === 'afc') {
    const afcClubs = CLUB_TEAMS.filter((t) => t.continent === 'AFC')
      .sort((a, b) => b.rating.overall - a.rating.overall);
    return afcClubs.slice(0, 32);
  }
  if (type === 'league' && leagueId) {
    return getTeamsByLeague(leagueId);
  }
  return getTeamsByLeague('eng_1');
}

export function createTournament(params: {
  type: TournamentType;
  leagueId?: string;
  userTeamId: string;
  difficulty: DifficultyLevel;
  matchMinutes: number;
  ballId: string;
}): TournamentState {
  const { type, leagueId, userTeamId, difficulty, matchMinutes, ballId } = params;
  const eligible = getTournamentEligibleTeams(type, leagueId);
  let teamIds = eligible.map((t) => t.id);
  if (!teamIds.includes(userTeamId)) {
    teamIds[teamIds.length - 1] = userTeamId;
  }

  const id = `trn_${type}_${Date.now()}`;
  const now = Date.now();

  if (type === 'league') {
    const league = getLeagueById(leagueId ?? 'eng_1')!;
    // Round-robin schedule (single turn or full season; we build full single round-robin for crisp pacing)
    const teams = shuffle(teamIds);
    if (teams.length % 2 !== 0) teams.push('BYE');
    const n = teams.length;
    const fixtures: TournamentFixture[] = [];
    const rot = teams.slice(1);

    for (let r = 0; r < n - 1; r++) {
      const roundTeams = [teams[0], ...rot];
      for (let i = 0; i < n / 2; i++) {
        const home = r % 2 === 0 ? roundTeams[i] : roundTeams[n - 1 - i];
        const away = r % 2 === 0 ? roundTeams[n - 1 - i] : roundTeams[i];
        if (home === 'BYE' || away === 'BYE') continue;
        const homeTeam = getTeamById(home);
        fixtures.push({
          id: `${id}_r${r + 1}_m${i}`,
          round: r + 1,
          stageName: `Rodada ${r + 1}`,
          homeTeamId: home,
          awayTeamId: away,
          stadiumId: pickMatchStadiumId(homeTeam, 'league', r * 17 + i),
          played: false,
        });
      }
      rot.unshift(rot.pop()!);
    }

    return {
      id,
      name: league.name,
      type,
      leagueId: league.id,
      userTeamId,
      difficulty,
      matchMinutes,
      ballId,
      teamIds,
      stage: 'league',
      currentRound: 1,
      fixtures,
      createdAt: now,
      updatedAt: now,
    };
  }

  // Group stage + Knockout cups (World Cup = 64 teams / 16 groups of 4; Libertadores/Champions/AFC = 32 teams / 8 groups of 4)
  const targetCount = type === 'world_cup' ? 64 : 32;
  const sorted = [...teamIds].sort((a, b) => getTeamById(b).rating.overall - getTeamById(a).rating.overall);
  const participants = sorted.slice(0, targetCount);
  if (!participants.includes(userTeamId)) {
    participants[participants.length - 1] = userTeamId;
  }

  const numGroups = targetCount / 4;
  // Seeded pots of numGroups
  const pots: string[][] = [[], [], [], []];
  for (let p = 0; p < 4; p++) {
    pots[p] = shuffle(participants.slice(p * numGroups, (p + 1) * numGroups));
  }

  const groupLetters = 'ABCDEFGHIJKLMNOP';
  const groups: { name: string; teamIds: string[] }[] = [];
  const fixtures: TournamentFixture[] = [];

  for (let g = 0; g < numGroups; g++) {
    const gName = `Grupo ${groupLetters[g]}`;
    const gTeams = [pots[0][g], pots[1][g], pots[2][g], pots[3][g]];
    groups.push({ name: gName, teamIds: gTeams });

    // 3 group stage rounds (each team plays the other 3 once)
    const pairs: [number, number, number][] = [
      [1, 0, 1], [1, 2, 3],
      [2, 0, 2], [2, 1, 3],
      [3, 0, 3], [3, 1, 2],
    ];
    pairs.forEach(([round, a, b], idx) => {
      const homeTeam = getTeamById(gTeams[a]);
      fixtures.push({
        id: `${id}_g${g}_r${round}_${idx}`,
        round,
        stageName: `Fase de Grupos - Rodada ${round}`,
        groupName: gName,
        homeTeamId: gTeams[a],
        awayTeamId: gTeams[b],
        stadiumId: pickMatchStadiumId(homeTeam, type, g * 13 + idx + round),
        played: false,
      });
    });
  }

  const nameMap: Record<TournamentType, string> = {
    world_cup: 'Copa do Mundo Retrofut (64 Seleções)',
    libertadores: 'Copa Libertadores Retro',
    champions: 'Champions Cup Retro',
    afc: 'AFC Champions Retro',
    league: 'Campeonato',
  };

  return {
    id,
    name: nameMap[type],
    type,
    userTeamId,
    difficulty,
    matchMinutes,
    ballId,
    teamIds: participants,
    groups,
    stage: 'group',
    currentRound: 1,
    fixtures,
    createdAt: now,
    updatedAt: now,
  };
}

export interface TableRow {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export function computeStandings(teamIds: string[], fixtures: TournamentFixture[]): TableRow[] {
  const rows = new Map<string, TableRow>();
  for (const tid of teamIds) {
    rows.set(tid, { teamId: tid, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0 });
  }
  for (const f of fixtures) {
    if (!f.played || f.homeGoals === undefined || f.awayGoals === undefined) continue;
    const h = rows.get(f.homeTeamId);
    const a = rows.get(f.awayTeamId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.gf += f.homeGoals;
    h.ga += f.awayGoals;
    a.gf += f.awayGoals;
    a.ga += f.homeGoals;
    h.gd = h.gf - h.ga;
    a.gd = a.gf - a.ga;
    if (f.homeGoals > f.awayGoals) {
      h.won++;
      h.points += 3;
      a.lost++;
    } else if (f.homeGoals < f.awayGoals) {
      a.won++;
      a.points += 3;
      h.lost++;
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
    }
  }
  return Array.from(rows.values()).sort(
    (x, y) => y.points - x.points || y.gd - x.gd || y.gf - x.gf || getTeamById(y.teamId).rating.overall - getTeamById(x.teamId).rating.overall
  );
}

// Simulate AI-vs-AI match using real team OVR difference
export function simulateFixtureResult(fixture: TournamentFixture, allowDraw: boolean): void {
  const home = getTeamById(fixture.homeTeamId);
  const away = getTeamById(fixture.awayTeamId);
  const diff = (home.rating.overall - away.rating.overall + 2) / 14;
  const homeExpected = Math.max(0.4, 1.35 + diff * 0.55);
  const awayExpected = Math.max(0.35, 1.15 - diff * 0.5);

  const sampleGoals = (lambda: number) => {
    let g = 0;
    let p = 1;
    const L = Math.exp(-lambda);
    while (p > L && g < 7) {
      p *= Math.random();
      if (p > L) g++;
    }
    return g;
  };

  const hg = sampleGoals(homeExpected);
  const ag = sampleGoals(awayExpected);
  fixture.homeGoals = hg;
  fixture.awayGoals = ag;
  fixture.played = true;

  if (!allowDraw && hg === ag) {
    let ph = 3 + Math.floor(Math.random() * 3);
    let pa = 3 + Math.floor(Math.random() * 3);
    if (ph === pa) {
      if (Math.random() < 0.5 + diff * 0.05) ph++;
      else pa++;
    }
    fixture.penaltiesHome = ph;
    fixture.penaltiesAway = pa;
  }
}

export function advanceTournamentRound(state: TournamentState): TournamentState {
  const currentFixtures = state.fixtures.filter((f) => f.round === state.currentRound);
  const allowDraw = state.stage === 'league' || state.stage === 'group';

  for (const f of currentFixtures) {
    if (!f.played) {
      simulateFixtureResult(f, allowDraw);
    }
  }

  state.updatedAt = Date.now();

  if (state.stage === 'league') {
    const maxRound = Math.max(...state.fixtures.map((f) => f.round));
    if (state.currentRound < maxRound) {
      state.currentRound++;
    } else {
      state.stage = 'finished';
      const standings = computeStandings(state.teamIds, state.fixtures);
      state.championTeamId = standings[0]?.teamId;
    }
    return state;
  }

  if (state.stage === 'group') {
    if (state.currentRound < 3) {
      state.currentRound++;
      return state;
    }
    // Transition to Knockout stage! Top 2 from every group advance
    const qualifiers: { first: string; second: string }[] = [];
    for (const g of state.groups ?? []) {
      const gFixtures = state.fixtures.filter((f) => f.groupName === g.name);
      const table = computeStandings(g.teamIds, gFixtures);
      qualifiers.push({ first: table[0].teamId, second: table[1].teamId });
    }
    const nextRound = 4;
    const totalKO = qualifiers.length * 2;
    const stageName = totalKO === 32 ? '16-avos de Final' : totalKO === 16 ? 'Oitavas de Final' : 'Quartas de Final';

    for (let i = 0; i < qualifiers.length; i += 2) {
      const qA = qualifiers[i];
      const qB = qualifiers[i + 1];
      const pairs: [string, string][] = [
        [qA.first, qB.second],
        [qB.first, qA.second],
      ];
      pairs.forEach(([h, a], pIdx) => {
        state.fixtures.push({
          id: `${state.id}_ko_r${nextRound}_${i}_${pIdx}`,
          round: nextRound,
          stageName,
          homeTeamId: h,
          awayTeamId: a,
          stadiumId: pickMatchStadiumId(getTeamById(h), state.type, nextRound * 31 + i + pIdx),
          played: false,
        });
      });
    }
    state.stage = 'knockout';
    state.currentRound = nextRound;
    return state;
  }

  if (state.stage === 'knockout') {
    const winners: string[] = [];
    for (const f of currentFixtures) {
      const hg = f.homeGoals ?? 0;
      const ag = f.awayGoals ?? 0;
      if (hg > ag) winners.push(f.homeTeamId);
      else if (ag > hg) winners.push(f.awayTeamId);
      else winners.push((f.penaltiesHome ?? 0) >= (f.penaltiesAway ?? 0) ? f.homeTeamId : f.awayTeamId);
    }

    if (winners.length <= 1) {
      state.stage = 'finished';
      state.championTeamId = winners[0];
      return state;
    }

    const nextRound = state.currentRound + 1;
    const stageName =
      winners.length === 16
        ? 'Oitavas de Final'
        : winners.length === 8
        ? 'Quartas de Final'
        : winners.length === 4
        ? 'Semifinal'
        : 'Grande Final';

    for (let i = 0; i < winners.length; i += 2) {
      const h = winners[i];
      const a = winners[i + 1];
      state.fixtures.push({
        id: `${state.id}_ko_r${nextRound}_${i}`,
        round: nextRound,
        stageName,
        homeTeamId: h,
        awayTeamId: a,
        stadiumId: pickMatchStadiumId(getTeamById(h), state.type, nextRound * 47 + i),
        played: false,
      });
    }
    state.currentRound = nextRound;
  }

  return state;
}
