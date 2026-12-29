import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Attendance, Department, LeaveRequest, Payroll, User } from '../models.js';
import { allowRoles } from '../middleware/auth.js';
import { calculateNetPay, calculateWorkMinutes, weekdaysBetween } from '../hrUtils.js';

export const hrRouter = Router();
const adminOnly = allowRoles('admin');
const employeeFields = 'firstName lastName email role title department manager hireDate active';

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function startOfToday() {
  const date = new Date();
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function monthBounds(month) {
  const now = new Date();
  const value = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw badRequest('Month must use YYYY-MM format.');
  const [year, monthNumber] = value.split('-').map(Number);
  return {
    month: value,
    start: new Date(Date.UTC(year, monthNumber - 1, 1)),
    end: new Date(Date.UTC(year, monthNumber, 1))
  };
}

function isWeekday(date) {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

function dateKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function payrollParts(record) {
  const allowances = record.allowances || 0;
  const basic = record.basic == null || (record.basic === 0 && allowances === 0 && record.gross > 0)
    ? record.gross
    : record.basic;
  const deductions = record.deductions || 0;
  return { basic, allowances, gross: record.gross, deductions, net: calculateNetPay(basic, allowances, deductions) };
}

async function validateDepartment(id) {
  if (id && !await Department.exists({ _id: id })) throw badRequest('Selected department does not exist.');
}

async function validateManager(id, employeeId = null) {
  if (!id) return;
  if (employeeId && String(id) === String(employeeId)) throw badRequest('An employee cannot report to themselves.');
  if (!await User.exists({ _id: id, role: 'manager', active: true })) {
    throw badRequest('Select an active manager for the reporting line.');
  }
}

async function visibleEmployeeIds(user) {
  if (user.role === 'admin') return null;
  if (user.role === 'manager') {
    const managedDepartments = await Department.find({ head: user.id }).select('_id');
    const reports = await User.find({
      active: true,
      $or: [{ manager: user.id }, { department: { $in: managedDepartments.map(item => item.id) } }]
    }).select('_id');
    return [...new Set([...reports.map(item => item.id), user.id])];
  }
  return [user.id];
}

hrRouter.get('/dashboard', async (req, res, next) => {
  try {
    const ids = await visibleEmployeeIds(req.user);
    const userFilter = ids ? { _id: { $in: ids } } : { active: true };
    const today = startOfToday();
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const [ownToday, activePeople, todayRecords, approvedToday, departmentDocs] = await Promise.all([
      Attendance.findOne({ user: req.user.id, date: today }),
      User.find(userFilter).select('_id hireDate department'),
      Attendance.find({ date: today, ...(ids ? { user: { $in: ids } } : {}) }).select('user status'),
      LeaveRequest.find({ status: 'approved', startDate: { $lt: tomorrow }, endDate: { $gte: today }, ...(ids ? { user: { $in: ids } } : {}) }).select('user'),
      Department.find().select('name')
    ]);
    const leaveFilter = req.user.role === 'admin'
      ? { user: { $ne: req.user.id }, status: 'pending' }
      : req.user.role === 'manager'
        ? { user: { $in: ids.filter(id => id !== req.user.id) }, status: 'pending' }
        : { user: req.user.id };
    const [[employees, departments], pendingLeaves, ownPayroll, payrollRecords, recentAttendance] = await Promise.all([
      Promise.all([
        req.user.role === 'admin' ? User.countDocuments({ active: true }) : User.countDocuments(userFilter),
        req.user.role === 'admin' ? Department.countDocuments() : Promise.resolve(null)
      ]),
      LeaveRequest.countDocuments(leaveFilter),
      Payroll.find({ user: req.user.id }).sort({ period: -1 }).limit(1),
      req.user.role === 'admin'
        ? Payroll.find({ period: currentMonth() }).select('basic allowances gross deductions')
        : Promise.resolve([]),
      Attendance.find({ date: { $gte: new Date(today.getTime() - 6 * 86400000), $lt: tomorrow }, ...(ids ? { user: { $in: ids } } : {}) }).select('date status')
    ]);
    const activeIds = new Set(activePeople.map(person => person.id));
    const presentIds = new Set(todayRecords
      .filter(record => record.status === 'present' && activeIds.has(String(record.user)))
      .map(record => String(record.user)));
    const leaveIds = new Set(approvedToday.map(leave => String(leave.user)));
    const eligibleToday = activePeople.filter(person => person.hireDate < tomorrow && !leaveIds.has(person.id));
    const attendanceByDay = new Map();
    for (const record of recentAttendance) {
      const key = dateKey(record.date);
      attendanceByDay.set(key, (attendanceByDay.get(key) || 0) + (record.status === 'present' ? 1 : 0));
    }
    const attendanceTrend = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - (6 - index));
      const key = dateKey(date);
      return { date: key, present: attendanceByDay.get(key) || 0 };
    });
    const departmentStats = req.user.role === 'admin'
      ? departmentDocs.map(department => ({
        name: department.name,
        employees: activePeople.filter(person => String(person.department) === department.id).length
      }))
      : [];
    const monthlyPayroll = payrollRecords.reduce((summary, record) => {
      const parts = payrollParts(record);
      return {
        basic: summary.basic + parts.basic,
        allowances: summary.allowances + parts.allowances,
        deductions: summary.deductions + parts.deductions,
        net: summary.net + parts.net
      };
    }, { basic: 0, allowances: 0, deductions: 0, net: 0 });
    res.json({
      employees,
      departments,
      pendingLeaves,
      attendanceCount: presentIds.size,
      attendanceStats: {
        present: presentIds.size,
        absent: req.user.role === 'employee' || !isWeekday(today) ? 0 : Math.max(0, eligibleToday.length - presentIds.size)
      },
      departmentStats,
      attendanceTrend,
      monthlyPayroll: req.user.role === 'admin' ? monthlyPayroll : null,
      checkedIn: Boolean(ownToday?.checkIn && !ownToday?.checkOut),
      latestPayroll: ownPayroll[0] || null
    });
  } catch (error) {
    next(error);
  }
});

