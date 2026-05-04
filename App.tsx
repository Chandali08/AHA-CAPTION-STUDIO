import React, { useState, useRef, useEffect } from 'react';
import { Upload, Languages, Download, Wand2, Loader2, AlertTriangle, Film, Mic, Square, PlayCircle, Volume2, Save, FolderHeart, Plus, ArrowLeft, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import VideoPlayer from './components/VideoPlayer';
import CaptionEditor from './components/CaptionEditor';
import StatsChart from './components/StatsChart';
import DraftHistory from './components/DraftHistory';
import { Caption, CaptionStyle, ProcessingStatus, SUPPORTED_LANGUAGES, EXPORT_RESOLUTIONS, Draft } from './types';
import { extractAudioFromVideo, base64ToWavBlob } from './services/audioUtils';
import { transcribeAudio, translateCaptions, generateSpeech } from './services/geminiService';
import { renderVideoWithCaptions } from './services/videoRenderer';

function App() {
  // App Logic State
  const [view, setView] = useState<'dashboard' | 'editor'>('dashboard');
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [status, setStatus] = useState<ProcessingStatus>(ProcessingStatus.IDLE);
  const [selectedLang, setSelectedLang] = useState<string>('ur-PK');
  const [exportRes, setExportRes] = useState<number>(0); // Index of EXPORT_RESOLUTIONS
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renderingProgress, setRenderingProgress] = useState(0);
  const [dubbedAudioBlob, setDubbedAudioBlob] = useState<Blob | null>(null);
  const [dubbedAudioUrl, setDubbedAudioUrl] = useState<string | null>(null);
  const [useDubbing, setUseDubbing] = useState(false);
  const [isDubPreviewPlaying, setIsDubPreviewPlaying] = useState(false);
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [missingVideoName, setMissingVideoName] = useState<string | null>(null);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const processAbortControllerRef = useRef<AbortController | null>(null);
  const dubPreviewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Cleanup object URLs
  useEffect(() => {
    return () => {
      if (dubbedAudioUrl) URL.revokeObjectURL(dubbedAudioUrl);
    };
  }, [dubbedAudioUrl]);

  const handleNewProject = () => {
    setVideoSrc(null);
    setVideoFile(null);
    setCaptions([]);
    setStatus(ProcessingStatus.IDLE);
    setErrorMsg(null);
    setMissingVideoName(null);
    setRenderingProgress(0);
    setDubbedAudioBlob(null);
    setDubbedAudioUrl(null);
    setUseDubbing(false);
    setCurrentDraftId(null);
    setView('dashboard');
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleSaveDraft = async () => {
    if (captions.length === 0 && !videoFile) return;

    setIsSavingDraft(true);
    try {
      const storageKey = 'aha_studio_drafts';
      const existingDraftsJson = localStorage.getItem(storageKey);
      let existingDrafts: any[] = existingDraftsJson ? JSON.parse(existingDraftsJson) : [];

      const draftData = {
        id: currentDraftId || Math.random().toString(36).substr(2, 9),
        title: videoFile?.name || 'Untitled Project',
        captions: captions,
        selectedLang: selectedLang,
        videoName: videoFile?.name || '',
        updatedAt: new Date().toISOString()
      };

      if (currentDraftId) {
        existingDrafts = existingDrafts.map(d => d.id === currentDraftId ? draftData : d);
      } else {
        existingDrafts.push({
          ...draftData,
          createdAt: new Date().toISOString()
        });
        setCurrentDraftId(draftData.id);
      }

      localStorage.setItem(storageKey, JSON.stringify(existingDrafts));
      // Dispatch custom event to notify DraftHistory
      window.dispatchEvent(new Event('drafts-updated'));
    } catch (err) {
      console.error("Error saving draft to local storage:", err);
      setErrorMsg("Failed to save draft locally.");
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleLoadDraft = (draft: Draft) => {
    setCaptions(draft.captions);
    setSelectedLang(draft.selectedLang);
    setCurrentDraftId(draft.id);
    setVideoSrc(null);
    setVideoFile(null);
    setErrorMsg(null);
    setMissingVideoName(draft.videoName || 'original video');
    setDubbedAudioBlob(null);
    setDubbedAudioUrl(null);
    setUseDubbing(false);
    setView('editor');
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVideoSrc(url);
      setVideoFile(file);
      setCaptions(prev => prev.length > 0 ? prev : []); // Keep captions if loading into a draft
      setStatus(ProcessingStatus.IDLE);
      setErrorMsg(null);
      setMissingVideoName(null);
      setRenderingProgress(0);
      setDubbedAudioBlob(null);
      setDubbedAudioUrl(null);
      setUseDubbing(false);
      setView('editor');
    }
  };

  const handleStopProcessing = () => {
    if (processAbortControllerRef.current) {
      processAbortControllerRef.current.abort();
      processAbortControllerRef.current = null;
    }
    setStatus(ProcessingStatus.IDLE);
    setErrorMsg("Process aborted by user.");
  };

  const handleGenerateCaptions = async () => {
    if (!videoFile) return;
    if (processAbortControllerRef.current) processAbortControllerRef.current.abort();
    const controller = new AbortController();
    processAbortControllerRef.current = controller;

    try {
      setErrorMsg(null);
      setStatus(ProcessingStatus.EXTRACTING_AUDIO);
      const audioBase64 = await extractAudioFromVideo(videoFile);
      if (controller.signal.aborted) return;
      
      setStatus(ProcessingStatus.TRANSCRIBING);
      const generatedCaptions = await transcribeAudio(audioBase64, controller.signal);
      if (controller.signal.aborted) return;
      
      setCaptions(generatedCaptions);
      setStatus(ProcessingStatus.COMPLETED);
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) return;
      setStatus(ProcessingStatus.ERROR);
      setErrorMsg(err.message || "An unknown error occurred.");
    }
  };

  const handleTranslate = async () => {
    if (captions.length === 0) return;
    if (processAbortControllerRef.current) processAbortControllerRef.current.abort();
    const controller = new AbortController();
    processAbortControllerRef.current = controller;

    try {
      setStatus(ProcessingStatus.TRANSLATING);
      const translated = await translateCaptions(
          captions, 
          SUPPORTED_LANGUAGES.find(l => l.code === selectedLang)?.name || "English",
          controller.signal
      );
      if (controller.signal.aborted) return;
      
      setCaptions(translated);
      setDubbedAudioBlob(null);
      setDubbedAudioUrl(null);
      setUseDubbing(false);
      setStatus(ProcessingStatus.COMPLETED);
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) return;
      setStatus(ProcessingStatus.ERROR);
      setErrorMsg("Translation failed.");
    }
  };

  const handleDubbing = async () => {
    if (captions.length === 0) return;
    if (processAbortControllerRef.current) processAbortControllerRef.current.abort();
    const controller = new AbortController();
    processAbortControllerRef.current = controller;

    try {
      setStatus(ProcessingStatus.GENERATING_SPEECH);
      setErrorMsg(null);
      
      const fullText = captions.map(c => c.text).join('. ');
      const langName = SUPPORTED_LANGUAGES.find(l => l.code === selectedLang)?.name || "Auto";
      const audioBase64 = await generateSpeech(fullText, langName, controller.signal);
      if (controller.signal.aborted) return;
      
      const blob = base64ToWavBlob(audioBase64, 24000);
      const url = URL.createObjectURL(blob);

      setDubbedAudioBlob(blob);
      setDubbedAudioUrl(url);
      setUseDubbing(true);
      setStatus(ProcessingStatus.COMPLETED);
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) return;
      setStatus(ProcessingStatus.ERROR);
      setErrorMsg("Dubbing failed: " + err.message);
    }
  };

  const toggleDubPreview = () => {
    if (!dubPreviewAudioRef.current) return;
    
    if (isDubPreviewPlaying) {
      dubPreviewAudioRef.current.pause();
      setIsDubPreviewPlaying(false);
    } else {
      dubPreviewAudioRef.current.currentTime = 0;
      dubPreviewAudioRef.current.play();
      setIsDubPreviewPlaying(true);
    }
  };

  const handleDownloadSRT = () => {
    let srtContent = "";
    captions.forEach((cap, index) => {
      const start = formatSRTTime(cap.start);
      const end = formatSRTTime(cap.end);
      srtContent += `${index + 1}\n${start} --> ${end}\n${cap.text}\n\n`;
    });
    const blob = new Blob([srtContent], { type: 'text/srt' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = "captions.srt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportVideo = async () => {
    if (!videoSrc || captions.length === 0) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const res = EXPORT_RESOLUTIONS[exportRes];

    try {
      setStatus(ProcessingStatus.RENDERING);
      setRenderingProgress(0);
      const audioToUse = useDubbing ? dubbedAudioBlob : null;
      const blob = await renderVideoWithCaptions(
        videoSrc, 
        captions, 
        (progress) => setRenderingProgress(progress),
        controller.signal,
        audioToUse,
        res.width > 0 ? res.width : undefined,
        res.height > 0 ? res.height : undefined
      );
      const isMp4 = blob.type.includes('mp4');
      const extension = isMp4 ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const resLabel = res.width > 0 ? `_${res.label.split(' ')[0]}` : '';
      a.download = `captioned_video${resLabel}${useDubbing ? '_dubbed' : ''}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatus(ProcessingStatus.COMPLETED);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setStatus(ProcessingStatus.IDLE);
      } else {
        setStatus(ProcessingStatus.ERROR);
        setErrorMsg("Render error: " + err.message);
      }
    } finally {
      setRenderingProgress(0);
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
  };

  const handleExportAudio = () => {
    if (!dubbedAudioBlob && !videoFile) return;
    
    const blobToDownload = dubbedAudioBlob || null;
    if (!blobToDownload) {
      setErrorMsg("No dubbed audio found. Generate dubbing first.");
      return;
    }

    const url = URL.createObjectURL(blobToDownload);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dubbed_audio_${selectedLang}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateCaption = (id: string, newText: string, style?: CaptionStyle) => {
    setCaptions(prev => prev.map(c => c.id === id ? { ...c, text: newText, style: style || c.style } : c));
  };

  const deleteCaption = (id: string) => {
    setCaptions(prev => prev.filter(c => c.id !== id));
  };

  const formatSRTTime = (seconds: number) => {
    const date = new Date(0);
    date.setMilliseconds(seconds * 1000);
    return date.toISOString().substr(11, 12).replace('.', ',');
  };

  const isProcessing = status === ProcessingStatus.EXTRACTING_AUDIO || 
                       status === ProcessingStatus.TRANSCRIBING || 
                       status === ProcessingStatus.TRANSLATING ||
                       status === ProcessingStatus.GENERATING_SPEECH;
  const isRendering = status === ProcessingStatus.RENDERING;
  const isTranscribing = status === ProcessingStatus.EXTRACTING_AUDIO || status === ProcessingStatus.TRANSCRIBING;
  const isTranslating = status === ProcessingStatus.TRANSLATING;
  const isDubbing = status === ProcessingStatus.GENERATING_SPEECH;

  return (
    <div className="min-h-screen bg-[#0f172a] text-white flex flex-col overflow-hidden relative">
      
      {/* Hidden Audio element for export preview */}
      {dubbedAudioUrl && (
        <audio 
          ref={dubPreviewAudioRef} 
          src={dubbedAudioUrl} 
          onEnded={() => setIsDubPreviewPlaying(false)}
          className="hidden"
        />
      )}

      {/* Universal Modal Processing Overlay */}
      {(isRendering || isProcessing) && (
        <div className="absolute inset-0 z-[100] bg-slate-900/95 backdrop-blur-md flex flex-col items-center justify-center p-8 transition-all animate-in fade-in duration-300">
            <div className="relative mb-12">
              <div className="absolute inset-0 bg-indigo-500/20 blur-3xl rounded-full animate-pulse"></div>
              <Loader2 className="w-24 h-24 text-indigo-500 animate-spin relative" />
            </div>
            
            <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">
                {isRendering ? 'Exporting Masterpiece' : 'Processing Content'}
            </h2>
            <p className="text-slate-400 mb-10 text-center max-w-md text-lg">
                {status === ProcessingStatus.EXTRACTING_AUDIO && 'Reading audio frequencies...'}
                {status === ProcessingStatus.TRANSCRIBING && 'AHA is listening to your video...'}
                {status === ProcessingStatus.TRANSLATING && 'Converting languages...'}
                {status === ProcessingStatus.GENERATING_SPEECH && 'Synthesizing AI dubbed audio...'}
                {status === ProcessingStatus.RENDERING && `Rendering: ${Math.round(renderingProgress * 100)}%`}
            </p>
            
            {isRendering && (
                <div className="w-full max-w-lg bg-slate-800 rounded-full h-2 mb-12 overflow-hidden shadow-inner">
                  <div 
                    className="bg-indigo-500 h-full transition-all duration-300 ease-out shadow-[0_0_15px_rgba(99,102,241,0.5)]"
                    style={{ width: `${renderingProgress * 100}%` }}
                  />
                </div>
            )}

            <button
              onClick={isRendering ? handleCancelExport : handleStopProcessing}
              className="px-10 py-4 bg-red-600 hover:bg-red-500 text-white rounded-full font-bold transition-all flex items-center shadow-xl shadow-red-900/40 hover:scale-105 active:scale-95"
            >
              <Square size={20} className="mr-3 fill-current" />
              Stop Processing
            </button>
        </div>
      )}

      {/* Header */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/50 backdrop-blur-md flex items-center px-6 justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          {view === 'editor' && (
            <button 
              onClick={() => setView('dashboard')}
              className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors flex items-center space-x-2"
              title="Dashboard"
            >
              <ArrowLeft size={20} />
              <span className="hidden sm:inline text-xs font-medium uppercase tracking-wider">Dashboard</span>
            </button>
          )}
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <span className="font-bold text-lg">A</span>
          </div>
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
            AHA Studio
          </h1>
        </div>
        
        <div className="flex items-center space-x-4">
          {view === 'editor' && (
            <>
              <button 
                onClick={handleSaveDraft}
                disabled={isSavingDraft || (captions.length === 0 && !videoFile)}
                className="flex items-center space-x-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-sm font-medium transition-all border border-slate-700 disabled:opacity-50"
              >
                {isSavingDraft ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                <span>Save Draft</span>
              </button>
              <input type="file" ref={videoInputRef} accept="video/*,image/*" onChange={handleFileUpload} className="hidden" />
              <button onClick={() => videoInputRef.current?.click()} className="flex items-center space-x-2 px-4 py-2 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 rounded-lg text-sm font-medium transition-all border border-indigo-500/20">
                <Upload size={16} />
                <span className="hidden sm:inline">{videoFile ? 'Change File' : 'Upload Video/Pics'}</span>
              </button>
            </>
          )}

          <div className="hidden md:flex items-center text-xs text-slate-500 mr-2 uppercase tracking-widest font-semibold bg-slate-800/50 px-4 py-1.5 rounded-full border border-slate-700">
            Guest User
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        {view === 'dashboard' ? (
          <motion.div 
            key="dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex-1 overflow-y-auto bg-[#0a0f1d]"
          >
            <div className="max-w-7xl mx-auto px-6 py-12">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                
                {/* Left Column: Create New Section */}
                <div className="lg:col-span-2 space-y-8">
                  <div>
                    <h2 className="text-3xl font-bold text-white mb-2">Welcome back!</h2>
                    <p className="text-slate-400">Ready to create something amazing today?</p>
                  </div>

                  <div 
                    onClick={() => videoInputRef.current?.click()}
                    className="group relative bg-slate-900/50 border-2 border-dashed border-slate-800 hover:border-indigo-500/50 rounded-[2.5rem] p-20 flex flex-col items-center text-center cursor-pointer transition-all hover:bg-indigo-500/5 overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-purple-600/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    
                    <div className="w-24 h-24 bg-indigo-600 rounded-[2rem] flex items-center justify-center shadow-2xl shadow-indigo-500/20 mb-8 transform group-hover:scale-110 transition-transform relative z-10">
                      <Plus size={48} className="text-white" />
                    </div>
                    
                    <h3 className="text-2xl font-bold text-white mb-4 relative z-10 transition-colors group-hover:text-indigo-400">Start New Project</h3>
                    <p className="text-slate-400 max-w-sm mb-8 relative z-10">Upload a video or an image to begin AI transcription, translation, and voice dubbing.</p>
                    
                    <span className="px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all shadow-xl shadow-indigo-500/20 flex items-center space-x-2 relative z-10">
                      <Upload size={20} />
                      <span>Choose File</span>
                    </span>
                    
                    <p className="mt-6 text-[10px] text-slate-500 uppercase tracking-widest font-bold relative z-10">MP4, WebM, MOV, JPG, PNG, GIF</p>
                    <input type="file" ref={videoInputRef} accept="video/*,image/*" onChange={handleFileUpload} className="hidden" />
                  </div>
                </div>

                {/* Right Column: Draft History */}
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-white flex items-center">
                      <FolderHeart className="mr-2 text-pink-500" size={24} />
                      Recent Drafts
                    </h3>
                  </div>
                  <div className="h-[600px]">
                    <DraftHistory 
                      onLoadDraft={handleLoadDraft} 
                      currentDraftId={currentDraftId} 
                      onNewProject={handleNewProject}
                      onDeleteDraft={(id) => {
                        if (id === currentDraftId) {
                          setCurrentDraftId(null);
                        }
                      }}
                    />
                  </div>
                </div>

              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="editor"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex overflow-hidden"
          >
             {/* Editor Area */}
             <div className="flex-1 flex flex-col p-6 overflow-y-auto">
               <div className="w-full max-w-5xl mx-auto relative">
                  <VideoPlayer 
                    src={videoSrc} 
                    captions={captions} 
                    onTimeUpdate={setCurrentTime} 
                    missingVideoName={missingVideoName}
                    onUploadClick={() => videoInputRef.current?.click()}
                  />

                  <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                     
                     {/* 1. Transcribe */}
                     <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
                       <div className="mb-3">
                         <h3 className="font-semibold text-slate-200 flex items-center">
                           <Wand2 size={16} className="mr-2 text-indigo-400"/> Transcribe
                         </h3>
                         <p className="text-[10px] text-slate-500 mt-1 text-balance">Extract high-accuracy text captions.</p>
                       </div>
                       <button
                         onClick={isTranscribing ? handleStopProcessing : handleGenerateCaptions}
                         disabled={!videoFile || (isProcessing && !isTranscribing) || isRendering}
                         className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center transition-all ${
                           !videoFile 
                             ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                             : isTranscribing
                               ? 'bg-red-600 text-white'
                               : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg'
                         }`}
                       >
                          {isTranscribing ? 'Stop' : 'Generate'}
                       </button>
                     </div>

                     {/* 2. Translate */}
                     <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
                       <div className="mb-3">
                         <h3 className="font-semibold text-slate-200 flex items-center">
                           <Languages size={16} className="mr-2 text-purple-400"/> Translate
                         </h3>
                         <p className="text-[10px] text-slate-500 mt-1">Localization for global reach.</p>
                       </div>
                       <div className="flex space-x-2">
                         <select
                           value={selectedLang}
                           onChange={(e) => setSelectedLang(e.target.value)}
                           disabled={isRendering || isProcessing}
                           className="bg-slate-800 border border-slate-700 text-sm rounded-xl px-2 py-2 outline-none focus:border-indigo-500 flex-1 min-w-0"
                         >
                           {SUPPORTED_LANGUAGES.map(l => (
                             <option key={l.code} value={l.code}>{l.name}</option>
                           ))}
                         </select>
                         <button
                           onClick={isTranslating ? handleStopProcessing : handleTranslate}
                           disabled={captions.length === 0 || (isProcessing && !isTranslating) || isRendering}
                           className={`text-white p-2.5 rounded-xl transition-all flex items-center justify-center ${
                               isTranslating 
                                 ? 'bg-red-600 hover:bg-red-500 w-12' 
                                 : 'bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-600'
                           }`}
                         >
                           {isTranslating ? <Square className="fill-current" size={14}/> : <Languages size={20} />}
                         </button>
                       </div>
                     </div>

                     {/* 3. Dubbing */}
                     <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
                        <div className="mb-3">
                         <div className="flex items-center justify-between">
                           <h3 className="font-semibold text-slate-200 flex items-center">
                             <Mic size={16} className="mr-2 text-pink-400"/> AI Dubbing
                           </h3>
                           {dubbedAudioUrl && (
                             <button
                               onClick={toggleDubPreview}
                               className={`p-1.5 rounded-full transition-all ${isDubPreviewPlaying ? 'bg-pink-500/20 text-pink-400' : 'bg-slate-800 text-slate-400 hover:text-pink-400'}`}
                               title={isDubPreviewPlaying ? "Stop Listening" : "Listen to Dub"}
                             >
                               {isDubPreviewPlaying ? <Square size={12} className="fill-current" /> : <Volume2 size={12} />}
                             </button>
                           )}
                         </div>
                         <p className="text-[10px] text-slate-500 mt-1">Synthesis of natural voiceover.</p>
                       </div>

                       <div className="space-y-3">
                         <div className="flex items-center justify-between bg-slate-800/50 p-2 rounded-xl border border-slate-700/50">
                           <div className="flex items-center space-x-2">
                             <Volume2 size={12} className={useDubbing ? 'text-pink-400' : 'text-slate-500'} />
                             <span className="text-[10px] font-medium text-slate-300">Burn into video</span>
                           </div>
                           <div 
                               className={`w-8 h-4 rounded-full relative cursor-pointer transition-colors ${useDubbing ? 'bg-pink-500' : 'bg-slate-700'}`}
                               onClick={() => dubbedAudioBlob && setUseDubbing(!useDubbing)}
                           >
                               <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${useDubbing ? 'left-4.5 shadow-sm' : 'left-0.5'}`} />
                           </div>
                         </div>

                         <div className="flex space-x-2">
                           <button
                             onClick={isDubbing ? handleStopProcessing : handleDubbing}
                             disabled={captions.length === 0 || (isProcessing && !isDubbing) || isRendering}
                             className={`flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center transition-all ${
                                 isDubbing
                                   ? 'bg-red-600 text-white'
                                   : 'bg-pink-600 hover:bg-pink-500 text-white disabled:bg-slate-800 disabled:text-slate-600'
                             }`}
                           >
                             {isDubbing ? 'Stop' : 'Generate Dub'}
                           </button>
                           
                           {dubbedAudioBlob && !isDubbing && !isRendering && (
                             <button
                               onClick={handleExportAudio}
                               className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-pink-400 rounded-xl font-bold border border-slate-700 flex items-center justify-center transition-all shadow-lg shadow-slate-900/50"
                               title="Save Audio"
                             >
                               <Download size={18} />
                             </button>
                           )}
                         </div>
                       </div>
                     </div>

                     {/* 4. Export */}
                     <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
                        <div className="mb-3">
                         <h3 className="font-semibold text-slate-200 flex items-center">
                           <Download size={16} className="mr-2 text-emerald-400"/> Export
                         </h3>
                         <p className="text-[10px] text-slate-500 mt-1">Ready to share your creation.</p>
                       </div>
                       <div className="flex flex-col space-y-2">
                         <div className="flex space-x-2">
                           <select
                             value={exportRes}
                             onChange={(e) => setExportRes(parseInt(e.target.value))}
                             disabled={isRendering || isProcessing}
                             className="bg-slate-800 border border-slate-700 text-[10px] rounded-xl px-2 py-1.5 outline-none focus:border-emerald-500 flex-1 min-w-0"
                           >
                             {EXPORT_RESOLUTIONS.map((r, i) => (
                               <option key={r.label} value={i}>{r.label}</option>
                             ))}
                           </select>
                           <button
                               onClick={handleDownloadSRT}
                               disabled={captions.length === 0 || isRendering || isProcessing}
                               className="flex-1 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs border border-slate-700 disabled:text-slate-600"
                               title="Download Subtitles"
                           >
                               .SRT
                           </button>
                         </div>
                         <button
                             onClick={handleExportVideo}
                             disabled={captions.length === 0 || isRendering || isProcessing}
                             className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs shadow-lg shadow-emerald-500/20 flex items-center justify-center disabled:bg-slate-800 disabled:text-slate-600"
                         >
                             <Film size={14} className="mr-1"/>
                             Export MP4 Video
                         </button>
                       </div>
                     </div>

                  </div>

                  {errorMsg && (
                    <div className="mt-6 bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl flex items-start text-sm shadow-sm animate-in fade-in">
                      <AlertTriangle size={18} className="mr-3 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="font-bold">Execution Error</p>
                        <p className="opacity-80">{errorMsg}</p>
                      </div>
                    </div>
                  )}

               <StatsChart captions={captions} />
             </div>
           </div>

           <div className="w-80 md:w-96 flex-shrink-0 bg-slate-950 border-l border-slate-800/50 relative">
                <CaptionEditor 
                  captions={captions} 
                  currentTime={currentTime} 
                  onUpdateCaption={updateCaption}
                  onDeleteCaption={deleteCaption}
                  onSeek={(t) => {
                     const video = document.querySelector('video');
                     if (video) video.currentTime = t;
                  }}
                />
             </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}

export default App;