import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend } from 'recharts';
import { CHART_COLORS } from '../../../constants/index.js';
import { fmtMoney, fmtNum } from '../../../utils/format.jsx';

const axis = { stroke: '#94A3B8', fontSize: 11, tickLine: false, axisLine: false };
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : n);
const tip = { contentStyle: { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, boxShadow: '0 10px 30px rgba(15,23,42,.12)' } };

export const SalesArea = ({ data, x = 'date', y = 'sales' }) => (
  <ResponsiveContainer width="100%" height="100%">
    <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563EB" stopOpacity={0.18} /><stop offset="100%" stopColor="#2563EB" stopOpacity={0} /></linearGradient></defs>
      <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey={x} {...axis} tickFormatter={(v) => String(v).slice(-5)} minTickGap={24} />
      <YAxis {...axis} tickFormatter={short} width={42} />
      <Tooltip {...tip} formatter={(v) => [fmtMoney(v), 'Sales']} />
      <Area type="monotone" dataKey={y} stroke="#2563EB" strokeWidth={2} fill="url(#g1)" />
    </AreaChart>
  </ResponsiveContainer>
);

export const SalesBars = ({ data, x, y = 'sales', color = '#2563EB', name = 'Sales', money = true }) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey={x} {...axis} />
      <YAxis {...axis} tickFormatter={short} width={42} />
      <Tooltip {...tip} cursor={{ fill: '#F1F5F9' }} formatter={(v) => [money ? fmtMoney(v) : fmtNum(v), name]} />
      <Bar dataKey={y} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
    </BarChart>
  </ResponsiveContainer>
);

export const HBars = ({ data, label, value }) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
      <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
      <XAxis type="number" {...axis} tickFormatter={short} />
      <YAxis type="category" dataKey={label} {...axis} width={70} />
      <Tooltip {...tip} cursor={{ fill: '#F1F5F9' }} formatter={(v) => [fmtMoney(v), 'Revenue']} />
      <Bar dataKey={value} fill="#2563EB" radius={[0, 4, 4, 0]} maxBarSize={18} />
    </BarChart>
  </ResponsiveContainer>
);

export const Donut = ({ data, name, value, money = true }) => (
  <ResponsiveContainer width="100%" height="100%">
    <PieChart>
      <Pie data={data} dataKey={value} nameKey={name} innerRadius="55%" outerRadius="82%" paddingAngle={2} stroke="none">
        {data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
      </Pie>
      <Tooltip {...tip} formatter={(v) => (money ? fmtMoney(v) : fmtNum(v))} />
      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
    </PieChart>
  </ResponsiveContainer>
);
