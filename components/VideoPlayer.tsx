import React, { useRef, useEffect, useState } from 'react';
import { Caption } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Maximize, 
  Film, 
  Upload, 
  MoreVertical, 
  Youtube, 
  Smartphone, 
  ZoomIn, 
  ZoomOut, 
  RefreshCw 
} from 'lucide-react';

interface VideoPlayerProps {
  src: string | null;
  captions: Caption[];
  onTimeUpdate: (time: number) => void;
  missingVideoName?: string | null;
  onUploadClick?: () => void;
}

const animationVariants = {
  none: {
    initial: { opacity: 1 },
    animate: { opacity: 1 },
    exit: { opacity: 1 }
  },
  fade: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 }
  },
  pop: {
    initial: { opacity: 0, scale: 0.8 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.8 }
  },
  slide: {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -20 }
  },
  typewriter: {
    initial: { width: 0, opacity: 0 },
    animate: { width: 'auto', opacity: 1 },
    exit: { opacity: 0 }
  }
};

const VideoPlayer: React.FC<VideoPlayerProps> = ({ src, captions, onTimeUpdate, missingVideoName, onUploadClick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<'16/9' | '9/16'>('16/9');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const activeCaption = captions.find(
    (c) => currentTime >= c.start && currentTime <= c.end
  );

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.load();
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [src]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted, src]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const t = videoRef.current.currentTime;
      setCurrentTime(t);
      onTimeUpdate(t);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (videoRef.current) {
      const time = Number(e.target.value);
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable full-screen mode: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    const touch = e.touches[0];
    setDragStart({ x: touch.clientX - pan.x, y: touch.clientY - pan.y });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    setPan({
      x: touch.clientX - dragStart.x,
      y: touch.clientY - dragStart.y
    });
  };

  const resetZoomPan = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const isImage = src?.match(/\.(jpg|jpeg|png|gif|webp|avif)$|data:image/i || src?.startsWith('blob:'));

  const containerClasses = `relative w-full bg-black rounded-xl overflow-hidden shadow-2xl group transition-all duration-500 ${
    aspectRatio === '16/9' ? 'aspect-video' : 'aspect-[9/16] max-w-[400px] mx-auto'
  }`;

  return (
    <div 
      ref={containerRef} 
      className={containerClasses}
      onMouseLeave={() => setShowMoreMenu(false)}
    >
      {!src ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 bg-slate-900/50">
          {missingVideoName ? (
            <div className="text-center p-8 max-w-md animate-in fade-in zoom-in duration-500">
               <div className="w-20 h-20 bg-indigo-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-indigo-500/20">
                  <Film size={32} className="text-indigo-400" />
               </div>
               <h3 className="text-xl font-bold text-slate-200 mb-2">Video Needed</h3>
               <p className="text-sm text-slate-400 mb-8 leading-relaxed">
                 You're viewing a draft, but the browser needs the original video file to show a preview. 
                 <br />
                 <span className="font-semibold text-indigo-400 mt-2 block">Expected: {missingVideoName}</span>
               </p>
               <button 
                 onClick={onUploadClick}
                 className="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-all shadow-lg shadow-indigo-500/20 transform hover:scale-105 active:scale-95 flex items-center mx-auto"
               >
                 <Upload size={18} className="mr-2" />
                 Locate Video File
               </button>
            </div>
          ) : (
            <>
              <svg className="w-20 h-20 mb-4 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              <div className="text-center group">
                <p className="text-slate-400 font-medium border-b border-transparent group-hover:border-slate-600 transition-all">Upload a video or image to begin</p>
                <p className="text-[10px] text-slate-600 mt-1">MP4, WebM, JPG, PNG, etc.</p>
              </div>
            </>
          )}
        </div>
      ) : (
        <div 
          className="w-full h-full relative cursor-move touch-none overflow-hidden"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseUp}
        >
          <div 
            className="w-full h-full select-none pointer-events-none"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transition: isDragging ? 'none' : 'transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)'
            }}
          >
            {src.includes('video') || !src.includes('image') ? (
              <video
                ref={videoRef}
                className="w-full h-full object-contain"
                src={src}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={() => setIsPlaying(false)}
                onClick={togglePlay}
              />
            ) : (
              <img 
                src={src} 
                className="w-full h-full object-contain" 
                alt="Uploaded content" 
              />
            )}
          </div>
          
          {/* Caption Overlay */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4 z-10 overflow-hidden">
            <AnimatePresence mode="wait">
              {activeCaption && (
                <motion.div
                  key={activeCaption.id}
                  initial={animationVariants[activeCaption.style?.animation || 'none'].initial}
                  animate={animationVariants[activeCaption.style?.animation || 'none'].animate}
                  exit={animationVariants[activeCaption.style?.animation || 'none'].exit}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  style={{
                    color: activeCaption.style?.color || '#ffffff',
                    backgroundColor: activeCaption.style?.backgroundColor || 'rgba(0,0,0,0.7)',
                    fontSize: `${(activeCaption.style?.fontSize || 20) * zoom}px`,
                    fontFamily: activeCaption.style?.fontFamily || 'Inter',
                    fontWeight: activeCaption.style?.fontWeight || '500',
                    textAlign: activeCaption.style?.textAlign || 'center',
                    textShadow: activeCaption.style?.shadow ? '2px 2px 4px rgba(0,0,0,0.8)' : 'none',
                  }}
                  className="px-4 py-2 rounded-md transition-all duration-200 shadow-xl border border-white/5 max-w-[90%] whitespace-pre-wrap break-words"
                >
                  {activeCaption.text}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Custom Controls */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20">
            <div className="flex flex-col space-y-2">
              <input
                type="range"
                min={0}
                max={duration}
                value={currentTime}
                onChange={handleSeek}
                className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:h-2 transition-all"
              />
              <div className="flex items-center justify-between text-white">
                <div className="flex items-center space-x-4">
                  <button onClick={togglePlay} className="hover:text-indigo-400 transition-colors transform active:scale-95">
                    {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
                  </button>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => setIsMuted(!isMuted)} className="hover:text-indigo-400">
                      {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                    </button>
                  </div>
                  <span className="text-xs font-mono text-slate-300 bg-black/40 px-2 py-1 rounded">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>

                <div className="flex items-center space-x-3 relative">
                  <div className="relative">
                    <button 
                      onClick={() => setShowMoreMenu(!showMoreMenu)}
                      className={`p-2 rounded-lg transition-all ${showMoreMenu ? 'bg-indigo-600 text-white' : 'hover:bg-white/10 text-slate-300'}`}
                    >
                      <MoreVertical size={18} />
                    </button>

                    {showMoreMenu && (
                      <div className="absolute bottom-full right-0 mb-2 w-48 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 z-50">
                        <div className="space-y-4">
                          <div>
                            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">Ratio</p>
                            <div className="grid grid-cols-2 gap-2">
                              <button 
                                onClick={() => { setAspectRatio('16/9'); setShowMoreMenu(false); }}
                                className={`flex items-center justify-center space-x-1 py-1.5 rounded-lg text-xs font-medium border ${aspectRatio === '16/9' ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}
                              >
                                <Youtube size={12} />
                                <span>16:9</span>
                              </button>
                              <button 
                                onClick={() => { setAspectRatio('9/16'); setShowMoreMenu(false); }}
                                className={`flex items-center justify-center space-x-1 py-1.5 rounded-lg text-xs font-medium border ${aspectRatio === '9/16' ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}
                              >
                                <Smartphone size={12} />
                                <span>9:16</span>
                              </button>
                            </div>
                          </div>

                          <div>
                            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">Zoom</p>
                            <div className="flex space-x-2">
                              <button 
                                onClick={() => setZoom(prev => Math.min(prev + 0.5, 4))}
                                className="flex-1 flex items-center justify-center py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700"
                              >
                                <ZoomIn size={14} />
                              </button>
                              <button 
                                onClick={() => {
                                  const n = Math.max(zoom - 0.5, 1);
                                  setZoom(n);
                                  if (n === 1) resetZoomPan();
                                }}
                                className="flex-1 flex items-center justify-center py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700"
                              >
                                <ZoomOut size={14} />
                              </button>
                              <button 
                                onClick={resetZoomPan}
                                className="flex-1 flex items-center justify-center py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 text-indigo-400"
                              >
                                <RefreshCw size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button onClick={toggleFullscreen} className="p-2 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition-all">
                    <Maximize size={18} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;