import { cloneElement, useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Archive, ArrowDownRight, ArrowUpRight, BadgeDollarSign, Bell, BriefcaseBusiness,
  CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Download, Eye, LayoutDashboard, LogOut, Menu,
  Pencil, Plus, Printer, RotateCcw, Search, ShieldCheck, Users, X
} from 'lucide-react';

const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use(config => {
  const token = localStorage.getItem('hrms-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const navigation = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/employees', label: 'Employees', icon: Users },
  { path: '/departments', label: 'Departments', icon: BriefcaseBusiness },
  { path: '/attendance', label: 'Attendance', icon: Clock3 },
  { path: '/leaves', label: 'Leave management', icon: CalendarDays },
  { path: '/payroll', label: 'Payroll', icon: BadgeDollarSign }
];

const roleName = role => ({ admin: 'Admin / HR', manager: 'Manager', employee: 'Employee' }[role] || role);
const fullName = user => user ? `${user.firstName} ${user.lastName}` : '—';
const initials = user => user ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() : '?';
const dateText = value => value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '—';
const dateKey = value => {
  const date = new Date(value);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};
const currentMonth = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};
const money = value => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value || 0);
const leaveName = type => ({ casual: 'Casual', sick: 'Sick', earned: 'Earned', annual: 'Earned', personal: 'Personal', unpaid: 'Unpaid' }[type] || type);
const hoursText = minutes => minutes == null ? 'In progress' : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
function requestedWeekdays(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  let count = 0;
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) count += 1;
  }
  return count;
}

function messageFrom(error) {
  return error.response?.data?.message || error.message || 'Something went wrong.';
}

function useResource(path, dependencies = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(path);
      setData(response.data);
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setLoading(false);
    }
  // `dependencies` lets pages re-fetch when their scoped selection changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...dependencies]);
  useEffect(() => { refresh(); }, [refresh]);
  return { data, error, loading, refresh, setData };
}

function Avatar({ user, size = '' }) {
  return <span className={`avatar ${size}`}>{initials(user)}</span>;
}

