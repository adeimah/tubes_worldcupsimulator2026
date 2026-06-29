const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// POST /tournament/setup
const setupTournament = async (req, res) => {
  try {
    // Ambil semua tim
    const teams = await prisma.team.findMany({
      orderBy: [
        { groupName: 'asc' },
        { name: 'asc' }
      ]
    });

    if (teams.length === 0) {
      return res.status(400).json({ 
        error: 'No teams available. Please add teams first.' 
      });
    }

    // Cek apakah sudah ada match
    const existingMatches = await prisma.match.count({
      where: { phase: 'group' }
    });

    if (existingMatches > 0) {
      return res.status(400).json({ 
        error: 'Group matches already exist. Use reset if needed.' 
      });
    }

    // Group teams by group
    const groups = {};
    teams.forEach(team => {
      if (!groups[team.groupName]) {
        groups[team.groupName] = [];
      }
      groups[team.groupName].push(team);
    });

    let matchesCreated = 0;
    const matches = [];

    // Generate round-robin matches for each group
    for (const [groupName, groupTeams] of Object.entries(groups)) {
      for (let i = 0; i < groupTeams.length; i++) {
        for (let j = i + 1; j < groupTeams.length; j++) {
          matches.push({
            teamAId: groupTeams[i].id,
            teamBId: groupTeams[j].id,
            phase: 'group',
            status: 'scheduled',
            groupName,
            scoreA: null,
            scoreB: null
          });
          matchesCreated++;
        }
      }
    }

    // Bulk insert matches
    await prisma.match.createMany({
      data: matches
    });

    // Initialize group standings
    for (const [groupName, groupTeams] of Object.entries(groups)) {
      for (const team of groupTeams) {
        await prisma.groupStanding.upsert({
          where: {
            teamId_groupName: {
              teamId: team.id,
              groupName
            }
          },
          update: {},
          create: {
            teamId: team.id,
            groupName,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDiff: 0,
            points: 0
          }
        });
      }
    }

    res.json({
      message: 'Group phase schedule created successfully',
      matchesCreated
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /tournament/advance
const advanceToKnockout = async (req, res) => {
  try {
    // Cek apakah semua match grup sudah finished
    const unfinishedGroupMatches = await prisma.match.count({
      where: {
        phase: 'group',
        status: 'scheduled'
      }
    });

    if (unfinishedGroupMatches > 0) {
      return res.status(400).json({ 
        error: `There are ${unfinishedGroupMatches} unfinished group matches. Please complete all matches first.` 
      });
    }

    // Ambil top 2 dari setiap grup
    const groups = await prisma.team.groupBy({
      by: ['groupName']
    });

    const qualifiedTeams = [];

    for (const g of groups) {
      const standings = await prisma.groupStanding.findMany({
        where: { groupName: g.groupName },
        include: {
          team: true
        },
        orderBy: [
          { points: 'desc' },
          { goalDiff: 'desc' },
          { goalsFor: 'desc' }
        ],
        take: 2
      });

      qualifiedTeams.push(...standings.map(s => s.team));
    }

    if (qualifiedTeams.length < 8) {
      return res.status(400).json({
        error: `Need at least 8 teams for knockout. Only ${qualifiedTeams.length} teams qualified.`
      });
    }

    // Check if knockout matches already exist
    const existingKnockout = await prisma.match.count({
      where: { phase: 'knockout' }
    });

    if (existingKnockout > 0) {
      return res.status(400).json({
        error: 'Knockout matches already exist. Use reset if needed.'
      });
    }

    // Generate knockout bracket (simplified: 1st vs 2nd from different groups)
    // This is a simple implementation - group A winner vs group B runner-up, etc.
    const sortedGroups = groups.map(g => g.groupName).sort();
    const bracket = [];
    
    // Knockout bracket pairs (standard format)
    // A1 vs B2, C1 vs D2, B1 vs A2, D1 vs C2
    const pairs = [
      { group1: sortedGroups[0], pos1: 0, group2: sortedGroups[1], pos2: 1 },
      { group1: sortedGroups[2], pos1: 0, group2: sortedGroups[3], pos2: 1 },
      { group1: sortedGroups[1], pos1: 0, group2: sortedGroups[0], pos2: 1 },
      { group1: sortedGroups[3], pos1: 0, group2: sortedGroups[2], pos2: 1 }
    ];

    let round = 1; // Round of 16
    let matchesToCreate = [];

    for (const pair of pairs) {
      const teamAStandings = await prisma.groupStanding.findMany({
        where: { groupName: pair.group1 },
        include: { team: true },
        orderBy: [
          { points: 'desc' },
          { goalDiff: 'desc' },
          { goalsFor: 'desc' }
        ],
        take: 2
      });

      const teamBStandings = await prisma.groupStanding.findMany({
        where: { groupName: pair.group2 },
        include: { team: true },
        orderBy: [
          { points: 'desc' },
          { goalDiff: 'desc' },
          { goalsFor: 'desc' }
        ],
        take: 2
      });

      if (teamAStandings[pair.pos1] && teamBStandings[pair.pos2]) {
        matchesToCreate.push({
          teamAId: teamAStandings[pair.pos1].team.id,
          teamBId: teamBStandings[pair.pos2].team.id,
          phase: 'knockout',
          status: 'scheduled',
          round,
          scoreA: null,
          scoreB: null
        });
      }
    }

    await prisma.match.createMany({
      data: matchesToCreate
    });

    res.json({
      message: 'Knockout phase created successfully',
      matchesCreated: matchesToCreate.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET /bracket
const getBracket = async (req, res) => {
  try {
    const matches = await prisma.match.findMany({
      where: { phase: 'knockout' },
      include: {
        teamA: { select: { id: true, name: true, code: true } },
        teamB: { select: { id: true, name: true, code: true } }
      },
      orderBy: [
        { round: 'asc' },
        { id: 'asc' }
      ]
    });

    // Group by round
    const bracket = {};
    matches.forEach(match => {
      const roundKey = match.round || 1;
      if (!bracket[roundKey]) {
        bracket[roundKey] = [];
      }
      bracket[roundKey].push({
        id: match.id,
        teamA: match.teamA ? match.teamA.name : 'TBD',
        teamACode: match.teamA ? match.teamA.code : 'TBD',
        teamB: match.teamB ? match.teamB.name : 'TBD',
        teamBCode: match.teamB ? match.teamB.code : 'TBD',
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        status: match.status
      });
    });

    res.json(bracket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// DELETE /tournament/reset (Bonus)
const resetTournament = async (req, res) => {
  try {
    // Delete all matches (group and knockout)
    await prisma.match.deleteMany({});
    
    // Reset all group standings
    await prisma.groupStanding.updateMany({
      data: {
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDiff: 0,
        points: 0
      }
    });

    res.json({ 
      message: 'Tournament reset successfully. All matches deleted and standings reset.' 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { 
  setupTournament, 
  advanceToKnockout, 
  getBracket,
  resetTournament 
};