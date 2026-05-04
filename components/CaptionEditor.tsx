import React, { useState } from 'react';
import { Caption, CaptionStyle, FONTS, ANIMATIONS } from '../types';
import { Clock, AlertCircle, Trash2, Settings2, Minimize2, Maximize2, Type, Palette, Sparkles, AlignCenter, AlignLeft, AlignRight } from 'lucide-react';

interface CaptionEditorProps {
  captions: Caption[];
  currentTime: number;
  onUpdateCaption: (id: string, newText: string, style?: CaptionStyle) => void;
  onDeleteCaption: (id: string) => void;
  onSeek: (time: number) => void;
}

const CaptionEditor: React.FC<CaptionEditorProps> = ({ captions, currentTime, onUpdateCaption, onDeleteCaption, onSeek }) => {
  const [expandedStyleId, setExpandedStyleId] = useState<string | null>(null);

  if (captions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 p-8 text-center border-l border-slate-800 bg-slate-900/50">
        <Clock className="w-12 h-12 mb-4 opacity-20" />
        <p>No captions generated yet.</p>
        <p className="text-sm mt-2 opacity-60">Upload a video and click "Generate Captions"</p>
      </div>
    );
  }

  const handleUpdateStyle = (id: string, updates: Partial<CaptionStyle>) => {
    const caption = captions.find(c => c.id === id);
    if (caption) {
      const newStyle = { ...caption.style, ...updates };
      onUpdateCaption(id, caption.text, newStyle);
    }
  };

  return (
    <div className="flex flex-col h-full border-l border-slate-800 bg-slate-900/50 backdrop-blur-sm">
      <div className="p-4 border-b border-slate-800 bg-slate-900/80 sticky top-0 z-10 flex justify-between items-center">
        <h2 className="text-lg font-semibold text-slate-200 flex items-center">
          <span>Subtitles</span>
          <span className="ml-2 text-xs bg-slate-700 px-2 py-0.5 rounded-full text-slate-300">
            {captions.length}
          </span>
        </h2>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth pb-20">
        {captions.map((caption) => {
          const isActive = currentTime >= caption.start && currentTime <= caption.end;
          const isExpanded = expandedStyleId === caption.id;
          const currentStyle = caption.style || {};

          return (
            <div
              key={caption.id}
              className={`group relative p-4 rounded-xl border transition-all duration-300 ${
                isActive
                  ? 'bg-indigo-900/20 border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.15)]'
                  : 'bg-slate-800/40 border-slate-700/50 hover:border-slate-600 hover:bg-slate-800'
              }`}
            >
              <div className="flex justify-between mb-3">
                <button
                  onClick={() => onSeek(caption.start)}
                  className={`text-[10px] font-mono font-bold tracking-widest uppercase cursor-pointer hover:text-indigo-400 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-500'}`}
                >
                  {formatTime(caption.start)} - {formatTime(caption.end)}
                </button>
                
                <div className="flex items-center space-x-1">
                  <button
                    onClick={() => setExpandedStyleId(isExpanded ? null : caption.id)}
                    className={`p-1.5 rounded-lg transition-colors ${isExpanded ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-700 hover:text-slate-300'}`}
                    title="Text Styling"
                  >
                    <Settings2 size={14} />
                  </button>
                  <button 
                    onClick={() => onDeleteCaption(caption.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                    title="Delete caption"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              
              <textarea
                className="w-full bg-transparent text-slate-100 text-sm focus:outline-none focus:ring-0 resize-none font-medium leading-relaxed"
                rows={Math.max(2, Math.ceil(caption.text.length / 35))}
                value={caption.text}
                onChange={(e) => onUpdateCaption(caption.id, e.target.value, caption.style)}
                spellCheck={false}
              />

              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-slate-700/50 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                  {/* Font & Size */}
                  <div className="flex items-center space-x-4">
                    <div className="flex-1">
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Font Family</label>
                      <select 
                        value={currentStyle.fontFamily || 'Inter'}
                        onChange={(e) => handleUpdateStyle(caption.id, { fontFamily: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:ring-1 focus:ring-indigo-500"
                      >
                        {FONTS.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                    <div className="w-24">
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Size</label>
                      <div className="flex items-center space-x-1">
                        <button 
                           onClick={() => handleUpdateStyle(caption.id, { fontSize: Math.max(12, (currentStyle.fontSize || 20) - 2) })}
                           className="p-1.5 bg-slate-900 hover:bg-slate-700 rounded-lg border border-slate-700 text-slate-400"
                        >
                          <Minimize2 size={12} />
                        </button>
                        <span className="flex-1 text-center text-xs font-mono text-slate-300">{currentStyle.fontSize || 20}</span>
                        <button 
                           onClick={() => handleUpdateStyle(caption.id, { fontSize: Math.min(80, (currentStyle.fontSize || 20) + 2) })}
                           className="p-1.5 bg-slate-900 hover:bg-slate-700 rounded-lg border border-slate-700 text-slate-400"
                        >
                          <Maximize2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Colors */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Text Color</label>
                      <div className="flex items-center space-x-2 bg-slate-900 border border-slate-700 rounded-lg p-1">
                        <input 
                          type="color" 
                          value={currentStyle.color || '#ffffff'}
                          onChange={(e) => handleUpdateStyle(caption.id, { color: e.target.value })}
                          className="w-6 h-6 rounded bg-transparent cursor-pointer"
                        />
                        <span className="text-[10px] font-mono text-slate-400 uppercase">{currentStyle.color || '#ffffff'}</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Background</label>
                      <div className="flex items-center space-x-2 bg-slate-900 border border-slate-700 rounded-lg p-1">
                        <input 
                          type="color" 
                          value={currentStyle.backgroundColor || '#000000'}
                          onChange={(e) => handleUpdateStyle(caption.id, { backgroundColor: e.target.value })}
                          className="w-6 h-6 rounded bg-transparent cursor-pointer"
                        />
                        <span className="text-[10px] font-mono text-slate-400 uppercase">{currentStyle.backgroundColor || '#000000'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Animation & Alignment */}
                  <div className="flex items-center space-x-4">
                    <div className="flex-1">
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Entry Animation</label>
                      <select 
                        value={currentStyle.animation || 'none'}
                        onChange={(e) => handleUpdateStyle(caption.id, { animation: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:ring-1 focus:ring-indigo-500"
                      >
                        {ANIMATIONS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1.5 block">Align</label>
                      <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5">
                        <button 
                          onClick={() => handleUpdateStyle(caption.id, { textAlign: 'left' })}
                          className={`p-1.5 rounded ${currentStyle.textAlign === 'left' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                          <AlignLeft size={12} />
                        </button>
                        <button 
                          onClick={() => handleUpdateStyle(caption.id, { textAlign: 'center' || 'center' })}
                          className={`p-1.5 rounded ${(!currentStyle.textAlign || currentStyle.textAlign === 'center') ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                          <AlignCenter size={12} />
                        </button>
                        <button 
                          onClick={() => handleUpdateStyle(caption.id, { textAlign: 'right' })}
                          className={`p-1.5 rounded ${currentStyle.textAlign === 'right' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                          <AlignRight size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 1000);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
};

export default CaptionEditor;