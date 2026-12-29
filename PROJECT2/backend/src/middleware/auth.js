import jwt from 'jsonwebtoken';
import { User } from '../models.js';

export async function requireAuth(req, _res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw Object.assign(new Error('Authentication required.'), { status: 401 });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || !user.active) throw Object.assign(new Error('Account is unavailable.'), { status: 401 });
    req.user = user;
    next();
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      error.status = 401;
      error.message = 'Session is invalid or expired.';
    }
    next(error);
  }
}

export function allowRoles(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(Object.assign(new Error('You do not have permission to perform this action.'), { status: 403 }));
    }
    next();
  };
}
