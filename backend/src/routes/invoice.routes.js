const express = require('express');
const router = express.Router();
const {
  getInvoices,
  previewInvoice,
  getInvoiceById,
  createInvoice,
  generateMonthlyInvoices,
  updateInvoice,
  deleteInvoice,
  addPayment,
  deletePayment,
} = require('../controllers/invoice.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

router.use(authenticate, authorize('LANDLORD'));

router.get('/', getInvoices);
router.get('/preview', previewInvoice);
router.post('/generate-monthly', generateMonthlyInvoices);
router.get('/:id', getInvoiceById);
router.post('/', createInvoice);
router.put('/:id', updateInvoice);
router.delete('/:id', deleteInvoice);
router.post('/:id/payments', addPayment);
router.delete('/:id/payments/:paymentId', deletePayment);

module.exports = router;
