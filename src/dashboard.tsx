import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, ChevronDown, CreditCard, Dumbbell, Package, RefreshCw, ShoppingBag, UserPlus, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router';
import { api } from './config';
import { displayDate, price, requestError, useBusinessDefaults, useGymSettings } from './api-ui';
import { Button } from './components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/ui/collapsible';
import { Card } from './components/ui/card';

const cards = [
  ['totalMembers', 'Total members', Users], ['activeMembers', 'Active members', Users], ['inactiveMembers', 'Inactive members', Users],
  ['newMembers', 'New members this month', Users], ['expiringMemberships', 'Expiring memberships', Dumbbell],
  ['expiredMemberships', 'Expired memberships', Dumbbell], ['todaysAttendance', "Today's attendance", Activity],
  ['todayMembershipIncomeMinor', "Today's membership income", CreditCard], ['monthMembershipIncomeMinor', 'Monthly membership income', CreditCard],
  ['todayProductSalesMinor', "Today's product sales", CreditCard], ['monthProductSalesMinor', 'Monthly product sales', CreditCard],
  ['totalCollectedMinor', 'Total collected revenue', CreditCard], ['outstandingMinor', 'Outstanding balances', CreditCard],
  ['inventoryProducts', 'Inventory products', Package], ['lowStockProducts', 'Low-stock products', Package], ['outOfStockProducts', 'Out of stock', Package],
] as const;
const primaryKeys = ['totalMembers', 'activeMembers', 'todaysAttendance', 'totalCollectedMinor'] as const;
const ticks = { fill: 'var(--muted)', fontSize: 12 };
const palette = Array.from({ length: 6 }, (_, index) => `var(--chart-${index + 1})`);
type ChartRow = Record<string, string | number>;
type Recent = Record<'members' | 'sales' | 'payments' | 'attendance' | 'lowStock' | 'memberships', (Record<string, string | number | boolean> & { id: string })[]>;

function useDashboard<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ['dashboard', path],
    queryFn: async () => (await api.get<{ data: T }>(`/dashboard/${path}`)).data.data,
    staleTime: 30_000,
    refetchOnMount: 'always',
    refetchInterval: 60_000,
    enabled,
  });
}

