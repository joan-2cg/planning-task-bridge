import React from 'react';
import { Tag as TagIcon } from 'lucide-react';
import { LabelItem } from '../../api/plane';

interface TagFilterProps {
  availableLabels: LabelItem[];
  selectedLabel: string | null;
  onSelectLabel: (labelName: string | null) => void;
}

const TagFilter: React.FC<TagFilterProps> = ({ availableLabels, selectedLabel, onSelectLabel }) => {
  if (availableLabels.length === 0) return null;

  return (
    <div className="flex flex-col space-y-3 pb-2">
      <div className="flex items-center space-x-2 px-2">
        <TagIcon size={12} className="text-medellin-blue" />
        <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">Filtrar por Etiquetas</span>
      </div>
      <div className="flex items-center space-x-2 overflow-x-auto pb-4 px-2 no-scrollbar scroll-smooth">
        <button
          onClick={() => onSelectLabel(null)}
          className={`whitespace-nowrap px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${
            selectedLabel === null 
            ? 'bg-medellin-blue text-white border-medellin-blue shadow-lg shadow-blue-500/20' 
            : 'bg-white/5 text-white/40 border-white/5 hover:bg-white/10 hover:text-white'
          }`}
        >
          Todas
        </button>
        {availableLabels.sort((a, b) => a.name.localeCompare(b.name)).map((label) => (
          <button
            key={label.name}
            onClick={() => onSelectLabel(label.name === selectedLabel ? null : label.name)}
            className={`whitespace-nowrap flex items-center space-x-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${
              selectedLabel === label.name 
              ? 'bg-medellin-blue text-white border-medellin-blue shadow-lg shadow-blue-500/20' 
              : 'bg-white/5 text-white/40 border-white/5 hover:bg-white/10 hover:text-white'
            }`}
          >
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: label.color }} />
            <span>{label.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default TagFilter;
