import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as service from './redemptions.service.js';

const router = Router();

// Contrato em docs/api.md

// Cliente
router.post('/redemptions', authenticate, authorize('CUSTOMER'), async (req, res) => {
  res.status(201).json(await service.createRedemption(req.user.id, req.body?.rewardId));
});

router.get('/me/redemptions', authenticate, authorize('CUSTOMER'), async (req, res) => {
  res.json(await service.listMine(req.user.id));
});

// Admin
router.get('/admin/redemptions', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listAdmin(req.query.status));
});

router.get('/admin/customers/:id/redemptions', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listByCustomerForAdmin(req.params.id));
});

router.patch('/admin/redemptions/:id/status', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.changeStatus(req.params.id, req.body?.status));
});

router.post('/admin/redemptions/:id/resend-email', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.resendEmail(req.params.id));
});

export default router;