hrRouter.get('/employees', async (req, res, next) => {
  try {
    const ids = await visibleEmployeeIds(req.user);
    const filter = ids ? { _id: { $in: ids } } : {};
    const fields = req.user.role === 'manager' ? employeeFields : `${employeeFields} baseSalary leaveBalances`;
    const employees = await User.find(filter).select(fields)
      .populate('department', 'name').populate('manager', 'firstName lastName email').sort({ lastName: 1 });
    res.json({ employees });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/employees', adminOnly, async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, role = 'employee', title, department, manager, hireDate, baseSalary = 0, casualBalance = 0, sickBalance = 0, earnedBalance = 0 } = req.body;
    if (![firstName, lastName, email, password].every(value => typeof value === 'string' && value.trim())) {
      throw badRequest('First name, last name, email, and temporary password are required.');
    }
    if (!['manager', 'employee'].includes(role)) throw badRequest('New users can be managers or employees.');
    if (password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) throw badRequest('Password must be 10–72 bytes long.');
    await validateDepartment(department);
    await validateManager(manager);
    const employee = await User.create({
      firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12), role, title: title || 'Employee',
      department: department || null, manager: manager || null, hireDate: hireDate || undefined,
      baseSalary,
      leaveBalances: { casual: casualBalance, sick: sickBalance, earned: earnedBalance }
    });
    res.status(201).json({ employee: await User.findById(employee.id).select(`${employeeFields} baseSalary leaveBalances`).populate('department', 'name') });
  } catch (error) {
    next(error);
  }
});

