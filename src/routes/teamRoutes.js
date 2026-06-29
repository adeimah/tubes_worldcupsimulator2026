const express = require('express');
const { getAllTeams, createTeam } = require('../controllers/teamController');
const authMiddleware = require('../middleware/auth');
const router = express.Router();

router.get('/', getAllTeams);
router.post('/', authMiddleware, createTeam);

module.exports = router;