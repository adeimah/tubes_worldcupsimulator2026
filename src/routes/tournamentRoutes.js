const express = require('express');
const { 
  setupTournament, 
  advanceToKnockout, 
  getBracket,
  resetTournament 
} = require('../controllers/tournamentController');
const authMiddleware = require('../middleware/auth');
const router = express.Router();

router.post('/setup', authMiddleware, setupTournament);
router.post('/advance', authMiddleware, advanceToKnockout);
router.get('/bracket', getBracket);
router.delete('/reset', authMiddleware, resetTournament); // Bonus

module.exports = router;