hrRouter.patch('/employees/:id', adminOnly, async (req, res, next) => {
  try {
    const allowed = ['firstName', 'lastName', 'title', 'department', 'manager', 'hireDate', 'active', 'role', 'baseSalary'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    if (updates.role && !['admin', 'manager', 'employee'].includes(updates.role)) throw badRequest('Invalid role.');
    const current = await User.findById(req.params.id).select('role active');
    if (!current) return res.status(404).json({ message: 'Employee not found.' });
    if (updates.active !== undefined) {
      if (![true, false, 'true', 'false'].includes(updates.active)) throw badRequest('Account status must be active or inactive.');
      updates.active = updates.active === true || updates.active === 'true';
    }
    const removesAdmin = current.role === 'admin' && ((updates.role && updates.role !== 'admin') || updates.active === false);
    if (removesAdmin && req.params.id === req.user.id) {
      throw Object.assign(new Error('You cannot disable or demote your own administrator account.'), { status: 409 });
    }
    if (removesAdmin && current.active && await User.countDocuments({ role: 'admin', active: true }) <= 1) {
      throw Object.assign(new Error('The last active administrator cannot be disabled or demoted.'), { status: 409 });
    }
    await validateDepartment(updates.department);
    await validateManager(updates.manager, req.params.id);
    for (const [field, balance] of Object.entries({ casual: req.body.casualBalance, sick: req.body.sickBalance, earned: req.body.earnedBalance })) {
      if (balance !== undefined) {
        if (!Number.isFinite(Number(balance)) || Number(balance) < 0) throw badRequest('Leave balances must be non-negative numbers.');
        updates[`leaveBalances.${field}`] = Number(balance);
      }
    }
    const employee = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true })
      .select(`${employeeFields} baseSalary leaveBalances`).populate('department', 'name');
    if (!employee) return res.status(404).json({ message: 'Employee not found.' });
    res.json({ employee });
  } catch (error) {
    next(error);
  }
});

hrRouter.delete('/employees/:id', adminOnly, async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) throw Object.assign(new Error('You cannot archive your own administrator account.'), { status: 409 });
    const employee = await User.findById(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Employee not found.' });
    if (employee.role === 'admin' && await User.countDocuments({ role: 'admin', active: true }) <= 1) {
      throw Object.assign(new Error('The last active administrator cannot be archived.'), { status: 409 });
    }
    employee.active = false;
    await employee.save();
    res.json({ message: 'Employee archived. Historical records have been retained.' });
  } catch (error) {
    next(error);
  }
});

hrRouter.get('/departments', async (_req, res, next) => {
  try {
    const departments = await Department.find().populate('head', 'firstName lastName').sort({ name: 1 });
    res.json({ departments });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/departments', adminOnly, async (req, res, next) => {
  try {
    const { name, description = '', head = null } = req.body;
    if (typeof name !== 'string' || !name.trim()) throw badRequest('Department name is required.');
    if (head && !await User.exists({ _id: head, role: 'manager', active: true })) throw badRequest('Department manager must be an active manager.');
    const department = await Department.create({ name: name.trim(), description, head: head || null });
    res.status(201).json({ department });
  } catch (error) {
    next(error);
  }
});

hrRouter.patch('/departments/:id', adminOnly, async (req, res, next) => {
  try {
    const fields = ['name', 'description', 'head'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => fields.includes(key)));
    if (updates.head && !await User.exists({ _id: updates.head, role: 'manager', active: true })) throw badRequest('Department manager must be an active manager.');
    const department = await Department.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true })
      .populate('head', 'firstName lastName');
    if (!department) return res.status(404).json({ message: 'Department not found.' });
    res.json({ department });
  } catch (error) {
    next(error);
  }
});

