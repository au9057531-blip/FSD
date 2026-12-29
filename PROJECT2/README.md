# PeopleOS HRMS

A six-module HR management application built with React, React Router, Axios, Bootstrap, Express, Node.js, and MongoDB. The interface includes Dashboard, Employees, Departments, Attendance, Leave Management, and Payroll. Authentication is JWT-based; passwords use bcrypt; API routes enforce role permissions.

## Requirements

- Node.js 20.19 or newer
- MongoDB (local or hosted)

## Setup

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` and a long random `JWT_SECRET` (at least 32 characters).
2. From the project root, run `npm install`.
3. Configure `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env`, then run `npm run create-admin`. This one-time command refuses to create another administrator if one already exists.
4. Run `npm run dev`. The React app is served at `http://localhost:5173` and the API at `http://localhost:5000`.
5. Remove the `ADMIN_PASSWORD` value from your environment after account creation. New public registrations receive the employee role only.

## Roles

- **Admin / HR:** manage employee accounts and departments, review all leave, view attendance, and create payroll entries.
- **Manager:** view direct reports and review their leave requests.
- **Employee:** view their own profile and payroll, submit leave requests, and record their own attendance.

The backend is authoritative for authorization. A manager cannot review their own leave request, and payroll records are restricted to HR and the employee named in the record.

Employee deletion archives/deactivates the account so historical attendance, leave, and payroll records remain intact. HR sets casual, sick, and earned leave balances on employee profiles; approval deducts weekdays from the corresponding balance. Attendance reports count weekdays (not configured public holidays) and exclude approved leave. Payroll net is calculated as basic salary plus allowances minus deductions; salary-slip amounts use USD by default.

The employee directory supports profile viewing, editing, search, department/role/status filters, and reactivation of archived accounts. Monthly attendance reports include daily work durations and expected/present/absent weekdays. The dashboard summarizes present/absent counts, department headcount, weekly attendance, and the current month’s payroll.

Run `npm test` for focused checks of leave-day, work-time, and net-pay calculations; run `npm run build` for the production frontend bundle.

## API

All routes are prefixed with `/api`. Authenticate with `POST /auth/login` or `POST /auth/register`, then send `Authorization: Bearer <token>`. `GET /health` checks server availability.
