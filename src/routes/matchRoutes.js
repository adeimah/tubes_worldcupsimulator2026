const express = require('express');
const { getAllMatches, updateMatchResult } = require('../controllers/matchController');
const authMiddleware = require('../middleware/auth');
const router = express.Router();

router.get('/', getAllMatches);
router.put('/:id/result', authMiddleware, updateMatchResult);

module.exports = router;