hrRouter.get('/attendance', async (req, res, next) => {
  try {
    const ids = await visibleEmployeeIds(req.user);
    const { month, start, end } = monthBounds(req.query.month);
    const filter = { date: { $gte: start, $lt: end }, ...(ids ? { user: { $in: ids } } : {}) };
    const records = await Attendance.find(filter).populate('user', 'firstName lastName department')
      .sort({ date: -1 }).limit(1000);
    const now = new Date();
    const reportEnd = end > now ? new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1)) : end;
    const activePeople = await User.find(ids ? { _id: { $in: ids }, active: true } : { active: true }).select('_id hireDate');
    const approvedLeaves = await LeaveRequest.find({
      status: 'approved', startDate: { $lt: reportEnd }, endDate: { $gte: start },
      ...(ids ? { user: { $in: ids } } : {})
    }).select('user startDate endDate');
    let expectedDays = 0;
    const leaveMap = new Map();
    for (const leave of approvedLeaves) {
      const employeeId = String(leave.user);
      if (!leaveMap.has(employeeId)) leaveMap.set(employeeId, []);
      leaveMap.get(employeeId).push(leave);
    }
    for (const person of activePeople) {
      const leaveKeys = new Set();
      for (const leave of leaveMap.get(person.id) || []) {
        const leaveStart = new Date(Math.max(start.getTime(), leave.startDate.getTime()));
        const leaveEnd = new Date(Math.min(reportEnd.getTime() - 1, leave.endDate.getTime()));
        for (let day = new Date(leaveStart); day <= leaveEnd; day.setUTCDate(day.getUTCDate() + 1)) {
          if (isWeekday(day)) leaveKeys.add(dateKey(day));
        }
      }
      const firstDay = new Date(Math.max(start.getTime(), person.hireDate.getTime()));
      for (let day = new Date(firstDay); day < reportEnd; day.setUTCDate(day.getUTCDate() + 1)) {
        if (isWeekday(day) && !leaveKeys.has(dateKey(day))) expectedDays += 1;
      }
    }
    const activeIds = new Set(activePeople.map(person => person.id));
    const presentDays = records.filter(record => record.status === 'present' && activeIds.has(String(record.user?._id || record.user))).length;
    res.json({
      records: records.map(record => ({
        ...record.toObject(),
        workMinutes: calculateWorkMinutes(record.checkIn, record.checkOut)
      })),
      summary: { month, presentDays, absentDays: Math.max(0, expectedDays - presentDays), expectedDays }
    });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/attendance/check-in', async (req, res, next) => {
  try {
    const date = startOfToday();
    if (await Attendance.exists({ user: req.user.id, date })) {
      return res.status(409).json({ message: 'Attendance has already been recorded today.' });
    }
    const record = await Attendance.create({ user: req.user.id, date, checkIn: new Date(), status: 'present' });
    res.status(201).json({ record });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/attendance/check-out', async (req, res, next) => {
  try {
    const record = await Attendance.findOne({ user: req.user.id, date: startOfToday() });
    if (!record?.checkIn) throw badRequest('Check in before checking out.');
    if (record.checkOut) throw Object.assign(new Error('You have already checked out today.'), { status: 409 });
    record.checkOut = new Date();
    await record.save();
    res.json({ record });
  } catch (error) {
    next(error);
  }
});

hrRouter.get('/leaves', async (req, res, next) => {
  try {
    const ids = await visibleEmployeeIds(req.user);
    const filter = ids ? { user: { $in: ids } } : {};
    const [leaves, managedDepartments] = await Promise.all([
      LeaveRequest.find(filter).populate('user', 'firstName lastName email manager department')
        .populate('reviewedBy', 'firstName lastName').sort({ createdAt: -1 }).limit(250),
      req.user.role === 'manager' ? Department.find({ head: req.user.id }).distinct('_id') : Promise.resolve([])
    ]);
    const departmentIds = new Set(managedDepartments.map(String));
    res.json({
      leaves: leaves.map(leave => {
        const employee = leave.user;
        const canReview = employee && String(employee._id) !== req.user.id && (
          req.user.role === 'admin' ||
          (req.user.role === 'manager' && (String(employee.manager) === req.user.id || departmentIds.has(String(employee.department))))
        );
        return { ...leave.toObject(), canReview: Boolean(canReview) };
      })
    });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/leaves', async (req, res, next) => {
  try {
    const { type, startDate, endDate, reason } = req.body;
    if (!['casual', 'sick', 'earned'].includes(type)) throw badRequest('Select Casual, Sick, or Earned leave.');
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      throw badRequest('Enter a valid leave date range.');
    }
    if (weekdaysBetween(start, end) < 1) throw badRequest('Leave dates must include at least one weekday.');
    if (typeof reason !== 'string' || !reason.trim()) throw badRequest('A reason is required.');
    const leave = await LeaveRequest.create({ user: req.user.id, type, startDate: start, endDate: end, reason: reason.trim() });
    res.status(201).json({ leave });
  } catch (error) {
    next(error);
  }
});

