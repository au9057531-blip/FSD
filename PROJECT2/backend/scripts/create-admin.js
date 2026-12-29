import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../src/models.js';

const { MONGODB_URI, ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

if (!MONGODB_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !ADMIN_FIRST_NAME || !ADMIN_LAST_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Set MONGODB_URI, a JWT_SECRET of at least 32 characters, and ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_EMAIL, ADMIN_PASSWORD in backend/.env.');
}
if (ADMIN_PASSWORD.length < 10 || Buffer.byteLength(ADMIN_PASSWORD, 'utf8') > 72) throw new Error('ADMIN_PASSWORD must be 10–72 bytes long.');

await mongoose.connect(MONGODB_URI);
try {
  if (await User.exists({ role: 'admin' })) throw new Error('An admin account already exists; refusing to create another.');
  await User.create({
    firstName: ADMIN_FIRST_NAME,
    lastName: ADMIN_LAST_NAME,
    email: ADMIN_EMAIL.trim().toLowerCase(),
    passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
    role: 'admin',
    title: 'HR Administrator'
  });
  console.log(`Created initial administrator: ${ADMIN_EMAIL}`);
} finally {
  await mongoose.disconnect();
}
