import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { onIdTokenChanged, signOut, type User } from 'firebase/auth';
import { Dumbbell, Menu, Moon, Sun } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { api, appName, auth } from './config';
import { AuditLog, GlobalSearch, NotificationDropdown, Notifications, ProfileMenu, SystemSettings } from './settings';
import { useGymSettings } from './api-ui';
import { PrivateImage } from './media';
import { ErrorBoundary } from './error-boundary';
import './styles.css';

const Login = lazy(() => import('./login').then((module) => ({ default: module.Login })));
const Dashboard = lazy(() => import('./dashboard').then((module) => ({ default: module.Dashboard })));
const Account = lazy(() => import('./staff').then((module) => ({ default: module.Account })));
const StaffDirectory = lazy(() => import('./staff').then((module) => ({ default: module.StaffDirectory })));
const AddMember = lazy(() => import('./members').then((module) => ({ default: module.AddMember })));
const MemberProfile = lazy(() => import('./members').then((module) => ({ default: module.MemberProfile })));
const Members = lazy(() => import('./members').then((module) => ({ default: module.Members })));
const Categories = lazy(() => import('./categories').then((module) => ({ default: module.Categories })));
const MembershipPlans = lazy(() => import('./finance').then((module) => ({ default: module.MembershipPlans })));
const Memberships = lazy(() => import('./finance').then((module) => ({ default: module.Memberships })));
const Payments = lazy(() => import('./finance').then((module) => ({ default: module.Payments })));
const PaymentReceipt = lazy(() => import('./finance').then((module) => ({ default: module.PaymentReceipt })));
const ExerciseLibrary = lazy(() => import('./workouts').then((module) => ({ default: module.ExerciseLibrary })));
const WorkoutAssignments = lazy(() => import('./workouts').then((module) => ({ default: module.WorkoutAssignments })));
const WorkoutBuilder = lazy(() => import('./workouts').then((module) => ({ default: module.WorkoutBuilder })));
const WorkoutDetail = lazy(() => import('./workouts').then((module) => ({ default: module.WorkoutDetail })));
const Workouts = lazy(() => import('./workouts').then((module) => ({ default: module.Workouts })));
const FoodLibrary = lazy(() => import('./nutrition').then((module) => ({ default: module.FoodLibrary })));
const MealAssignments = lazy(() => import('./nutrition').then((module) => ({ default: module.MealAssignments })));
const MealBuilder = lazy(() => import('./nutrition').then((module) => ({ default: module.MealBuilder })));
const MealDetail = lazy(() => import('./nutrition').then((module) => ({ default: module.MealDetail })));
const MealPlans = lazy(() => import('./nutrition').then((module) => ({ default: module.MealPlans })));
const Catalog = lazy(() => import('./inventory').then((module) => ({ default: module.Catalog })));
const StockPage = lazy(() => import('./inventory').then((module) => ({ default: module.StockPage })));
const SupplierPurchases = lazy(() => import('./inventory').then((module) => ({ default: module.SupplierPurchases })));
const PointOfSale = lazy(() => import('./sales').then((module) => ({ default: module.PointOfSale })));
const SaleDetail = lazy(() => import('./sales').then((module) => ({ default: module.SaleDetail })));
const SalesHistory = lazy(() => import('./sales').then((module) => ({ default: module.SalesHistory })));
const Attendance = lazy(() => import('./attendance').then((module) => ({ default: module.Attendance })));
const Reports = lazy(() => import('./reports').then((module) => ({ default: module.Reports })));

interface Staff {
  uid: string;
  displayName: string;
  role: string;
  email: string;
}

