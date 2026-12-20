const express = require('express');
const router = express.Router();
const {
  getContracts,
  getContractById,
  createContract,
  updateContract,
  terminateContract,
  deleteContract,
} = require('../controllers/contract.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

router.use(authenticate, authorize('LANDLORD'));

router.get('/', getContracts);
router.get('/:id', getContractById);
router.post('/', createContract);
router.put('/:id', updateContract);
router.patch('/:id/terminate', terminateContract);
router.delete('/:id', deleteContract);

module.exports = router;
