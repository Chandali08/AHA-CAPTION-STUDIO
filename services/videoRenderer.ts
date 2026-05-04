import { Caption } from '../types';

export const renderVideoWithCaptions = (
  videoUrl: string,
  captions: Caption[],
  onProgress: (progress: number) => void,
  signal?: AbortSignal,
  dubAudioBlob?: Blob | null,
  targetWidth?: number,
  targetHeight?: number
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    // Early check if already aborted
    if (signal?.aborted) {
        return reject(new DOMException('Aborted', 'AbortError'));
    }

    const video = document.createElement('video');
    video.src = videoUrl;
    video.muted = false; 
    video.volume = 1.0;
    video.playsInline = true;
    // CrossOrigin might be needed if video is from external URL, though here it's blob usually
    video.crossOrigin = 'anonymous';

    // Create canvas
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false }); // Optimization

    if (!ctx) {
      reject(new Error("Could not create canvas context"));
      return;
    }

    let audioCtx: AudioContext | null = null;
    let dest: MediaStreamAudioDestinationNode | null = null;
    let sourceNode: MediaElementAudioSourceNode | null = null;
    let dubSourceNode: AudioBufferSourceNode | null = null;
    let recorder: MediaRecorder | null = null;
    let animationFrameId: number | null = null;

    // Cleanup function to be called on completion, error, or abort
    const cleanup = () => {
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(console.error);
      }
      if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      canvas.remove();
    };

    // Listen for abort signal
    if (signal) {
        signal.addEventListener('abort', () => {
            cleanup();
            reject(new DOMException('Aborted', 'AbortError'));
        });
    }

    const startProcessing = async () => {
      try {
        // Wait for metadata to size canvas
        await new Promise<void>((res, rej) => {
            if (video.readyState >= 1) {
                res();
            } else {
                video.onloadedmetadata = () => res();
                video.onerror = (e) => rej(new Error("Video load error: " + (e as any).message));
            }
        });

        if (signal?.aborted) return;

        const originalWidth = video.videoWidth;
        const originalHeight = video.videoHeight;
        const aspectRatio = originalWidth / originalHeight;

        let finalWidth = originalWidth;
        let finalHeight = originalHeight;

        if (targetWidth && targetHeight) {
          // Calculate fitting dimensions while maintaining aspect ratio
          // or if the user wants specifically 1080/720, we follow the target but fit the video
          
          // User asked for "1080, 720" which usually means the "short side" (height for landscape, width for portrait)
          // But 1080p is specifically 1920x1080. 
          // If the video is landscape, use targetWidth as width.
          // If the video is portrait, use targetWidth as height.
          
          if (aspectRatio >= 1) {
            // Landscape or Square
            finalWidth = targetWidth;
            finalHeight = targetWidth / aspectRatio;
          } else {
            // Portrait
            finalHeight = targetWidth; // targetWidth used as the "major" dimension
            finalWidth = targetWidth * aspectRatio;
          }
          
          // Ensure even numbers for H.264
          finalWidth = Math.floor(finalWidth / 2) * 2;
          finalHeight = Math.floor(finalHeight / 2) * 2;
        }

        canvas.width = finalWidth;
        canvas.height = finalHeight;

        // Setup Audio Context
        try {
            audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            dest = audioCtx.createMediaStreamDestination();
            
            // Handle Audio Routing
            if (dubAudioBlob) {
                const arrayBuffer = await dubAudioBlob.arrayBuffer();
                const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
                
                dubSourceNode = audioCtx.createBufferSource();
                dubSourceNode.buffer = audioBuffer;
                dubSourceNode.connect(dest);
            } else {
                sourceNode = audioCtx.createMediaElementSource(video);
                sourceNode.connect(dest);
            }

        } catch (e) {
            console.warn("Audio capture/dubbing setup failed:", e);
        }

        // Setup MediaRecorder
        const stream = canvas.captureStream(30);
        
        if (dest) {
            const audioTrack = dest.stream.getAudioTracks()[0];
            if (audioTrack) {
                stream.addTrack(audioTrack);
            }
        }

        // MP4 support prioritization
        const mimeTypes = [
            'video/mp4;codecs=avc1.4d401e,mp4a.40.2', 
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm'
        ];
        const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || 'video/webm';

        const videoBitrate = (finalWidth * finalHeight > 1280 * 720) ? 12000000 : 8000000;

        recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: videoBitrate
        });

        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = () => {
          if (signal?.aborted) return;
          const blob = new Blob(chunks, { type: mimeType });
          cleanup();
          resolve(blob);
        };

        recorder.onerror = (e) => {
            if (signal?.aborted) return;
            cleanup();
            reject(new Error("Recorder error: " + (e as any).error));
        };

        // Drawing Logic
        const drawFrame = () => {
            if (signal?.aborted) return;
            if (video.paused || video.ended) return;

            // Draw video frame to fill canvas
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            // Progress update
            if (video.duration) {
                onProgress(Math.min(video.currentTime / video.duration, 1));
            }

            // Draw active caption
            const time = video.currentTime;
            const activeCaption = captions.find(c => time >= c.start && time <= c.end);
            
            if (activeCaption) {
                drawCaption(ctx, activeCaption.text, canvas.width, canvas.height);
            }

            animationFrameId = requestAnimationFrame(drawFrame);
        };

        video.onplay = () => {
            drawFrame();
        };

        video.onended = () => {
            if (recorder && recorder.state === 'recording') {
                recorder.stop();
            }
        };

        video.onerror = (e) => {
            if (signal?.aborted) return;
            cleanup();
            reject(new Error("Video playback error during render"));
        };

        // Start process
        await video.play();
        if (dubSourceNode) {
            dubSourceNode.start(0); 
        }
        recorder.start();

      } catch (e) {
        if (signal?.aborted) return;
        cleanup();
        reject(e);
      }
    };

    startProcessing();
  });
};

function drawCaption(ctx: CanvasRenderingContext2D, text: string, width: number, height: number) {
    // Responsive styling
    const fontSize = Math.max(20, height * 0.05); 
    ctx.font = `bold ${fontSize}px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    
    const x = width / 2;
    // Position 10% from bottom
    const bottomMargin = height * 0.1;
    const y = height - bottomMargin;
    
    // Split text into lines
    const maxLineWidth = width * 0.8;
    const words = text.split(' ');
    let line = '';
    const lines = [];

    for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        const testWidth = metrics.width;
        if (testWidth > maxLineWidth && n > 0) {
            lines.push(line);
            line = words[n] + ' ';
        } else {
            line = testLine;
        }
    }
    lines.push(line);

    // Draw lines (bottom up approach to keep baseline at Y)
    const lineHeight = fontSize * 1.3;
    
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Stroke setup (outline)
    ctx.strokeStyle = 'black';
    ctx.lineWidth = fontSize * 0.2;
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'white';

    // Draw in reverse order so we stack upwards
    for (let i = lines.length - 1; i >= 0; i--) {
        const lineText = lines[i].trim();
        const lineIndexFromBottom = (lines.length - 1) - i;
        const currentY = y - (lineIndexFromBottom * lineHeight);

        ctx.strokeText(lineText, x, currentY);
        ctx.fillText(lineText, x, currentY);
    }
}