import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { config } from '../../config.js';
import { AppError } from '../../utils/errors.js';
import * as service from './points.service.js';

const router = Router();

// Arquivo em memória (campo "file"). Erros do multer viram 400 INVALID_CSV em vez de 500.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.rules.csvMaxBytes, files: 1 },
}).single('file');

function receiveFile(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? `Arquivo maior que ${config.rules.csvMaxBytes / 1024 / 1024} MB.`
        : 'Envio de arquivo inválido.';
      return next(new AppError(400, 'INVALID_CSV', message));
    }
    next(err);
  });
}

// Contrato em docs/api.md

// Cliente
router.get('/me', authenticate, authorize('CUSTOMER'), async (req, res) => {
  res.json(await service.getProfile(req.user.id));
});

router.get('/me/points/history', authenticate, authorize('CUSTOMER'), async (req, res) => {
  res.json(await service.getMyHistory(req.user.id));
});

// Admin
router.get('/admin/customers', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listCustomers());
});

router.get('/admin/customers/:id/history', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.getCustomerHistory(req.params.id));
});

router.get('/admin/points/imports', authenticate, authorize('ADMIN'), async (req, res) => {
  res.json(await service.listImports());
});

router.post('/admin/points/import', authenticate, authorize('ADMIN'), receiveFile, async (req, res) => {
  res.json(await service.importPoints(req.user.id, {
    storeId: req.body?.storeId,
    file: req.file,
  }));
});

export default router;