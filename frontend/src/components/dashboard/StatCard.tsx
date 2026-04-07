import React from 'react';
import { LucideIcon, TrendingUp } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  color: string;
  bg: string;
  trend?: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, icon: Icon, color, bg, trend }) => {
  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3 ${bg} ${color} rounded-xl`}>
          <Icon size={24} />
        </div>
        {trend && (
          <div className="flex items-center text-emerald-600 text-xs font-bold bg-emerald-50 px-2 py-1 rounded-lg">
            <TrendingUp size={12} className="mr-1" />
            {trend}
          </div>
        )}
      </div>
      <p className="text-sm font-bold text-slate-500 uppercase tracking-wider">{label}</p>
      <p className="text-4xl font-black text-slate-900 mt-1">{value}</p>
    </div>
  );
};

export default StatCard;
