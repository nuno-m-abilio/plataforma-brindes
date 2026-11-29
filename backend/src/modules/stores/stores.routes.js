import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as service from './stores.service.js';

const router = Router();

// Contrato em docs/api.md
router.get('/stores', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listActive());
});

router.get('/admin/stores', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listAll());
});

router.post('/admin/stores', authenticate, authorize('ADMIN'), async (req, res) => {
  res.status(201).json(await service.createStore(req.body ?? {}));
});

router.put('/admin/stores/:id', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.updateStore(req.params.id, req.body ?? {}));
});

router.patch('/admin/stores/:id/status', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.setStoreActive(req.params.id, req.body?.active));
});

export default router;