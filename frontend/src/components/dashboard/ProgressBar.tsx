import React from 'react';
import { motion } from 'framer-motion';

interface ProgressBarProps {
  percentage: number;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  showPercentage?: boolean;
  className?: string;
}

const ProgressBar: React.FC<ProgressBarProps> = ({
  percentage,
  size = 'md',
  animated = true,
  showPercentage = false,
  className = ''
}) => {
  const heightMap = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4'
  };

  const getGradientColor = (pct: number) => {
    if (pct === 100) return 'from-green-400 to-green-600';
    if (pct >= 70) return 'from-blue-400 to-medellin-blue';
    if (pct >= 40) return 'from-amber-400 to-amber-600';
    return 'from-slate-300 to-slate-400';
  };

  const getBackgroundColor = (pct: number) => {
    if (pct === 100) return 'bg-green-100';
    if (pct >= 70) return 'bg-blue-100';
    if (pct >= 40) return 'bg-amber-100';
    return 'bg-slate-100';
  };

  return (
    <div className={`flex flex-col ${className}`}>
      <div className={`${getBackgroundColor(percentage)} rounded-full overflow-hidden ${heightMap[size]}`}>
        <motion.div
          initial={animated ? { width: 0 } : { width: `${percentage}%` }}
          animate={{ width: `${percentage}%` }}
          transition={animated ? { duration: 1.2, ease: 'easeOut' } : { duration: 0 }}
          className={`h-full rounded-full bg-gradient-to-r ${getGradientColor(percentage)} shadow-sm`}
        />
      </div>
      {showPercentage && (
        <div className="mt-2 flex justify-between items-center">
          <span className="text-xs font-bold text-slate-600">{percentage}%</span>
          <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${
            percentage === 100 ? 'bg-green-100 text-green-700' :
            percentage >= 70 ? 'bg-blue-100 text-blue-700' :
            percentage >= 40 ? 'bg-amber-100 text-amber-700' :
            'bg-slate-100 text-slate-700'
          }`}>
            {percentage === 100 ? 'CERTIFICADO' : 
             percentage > 0 ? 'EN EJECUCIÓN' : 'PENDIENTE'}
          </span>
        </div>
      )}
    </div>
  );
};

export default ProgressBar;
