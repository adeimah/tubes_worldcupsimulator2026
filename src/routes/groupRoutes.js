const express = require('express');
const { getAllGroups, getGroupStandings } = require('../controllers/groupController');
const router = express.Router();

router.get('/', getAllGroups);
router.get('/:id/standings', getGroupStandings);

module.exports = router;