function Status({ value }) {
  const status = String(value || '').toLowerCase();
  return <span className={`badge status status-${status}`}>{status}</span>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="page-title">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Notice({ children, kind = 'error' }) {
  if (!children) return null;
  return <div className={`notice notice-${kind}`} role="status">{children}</div>;
}

function Panel({ title, action, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && <div className="panel-heading">{title && <h2>{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}

function Empty({ children = 'Nothing here yet.' }) {
  return <div className="empty-state">{children}</div>;
}

function ChartBars({ items, valueKey, color = 'violet' }) {
  const maximum = Math.max(1, ...items.map(item => item[valueKey] || 0));
  return <div className="chart-bars">{items.map(item => (
    <div className="chart-bar-item" key={item.name || item.date}>
      <div className="chart-track"><span className={`chart-bar chart-${color}`} style={{ height: `${Math.max(3, (item[valueKey] / maximum) * 100)}%` }} /></div>
      <b>{item[valueKey] || 0}</b><small>{item.name || new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</small>
    </div>
  ))}</div>;
}

function LoginPage({ onLogin }) {
  const [registering, setRegistering] = useState(false);
  const [values, setValues] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post(`/auth/${registering ? 'register' : 'login'}`, values);
      onLogin(data);
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setBusy(false);
    }
  };
  const update = event => setValues({ ...values, [event.target.name]: event.target.value });
  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="brand brand-light"><span className="brand-mark">P</span><span>people<span className="brand-accent">OS</span></span></div>
        <div className="story-copy">
          <div className="story-tag"><span /> THE PEOPLE PLATFORM</div>
          <h1>Better work<br />starts <em>with people.</em></h1>
          <p>One calm, connected place for your team’s most important work.</p>
        </div>
        <div className="story-foot"><ShieldCheck size={17} /> Your team data stays protected</div>
        <div className="story-orb orb-one" /><div className="story-orb orb-two" />
      </section>
      <section className="auth-form-wrap">
        <form className="auth-card" onSubmit={submit}>
          <div className="form-eyebrow">{registering ? 'GET STARTED' : 'WELCOME BACK'}</div>
          <h2>{registering ? 'Create your account' : 'Sign in to your workspace'}</h2>
          <p className="auth-subtitle">{registering ? 'New accounts are created with employee access.' : 'Enter your work credentials to continue.'}</p>
          <Notice>{error}</Notice>
          {registering && <div className="form-row">
            <Field label="First name"><input name="firstName" value={values.firstName} onChange={update} required autoComplete="given-name" /></Field>
            <Field label="Last name"><input name="lastName" value={values.lastName} onChange={update} required autoComplete="family-name" /></Field>
          </div>}
          <Field label="Work email"><input name="email" type="email" value={values.email} onChange={update} placeholder="you@company.com" required autoComplete="email" /></Field>
          <Field label="Password"><input name="password" type="password" value={values.password} onChange={update} placeholder="At least 10 characters" required minLength={registering ? 10 : 1} autoComplete={registering ? 'new-password' : 'current-password'} /></Field>
          <button className="button button-primary button-wide" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'} <ArrowUpRight size={17} /></button>
          <div className="auth-switch">{registering ? 'Already have an account?' : 'New to PeopleOS?'} <button type="button" onClick={() => { setRegistering(!registering); setError(''); }}> {registering ? 'Sign in' : 'Create an account'}</button></div>
          <div className="auth-foot"><span>SECURE ACCESS</span><span>•</span><span>ROLE-BASED PERMISSIONS</span></div>
        </form>
      </section>
    </main>
  );
}

function Field({ label, children }) {
  const controlClass = children.type === 'select' ? 'form-select' : 'form-control';
  return <label className="field"><span>{label}</span>{cloneElement(children, { className: [children.props.className, controlClass].filter(Boolean).join(' ') })}</label>;
}

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hrms-session') || 'null'); } catch { return null; }
  });
  const [user, setUser] = useState(session?.user || null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const signIn = useCallback(result => {
    localStorage.setItem('hrms-token', result.token);
    localStorage.setItem('hrms-session', JSON.stringify(result));
    setSession(result);
    setUser(result.user);
    navigate('/dashboard');
  }, [navigate]);

  const signOut = useCallback(() => {
    localStorage.removeItem('hrms-token');
    localStorage.removeItem('hrms-session');
    setSession(null);
    setUser(null);
    navigate('/login');
  }, [navigate]);

  useEffect(() => {
    if (!session?.token) return;
    api.get('/auth/me').then(({ data }) => {
      setUser(data.user);
      setSession(previous => ({ ...previous, user: data.user }));
    }).catch(() => signOut());
  // A token is verified once on app mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!session?.token || !user) return <LoginPage onLogin={signIn} />;
  const title = navigation.find(item => item.path === location.pathname)?.label || 'Dashboard';
  return (
    <div className="app-shell">
      {sidebarOpen && <button className="mobile-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <Link to="/dashboard" className="brand"><span className="brand-mark">P</span><span>people<span className="brand-accent">OS</span></span></Link>
        <div className="workspace-switch"><span className="workspace-icon">N</span><span><b>Northstar Studio</b><small>Workspace</small></span><ChevronDown size={15} /></div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav">
          {navigation.map(({ path, label, icon: Icon }) => (
            <Link key={path} to={path} onClick={() => setSidebarOpen(false)} className={`nav-link ${location.pathname === path ? 'nav-active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === 'Leave management' && <span className="nav-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><CircleHelp size={17} /></span><b>Need a hand?</b><p>Our team is here to help you.</p><button>Visit help center <ArrowUpRight size={13} /></button></div>
          <div className="profile-menu"><Avatar user={user} /><div className="profile-name"><b>{fullName(user)}</b><small>{roleName(user.role)}</small></div><button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={17} /></button></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><b>{title}</b></div>
          <div className="topbar-actions"><div className="search-box"><Search size={16} /><input placeholder="Search anything..." aria-label="Search" /><kbd>⌘ K</kbd></div><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button><Avatar user={user} size="avatar-small" /></div>
        </header>
        <div className="content-area container-fluid">
          <Routes>
            <Route path="/dashboard" element={<Dashboard user={user} />} />
            <Route path="/employees" element={<Employees user={user} />} />
            <Route path="/departments" element={<Departments user={user} />} />
            <Route path="/attendance" element={<AttendancePage user={user} />} />
            <Route path="/leaves" element={<Leaves user={user} />} />
            <Route path="/payroll" element={<PayrollPage user={user} />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

function Dashboard({ user }) {
  const { data, error, loading } = useResource('/dashboard');
  const { data: leaveData } = useResource('/leaves');
  const leaves = leaveData?.leaves?.slice(0, 4) || [];
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const payrollTotal = user.role === 'admin'
    ? data?.monthlyPayroll?.net
    : data?.latestPayroll ? data.latestPayroll.gross - data.latestPayroll.deductions : null;
  return (
    <>
      <PageTitle eyebrow="OVERVIEW" title={`${greeting}, ${user.firstName}.`} description="Here’s what’s happening with your people today." action={<button className="button button-secondary"><CalendarDays size={16} /> {new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</button>} />
      <Notice>{error}</Notice>
      <div className="metrics-grid">
        <Metric label="Team members" value={loading ? '—' : data?.employees ?? 0} note="Active people" icon={Users} tint="violet" />
        <Metric label="Departments" value={loading ? '—' : data?.departments ?? '—'} note={user.role === 'admin' ? 'Across the organization' : 'Company-wide'} icon={BriefcaseBusiness} tint="blue" />
        <Metric label="Present today" value={loading ? '—' : data?.attendanceStats?.present ?? 0} note="Attendance recorded" icon={Check} tint="green" />
        <Metric label="Absent today" value={loading ? '—' : data?.attendanceStats?.absent ?? '—'} note="Excludes approved leave" icon={Clock3} tint="orange" />
        <Metric label="Pending leave" value={loading ? '—' : data?.pendingLeaves ?? 0} note={user.role === 'employee' ? 'Your requests' : 'Requests to review'} icon={CalendarDays} tint="orange" />
        <Metric label={user.role === 'admin' ? 'Monthly net payroll' : 'Latest net pay'} value={loading ? '—' : payrollTotal == null ? '—' : money(payrollTotal)} note={user.role === 'admin' ? currentMonth() : data?.latestPayroll?.period || 'No payslip yet'} icon={BadgeDollarSign} tint="blue" />
      </div>
      <div className={`dashboard-grid report-grid ${user.role === 'admin' ? 'report-admin' : ''}`}>
        {user.role === 'admin' && <Panel title="Team by department" action={<Link className="text-link" to="/departments">Departments <ArrowUpRight size={14} /></Link>}>
          {data?.departmentStats?.length ? <ChartBars items={data.departmentStats} valueKey="employees" /> : <Empty>No department statistics yet.</Empty>}
        </Panel>}
        <Panel title="Attendance · last 7 days" action={<Link className="text-link" to="/attendance">Monthly report <ArrowUpRight size={14} /></Link>}>
          {data?.attendanceTrend?.length ? <ChartBars items={data.attendanceTrend} valueKey="present" color="green" /> : <Empty>No attendance statistics yet.</Empty>}
        </Panel>
        {user.role === 'admin' && <Panel title="This month’s payroll">
          <div className="payroll-kpis"><div><small>NET PAY</small><b>{money(data?.monthlyPayroll?.net)}</b></div><div><small>BASIC</small><b>{money(data?.monthlyPayroll?.basic)}</b></div><div><small>ALLOWANCES</small><b>{money(data?.monthlyPayroll?.allowances)}</b></div><div><small>DEDUCTIONS</small><b>{money(data?.monthlyPayroll?.deductions)}</b></div></div>
        </Panel>}
      </div>
      <div className="dashboard-grid">
        <Panel title="Recent leave requests" action={<Link className="text-link" to="/leaves">View all <ArrowUpRight size={14} /></Link>}>
          {leaves.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>LEAVE TYPE</th><th>DATES</th><th>STATUS</th></tr></thead><tbody>
            {leaves.map(item => <tr key={item._id}><td><div className="person-cell"><Avatar user={item.user} size="avatar-tiny" /><b>{fullName(item.user)}</b></div></td><td className="capitalize">{item.type}</td><td>{dateText(item.startDate)} – {dateText(item.endDate)}</td><td><Status value={item.status} /></td></tr>)}
          </tbody></table></div> : <Empty>No leave requests to show.</Empty>}
        </Panel>
        <Panel title="Your day">
          <div className="day-card">
            <div className={`day-icon ${data?.checkedIn ? 'day-icon-on' : ''}`}><Clock3 size={21} /></div>
            <div><b>{data?.checkedIn ? 'You’re checked in' : 'Ready when you are'}</b><p>{data?.checkedIn ? 'Your attendance is recorded for today.' : 'Keep your attendance up to date.'}</p></div>
            <Link to="/attendance" className="button button-secondary button-small">{data?.checkedIn ? 'View attendance' : 'Check in'} <ArrowUpRight size={14} /></Link>
          </div>
          <div className="day-divider" />
          <div className="payroll-summary"><div className="payroll-symbol"><BadgeDollarSign size={19} /></div><div><small>LATEST PAYSLIP</small><b>{data?.latestPayroll ? money(data.latestPayroll.gross - data.latestPayroll.deductions) : 'No payslips yet'}</b><span>{data?.latestPayroll?.period || 'Your payroll will appear here'}</span></div><Link to="/payroll" className="icon-button"><ArrowUpRight size={17} /></Link></div>
        </Panel>
      </div>
      <div className="dashboard-footer"><div className="footer-icon"><ShieldCheck size={18} /></div><span><b>Your workspace is in good hands.</b> People data and access are protected by role-based permissions.</span><span className="footer-decoration">PEOPLE FIRST <span>✳</span></span></div>
    </>
  );
}

function Metric({ label, value, note, icon: Icon, tint }) {
  return <section className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon metric-${tint}`}><Icon size={18} /></span></div><div className="metric-value">{value}</div><div className="metric-note"><span className="metric-trend"><ArrowUpRight size={13} /></span>{note}</div></section>;
}

function Employees({ user }) {
  const { data, error, loading, refresh } = useResource('/employees');
  const [departments, setDepartments] = useState([]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(null);
  const employees = data?.employees || [];
  const managers = employees.filter(person => person.role === 'manager' && person.active);
  const canManage = user.role === 'admin';
  useEffect(() => {
    if (canManage) {
      api.get('/departments')
        .then(({ data: result }) => setDepartments(result.departments))
        .catch(requestError => setLookupError(messageFrom(requestError)));
    }
  }, [canManage]);
  const visible = employees.filter(person => {
    const matchesText = `${fullName(person)} ${person.email} ${person.title}`.toLowerCase().includes(search.toLowerCase());
    const matchesRole = !roleFilter || person.role === roleFilter;
    const matchesDepartment = !departmentFilter || String(person.department?._id || '') === departmentFilter;
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? person.active : !person.active);
    return matchesText && matchesRole && matchesDepartment && matchesStatus;
  });
  const create = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    body.department = body.department || null;
    body.manager = body.manager || null;
    body.active = body.active === 'true';
    try {
      if (editing) await api.patch(`/employees/${editing._id}`, body);
      else await api.post('/employees', body);
      setOpen(false);
      setNotice(editing ? 'Employee profile updated.' : 'Employee account created.');
      setLookupError('');
      setEditing(null);
      refresh();
    } catch (requestError) { setLookupError(messageFrom(requestError)); }
  };
  const edit = employee => {
    setEditing(employee);
    setProfile(null);
    setOpen(true);
    setLookupError('');
  };
  const archive = async employee => {
    try {
      if (employee.active) {
        if (!window.confirm(`Archive ${fullName(employee)}? They will lose access, but their historical records will be retained.`)) return;
        await api.delete(`/employees/${employee._id}`);
        setNotice(`${fullName(employee)} was archived. Historical records were retained.`);
      } else {
        await api.patch(`/employees/${employee._id}`, { active: true });
        setNotice(`${fullName(employee)} was reactivated.`);
      }
      refresh();
    } catch (requestError) { setLookupError(messageFrom(requestError)); }
  };
  return <>
    <PageTitle eyebrow="PEOPLE DIRECTORY" title="Employees" description="Search, filter, and manage employee profiles." action={canManage && <button className="button button-primary" onClick={() => { setEditing(null); setOpen(!open); setLookupError(''); }}><Plus size={16} /> Add employee</button>} />
    <Notice kind="success">{notice}</Notice><Notice>{error || lookupError}</Notice>
    {open && <Panel title={editing ? `Update ${fullName(editing)}` : 'Add a team member'} className="form-panel"><button className="panel-close" onClick={() => { setOpen(false); setEditing(null); }} aria-label="Close"><X size={18} /></button><form key={editing?._id || 'new'} onSubmit={create} className="data-form">
      <Field label="First name"><input name="firstName" defaultValue={editing?.firstName || ''} required /></Field><Field label="Last name"><input name="lastName" defaultValue={editing?.lastName || ''} required /></Field>
      <Field label="Work email"><input name="email" type="email" defaultValue={editing?.email || ''} required disabled={Boolean(editing)} /></Field>
      {!editing && <Field label="Temporary password"><input name="password" type="password" minLength="10" required /></Field>}
      <Field label="Job title / designation"><input name="title" defaultValue={editing?.title || ''} placeholder="e.g. Product designer" /></Field>
      <Field label="Role"><select name="role" defaultValue={editing?.role || 'employee'}>{editing?.role === 'admin' && <option value="admin">Admin / HR</option>}<option value="employee">Employee</option><option value="manager">Manager</option></select></Field>
      <Field label="Department"><select name="department" defaultValue={editing?.department?._id || editing?.department || ''}><option value="">Unassigned</option>{departments.map(dep => <option key={dep._id} value={dep._id}>{dep.name}</option>)}</select></Field>
      <Field label="Manager"><select name="manager" defaultValue={editing?.manager?._id || editing?.manager || ''}><option value="">No manager</option>{managers.map(manager => <option key={manager._id} value={manager._id}>{fullName(manager)}</option>)}</select></Field>
      <Field label="Hire date"><input name="hireDate" type="date" defaultValue={editing?.hireDate ? dateKey(editing.hireDate) : ''} /></Field>
      <Field label="Base salary ($)"><input name="baseSalary" type="number" min="0" step="0.01" defaultValue={editing?.baseSalary ?? 0} /></Field>
      <Field label="Casual leave balance (days)"><input name="casualBalance" type="number" min="0" step="0.5" defaultValue={editing?.leaveBalances?.casual ?? 0} /></Field>
      <Field label="Sick leave balance (days)"><input name="sickBalance" type="number" min="0" step="0.5" defaultValue={editing?.leaveBalances?.sick ?? 0} /></Field>
      <Field label="Earned leave balance (days)"><input name="earnedBalance" type="number" min="0" step="0.5" defaultValue={editing?.leaveBalances?.earned ?? 0} /></Field>
      {editing && <Field label="Account status"><select name="active" defaultValue={String(editing.active)}><option value="true">Active</option><option value="false">Inactive</option></select></Field>}
      <div className="form-actions"><button type="button" className="button button-secondary" onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button><button className="button button-primary">{editing ? 'Save changes' : 'Create employee'}</button></div>
    </form></Panel>}
    {profile && <Panel title="Employee profile" className="profile-panel"><button className="panel-close" onClick={() => setProfile(null)} aria-label="Close profile"><X size={18} /></button><div className="profile-detail"><Avatar user={profile} size="avatar-profile" /><div><h2>{fullName(profile)}</h2><p>{profile.title} · {roleName(profile.role)}</p></div><Status value={profile.active ? 'active' : 'inactive'} /></div><div className="profile-facts"><div><small>WORK EMAIL</small><b>{profile.email}</b></div><div><small>DEPARTMENT</small><b>{profile.department?.name || 'Unassigned'}</b></div><div><small>REPORTS TO</small><b>{fullName(profile.manager)}</b></div><div><small>START DATE</small><b>{dateText(profile.hireDate)}</b></div>{(canManage || user.id === profile._id) && <div><small>BASE SALARY</small><b>{money(profile.baseSalary)}</b></div>}{profile.leaveBalances && <div><small>LEAVE BALANCES · DAYS</small><b>Casual {profile.leaveBalances.casual ?? 0} · Sick {profile.leaveBalances.sick ?? 0} · Earned {profile.leaveBalances.earned ?? 0}</b></div>}</div></Panel>}
    <Panel title={<span className="panel-title-count">Team directory <span>{visible.length}</span></span>} action={<div className="directory-filters"><div className="table-search"><Search size={15} /><input placeholder="Search people..." value={search} onChange={event => setSearch(event.target.value)} /></div>
      {canManage && <><select aria-label="Filter by role" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="">All roles</option><option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Admin</option></select><select aria-label="Filter by department" value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}><option value="">All departments</option>{departments.map(dep => <option key={dep._id} value={dep._id}>{dep.name}</option>)}</select><select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All status</option></select></>}</div>}>
      {loading ? <Empty>Loading people…</Empty> : visible.length ? <div className="table-wrap"><table><thead><tr><th>NAME</th><th>ROLE</th><th>DEPARTMENT</th><th>MANAGER</th><th>START DATE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
        {visible.map(person => <tr key={person._id}><td><button className="person-button" onClick={() => setProfile(person)}><span className="person-cell"><Avatar user={person} size="avatar-tiny" /><span><b>{fullName(person)}</b><small>{person.email}</small></span></span></button></td><td><span className={`role-pill role-${person.role}`}>{roleName(person.role)}</span></td><td>{person.department?.name || 'Unassigned'}</td><td>{person.manager ? fullName(person.manager) : '—'}</td><td>{dateText(person.hireDate)}</td><td><Status value={person.active ? 'active' : 'inactive'} /></td><td><div className="row-actions"><button className="approve-button" title="View profile" onClick={() => setProfile(person)}><Eye size={15} /></button>{canManage && <><button className="approve-button" title="Edit employee" onClick={() => edit(person)}><Pencil size={14} /></button><button className={person.active ? 'reject-button' : 'approve-button'} title={person.active ? 'Archive employee' : 'Reactivate employee'} onClick={() => archive(person)}>{person.active ? <Archive size={14} /> : <RotateCcw size={14} />}</button></>}</div></td></tr>)}
      </tbody></table></div> : <Empty>No team members match these filters.</Empty>}
    </Panel>
  </>;
}

function Departments({ user }) {
  const { data, error, loading, refresh } = useResource('/departments');
  const { data: staff } = useResource('/employees');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [editing, setEditing] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const departments = data?.departments || [];
  const managers = (staff?.employees || []).filter(person => person.role === 'manager' && person.active);
  const canManage = user.role === 'admin';
  const submit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    body.head = body.head || null;
    try {
      if (editing) await api.patch(`/departments/${editing._id}`, body);
      else await api.post('/departments', body);
      setOpen(false);
      setNotice(editing ? 'Department updated.' : 'Department created.');
      setFormError('');
      setEditing(null);
      refresh();
    } catch (requestError) { setFormError(messageFrom(requestError)); }
  };
  return <>
    <PageTitle eyebrow="ORGANIZATION" title="Departments" description="Manage department leads and view teams by department." action={canManage && <button className="button button-primary" onClick={() => { setEditing(null); setOpen(!open); }}><Plus size={16} /> Add department</button>} />
    <Notice kind="success">{notice}</Notice><Notice>{error || formError}</Notice>
    {open && <Panel title={editing ? 'Update department' : 'Create a department'} className="form-panel"><button className="panel-close" onClick={() => { setOpen(false); setEditing(null); }} aria-label="Close"><X size={18} /></button><form key={editing?._id || 'new-department'} onSubmit={submit} className="data-form"><Field label="Department name"><input name="name" defaultValue={editing?.name || ''} required /></Field><Field label="Department manager"><select name="head" defaultValue={editing?.head?._id || editing?.head || ''}><option value="">Not assigned</option>{managers.map(person => <option key={person._id} value={person._id}>{fullName(person)}</option>)}</select></Field><Field label="Description"><input name="description" defaultValue={editing?.description || ''} placeholder="What this team does" /></Field><div className="form-actions"><button type="button" className="button button-secondary" onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button><button className="button button-primary">{editing ? 'Save changes' : 'Save department'}</button></div></form></Panel>}
    {selectedTeam && <Panel title={`${selectedTeam.name} team`} className="team-panel"><button className="panel-close" onClick={() => setSelectedTeam(null)} aria-label="Close team"><X size={18} /></button>{(staff?.employees || []).filter(person => person.department?._id === selectedTeam._id).length ? <div className="team-list">{(staff?.employees || []).filter(person => person.department?._id === selectedTeam._id).map(person => <div className="team-member" key={person._id}><Avatar user={person} size="avatar-tiny" /><span><b>{fullName(person)}</b><small>{person.title}</small></span><span className={`role-pill role-${person.role}`}>{roleName(person.role)}</span></div>)}</div> : <Empty>No employees are assigned to this department.</Empty>}</Panel>}
    {loading ? <Empty>Loading departments…</Empty> : departments.length ? <div className="department-grid">{departments.map((department, index) => {
      const people = (staff?.employees || []).filter(person => person.department?._id === department._id);
      return <Panel key={department._id} className="department-card"><div className={`department-art art-${index % 4}`}><BriefcaseBusiness size={22} /><span>{String(people.length).padStart(2, '0')} PEOPLE</span></div><h2>{department.name}</h2><p>{department.description || 'A team bringing good work to life.'}</p><div className="department-meta"><div className="person-cell">{department.head ? <><Avatar user={department.head} size="avatar-tiny" /><span><small>DEPARTMENT MANAGER</small><b>{fullName(department.head)}</b></span></> : <span className="unassigned">Manager not assigned</span>}</div><span className="member-count"><Users size={14} />{people.length}</span></div><div className="department-actions"><button className="text-link" onClick={() => setSelectedTeam(department)}>View team <ArrowUpRight size={14} /></button>{canManage && <button className="text-link" onClick={() => { setEditing(department); setSelectedTeam(null); setOpen(true); }}>Edit <Pencil size={13} /></button>}</div></Panel>;
    })}</div> : <Panel><Empty>No departments yet. Add one to get started.</Empty></Panel>}
  </>;
}

function AttendancePage({ user }) {
  const [month, setMonth] = useState(currentMonth());
  const { data, error, loading, refresh } = useResource(`/attendance?month=${month}`);
  const { data: dashboard, refresh: refreshDash } = useResource('/dashboard');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const submit = async action => {
    setNotice('');
    setActionError('');
    try {
      await api.post(`/attendance/${action}`);
      setNotice(action === 'check-in' ? 'Your check-in has been recorded.' : 'Your check-out has been recorded.');
      refresh();
      refreshDash();
    } catch (requestError) { setActionError(messageFrom(requestError)); }
  };
  const records = data?.records || [];
  const exportReport = () => {
    const csvCell = value => {
      const text = String(value ?? '');
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['Employee', 'Date', 'Check in', 'Check out', 'Working minutes', 'Status'],
      ...records.map(record => [
        fullName(record.user),
        dateText(record.date),
        record.checkIn ? new Date(record.checkIn).toLocaleTimeString() : '',
        record.checkOut ? new Date(record.checkOut).toLocaleTimeString() : '',
        record.workMinutes ?? '',
        record.status
      ])
    ];
    const file = new Blob([`\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${month}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <PageTitle eyebrow="TIME & ATTENDANCE" title="Attendance" description="Check-ins, working hours, and monthly attendance reports." action={<div className="page-actions"><input className="month-input" type="month" value={month} onChange={event => setMonth(event.target.value)} aria-label="Report month" /><button className="button button-secondary" onClick={exportReport} disabled={!records.length}><Download size={15} /> Export CSV</button>{user.role !== 'admin' && <button className="button button-primary" onClick={() => submit(dashboard?.checkedIn ? 'check-out' : 'check-in')}><Clock3 size={16} /> {dashboard?.checkedIn ? 'Check out' : 'Check in'}</button>}</div>} />
    <Notice kind="success">{notice}</Notice><Notice>{error || actionError}</Notice>
    <div className="attendance-banner"><div className="attendance-banner-icon"><Clock3 size={23} /></div><div><small>TODAY · {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</small><h2>{dashboard?.checkedIn ? 'You’re checked in. Have a great day.' : 'Your attendance, at a glance.'}</h2><p>{dashboard?.checkedIn ? 'Remember to check out when you finish.' : 'Check in to record your attendance for today.'}</p></div><div className="attendance-banner-art">08<span>:</span>30</div></div>
    <div className="leave-summary attendance-summary"><div><span className="leave-summary-icon leave-summary-green"><Check size={17} /></span><span><small>PRESENT DAYS</small><b>{data?.summary?.presentDays ?? '—'}</b></span></div><div><span className="leave-summary-icon leave-summary-amber"><Clock3 size={17} /></span><span><small>ABSENT WEEKDAYS</small><b>{data?.summary?.absentDays ?? '—'}</b></span></div><div><span className="leave-summary-icon leave-summary-purple"><CalendarDays size={17} /></span><span><small>EXPECTED WORKDAYS</small><b>{data?.summary?.expectedDays ?? '—'}</b></span></div></div>
    <Panel title={`Attendance report · ${month}`} action={<span className="subtle-text">Weekend days excluded; approved leave is not counted absent</span>}>
      {loading ? <Empty>Loading attendance…</Empty> : records.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>DATE</th><th>CHECK IN</th><th>CHECK OUT</th><th>WORKING HOURS</th><th>STATUS</th></tr></thead><tbody>{records.map(record => <tr key={record._id}><td><div className="person-cell"><Avatar user={record.user} size="avatar-tiny" /><b>{fullName(record.user)}</b></div></td><td>{dateText(record.date)}</td><td>{record.checkIn ? new Date(record.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td><td>{record.checkOut ? new Date(record.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td><td>{hoursText(record.workMinutes)}</td><td><Status value={record.status} /></td></tr>)}</tbody></table></div> : <Empty>No attendance records for this month.</Empty>}
    </Panel>
  </>;
}

function Leaves({ user }) {
  const { data, error, loading, refresh } = useResource('/leaves');
  const { data: account } = useResource('/auth/me');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const leaves = data?.leaves || [];
  const balances = account?.user?.leaveBalances || user.leaveBalances || {};
  const submit = async event => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    const days = requestedWeekdays(body.startDate, body.endDate);
    if (days < 1) {
      setActionError('Choose a date range that includes at least one weekday.');
      return;
    }
    if ((balances[body.type] || 0) < days) {
      setActionError(`Your ${leaveName(body.type).toLowerCase()} leave balance is not enough for ${days} weekdays.`);
      return;
    }
    setActionError('');
    try {
      await api.post('/leaves', body);
      setOpen(false);
      setNotice('Your leave request has been submitted.');
      setActionError('');
      refresh();
    } catch (requestError) { setActionError(messageFrom(requestError)); }
  };
  const review = async (leave, status) => {
    try {
      await api.patch(`/leaves/${leave._id}`, { status });
      setNotice(`Request ${status}.`);
      setActionError('');
      refresh();
    } catch (requestError) { setActionError(messageFrom(requestError)); }
  };
  const canReview = leave => leave.status === 'pending' && leave.canReview;
  return <>
    <PageTitle eyebrow="TIME AWAY" title="Leave management" description="Request time away and keep track of your team’s plans." action={<button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={16} /> Request leave</button>} />
    <Notice kind="success">{notice}</Notice><Notice>{error || actionError}</Notice>
    {open && <Panel title="New leave request" className="form-panel"><button className="panel-close" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button><form onSubmit={submit} className="data-form">
      <Field label="Leave type"><select name="type" required><option value="casual">Casual leave</option><option value="sick">Sick leave</option><option value="earned">Earned leave</option></select></Field>
      <Field label="Start date"><input name="startDate" type="date" required /></Field><Field label="End date"><input name="endDate" type="date" required /></Field><Field label="Reason"><input name="reason" placeholder="Add a short reason" required /></Field>
      <div className="form-actions"><button type="button" className="button button-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="button button-primary">Submit request</button></div>
    </form></Panel>}
    <div className="leave-summary"><div><span className="leave-summary-icon leave-summary-purple"><CalendarDays size={17} /></span><span><small>CASUAL · DAYS</small><b>{balances.casual ?? 0}</b></span></div><div><span className="leave-summary-icon leave-summary-amber"><Clock3 size={17} /></span><span><small>SICK · DAYS</small><b>{balances.sick ?? 0}</b></span></div><div><span className="leave-summary-icon leave-summary-green"><Check size={17} /></span><span><small>EARNED · DAYS</small><b>{balances.earned ?? 0}</b></span></div></div>
    <div className="leave-counts"><span>{leaves.length} total requests</span><span>{leaves.filter(item => item.status === 'pending').length} awaiting review</span><span>{leaves.filter(item => item.status === 'approved').length} approved</span><small>Balances are maintained by HR. Weekdays are deducted when a request is approved.</small></div>
    <Panel title="Leave requests">
      {loading ? <Empty>Loading requests…</Empty> : leaves.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>TYPE</th><th>DATES</th><th>REASON</th><th>STATUS</th>{user.role !== 'employee' && <th>ACTION</th>}</tr></thead><tbody>{leaves.map(leave => <tr key={leave._id}><td><div className="person-cell"><Avatar user={leave.user} size="avatar-tiny" /><b>{fullName(leave.user)}</b></div></td><td>{leaveName(leave.type)}</td><td>{dateText(leave.startDate)}<small className="table-secondary">through {dateText(leave.endDate)}</small></td><td className="reason-cell">{leave.reason}</td><td><Status value={leave.status} /></td>{user.role !== 'employee' && <td>{canReview(leave) ? <div className="row-actions"><button className="approve-button" onClick={() => review(leave, 'approved')} title="Approve"><Check size={16} /></button><button className="reject-button" onClick={() => review(leave, 'rejected')} title="Reject"><X size={16} /></button></div> : <span className="subtle-text">—</span>}</td>}</tr>)}</tbody></table></div> : <Empty>No leave requests yet.</Empty>}
    </Panel>
  </>;
}

function PayrollPage({ user }) {
  const { data, error, loading, refresh } = useResource('/payroll');
  const { data: staff } = useResource('/employees');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [salarySlip, setSalarySlip] = useState(null);
  const records = data?.records || [];
  const submit = async event => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await api.post('/payroll', body);
      setOpen(false);
      setNotice('Payroll record added.');
      setFormError('');
      refresh();
    } catch (requestError) { setFormError(messageFrom(requestError)); }
  };
  return <>
    <PageTitle eyebrow="COMPENSATION" title="Payroll" description={user.role === 'admin' ? 'Build monthly salary slips and maintain payroll history.' : 'Your payslips, all in one place.'} action={user.role === 'admin' && <button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={16} /> Generate salary slip</button>} />
    <Notice kind="success">{notice}</Notice><Notice>{error || formError}</Notice>
    {open && <Panel title="Add payroll record" className="form-panel"><button className="panel-close" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button><form onSubmit={submit} className="data-form">
      <Field label="Employee"><select name="user" required><option value="">Select employee</option>{(staff?.employees || []).map(person => <option key={person._id} value={person._id}>{fullName(person)} · {person.email}</option>)}</select></Field><Field label="Pay period"><input name="period" type="month" required /></Field>
      <Field label="Basic salary ($)"><input name="basic" type="number" min="0" step="0.01" placeholder="Uses employee base salary if blank" /></Field><Field label="Allowances ($)"><input name="allowances" type="number" min="0" step="0.01" defaultValue="0" required /></Field>
      <Field label="Deductions ($)"><input name="deductions" type="number" min="0" step="0.01" defaultValue="0" required /></Field>
      <Field label="Payment date"><input name="paidAt" type="date" /></Field><Field label="Notes"><input name="notes" /></Field>
      <div className="payroll-form-note">Net pay is calculated as basic salary + allowances − deductions.</div><div className="form-actions"><button type="button" className="button button-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="button button-primary">Generate slip</button></div>
    </form></Panel>}
    {salarySlip && <Panel title="Monthly salary slip" className="salary-slip"><button className="panel-close no-print" onClick={() => setSalarySlip(null)} aria-label="Close salary slip"><X size={18} /></button><div className="slip-heading"><div className="brand-mark">P</div><div><h2>PEOPLEOS · SALARY SLIP</h2><p>{salarySlip.period}</p></div><button className="button button-secondary no-print" onClick={() => window.print()}><Printer size={15} /> Print</button></div><div className="slip-employee"><b>{fullName(salarySlip.user)}</b><span>{salarySlip.user?.email}</span></div><div className="slip-lines"><div><span>Basic salary</span><b>{money(salarySlip.basic ?? salarySlip.gross)}</b></div><div><span>Allowances</span><b>{money(salarySlip.allowances)}</b></div><div><span>Gross earnings</span><b>{money(salarySlip.gross)}</b></div><div><span>Deductions</span><b>−{money(salarySlip.deductions)}</b></div><div className="slip-net"><span>Net pay</span><b>{money(salarySlip.gross - salarySlip.deductions)}</b></div></div><p className="slip-paid">Payment date: {dateText(salarySlip.paidAt)}</p></Panel>}
    <div className="payroll-highlight"><div className="payroll-highlight-icon"><BadgeDollarSign size={22} /></div><div><small>PAYROLL OVERVIEW</small><h2>{records.length} {records.length === 1 ? 'payslip' : 'payslips'} on file</h2><p>{user.role === 'admin' ? 'Compensation records are only visible to HR and the employee they belong to.' : 'Your compensation details are private to you and HR.'}</p></div><div className="highlight-pattern">PAY DAY <ArrowDownRight size={18} /></div></div>
    <Panel title="Payroll history">
      {loading ? <Empty>Loading payroll…</Empty> : records.length ? <div className="table-wrap"><table><thead><tr>{user.role === 'admin' && <th>EMPLOYEE</th>}<th>PAY PERIOD</th><th>BASIC</th><th>ALLOWANCES</th><th>GROSS</th><th>DEDUCTIONS</th><th>NET PAY</th><th>PAYMENT DATE</th><th></th></tr></thead><tbody>{records.map(record => <tr key={record._id}>{user.role === 'admin' && <td><div className="person-cell"><Avatar user={record.user} size="avatar-tiny" /><b>{fullName(record.user)}</b></div></td>}<td><b>{record.period}</b><small className="table-secondary">{record.notes || 'Monthly payroll'}</small></td><td>{money(record.basic ?? record.gross)}</td><td>{money(record.allowances)}</td><td>{money(record.gross)}</td><td className="deduction">−{money(record.deductions)}</td><td className="net-pay">{money(record.gross - record.deductions)}</td><td>{dateText(record.paidAt)}</td><td><button className="text-link" onClick={() => setSalarySlip(record)}>View slip <ArrowUpRight size={13} /></button></td></tr>)}</tbody></table></div> : <Empty>No payroll records are available.</Empty>}
    </Panel>
  </>;
}

export default App;
