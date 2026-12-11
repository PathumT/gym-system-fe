import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowUpRight, CreditCard, Dumbbell, Package, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router';
import { api } from './config';
import { displayDate, price, requestError as inventoryError, useBusinessDefaults } from './api-ui';

const cards = [
  ['totalMembers', 'Total members', Users], ['activeMembers', 'Active members', Users], ['inactiveMembers', 'Inactive members', Users],
  ['newMembers', 'New members this month', Users], ['expiringMemberships', 'Expiring memberships', Dumbbell],
  ['expiredMemberships', 'Expired memberships', Dumbbell], ['todaysAttendance', "Today's attendance", Activity],
  ['todayMembershipIncomeMinor', "Today's membership income", CreditCard], ['monthMembershipIncomeMinor', 'Monthly membership income', CreditCard],
  ['todayProductSalesMinor', "Today's product sales", CreditCard], ['monthProductSalesMinor', 'Monthly product sales', CreditCard],
  ['totalCollectedMinor', 'Total collected revenue', CreditCard], ['outstandingMinor', 'Outstanding balances', CreditCard],
  ['inventoryProducts', 'Inventory products', Package], ['lowStockProducts', 'Low-stock products', Package], ['outOfStockProducts', 'Out of stock', Package],
] as const;
const ticks = { fill: 'var(--muted)', fontSize: 11 };
const palette = ['#a3e635', '#38bdf8', '#f59e0b', '#a78bfa', '#22c55e', '#fb7185'];
type ChartRow = Record<string, string | number>;
type Recent = Record<'members' | 'sales' | 'payments' | 'attendance' | 'lowStock' | 'memberships', (Record<string, string | number | boolean> & { id: string })[]>;

function useDashboard<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ['dashboard', path],
    queryFn: async () => (await api.get<{ data: T }>(`/dashboard/${path}`)).data.data,
    staleTime: 30_000,
    refetchInterval: 60_000,
    enabled,
  });
}

function Chart({ title, rows, x, keys, type = 'line', money = false }: {
  title: string; rows: ChartRow[]; x: string; keys: { key: string; name: string }[]; type?: 'line' | 'bar' | 'pie'; money?: boolean;
}) {
  const { currency } = useBusinessDefaults();
  const tooltip = <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
    formatter={(value) => money && typeof value === 'number' ? price(value, currency) : value} />;
  const axes = <><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
    <XAxis dataKey={x} tick={ticks} /><YAxis tick={ticks} tickFormatter={money ? (value) => price(Number(value), currency) : undefined} />{tooltip}<Legend /></>;
  return <section className="panel dashboard-chart"><h2>{title}</h2>
    {!rows.length ? <p>No records to chart.</p> : <figure className="chart-figure" aria-label={title}>
      <ResponsiveContainer width="100%" height={235}>
        {type === 'pie' ? <PieChart>{tooltip}<Legend /><Pie data={rows} nameKey={x} dataKey={keys[0].key} outerRadius={78}>
          {rows.map((row, index) => <Cell key={String(row[x])} fill={typeof row.color === 'string' ? row.color : palette[index % palette.length]} />)}
        </Pie></PieChart> : type === 'bar' ? <BarChart data={rows}>{axes}
          {keys.map(({ key, name }, index) => <Bar key={key} name={name} dataKey={key} fill={palette[index]} radius={[4, 4, 0, 0]} />)}
        </BarChart> : <LineChart data={rows}>{axes}
          {keys.map(({ key, name }, index) => <Line key={key} name={name} dataKey={key} stroke={palette[index]} strokeWidth={3} type="monotone" />)}
        </LineChart>}
      </ResponsiveContainer>
    </figure>}
  </section>;
}

function ActivityList({ heading, rows, item }: { heading: string; rows: Record<string, string | number | boolean>[]; item: (row: Record<string, string | number | boolean>) => { label: string; value: string; link?: string } }) {
  return <section className="panel dashboard-activity"><h2>{heading}</h2>
    {rows.length ? <ul>{rows.map((row) => {
      const { label, value, link } = item(row);
      return <li key={String(row.id)}>{link ? <Link to={link}>{label}</Link> : <strong>{label}</strong>}<span>{value}</span></li>;
    })}</ul> : <p>No recent records.</p>}
  </section>;
}

