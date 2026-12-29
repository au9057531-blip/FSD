import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

function publicUser(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    title: user.title,
    department: user.department,
    manager: user.manager,
    hireDate: user.hireDate,
    baseSalary: user.baseSalary,
    leaveBalances: user.leaveBalances
  };
}

function issueToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

authRouter.post('/register', authLimit, async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;
    if (![firstName, lastName, email, password].every(value => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ message: 'First name, last name, email, and password are required.' });
    }
    if (password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ message: 'Password must be 10–72 bytes long.' });
    }
    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      role: 'employee'
    });
    return res.status(201).json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', authLimit, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = req.body.password;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !user.active || typeof password !== 'string' || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    return res.json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
