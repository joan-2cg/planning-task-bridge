import React from 'react';
import { motion } from 'framer-motion';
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
    <motion.div
      whileHover={{ y: -5, boxShadow: '0 20px 40px -15px rgba(0,0,0,0.1)' }}
      className="group relative bg-white p-7 rounded-[1.75rem] border border-slate-200/60 shadow-sm transition-all duration-300 overflow-hidden"
    >
      {/* Decorative Background Glow */}
      <div className={`absolute -right-8 -top-8 w-24 h-24 rounded-full blur-3xl opacity-0 group-hover:opacity-20 transition-opacity duration-500 ${bg}`} />

      <div className="flex items-center justify-between mb-6">
        <div className={`p-4 ${bg} ${color} rounded-2xl shadow-sm transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3`}>
          <Icon size={26} strokeWidth={2.5} />
        </div>
        {trend && (
          <motion.div 
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center text-emerald-600 text-[10px] font-black uppercase tracking-widest bg-emerald-50 px-3 py-1.5 rounded-full ring-1 ring-emerald-100 shadow-sm"
          >
            <TrendingUp size={12} className="mr-1.5" />
            {trend}
          </motion.div>
        )}
      </div>
      
      <div className="relative">
        <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.15em] mb-1.5">{label}</p>
        <p className="text-4xl font-black text-slate-900 tracking-tighter leading-tight">
          {value}
        </p>
      </div>

      {/* Progress Decor Line */}
      <div className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-transparent via-blue-500/20 to-transparent w-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
    </motion.div>
  );
};

export default StatCard;
