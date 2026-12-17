import { ToastProvider } from './toasts';
import { isAxiosError } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Activity, Boxes, ChevronDown, ClipboardList, Dumbbell, LayoutDashboard, Menu, Moon, Settings2, ShoppingBag, Sun, Users, Wallet, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { appName } from './config';
import { AuditLog, GlobalSearch, NotificationDropdown, Notifications, SystemSettings } from './settings';
import { requestError, useGymSettings } from './api-ui';
import { PrivateImage } from './media';
import { ErrorBoundary } from './error-boundary';
import { Button } from './components/ui/button';
import './styles.css';

const Dashboard = lazy(() => import('./dashboard').then((module) => ({ default: module.Dashboard })));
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

const queryClient = new QueryClient({ defaultOptions: { queries: {
  retry: (attempt, error) => {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    return attempt < 1 && (status === undefined || status >= 500);
  },
} } });
const pageNames: Record<string, string> = {
  '/': 'Dashboard', '/members': 'Members', '/users': 'Staff Directory',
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

const navigation = [
  { label: 'People', icon: Users, paths: ['/members', '/attendance', '/age-categories'] },
  { label: 'Memberships & billing', icon: Wallet, paths: ['/memberships', '/membership-plans', '/payments', '/payment-categories'] },
  { label: 'Training & nutrition', icon: ClipboardList, paths: ['/workout-schedules', '/exercises', '/workout-assignments', '/meal-plans', '/foods', '/meal-plan-assignments'] },
  { label: 'Inventory', icon: Boxes, paths: ['/products', '/inventory/stock', '/suppliers', '/product-categories'] },
  { label: 'Sales', icon: ShoppingBag, paths: ['/sales/new', '/sales'] },
  { label: 'Administration', icon: Settings2, paths: ['/users', '/notifications', '/audit-logs', '/settings'] },
];

function Workspace() {
  const [theme, setTheme] = useState(() => localStorage.getItem('fitcore-theme'));
  const [menu, setMenu] = useState(false);
  const reduceMotion = useReducedMotion();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  const pageContent = useRef<HTMLDivElement>(null);
  const menuFocus = useRef<'trigger' | 'content' | null>(null);
  const gym = useGymSettings();
  const light = (theme ?? gym.data?.defaultTheme) === 'light';
  const { pathname } = useLocation();
  const gymName = String(gym.data?.gymName ?? appName);
  const parent = Object.keys(pageNames).sort((a, b) => b.length - a.length).find((path) => pathname === path || pathname.startsWith(path + '/'));
  const currentPage = pageNames[parent ?? ''];
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
  }, [light]);
  useEffect(() => {
    if (!menu) {
      if (menuFocus.current === 'trigger') menuToggle.current?.focus();
      if (menuFocus.current === 'content') pageContent.current?.focus();
      menuFocus.current = null;
      return;
    }
    menuClose.current?.focus();
    const desktop = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (desktop.matches) setMenu(false); };
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        menuFocus.current = 'trigger';
        setMenu(false);
      }
    };
    desktop.addEventListener('change', resize);
    window.addEventListener('keydown', close);
    return () => {
      desktop.removeEventListener('change', resize);
      window.removeEventListener('keydown', close);
    };
  }, [menu]);
  const closeMenu = () => {
    menuFocus.current = 'trigger';
    setMenu(false);
  };
  return <div className="workspace-layout" data-menu={menu ? 'open' : 'closed'}>
      <AnimatePresence>
        {menu && <motion.div className="nav-scrim" aria-hidden="true" onClick={closeMenu}
          initial={{ opacity: reduceMotion ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }} />}
      </AnimatePresence>
      <a className="skip-link" href="#workspace-content" inert={menu}>Skip to content</a>
      <motion.nav id="workspace-nav" className="workspace-nav" aria-label="Workspace"
        initial={false}
        animate={{ x: menu && !reduceMotion ? [-20, 0] : 0 }}
        transition={{ duration: menu && !reduceMotion ? 0.2 : 0, ease: 'easeOut' }}
        onClick={(event) => {
          if (menu && event.target instanceof Element && event.target.closest('a')) {
            menuFocus.current = 'content';
            setMenu(false);
          }
        }}>
        <Link className="brand" to="/">
          <span className="brand-mark">{gym.data?.hasLogo
            ? <PrivateImage route="/settings/logo" alt="" width={28} className="brand-logo" /> : <Dumbbell size={22} aria-hidden="true" />}</span>
          <span>{gymName}</span>
        </Link>
        <Button variant="outline" type="button" className="nav-close" ref={menuClose} onClick={closeMenu} aria-label="Close navigation"><X size={20} aria-hidden="true" /></Button>
        <NavLink className="nav-root" end to="/"><LayoutDashboard size={18} aria-hidden="true" />Dashboard</NavLink>
        {navigation.map(({ label, icon: Icon, paths }) => <details key={label} className="nav-group" data-current={paths.includes(parent ?? '') || undefined} open={paths.includes(parent ?? '') || undefined}>
          <summary><Icon size={18} aria-hidden="true" /><span>{label}</span><ChevronDown size={14} className="nav-chevron" aria-hidden="true" /></summary>
          <div>{paths.map((path) => <NavLink key={path} end={path === '/sales'} to={path}>{pageNames[path]}</NavLink>)}</div>
        </details>)}
        <NavLink className="nav-root" to="/reports"><Activity size={18} aria-hidden="true" />Reports</NavLink>
      </motion.nav>
      <div className="workspace-body" inert={menu}>
        <header className="workspace-header">
          <div className="actions">
            <Button variant="outline" className="nav-toggle" ref={menuToggle} onClick={() => setMenu(true)} aria-controls="workspace-nav" aria-expanded={menu} aria-label="Toggle navigation">
              <Menu size={20} aria-hidden="true" />
            </Button>
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <Link to="/">{gymName}</Link>{currentPage && <span aria-current="page">{currentPage}</span>}
            </nav>
          </div>
          <div className="actions">
            <GlobalSearch members products />
            <NotificationDropdown />
            <Button variant="outline" size="icon" onClick={() => {
              const next = light ? 'dark' : 'light';
              setTheme(next);
              localStorage.setItem('fitcore-theme', next);
            }} aria-label={light ? 'Use dark theme' : 'Use light theme'}>
              {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
            </Button>
          </div>
        </header>
        {gym.isError && <div className="connection-notice" role="alert">
          <div><strong>Workspace connection unavailable</strong><p>{requestError(gym.error)}</p></div>
          <Button variant="outline" disabled={gym.isFetching} onClick={() => { void queryClient.refetchQueries({ type: 'active' }); }}>Retry connection</Button>
        </div>}
        <div id="workspace-content" ref={pageContent} tabIndex={-1}>
        <Suspense fallback={<main className="content"><p role="status">Loading page…</p></main>}>
        <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/users" element={<StaffDirectory />} />
      <Route path="/members" element={<Members />} />
      <Route path="/members/new" element={<AddMember />} />
      <Route path="/members/:id" element={<MemberProfile allowHealth />} />
      <Route path="/members/:id/edit" element={<MemberProfile edit />} />
      <Route path="/age-categories" element={<Categories key="age" kind="age" editable />} />
      <Route path="/payment-categories" element={<Categories key="payment" kind="payment" editable />} />
      <Route path="/membership-plans" element={<MembershipPlans admin />} />
      <Route path="/memberships" element={<Memberships />} />
      <Route path="/payments" element={<Payments />} />
      <Route path="/payments/:id" element={<PaymentReceipt admin />} />
      <Route path="/workout-schedules" element={<Workouts editable />} />
      <Route path="/workout-schedules/new" element={<WorkoutBuilder />} />
      <Route path="/workout-schedules/:id" element={<WorkoutDetail editable actorId="local-workspace" admin />} />
      <Route path="/workout-schedules/:id/edit" element={<WorkoutDetail edit editable actorId="local-workspace" admin />} />
      <Route path="/exercises" element={<ExerciseLibrary editable />} />
      <Route path="/workout-assignments" element={<WorkoutAssignments editable />} />
      <Route path="/meal-plans" element={<MealPlans editable />} />
      <Route path="/meal-plans/new" element={<MealBuilder />} />
      <Route path="/meal-plans/:id" element={<MealDetail editable actorId="local-workspace" admin />} />
      <Route path="/meal-plans/:id/edit" element={<MealDetail edit editable actorId="local-workspace" admin />} />
      <Route path="/foods" element={<FoodLibrary editable />} />
      <Route path="/meal-plan-assignments" element={<MealAssignments editable />} />
      <Route path="/products" element={<Catalog key="products" kind="products" editable />} />
      <Route path="/product-categories" element={<Catalog key="categories" kind="product-categories" editable />} />
      <Route path="/suppliers" element={<Catalog key="suppliers" kind="suppliers" editable />} />
      <Route path="/suppliers/:id/purchases" element={<SupplierPurchases />} />
      <Route path="/inventory/stock" element={<StockPage />} />
      <Route path="/sales/new" element={<PointOfSale />} />
      <Route path="/sales" element={<SalesHistory />} />
      <Route path="/sales/:id" element={<SaleDetail admin />} />
      <Route path="/attendance" element={<Attendance admin />} />
      <Route path="/reports" element={<Reports role="administrator" />} />
      <Route path="/notifications" element={<Notifications admin />} />
      <Route path="/settings" element={<SystemSettings />} />
      <Route path="/audit-logs" element={<AuditLog />} />
      <Route path="/" element={<Suspense fallback={<main className="content"><p role="status">Loading dashboard…</p></main>}>
        <Dashboard role="administrator" />
      </Suspense>} />
      <Route path="*" element={<main className="content"><h1>Page unavailable</h1><Link to="/">Return to workspace</Link></main>} />
        </Routes>
        </Suspense>
        </div>
      </div>
    </div>;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary><QueryClientProvider client={queryClient}><ToastProvider><BrowserRouter><Workspace /></BrowserRouter></ToastProvider></QueryClientProvider></ErrorBoundary>,
);
