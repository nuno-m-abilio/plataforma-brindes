import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as service from './rewards.service.js';

const router = Router();

// Contrato em docs/api.md
router.get('/rewards', authenticate, authorize('CUSTOMER'), async (req, res) => {
  res.json(await service.listShowcase());
});

router.get('/admin/rewards', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listAll());
});

router.post('/admin/rewards', authenticate, authorize('ADMIN'), async (req, res) => {
  res.status(201).json(await service.createReward(req.body ?? {}));
});

router.put('/admin/rewards/:id', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.updateReward(req.params.id, req.body ?? {}));
});

router.patch('/admin/rewards/:id/status', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.setRewardActive(req.params.id, req.body?.active));
});

router.delete('/admin/rewards/:id', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.deleteReward(req.params.id));
});

export default router;