hrRouter.patch('/leaves/:id', async (req, res, next) => {
  try {
    if (!['approved', 'rejected'].includes(req.body.status)) throw badRequest('Status must be approved or rejected.');
    const leave = await LeaveRequest.findById(req.params.id).populate('user', 'manager department');
    if (!leave) return res.status(404).json({ message: 'Leave request not found.' });
    if (leave.status !== 'pending') throw Object.assign(new Error('This leave request has already been reviewed.'), { status: 409 });
    const isOwnRequest = String(leave.user._id) === req.user.id;
    const isDirectManager = String(leave.user.manager) === req.user.id;
    const isDepartmentHead = req.user.role === 'manager' && await Department.exists({ _id: leave.user.department, head: req.user.id });
    if (isOwnRequest || req.user.role === 'employee' || (req.user.role === 'manager' && !isDirectManager && !isDepartmentHead)) {
      return res.status(403).json({ message: 'You cannot review this leave request.' });
    }
    const leaveDays = weekdaysBetween(leave.startDate, leave.endDate);
    let balanceChanged = false;
    if (req.body.status === 'approved' && ['casual', 'sick', 'earned'].includes(leave.type) && leaveDays > 0) {
      const changed = await User.findOneAndUpdate(
        { _id: leave.user._id, [`leaveBalances.${leave.type}`]: { $gte: leaveDays } },
        { $inc: { [`leaveBalances.${leave.type}`]: -leaveDays } },
        { new: true }
      );
      if (!changed) throw Object.assign(new Error(`Insufficient ${leave.type} leave balance (${leaveDays} weekdays requested).`), { status: 409 });
      balanceChanged = true;
    }
    try {
      const updated = await LeaveRequest.findOneAndUpdate(
        { _id: leave.id, status: 'pending' },
        { $set: { status: req.body.status, reviewedBy: req.user.id, reviewedAt: new Date() } },
        { new: true }
      );
      if (!updated) {
        if (balanceChanged) await User.updateOne({ _id: leave.user._id }, { $inc: { [`leaveBalances.${leave.type}`]: leaveDays } });
        throw Object.assign(new Error('This leave request has already been reviewed.'), { status: 409 });
      }
      res.json({ leave: updated });
    } catch (error) {
      if (balanceChanged && error.status !== 409) {
        await User.updateOne({ _id: leave.user._id }, { $inc: { [`leaveBalances.${leave.type}`]: leaveDays } });
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
});

hrRouter.get('/payroll', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { user: req.user.id };
    const records = await Payroll.find(filter).populate('user', 'firstName lastName email')
      .sort({ period: -1 }).limit(250);
    res.json({ records: records.map(record => ({ ...record.toObject(), ...payrollParts(record) })) });
  } catch (error) {
    next(error);
  }
});

hrRouter.post('/payroll', adminOnly, async (req, res, next) => {
  try {
    const { user, period, basic, allowances = 0, deductions = 0, paidAt = null, notes = '' } = req.body;
    if (!mongoose.isValidObjectId(user) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) {
      throw badRequest('Choose an employee and a valid payroll month (YYYY-MM).');
    }
    const employee = await User.findById(user).select('baseSalary');
    if (!employee) throw badRequest('Selected employee does not exist.');
    const basicPay = basic === '' || basic === undefined ? employee.baseSalary : Number(basic);
    const gross = basicPay + Number(allowances);
    if (![basicPay, Number(allowances), Number(deductions)].every(Number.isFinite) || basicPay < 0 || Number(allowances) < 0 || Number(deductions) < 0 || Number(deductions) > gross) {
      throw badRequest('Enter valid salary values; deductions cannot exceed basic salary plus allowances.');
    }
    const record = await Payroll.create({ user, period, basic: basicPay, allowances: Number(allowances), gross, deductions: Number(deductions), paidAt: paidAt || null, notes });
    res.status(201).json({ record: await record.populate('user', 'firstName lastName email') });
  } catch (error) {
    next(error);
  }
});
