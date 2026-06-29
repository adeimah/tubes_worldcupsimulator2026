const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// GET /matches
const getAllMatches = async (req, res) => {
  try {
    const { phase, status } = req.query;

    const where = {};
    if (phase) where.phase = phase;
    if (status) where.status = status;

    const matches = await prisma.match.findMany({
      where,
      include: {
        teamA: { select: { id: true, name: true, code: true } },
        teamB: { select: { id: true, name: true, code: true } }
      },
      orderBy: [
        { groupName: 'asc' },
        { round: 'asc' },
        { id: 'asc' }
      ]
    });

    // Format response
    const result = matches.map(m => ({
      id: m.id,
      teamA: m.teamA.name,
      teamACode: m.teamA.code,
      teamB: m.teamB.name,
      teamBCode: m.teamB.code,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      phase: m.phase,
      status: m.status,
      groupName: m.groupName,
      round: m.round
    }));

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// PUT /matches/:id/result
const updateMatchResult = async (req, res) => {
  try {
    const { id } = req.params;
    const { scoreA, scoreB } = req.body;

    // Validasi
    if (scoreA === undefined || scoreB === undefined) {
      return res.status(400).json({ 
        error: 'Both scoreA and scoreB are required' 
      });
    }

    if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || 
        scoreA < 0 || scoreB < 0) {
      return res.status(400).json({ 
        error: 'Scores must be non-negative integers' 
      });
    }

    // Cek match exists
    const match = await prisma.match.findUnique({
      where: { id: parseInt(id) }
    });

    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    // Update match
    const updated = await prisma.match.update({
      where: { id: parseInt(id) },
      data: {
        scoreA,
        scoreB,
        status: 'finished'
      },
      include: {
        teamA: { select: { name: true, code: true } },
        teamB: { select: { name: true, code: true } }
      }
    });

    // Update standings jika fase grup
    if (updated.phase === 'group' && updated.groupName) {
      const { updateStandingsForGroup } = require('./groupController');
      await updateStandingsForGroup(updated.groupName);
    }

    res.json({
      id: updated.id,
      teamA: updated.teamA.name,
      teamB: updated.teamB.name,
      scoreA: updated.scoreA,
      scoreB: updated.scoreB,
      status: updated.status
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getAllMatches, updateMatchResult };