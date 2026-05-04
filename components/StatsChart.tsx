import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Caption } from '../types';

interface StatsChartProps {
  captions: Caption[];
}

const StatsChart: React.FC<StatsChartProps> = ({ captions }) => {
  if (captions.length === 0) return null;

  // Prepare data for chart: Map confidence over time
  const data = captions.map((c) => ({
    time: formatShortTime(c.start),
    confidence: (c.confidence || 0) * 100,
    text: c.text.substring(0, 20) + '...',
  }));

  return (
    <div className="h-48 w-full mt-6 bg-slate-900/50 border border-slate-800 rounded-xl p-4">
      <h3 className="text-sm font-medium text-slate-400 mb-4">AI Confidence Analysis</h3>
      <div className="h-32 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id="colorConf" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis 
                dataKey="time" 
                stroke="#475569" 
                tick={{fontSize: 10}} 
                interval="preserveStartEnd"
            />
            <YAxis stroke="#475569" tick={{fontSize: 10}} domain={[0, 100]} />
            <Tooltip
              contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
              itemStyle={{ color: '#818cf8' }}
            />
            <Area
              type="monotone"
              dataKey="confidence"
              stroke="#6366f1"
              fillOpacity={1}
              fill="url(#colorConf)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

const formatShortTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export default StatsChart;