const queryClient = new QueryClient();
const pageNames: Record<string, string> = {
  '/': 'Dashboard', '/account': 'Account', '/users': 'User Management',
  '/age-categories': 'Age Categories', '/payment-categories': 'Payment Categories',
  '/membership-plans': 'Membership Plans', '/memberships': 'Memberships', '/payments': 'Payments',
  '/workout-schedules': 'Workout Schedules', '/exercises': 'Exercise Library', '/workout-assignments': 'Assigned Workouts',
  '/meal-plans': 'Meal Plans', '/foods': 'Food Library', '/meal-plan-assignments': 'Assigned Meal Plans',
  '/products': 'Products', '/product-categories': 'Product Categories', '/inventory/stock': 'Stock Management', '/suppliers': 'Suppliers',
  '/sales': 'Sales History', '/sales/new': 'New Sale',
  '/attendance': 'Attendance',
  '/reports': 'Reports',
  '/settings': 'Settings', '/notifications': 'Notifications', '/audit-logs': 'Audit Logs',
};

function Workspace({ staff }: { staff: Staff }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('fitcore-theme'));
  const [menu, setMenu] = useState(() => window.matchMedia('(min-width: 721px)').matches);
  const gym = useGymSettings();
  const light = (theme ?? gym.data?.defaultTheme) === 'light';
  const { pathname } = useLocation();
  const currentPage = pathname.startsWith('/members') ? 'Members' : pageNames[pathname];
  const memberAccess = staff.role === 'administrator' || staff.role === 'receptionist';
  const trainer = staff.role === 'trainer';
  const admin = staff.role === 'administrator';
  const stockAccess = admin || staff.role === 'cashier';
  const programEditor = trainer || admin;
  const categoryAccess = memberAccess || trainer;
  const forbidden = <main className="content"><h1>Access denied</h1><Link to="/">Return to workspace</Link></main>;
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
  }, [light]);
  return <>
    <header>
      <div className="actions">
        <button onClick={() => setMenu(!menu)} aria-controls="workspace-nav" aria-expanded={menu} aria-label="Toggle navigation"><Menu aria-hidden="true" /></button>
        <Link className="brand" to="/">{gym.data?.hasLogo
          ? <PrivateImage route="/settings/logo" alt="" width={29} className="brand-logo" /> : <Dumbbell aria-hidden="true" />}
          {String(gym.data?.gymName ?? appName)}</Link>
      </div>
      <div className="actions">
        {(categoryAccess || stockAccess) && <GlobalSearch members={categoryAccess} products={stockAccess} />}
        <NotificationDropdown />
        <button onClick={() => {
          const next = light ? 'dark' : 'light'; setTheme(next); localStorage.setItem('fitcore-theme', next);
        }} aria-label={light ? 'Use dark theme' : 'Use light theme'}>
          {light ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
        </button>
        <ProfileMenu name={staff.displayName} email={staff.email} logout={() => { if (auth) void signOut(auth); }} />
      </div>
    </header>
    <div className="workspace-layout" data-menu={menu ? 'open' : 'closed'}>
      <nav id="workspace-nav" className="workspace-nav" aria-label="Workspace" onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('a') && window.matchMedia('(max-width: 720px)').matches) {
          setMenu(false);
        }
      }}>
        <NavLink end to="/">Dashboard</NavLink>
        {categoryAccess && <NavLink to="/members">{trainer ? 'Assigned members' : 'Members'}</NavLink>}
        {categoryAccess && <NavLink to="/age-categories">Age Categories</NavLink>}
        {memberAccess && <NavLink to="/payment-categories">Payment Categories</NavLink>}
        {memberAccess && <NavLink to="/membership-plans">Membership Plans</NavLink>}
        {memberAccess && <NavLink to="/memberships">Memberships</NavLink>}
        {memberAccess && <NavLink to="/payments">Payments</NavLink>}
        {memberAccess && <NavLink to="/attendance">Attendance</NavLink>}
        {categoryAccess && <NavLink to="/workout-schedules">Workout Schedules</NavLink>}
        {categoryAccess && <NavLink to="/exercises">Exercise Library</NavLink>}
        {memberAccess && <NavLink to="/workout-assignments">Assigned Workouts</NavLink>}
        {categoryAccess && <NavLink to="/meal-plans">Meal Plans</NavLink>}
        {categoryAccess && <NavLink to="/foods">Food Library</NavLink>}
        {memberAccess && <NavLink to="/meal-plan-assignments">Assigned Meal Plans</NavLink>}
        {stockAccess && <NavLink to="/products">Products</NavLink>}
        {stockAccess && <NavLink to="/product-categories">Product Categories</NavLink>}
        {stockAccess && <NavLink to="/inventory/stock">Stock Management</NavLink>}
        {stockAccess && <NavLink to="/suppliers">Suppliers</NavLink>}
        {stockAccess && <NavLink to="/sales/new">New Sale</NavLink>}
        {stockAccess && <NavLink end to="/sales">Sales History</NavLink>}
        {!trainer && <NavLink to="/reports">Reports</NavLink>}
        <NavLink to="/notifications">Notifications</NavLink>
        {admin && <NavLink to="/audit-logs">Audit Logs</NavLink>}
        {admin && <NavLink to="/settings">Settings</NavLink>}
        <NavLink to="/account">Account</NavLink>
        {staff.role === 'administrator' && <NavLink to="/users">User Management</NavLink>}
      </nav>
      <div className="workspace-body">
        {pathname !== '/' && currentPage && <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">FitCore</Link> <span aria-current="page">{currentPage}</span>
        </nav>}
        <Suspense fallback={<main className="content"><p role="status">Loading page…</p></main>}>
        <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/account" element={<Account name={staff.displayName} email={staff.email} />} />
      <Route path="/users" element={staff.role === 'administrator' ? <StaffDirectory /> : forbidden} />
      <Route path="/members" element={categoryAccess ? <Members trainer={trainer} /> : forbidden} />
      <Route path="/members/new" element={memberAccess ? <AddMember /> : forbidden} />
      <Route path="/members/:id" element={categoryAccess ? <MemberProfile trainer={trainer} allowHealth={admin} /> : forbidden} />
      <Route path="/members/:id/edit" element={memberAccess ? <MemberProfile edit /> : forbidden} />
      <Route path="/age-categories" element={categoryAccess ?
        <Categories key="age" kind="age" editable={staff.role === 'administrator'} /> : forbidden} />
      <Route path="/payment-categories" element={memberAccess ?
        <Categories key="payment" kind="payment" editable={staff.role === 'administrator'} /> : forbidden} />
      <Route path="/membership-plans" element={memberAccess ? <MembershipPlans admin={staff.role === 'administrator'} /> : forbidden} />
      <Route path="/memberships" element={memberAccess ? <Memberships /> : forbidden} />
      <Route path="/payments" element={memberAccess ? <Payments /> : forbidden} />
      <Route path="/payments/:id" element={memberAccess ? <PaymentReceipt admin={staff.role === 'administrator'} /> : forbidden} />
      <Route path="/workout-schedules" element={categoryAccess ? <Workouts editable={programEditor} /> : forbidden} />
      <Route path="/workout-schedules/new" element={programEditor ? <WorkoutBuilder /> : forbidden} />
      <Route path="/workout-schedules/:id" element={categoryAccess ?
        <WorkoutDetail editable={programEditor} actorId={staff.uid} admin={admin} /> : forbidden} />
      <Route path="/workout-schedules/:id/edit" element={programEditor ?
        <WorkoutDetail edit editable actorId={staff.uid} admin={admin} /> : forbidden} />
      <Route path="/exercises" element={categoryAccess ? <ExerciseLibrary editable={programEditor} /> : forbidden} />
      <Route path="/workout-assignments" element={memberAccess ? <WorkoutAssignments editable={admin} /> : forbidden} />
      <Route path="/meal-plans" element={categoryAccess ? <MealPlans editable={programEditor} /> : forbidden} />
      <Route path="/meal-plans/new" element={programEditor ? <MealBuilder /> : forbidden} />
      <Route path="/meal-plans/:id" element={categoryAccess ? <MealDetail editable={programEditor} actorId={staff.uid} admin={admin} /> : forbidden} />
      <Route path="/meal-plans/:id/edit" element={programEditor ? <MealDetail edit editable actorId={staff.uid} admin={admin} /> : forbidden} />
      <Route path="/foods" element={categoryAccess ? <FoodLibrary editable={programEditor} /> : forbidden} />
      <Route path="/meal-plan-assignments" element={memberAccess ? <MealAssignments editable={admin} /> : forbidden} />
      <Route path="/products" element={stockAccess ? <Catalog key="products" kind="products" editable /> : forbidden} />
      <Route path="/product-categories" element={stockAccess ? <Catalog key="categories" kind="product-categories" editable={admin} /> : forbidden} />
      <Route path="/suppliers" element={stockAccess ? <Catalog key="suppliers" kind="suppliers" editable /> : forbidden} />
      <Route path="/suppliers/:id/purchases" element={stockAccess ? <SupplierPurchases /> : forbidden} />
      <Route path="/inventory/stock" element={stockAccess ? <StockPage /> : forbidden} />
      <Route path="/sales/new" element={stockAccess ? <PointOfSale /> : forbidden} />
      <Route path="/sales" element={stockAccess ? <SalesHistory /> : forbidden} />
      <Route path="/sales/:id" element={stockAccess ? <SaleDetail admin={admin} /> : forbidden} />
      <Route path="/attendance" element={memberAccess ? <Attendance admin={admin} /> : forbidden} />
      <Route path="/reports" element={!trainer ? <Reports role={staff.role} /> : forbidden} />
      <Route path="/notifications" element={<Notifications admin={admin} />} />
      <Route path="/settings" element={admin ? <SystemSettings /> : forbidden} />
      <Route path="/audit-logs" element={admin ? <AuditLog /> : forbidden} />
      <Route path="/" element={<Suspense fallback={<main className="content"><p role="status">Loading dashboard…</p></main>}>
        <Dashboard role={staff.role} />
      </Suspense>} />
      <Route path="*" element={<main className="content"><h1>Page unavailable</h1><Link to="/">Return to workspace</Link></main>} />
        </Routes>
        </Suspense>
      </div>
    </div>
  </>;
}

