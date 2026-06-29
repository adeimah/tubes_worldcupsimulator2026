const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// GET /teams
const getAllTeams = async (req, res) => {
  try {
    const teams = await prisma.team.findMany({
      orderBy: [
        { groupName: 'asc' },
        { name: 'asc' }
      ]
    });
    res.json(teams);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /teams
const createTeam = async (req, res) => {
  try {
    const { name, code, groupName } = req.body;

    // Validasi
    if (!name || !code || !groupName) {
      return res.status(400).json({ 
        error: 'Name, code, and groupName are required' 
      });
    }

    if (code.length !== 3) {
      return res.status(400).json({ 
        error: 'Team code must be exactly 3 characters' 
      });
    }

    // Cek duplicate code
    const existing = await prisma.team.findUnique({
      where: { code }
    });

    if (existing) {
      return res.status(400).json({ 
        error: `Team with code ${code} already exists` 
      });
    }

    const team = await prisma.team.create({
      data: { name, code, groupName }
    });

    res.status(201).json(team);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getAllTeams, createTeam };