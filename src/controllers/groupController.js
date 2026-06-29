const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// GET /groups
const getAllGroups = async (req, res) => {
  try {
    const groups = await prisma.team.groupBy({
      by: ['groupName'],
      _count: {
        id: true
      }
    });

    const result = await Promise.all(
      groups.map(async (g) => {
        const teams = await prisma.team.findMany({
          where: { groupName: g.groupName },
          select: {
            id: true,
            name: true,
            code: true
          },
          orderBy: { name: 'asc' }
        });
        return {
          group: g.groupName,
          teams
        };
      })
    );

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET /groups/:id/standings
const getGroupStandings = async (req, res) => {
  try {
    const { id } = req.params;
    const groupName = id.toUpperCase();

    // Ambil semua tim di grup
    const teams = await prisma.team.findMany({
      where: { groupName },
      include: {
        groupStandings: {
          where: { groupName }
        }
      }
    });

    if (teams.length === 0) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Hitung atau update standings dari matches
    await updateStandingsForGroup(groupName);

    // Ambil standings yang sudah diupdate
    const standings = await prisma.groupStanding.findMany({
      where: { groupName },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      },
      orderBy: [
        { points: 'desc' },
        { goalDiff: 'desc' },
        { goalsFor: 'desc' }
      ]
    });

    const result = {
      group: groupName,
      standings: standings.map((s, index) => ({
        rank: index + 1,
        team: s.team.name,
        played: s.played,
        won: s.won,
        drawn: s.drawn,
        lost: s.lost,
        goalsFor: s.goalsFor,
        goalsAgainst: s.goalsAgainst,
        goalDiff: s.goalDiff,
        points: s.points
      }))
    };

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Helper function untuk update standings
async function updateStandingsForGroup(groupName) {
  // Ambil semua tim di grup
  const teams = await prisma.team.findMany({
    where: { groupName },
    select: { id: true }
  });

  const teamIds = teams.map(t => t.id);

  // Ambil semua match yang sudah finished di grup ini
  const matches = await prisma.match.findMany({
    where: {
      groupName,
      status: 'finished',
      OR: [
        { teamAId: { in: teamIds } },
        { teamBId: { in: teamIds } }
      ]
    }
  });

  // Inisialisasi statistik per tim
  const stats = {};
  teamIds.forEach(id => {
    stats[id] = {
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0
    };
  });

  // Proses setiap match
  matches.forEach(match => {
    const { teamAId, teamBId, scoreA, scoreB } = match;
    
    // Update statistik team A
    stats[teamAId].played++;
    stats[teamAId].goalsFor += scoreA;
    stats[teamAId].goalsAgainst += scoreB;

    // Update statistik team B
    stats[teamBId].played++;
    stats[teamBId].goalsFor += scoreB;
    stats[teamBId].goalsAgainst += scoreA;

    // Update W/D/L
    if (scoreA > scoreB) {
      stats[teamAId].won++;
      stats[teamBId].lost++;
      stats[teamAId].points += 3;
    } else if (scoreA < scoreB) {
      stats[teamBId].won++;
      stats[teamAId].lost++;
      stats[teamBId].points += 3;
    } else {
      stats[teamAId].drawn++;
      stats[teamBId].drawn++;
      stats[teamAId].points += 1;
      stats[teamBId].points += 1;
    }
  });

  // Update goal diff
  Object.keys(stats).forEach(id => {
    stats[id].goalDiff = stats[id].goalsFor - stats[id].goalsAgainst;
  });

  // Upsert ke database
  for (const [teamId, stat] of Object.entries(stats)) {
    await prisma.groupStanding.upsert({
      where: {
        teamId_groupName: {
          teamId: parseInt(teamId),
          groupName
        }
      },
      update: stat,
      create: {
        teamId: parseInt(teamId),
        groupName,
        ...stat
      }
    });
  }
}

module.exports = { getAllGroups, getGroupStandings };