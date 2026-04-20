import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, ChevronDown } from 'lucide-react';
import { planeService, FilterOptions } from '../../api/plane';

interface TasksFilterBarProps {
  onFilterChange: (filters: {
    priority?: string;
    cycleId?: string;
    label?: string;
  }) => void;
  onClear?: () => void;
}

const TasksFilterBar: React.FC<TasksFilterBarProps> = ({ onFilterChange, onClear }) => {
  const [filters, setFilters] = useState({
    priority: '',
    cycleId: '',
    label: '',
  });
  
  const [options, setOptions] = useState<FilterOptions>({
    priorities: [],
    cycles: [],
    labels: [],
  });
  
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFilterOptions();
  }, []);

  const loadFilterOptions = async () => {
    try {
      setLoading(true);
      const data = await planeService.getFilterOptions();
      setOptions(data);
    } catch (error) {
      console.error('Error loading filter options:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (field: string, value: string) => {
    const newFilters = { ...filters, [field]: value };
    setFilters(newFilters);
    
    const activeFilters = Object.entries(newFilters)
      .filter(([_, v]) => v !== '')
      .reduce((acc, [k, v]) => ({ ...acc, [k]: v }), {});
    
    onFilterChange(activeFilters);
  };

  const handleClear = () => {
    setFilters({ priority: '', cycleId: '', label: '' });
    onClear?.();
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  if (loading) {
    return <div className="text-slate-500 text-sm">Cargando filtros...</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-wrap items-center gap-3 p-4 bg-slate-50 rounded-lg border border-slate-200"
    >
      {/* Priority Filter */}
      <div>
        <label className="text-xs font-semibold text-slate-600 block mb-1">Priority</label>
        <select
          value={filters.priority}
          onChange={(e) => handleFilterChange('priority', e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Todas</option>
          {options.priorities.map((p) => (
            <option key={p} value={p}>
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Cycle Filter */}
      <div>
        <label className="text-xs font-semibold text-slate-600 block mb-1">Cycle/Sprint</label>
        <select
          value={filters.cycleId}
          onChange={(e) => handleFilterChange('cycleId', e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Todos</option>
          {options.cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Label Filter */}
      <div>
        <label className="text-xs font-semibold text-slate-600 block mb-1">Label</label>
        <select
          value={filters.label}
          onChange={(e) => handleFilterChange('label', e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Todos</option>
          {options.labels.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      {/* Clear Button */}
      {hasActiveFilters && (
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleClear}
          className="ml-auto flex items-center space-x-1 px-3 py-2 bg-red-100 text-red-700 rounded font-medium text-sm hover:bg-red-200 transition-colors"
        >
          <X size={16} />
          <span>Limpiar</span>
        </motion.button>
      )}
    </motion.div>
  );
};

export default TasksFilterBar;