function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const cache = useQueryClient();
  useEffect(() => {
    if (!auth) return;
    return onIdTokenChanged(auth, (next) => {
      if (!next) cache.removeQueries();
      setUser(next);
    });
  }, [cache]);
  const profile = useQuery({
    queryKey: ['staff', user?.uid],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<{ data: Staff }>('/auth/me')).data.data,
    retry: false,
  });
  if (!auth) return <main className="center"><p role="alert">Firebase authentication is missing or misconfigured.</p></main>;
  if (user === undefined || (user && profile.isPending)) return <main className="center"><p role="status">Checking session…</p></main>;
  if (!user) return <Suspense fallback={<main className="center"><p role="status">Loading sign-in…</p></main>}><Routes>
    <Route path="/login" element={<Login />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes></Suspense>;
  if (profile.isError || !profile.data) {
    const status = isAxiosError(profile.error) ? profile.error.response?.status : undefined;
    return <main className="center"><section className="panel" role="alert">
      <h1>{status === 403 ? 'Access denied' : 'Session unavailable'}</h1>
      <p>{status === 403 ? 'An active FitCore staff account is required.' : 'FitCore could not verify your staff session.'}</p>
      <div className="actions">
        {status !== 403 && <button onClick={() => void profile.refetch()}>Retry</button>}
        <button onClick={() => auth && void signOut(auth)}>Sign out</button>
      </div>
    </section></main>;
  }
  return <Workspace staff={profile.data} />;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary><QueryClientProvider client={queryClient}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></ErrorBoundary>,
);
