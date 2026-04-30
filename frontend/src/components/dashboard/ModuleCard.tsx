import React from 'react';
import { motion } from 'framer-motion';
import { Layout, ChevronRight, TrendingUp, CheckCircle2, ListTodo, Layers } from 'lucide-react';
import { PlaneModule } from '../../api/plane';
import ProgressBar from './ProgressBar';

interface ModuleCardProps {
  module: PlaneModule;
  index?: number;
  onClick?: () => void;
}

const ModuleCard: React.FC<ModuleCardProps> = ({ module, index = 0, onClick }) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.05 }}
      whileHover={{ 
        y: -10, 
        scale: 1.02,
        boxShadow: '0 40px 80px -20px rgba(0, 0, 0, 0.2), 0 0 30px rgba(59, 130, 246, 0.1)',
        borderColor: 'rgba(59, 130, 246, 0.5)'
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      className="group relative bg-white rounded-[2rem] border border-slate-100 p-6 cursor-pointer flex flex-col h-full overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.02)]"
    >
      {/* Premium Gradient Accent */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-medellin-blue/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      {/* Header Compact */}
      <div className="flex items-center justify-between mb-4">
        <div className="p-2.5 bg-slate-50 text-medellin-blue rounded-xl group-hover:bg-medellin-blue group-hover:text-white transition-all duration-500 shadow-sm">
          <Layers size={18} strokeWidth={2.5} />
        </div>
        
        <div className={`flex items-center px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest border transition-all duration-500 ${
          module.progressPercentage === 100 
            ? 'bg-emerald-50 text-emerald-600 border-emerald-100 group-hover:bg-emerald-500 group-hover:text-white' 
            : 'bg-amber-50 text-amber-600 border-amber-100 group-hover:bg-amber-500 group-hover:text-white'
        }`}>
          {module.progressPercentage === 100 ? 'Certificado' : 'En Gestión'}
        </div>
      </div>

      {/* Title & Description Compact */}
      <div className="mb-4">
        <h3 className="text-[17px] font-black text-slate-900 tracking-tight leading-tight mb-1 group-hover:text-medellin-blue transition-colors duration-300 uppercase truncate">
          {module.name}
        </h3>
        <p className="text-[11px] text-slate-400 font-semibold leading-relaxed line-clamp-1 opacity-70 group-hover:opacity-100 transition-opacity">
          {module.description || 'Gestión estratégica y seguimiento operativo.'}
        </p>
      </div>

      {/* Luxury Stats Flexbox - Side by Side to save space */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex-1 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between group-hover:bg-white group-hover:border-slate-200 transition-all">
          <div className="flex items-center text-slate-400">
             <ListTodo size={10} className="mr-2" />
             <span className="text-[8px] font-black uppercase tracking-widest">Tareas</span>
          </div>
          <p className="text-sm font-black text-slate-900">{module.totalIssues}</p>
        </div>
        
        <div className="flex-1 bg-emerald-50/20 p-2.5 rounded-xl border border-emerald-100/30 flex items-center justify-between group-hover:bg-white group-hover:border-emerald-200 transition-all">
          <div className="flex items-center text-emerald-600/60">
             <CheckCircle2 size={10} className="mr-2" />
             <span className="text-[8px] font-black uppercase tracking-widest">Éxito</span>
          </div>
          <p className="text-sm font-black text-emerald-600">{module.completedIssues}</p>
        </div>
      </div>

      {/* Progress Section Minimalist */}
      <div className="mt-auto space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Avance Real</span>
          <span className="text-[10px] font-black text-medellin-blue">{Math.round(module.progressPercentage)}%</span>
        </div>
        
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden p-[1px]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${module.progressPercentage}%` }}
            transition={{ duration: 1.2, ease: "circOut" }}
            className={`h-full rounded-full bg-gradient-to-r ${
              module.progressPercentage === 100 
                ? 'from-emerald-400 to-emerald-600' 
                : 'from-medellin-blue to-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.3)]'
            }`}
          />
        </div>
      </div>

      {/* Subtle Bottom Glow */}
      <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 w-1/2 h-10 bg-medellin-blue/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
    </motion.div>
  );
};

export default ModuleCard;
