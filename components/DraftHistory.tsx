import React, { useEffect, useState } from 'react';
import { Draft } from '../types';
import { FolderHeart, Trash2, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DraftHistoryProps {
  onLoadDraft: (draft: Draft) => void;
  currentDraftId: string | null;
  onNewProject: () => void;
  onDeleteDraft?: (id: string) => void;
}

const DraftHistory: React.FC<DraftHistoryProps> = ({ onLoadDraft, currentDraftId, onDeleteDraft }) => {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDrafts = () => {
    setLoading(true);
    try {
      const storageKey = 'aha_studio_drafts';
      const existingDraftsJson = localStorage.getItem(storageKey);
      if (existingDraftsJson) {
        const docs = JSON.parse(existingDraftsJson) as Draft[];
        
        // Sort by updatedAt
        const sortedDocs = [...docs].sort((a, b) => {
          const timeA = new Date(a.updatedAt || 0).getTime();
          const timeB = new Date(b.updatedAt || 0).getTime();
          return timeB - timeA;
        });
        
        setDrafts(sortedDocs);
      } else {
        setDrafts([]);
      }
    } catch (error) {
      console.error("Error fetching drafts from localStorage:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrafts();

    // Listen for custom event
    const handleUpdate = () => fetchDrafts();
    window.addEventListener('drafts-updated', handleUpdate);
    
    return () => window.removeEventListener('drafts-updated', handleUpdate);
  }, []);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    const confirmed = window.confirm("Delete this project permanently?");
    if (!confirmed) return;
    
    try {
      const storageKey = 'aha_studio_drafts';
      const existingDraftsJson = localStorage.getItem(storageKey);
      if (existingDraftsJson) {
        const drafts = JSON.parse(existingDraftsJson) as Draft[];
        const filtered = drafts.filter(d => d.id !== id);
        localStorage.setItem(storageKey, JSON.stringify(filtered));
        fetchDrafts();
        if (onDeleteDraft) onDeleteDraft(id);
      }
    } catch (err) {
      console.error("Error deleting draft:", err);
    }
  };

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden flex flex-col h-full shadow-xl">
      <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
        {loading ? (
          <div className="flex justify-center p-8">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-500"></div>
          </div>
        ) : drafts.length === 0 ? (
          <div className="text-center py-10 opacity-40">
            <FolderHeart size={40} className="mx-auto mb-2" />
            <p className="text-xs">No drafts yet</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {drafts.map((draft) => (
              <motion.div
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                key={draft.id}
                onClick={() => onLoadDraft(draft)}
                className={`group relative p-3 rounded-xl border transition-all cursor-pointer ${
                  currentDraftId === draft.id 
                    ? 'bg-emerald-500/10 border-emerald-500/50' 
                    : 'bg-slate-800/40 border-slate-700/50 hover:bg-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex justify-between items-start mb-1">
                  <h4 className="text-sm font-medium text-slate-200 truncate pr-6">
                    {draft.title || 'Untitled Video'}
                  </h4>
                  <button
                    onClick={(e) => handleDelete(e, draft.id)}
                    onMouseDown={(e) => { e.stopPropagation(); }}
                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all absolute top-1 right-1 z-30"
                    title="Delete Draft"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="flex items-center text-[10px] text-slate-500 space-x-3">
                  <span className="flex items-center">
                    <Clock size={10} className="mr-1" />
                    {draft.updatedAt ? new Date(draft.updatedAt).toLocaleDateString() : 'Just now'}
                  </span>
                  <span>{draft.captions.length} captions</span>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};

export default DraftHistory;
