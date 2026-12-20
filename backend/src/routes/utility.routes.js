const express = require('express');
const router = express.Router();
const {
  getUtilityReadings,
  getLatestReadingByRoom,
  getUtilityReadingById,
  createUtilityReading,
  updateUtilityReading,
  deleteUtilityReading,
} = require('../controllers/utility.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

router.use(authenticate, authorize('LANDLORD'));

router.get('/', getUtilityReadings);
router.get('/room/:roomId/latest', getLatestReadingByRoom);
router.get('/:id', getUtilityReadingById);
router.post('/', createUtilityReading);
router.put('/:id', updateUtilityReading);
router.delete('/:id', deleteUtilityReading);

module.exports = router;
