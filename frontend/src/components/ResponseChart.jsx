import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

function timeLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function ResponseChart({ history }) {
  const data = [...history].reverse().map((item) => ({
    time: item.checkedAt,
    response: Number(item.responseTimeMs) || 0,
    status: item.status,
  }));

  return <div className="chart-wrap">
    {data.length ? <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 2, left: -15 }}>
        <CartesianGrid stroke="#edf0f5" vertical={false} />
        <XAxis dataKey="time" tickFormatter={timeLabel} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: '#8a94a5', fontSize: 11 }} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: '#8a94a5', fontSize: 11 }} width={43} tickFormatter={(value) => `${value} ms`} />
        <Tooltip labelFormatter={(value) => new Date(value).toLocaleString()} formatter={(value, _name, item) => [`${Math.round(value)} ms`, item.payload.status === 'up' ? 'Response time' : 'Response time · failed']} contentStyle={{ border: '1px solid #e8ebf1', borderRadius: 10, boxShadow: '0 8px 24px #1e293b12', fontSize: 12 }} />
        <Line type="monotone" dataKey="response" stroke="#4263eb" strokeWidth={2.5} dot={{ r: 3, fill: '#4263eb', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer> : <div className="chart-empty"><span className="chart-empty-line" /><strong>Waiting for monitoring data</strong><span>Response times will appear after the first health check.</span></div>}
  </div>;
}
