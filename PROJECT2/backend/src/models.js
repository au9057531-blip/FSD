import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const userSchema = new Schema({
  firstName: { type: String, required: true, trim: true, maxlength: 80 },
  lastName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'manager', 'employee'], default: 'employee' },
  title: { type: String, trim: true, default: 'Employee' },
  department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  manager: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  hireDate: { type: Date, default: Date.now },
  baseSalary: { type: Number, min: 0, default: 0 },
  leaveBalances: {
    casual: { type: Number, min: 0, default: 0 },
    sick: { type: Number, min: 0, default: 0 },
    earned: { type: Number, min: 0, default: 0 }
  },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const departmentSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  head: { type: Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

const attendanceSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, required: true },
  checkIn: { type: Date, default: null },
  checkOut: { type: Date, default: null },
  status: { type: String, enum: ['present', 'absent', 'late'], default: 'present' }
}, { timestamps: true });
attendanceSchema.index({ user: 1, date: 1 }, { unique: true });

const leaveSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['casual', 'sick', 'earned', 'annual', 'personal', 'unpaid'], required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null }
}, { timestamps: true });

const payrollSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  period: { type: String, required: true, trim: true },
  basic: { type: Number, required: true, min: 0, default: 0 },
  allowances: { type: Number, required: true, min: 0, default: 0 },
  gross: { type: Number, required: true, min: 0 },
  deductions: { type: Number, required: true, min: 0, default: 0 },
  paidAt: { type: Date, default: null },
  notes: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: true });
payrollSchema.index({ user: 1, period: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Department = model('Department', departmentSchema);
export const Attendance = model('Attendance', attendanceSchema);
export const LeaveRequest = model('LeaveRequest', leaveSchema);
export const Payroll = model('Payroll', payrollSchema);
