import React from 'react';
import { Plus, X, Archive, Loader2 } from 'lucide-react';
import { ImageItem } from '../types';
import { Translation } from '../utils/translations';
import { FOCUS_RING } from './ui';

interface Props {
  images: ImageItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  onExportAll: () => void;
  exportingAll: boolean;
  t: Translation;
}

const Thumbnails: React.FC<Props> = ({ images, activeId, onSelect, onRemove, onAdd, onExportAll, exportingAll, t }) => (
  <div className="flex items-center gap-2 bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.3)] rounded-2xl p-2 max-w-full">
    <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar">
      {images.map((img, i) => (
        <div key={img.id} className="relative shrink-0 group/thumb">
          <button
            type="button"
            onClick={() => onSelect(img.id)}
            title={`${img.name} (${i + 1})`}
            aria-pressed={img.id === activeId}
            className={`w-14 h-10 rounded-lg overflow-hidden border-2 transition-all ${FOCUS_RING} ${
              img.id === activeId ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100'
            }`}
          >
            <img src={img.thumb} alt={img.name} className="w-full h-full object-cover" draggable={false} />
          </button>
          <button
            type="button"
            onClick={() => onRemove(img.id)}
            title={t.removeImage}
            aria-label={`${t.removeImage} ${img.name}`}
            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-zinc-700 text-white hidden group-hover/thumb:flex focus:flex items-center justify-center"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      ))}
    </div>
    <button
      type="button"
      onClick={onAdd}
      title={t.addImage}
      aria-label={t.addImage}
      className={`shrink-0 w-10 h-10 rounded-lg border border-dashed border-white/25 text-white/60 hover:text-white hover:border-white/50 flex items-center justify-center ${FOCUS_RING}`}
    >
      <Plus className="w-4 h-4" />
    </button>
    {images.length > 1 && (
      <button
        type="button"
        onClick={onExportAll}
        disabled={exportingAll}
        className={`shrink-0 h-10 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${FOCUS_RING}`}
      >
        {exportingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
        {t.exportAll} ({images.length})
      </button>
    )}
  </div>
);

export default Thumbnails;