function Chart({ title, rows, x, keys, type = 'line', money = false }: {
  title: string; rows: ChartRow[]; x: string; keys: { key: string; name: string }[]; type?: 'line' | 'bar' | 'pie'; money?: boolean;
}) {
  const { currency } = useBusinessDefaults();
  const tooltip = <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
    itemStyle={{ color: 'var(--text)' }}
    formatter={(value) => money && typeof value === 'number' ? price(value, currency) : value} />;
  const axes = <><CartesianGrid stroke="var(--border)" vertical={false} />
    <XAxis dataKey={x} tick={ticks} tickLine={false} axisLine={false} /><YAxis tick={ticks} tickLine={false} axisLine={false} width={money ? 92 : 36} tickFormatter={money ? (value) => price(Number(value), currency) : undefined} />{tooltip}<Legend /></>;
  return <Card as="section" className="dashboard-chart"><h2>{title}</h2>
    {!rows.length ? <p>This chart updates automatically when matching activity is recorded.</p> : <figure className="chart-figure" aria-label={title}>
      <ResponsiveContainer width="100%" height={235}>
        {type === 'pie' ? <PieChart>{tooltip}<Legend /><Pie data={rows} nameKey={x} dataKey={keys[0].key} outerRadius={78} isAnimationActive={false}>
          {rows.map((row, index) => <Cell key={String(row[x])} fill={typeof row.color === 'string' ? row.color : palette[index % palette.length]} />)}
        </Pie></PieChart> : type === 'bar' ? <BarChart data={rows}>{axes}
          {keys.map(({ key, name }, index) => <Bar key={key} name={name} dataKey={key} fill={palette[index]} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
        </BarChart> : <LineChart data={rows}>{axes}
          {keys.map(({ key, name }, index) => <Line key={key} name={name} dataKey={key} stroke={palette[index]} strokeWidth={3} type="monotone" isAnimationActive={false} />)}
        </LineChart>}
      </ResponsiveContainer>
    </figure>}
  </Card>;
}

function ActivityList({ heading, rows, item, empty }: { empty: [string, string]; heading: string; rows: Record<string, string | number | boolean>[]; item: (row: Record<string, string | number | boolean>) => { label: string; value: string; link?: string } }) {
  return <Card as="section" className="dashboard-activity"><h3>{heading}</h3>
    {rows.length ? <ul>{rows.map((row) => {
      const { label, value, link } = item(row);
      return <li key={String(row.id)}>{link ? <Link to={link}>{label}</Link> : <strong>{label}</strong>}<span>{value}</span></li>;
    })}</ul> : <p><Link to={empty[0]}>{empty[1]}</Link></p>}
  </Card>;
}

export function Dashboard({ role }: { role: string }) {
  const reduceMotion = useReducedMotion();
  const { currency, dateFormat } = useBusinessDefaults();
  const settings = useGymSettings();
  const members = ['administrator', 'receptionist'].includes(role);
  const products = ['administrator', 'cashier'].includes(role);
  const summary = useDashboard<Record<string, number | string>>('summary');
  const revenue = useDashboard<ChartRow[]>('revenue', members || products);
  const growth = useDashboard<ChartRow[]>('member-growth', role !== 'cashier');
  const attendance = useDashboard<ChartRow[]>('attendance', members);
  const distribution = useDashboard<{ age: ChartRow[]; plans: ChartRow[] }>('distributions', members);
  const sales = useDashboard<ChartRow[]>('best-sellers', products);
  const recent = useDashboard<Recent>('recent-activities', members || products);
  const sources = [summary, revenue, growth, attendance, distribution, sales, recent];
  const recentRows = recent.data;
  const fetching = sources.some((source) => source.isFetching);
  const failed = sources.find((source) => source.isError);
  const stat = ([key, label, Icon]: typeof cards[number]) => {
    const value = summary.data?.[key];
    return typeof value === 'number' && <div key={key} className="stat-card">
      <div><span>{label}</span><span className="metric-icon"><Icon size={18} aria-hidden="true" /></span></div>
      <strong>{key.endsWith('Minor') ? price(value, currency) : value.toLocaleString()}</strong>
    </div>;
  };
  return <main className="content dashboard">
    <section className="dashboard-hero" aria-labelledby="dashboard-title">
      <motion.div className="hero-inner"
        initial={reduceMotion ? false : { y: 8, opacity: 0.85 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}>
        <h1 id="dashboard-title">Dashboard</h1>
        <p>Manage memberships, check-ins, and sales.</p>
        <nav className="quick-actions" aria-label="Quick actions">
          {members && <Button asChild><Link to="/members/new"><UserPlus size={17} aria-hidden="true" />Add member</Link></Button>}
          {members && <Button asChild variant="outline"><Link to="/attendance"><Activity size={17} aria-hidden="true" />Check in</Link></Button>}
          {products && <Button asChild variant={members ? 'outline' : 'default'}><Link to="/sales/new"><ShoppingBag size={17} aria-hidden="true" />New sale</Link></Button>}
        </nav>
      </motion.div>
    </section>
    <div className="dashboard-section-heading">
      <div>
        <h2 id="overview-title">At a glance</h2>
        {typeof summary.data?.day === 'string' && <time dateTime={summary.data.day}>{displayDate(summary.data.day, dateFormat)}</time>}
      </div>
      <Button variant="outline" className="refresh-dashboard" disabled={fetching} onClick={() => {
        for (const source of sources) if (source.isEnabled) void source.refetch();
      }}><RefreshCw size={16} aria-hidden="true" />{fetching ? 'Refreshing' : 'Refresh'}</Button>
    </div>
    {failed && !summary.data && !settings.isError && <p className="panel dashboard-error" role="alert">{requestError(failed.error)}</p>}
    {summary.isPending && <div className="stat-grid" role="status" aria-label="Loading dashboard">
      {primaryKeys.map((key) => <div className="stat-card skeleton" key={key} />)}
    </div>}
    {summary.data && <section className="stat-grid" aria-labelledby="overview-title">
      {primaryKeys.map((key) => cards.find((card) => card[0] === key)!).map(stat)}
    </section>}
    {failed && summary.data && <p className="panel dashboard-error" role="alert">Some dashboard data is unavailable. {requestError(failed.error)}</p>}
    <div className="dashboard-charts dashboard-leading">
      {revenue.data && <Chart title="Monthly collected revenue" rows={revenue.data} x="month" money
        keys={[{ key: 'combinedCollectedMinor', name: 'Collected' }]} />}
      {attendance.data && <Chart title="Daily attendance" rows={attendance.data} x="day" type="bar" keys={[{ key: 'count', name: 'Check-ins' }]} />}
    </div>
    {summary.data && <Collapsible className="panel dashboard-more">
      <CollapsibleTrigger>More gym metrics <ChevronDown size={17} aria-hidden="true" /></CollapsibleTrigger>
      <CollapsibleContent>
        <section className="stat-grid" aria-label="Additional gym metrics">{cards.filter(([key]) => !primaryKeys.some((primary) => key === primary)).map(stat)}</section>
      </CollapsibleContent>
    </Collapsible>}
    <div className="dashboard-charts">
      {revenue.data && members && products && <Chart title="Membership income and product sales" rows={revenue.data} x="month" money type="bar"
        keys={[{ key: 'membershipIncomeMinor', name: 'Memberships' }, { key: 'productCollectedMinor', name: 'Products' }]} />}
      {growth.data && <Chart title="Member registrations" rows={growth.data} x="month" keys={[{ key: 'count', name: 'Registrations' }]} />}
      {distribution.data && <Chart title="Membership plan distribution" rows={distribution.data.plans} x="name" type="pie" keys={[{ key: 'count', name: 'Memberships' }]} />}
      {distribution.data && <Chart title="Age category distribution" rows={distribution.data.age} x="name" type="pie" keys={[{ key: 'count', name: 'Members' }]} />}
      {revenue.data && products && <Chart title="Product collections by month" rows={revenue.data} x="month" money type="bar" keys={[{ key: 'productCollectedMinor', name: 'Collections' }]} />}
      {sales.data && <Chart title="Best-selling products this month" rows={sales.data} x="name" type="bar" keys={[{ key: 'quantity', name: 'Units' }]} />}
    </div>
    {recentRows && <section aria-labelledby="recent-activity-title">
      <div className="dashboard-section-heading"><h2 id="recent-activity-title">Recent activity</h2></div>
      <div className="dashboard-charts">
      {members && <ActivityList heading="Recent member registrations" empty={['/members/new', 'Register a member']} rows={recentRows.members}
        item={(row) => ({ label: `${row.firstName} ${row.lastName}`, value: String(row.reference), link: `/members/${row.id}` })} />}
      {members && <ActivityList heading="Recent payments" empty={['/memberships', 'Record a membership payment']} rows={recentRows.payments}
        item={(row) => ({ label: String(row.memberName), value: price(Number(row.amountMinor), String(row.currency)), link: `/payments/${row.id}` })} />}
      {members && <ActivityList heading="Upcoming membership expirations" empty={['/memberships', 'No upcoming expirations. Review memberships']} rows={recentRows.memberships}
        item={(row) => ({ label: String(row.memberName), value: String(row.endDate), link: `/members/${row.memberId}` })} />}
      {members && <ActivityList heading="Today's attendance" empty={['/attendance', 'Check in a member']} rows={recentRows.attendance}
        item={(row) => ({ label: String(row.memberName), value: row.isOpen ? 'Checked in' : 'Checked out', link: '/attendance' })} />}
      {products && <ActivityList heading="Low-stock alerts" empty={['/inventory/stock', 'No low-stock alerts. Review stock']} rows={recentRows.lowStock}
        item={(row) => ({ label: String(row.name), value: `${row.quantity} in stock`, link: `/inventory/stock?product=${row.id}` })} />}
      {products && <ActivityList heading="Recent sales" empty={['/sales/new', 'Start a sale']} rows={recentRows.sales}
        item={(row) => ({ label: String(row.invoiceNumber), value: price(Number(row.totalMinor), String(row.currency)), link: `/sales/${row.id}` })} />}
      </div>
    </section>}
  </main>;
}
