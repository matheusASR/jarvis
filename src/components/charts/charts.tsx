import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Empty } from '../shared/ui';

const palette = ['#7ba7ff', '#6edab8', '#b49bff', '#f4c481'];
const tip = { background: '#18263e', border: '1px solid #354969', borderRadius: 9, color: '#edf3ff' };
const tick = { fill: '#a5b8d5', fontSize: 11 };
export function TrendChart({
  data,
  series,
  display = String,
  bars = false,
}: {
  data: object[];
  series: { key: string; label: string }[];
  display?: (value: number) => string;
  bars?: boolean;
}) {
  if (!data.length) return <Empty title="No records in this period" />;
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#283750" strokeDasharray="4 4" />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={tick} tickMargin={7} />
      <YAxis tickFormatter={display} tickLine={false} axisLine={false} tick={tick} width={60} />
      <Tooltip contentStyle={tip} formatter={(value) => display(Number(value))} />
      {series.length > 1 && <Legend />}
    </>
  );
  return (
    <div className="standard-chart">
      <ResponsiveContainer width="100%" height="100%">
        {bars ? (
          <BarChart accessibilityLayer data={data} margin={{ right: 8, top: 8 }}>
            {axes}
            {series.map((item, index) => (
              <Bar
                key={item.key}
                dataKey={item.key}
                name={item.label}
                fill={palette[index]}
                radius={[4, 4, 0, 0]}
                animationDuration={350}
              />
            ))}
          </BarChart>
        ) : (
          <LineChart accessibilityLayer data={data} margin={{ right: 12, top: 8 }}>
            {axes}
            {series.map((item, index) => (
              <Line
                key={item.key}
                dataKey={item.key}
                name={item.label}
                stroke={palette[index]}
                strokeWidth={2.5}
                dot={data.length <= 8}
                animationDuration={350}
                type="monotone"
              />
            ))}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
export function SpendingChart({
  data,
  display,
}: {
  data: { id: string; name: string; color: string; amount: number }[];
  display: (value: number) => string;
}) {
  const total = data.reduce((sum, row) => sum + row.amount, 0);
  if (!total)
    return (
      <Empty title="No expenses this month">
        Expense categories will appear here when you add transactions.
      </Empty>
    );
  return (
    <div className="donut-layout">
      <div className="standard-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="name"
              innerRadius="64%"
              outerRadius="89%"
              stroke="#111b2d"
              strokeWidth={3}
              paddingAngle={1}
              animationDuration={350}
            >
              {data.map((item) => (
                <Cell key={item.id} fill={item.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tip}
              itemStyle={{ color: '#edf3ff' }}
              formatter={(amount, label) => [
                display(Number(amount)) + ' · ' + Math.round((Number(amount) / total) * 100) + '%',
                label,
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center" aria-hidden="true">
          <small>Total spent</small>
          <strong>{display(total)}</strong>
        </div>
      </div>
      <ul className="chart-legend" role="list" aria-label="Spending categories">
        {data.map((item) => (
          <li key={item.id}>
            <span style={{ background: item.color }} />
            <span>{item.name}</span>
            <strong>{display(item.amount)}</strong>
            <small>{Math.round((item.amount / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