export function Dashboard({ role }: { role: string }) {
  const { currency, dateFormat } = useBusinessDefaults();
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
  const quickActions = [
    ...(members ? [['Add member', '/members/new'], ['Record payment', '/memberships']] : []),
    ...(role === 'administrator' || role === 'trainer' ? [['Create workout schedule', '/workout-schedules/new'], ['Create meal plan', '/meal-plans/new']] : []),
    ...(products ? [['Add stock', '/inventory/stock'], ['New sale', '/sales/new']] : []),
  ];
  return <main className="content dashboard">
    <div className="page-heading"><div><h1>Dashboard</h1>{typeof summary.data?.day === 'string' && <p>{displayDate(summary.data.day, dateFormat)}</p>}</div>
      <button onClick={() => { for (const source of sources) if (source.fetchStatus !== 'fetching' && !source.isPending) void source.refetch(); }}>Refresh</button>
    </div>
    {quickActions.length > 0 && <nav className="quick-actions" aria-label="Quick actions">{quickActions.map(([label, path]) =>
      <Link className="button" to={path} key={path}>{label}<ArrowUpRight size={15} aria-hidden="true" /></Link>)}</nav>}
    {summary.isPending && <div className="stat-grid" role="status" aria-label="Loading dashboard">
      {[0, 1, 2, 3].map((index) => <div className="panel skeleton" key={index} />)}
    </div>}
    {sources.some((source) => source.isError) && <p role="alert">{inventoryError(sources.find((source) => source.isError)?.error)}</p>}
    {summary.data && <section className="stat-grid" aria-label="Gym statistics">{cards.map(([key, label, Icon]) => {
      const value = summary.data[key];
      return typeof value === 'number' && <div key={key} className="panel stat-card">
        <div><span>{label}</span><Icon size={18} aria-hidden="true" /></div><strong>{key.endsWith('Minor') ? price(value, currency) : value.toLocaleString()}</strong>
      </div>;
    })}</section>}
    <div className="dashboard-charts">
      {revenue.data && <Chart title="Monthly collected revenue" rows={revenue.data} x="month" money
        keys={[{ key: 'combinedCollectedMinor', name: 'Collected' }]} />}
      {revenue.data && members && products && <Chart title="Membership income and product sales" rows={revenue.data} x="month" money type="bar"
        keys={[{ key: 'membershipIncomeMinor', name: 'Memberships' }, { key: 'productCollectedMinor', name: 'Products' }]} />}
      {growth.data && <Chart title="Member registrations" rows={growth.data} x="month" keys={[{ key: 'count', name: 'Registrations' }]} />}
      {attendance.data && <Chart title="Daily attendance" rows={attendance.data} x="day" type="bar" keys={[{ key: 'count', name: 'Check-ins' }]} />}
      {distribution.data && <Chart title="Membership plan distribution" rows={distribution.data.plans} x="name" type="pie" keys={[{ key: 'count', name: 'Memberships' }]} />}
      {distribution.data && <Chart title="Age category distribution" rows={distribution.data.age} x="name" type="pie" keys={[{ key: 'count', name: 'Members' }]} />}
      {revenue.data && products && <Chart title="Product collections by month" rows={revenue.data} x="month" money type="bar" keys={[{ key: 'productCollectedMinor', name: 'Collections' }]} />}
      {sales.data && <Chart title="Best-selling products this month" rows={sales.data} x="name" type="bar" keys={[{ key: 'quantity', name: 'Units' }]} />}
    </div>
    {recentRows && <div className="dashboard-charts">
      {members && <ActivityList heading="Recent member registrations" rows={recentRows.members}
        item={(row) => ({ label: `${row.firstName} ${row.lastName}`, value: String(row.reference), link: `/members/${row.id}` })} />}
      {members && <ActivityList heading="Recent payments" rows={recentRows.payments}
        item={(row) => ({ label: String(row.memberName), value: price(Number(row.amountMinor), String(row.currency)), link: `/payments/${row.id}` })} />}
      {members && <ActivityList heading="Upcoming membership expirations" rows={recentRows.memberships}
        item={(row) => ({ label: String(row.memberName), value: String(row.endDate), link: `/members/${row.memberId}` })} />}
      {members && <ActivityList heading="Today's attendance" rows={recentRows.attendance}
        item={(row) => ({ label: String(row.memberName), value: row.isOpen ? 'Checked in' : 'Checked out', link: '/attendance' })} />}
      {products && <ActivityList heading="Low-stock alerts" rows={recentRows.lowStock}
        item={(row) => ({ label: String(row.name), value: `${row.quantity} in stock`, link: `/inventory/stock?product=${row.id}` })} />}
      {products && <ActivityList heading="Recent sales" rows={recentRows.sales}
        item={(row) => ({ label: String(row.invoiceNumber), value: price(Number(row.totalMinor), String(row.currency)), link: `/sales/${row.id}` })} />}
    </div>}
  </main>;
}
