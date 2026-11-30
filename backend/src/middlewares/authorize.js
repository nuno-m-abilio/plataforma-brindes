import { AppError } from '../utils/errors.js';

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Acesso negado');
    }
    next();
  };
}
