/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EditorialSoundEngine } from './audio/soundEngine';
import { exportKineticVideo } from './video/exporter';
import { KineticTypographyRenderer } from './video/renderer';
import {
  type AspectMode,
  SCENES,
  VIDEO_DURATION,
  formatTimecode,
  getActiveScene,
} from './video/timeline';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<KineticTypographyRenderer | null>(null);
  const soundRef = useRef<EditorialSoundEngine | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const timeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(true);
  const loopRef = useRef<boolean>(false);
  const aspectRef = useRef<AspectMode>('16:9');
  const lastFrameTsRef = useRef<number | null>(null);

  const [displayTime, setDisplayTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [hasEnded, setHasEnded] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [aspectMode, setAspectMode] = useState<AspectMode>('16:9');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fontsLoaded, setFontsLoaded] = useState<boolean>(false);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportCompleteMsg, setExportCompleteMsg] = useState<string | null>(null);

  // Lazy singletons
  if (!rendererRef.current) {
    rendererRef.current = new KineticTypographyRenderer();
  }
  if (!soundRef.current) {
    soundRef.current = new EditorialSoundEngine();
  }

  const drawCurrentFrame = useCallback((t: number, mode: AspectMode) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;
    const { width, height } = renderer.getResolution(mode);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderer.render(ctx, width, height, t, mode);
  }, []);

  // Load Google Fonts before initial draw for crisp editorial typography
  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      try {
        await Promise.all([
          document.fonts.load('700 120px Fraunces'),
          document.fonts.load('italic 600 96px Fraunces'),
          document.fonts.load('400 120px Fraunces'),
          document.fonts.load('700 96px "Plus Jakarta Sans"'),
          document.fonts.load('500 22px "IBM Plex Mono"'),
        ]);
        await document.fonts.ready;
      } catch {
        // fallback fonts will render if offline
      }
      if (active) {
        setFontsLoaded(true);
        drawCurrentFrame(timeRef.current, aspectRef.current);
      }
    };
    loadFonts();
    return () => {
      active = false;
    };
  }, [drawCurrentFrame]);

  // Keep refs synced with state
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    loopRef.current = loopEnabled;
  }, [loopEnabled]);

  useEffect(() => {
    aspectRef.current = aspectMode;
    drawCurrentFrame(timeRef.current, aspectMode);
  }, [aspectMode, drawCurrentFrame]);

  // Main 60fps animation loop
  useEffect(() => {
    let rafId = 0;
    let lastUiSync = 0;

    const tick = (now: number) => {
      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = now;
      }
      const dt = Math.min(0.1, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;

      if (isPlayingRef.current) {
        const prevT = timeRef.current;
        let nextT = prevT + dt;

        if (nextT >= VIDEO_DURATION) {
          if (loopRef.current) {
            nextT = nextT % VIDEO_DURATION;
            soundRef.current?.resetCursorForTime(0);
            setHasEnded(false);
          } else {
            nextT = VIDEO_DURATION;
            isPlayingRef.current = false;
            setIsPlaying(false);
            setHasEnded(true);
          }
        }

        timeRef.current = nextT;
        soundRef.current?.syncPlaybackTime(prevT, nextT);
        drawCurrentFrame(nextT, aspectRef.current);

        if (now - lastUiSync > 50 || nextT === VIDEO_DURATION) {
          setDisplayTime(nextT);
          lastUiSync = now;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [drawCurrentFrame]);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const ensureAudio = useCallback(async () => {
    const engine = soundRef.current;
    if (!engine) return;
    if (!engine.isReady()) {
      await engine.unlock();
      engine.resetCursorForTime(timeRef.current);
      setAudioUnlocked(true);
    }
  }, []);

  const togglePlay = useCallback(async () => {
    await ensureAudio();
    if (timeRef.current >= VIDEO_DURATION - 0.02) {
      timeRef.current = 0;
      setDisplayTime(0);
      setHasEnded(false);
      soundRef.current?.resetCursorForTime(0);
      drawCurrentFrame(0, aspectRef.current);
      lastFrameTsRef.current = null;
      setIsPlaying(true);
      return;
    }
    lastFrameTsRef.current = null;
    setHasEnded(false);
    setIsPlaying((prev) => !prev);
  }, [drawCurrentFrame, ensureAudio]);

  const restart = useCallback(async () => {
    await ensureAudio();
    timeRef.current = 0;
    setDisplayTime(0);
    setHasEnded(false);
    soundRef.current?.resetCursorForTime(0);
    drawCurrentFrame(0, aspectRef.current);
    lastFrameTsRef.current = null;
    setIsPlaying(true);
  }, [drawCurrentFrame, ensureAudio]);

  const seekTo = useCallback(
    async (seconds: number, keepPlaying?: boolean) => {
      await ensureAudio();
      const clamped = Math.max(0, Math.min(VIDEO_DURATION, seconds));
      timeRef.current = clamped;
      setDisplayTime(clamped);
      setHasEnded(clamped >= VIDEO_DURATION);
      soundRef.current?.resetCursorForTime(clamped);
      drawCurrentFrame(clamped, aspectRef.current);
      lastFrameTsRef.current = null;
      if (typeof keepPlaying === 'boolean') {
        setIsPlaying(keepPlaying);
      }
    },
    [drawCurrentFrame, ensureAudio]
  );

  const toggleMute = useCallback(async () => {
    const engine = soundRef.current;
    if (!engine) return;
    if (!audioUnlocked) {
      await ensureAudio();
      engine.setMuted(false);
      setIsMuted(false);
      return;
    }
    const next = !isMuted;
    engine.setMuted(next);
    setIsMuted(next);
  }, [audioUnlocked, ensureAudio, isMuted]);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (el.requestFullscreen) {
      await el.requestFullscreen();
    }
  }, []);

  const handleExport = useCallback(async () => {
    if (isExporting) {
      exportAbortRef.current?.abort();
      return;
    }
    const renderer = rendererRef.current;
    const sound = soundRef.current;
    if (!renderer || !sound) return;

    setExportError(null);
    setExportCompleteMsg(null);
    setExportProgress(0);
    setIsExporting(true);
    setIsPlaying(false);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const { blob, filename } = await exportKineticVideo(renderer, sound, {
        mode: aspectRef.current,
        includeAudio: !isMuted,
        onProgress: (p) => setExportProgress(p),
        signal: controller.signal,
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      setExportCompleteMsg(`Saved ${filename}`);
      setTimeout(() => setExportCompleteMsg(null), 5000);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setExportError(err instanceof Error ? err.message : 'Unable to export video.');
      }
    } finally {
      setIsExporting(false);
      setExportProgress(0);
      exportAbortRef.current = null;
      drawCurrentFrame(timeRef.current, aspectRef.current);
    }
  }, [drawCurrentFrame, isExporting, isMuted]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        void restart();
      } else if (e.key === 'm' || e.key === 'M') {
        void toggleMute();
      } else if (e.key === 'ArrowRight') {
        const cur = getActiveScene(timeRef.current);
        const idx = SCENES.findIndex((s) => s.id === cur.id);
        const next = SCENES[Math.min(SCENES.length - 1, idx + 1)];
        void seekTo(next.start, true);
      } else if (e.key === 'ArrowLeft') {
        const cur = getActiveScene(timeRef.current);
        const idx = SCENES.findIndex((s) => s.id === cur.id);
        const targetStart = timeRef.current - cur.start > 0.8 ? cur.start : SCENES[Math.max(0, idx - 1)].start;
        void seekTo(targetStart, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [restart, seekTo, toggleMute, togglePlay]);

  const activeScene = getActiveScene(displayTime);
  const soundActive = audioUnlocked && !isMuted;

  return (
    <div className="min-h-screen bg-[#EDE9E0] text-[#1E293B] flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="w-full max-w-[1200px] mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <a
          href="#stage"
          onClick={(e) => {
            e.preventDefault();
            void restart();
          }}
          className="font-serif text-lg font-bold tracking-tight text-[#1E293B] whitespace-nowrap shrink-0"
        >
          UPSC 2027
        </a>

        <nav
          aria-label="Film chapters"
          className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#475569]"
        >
          {SCENES.map((scene) => {
            const isActive = activeScene.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => void seekTo(scene.start, true)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4338CA] ${
                  isActive ? 'text-[#1E293B] font-semibold' : 'hover:text-[#1E293B]'
                }`}
              >
                {scene.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="block absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#4338CA]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => void handleExport()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#F7F4EE] bg-[#1E293B] hover:bg-[#4338CA] transition-colors rounded-md whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA]"
        >
          {isExporting ? (
            <>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel {Math.round(exportProgress * 100)}%</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Video</span>
            </>
          )}
        </button>
      </header>

      {/* Main Screening Room */}
      <main id="stage" className="flex-1 w-full max-w-[1200px] mx-auto px-6 pb-12 pt-2 flex flex-col justify-center">
        {/* Video Viewport Stage */}
        <div
          ref={stageRef}
          className={`relative mx-auto transition-all duration-300 ${
            isFullscreen
              ? 'w-screen h-screen bg-[#EDE9E0] flex items-center justify-center'
              : aspectMode === '16:9'
              ? 'w-full'
              : 'w-full max-w-[420px]'
          }`}
        >
          <div
            onClick={() => void togglePlay()}
            role="button"
            tabIndex={0}
            aria-label={isPlaying ? 'Pause study plan video' : 'Play study plan video'}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void togglePlay();
              }
            }}
            className={`relative bg-[#F7F4EE] border border-[#1E293B]/12 overflow-hidden shadow-[0_24px_60px_-28px_rgba(30,41,59,0.28)] cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4338CA] ${
              aspectMode === '16:9' ? 'aspect-video w-full' : 'aspect-[9/16] w-full'
            } ${isFullscreen ? (aspectMode === '16:9' ? 'max-w-[96vw] max-h-[96vh]' : 'max-h-[94vh] w-auto') : ''}`}
          >
            <canvas
              ref={canvasRef}
              className={`w-full h-full block transition-opacity duration-300 ${
                fontsLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Minimal replay overlay only when finished */}
            {hasEnded && !isPlaying && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#F7F4EE]/55 backdrop-blur-[1px] transition-opacity">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void restart();
                  }}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-[#F7F4EE] bg-[#1E293B] hover:bg-[#4338CA] rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Replay 20s Film</span>
                </button>
              </div>
            )}

            {/* Quiet export progress veil */}
            {isExporting && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 flex flex-col items-center justify-center bg-[#F7F4EE]/88 px-6 text-center"
              >
                <p className="font-serif text-2xl font-semibold text-[#1E293B]">
                  Rendering {aspectMode} Video
                </p>
                <p className="mt-2 text-sm text-[#475569] font-mono tabular-nums">
                  {Math.round(exportProgress * 100)}% · {formatTimecode(exportProgress * VIDEO_DURATION)} / 00:20.0
                </p>
                <div className="mt-5 w-64 max-w-full h-[2px] bg-[#1E293B]/15 overflow-hidden">
                  <div
                    className="h-full bg-[#4338CA] transition-[width] duration-75"
                    style={{ width: `${Math.round(exportProgress * 100)}%` }}
                  />
                </div>
                <p className="mt-3 text-xs text-[#64748B]">
                  Encoding frame-accurate typography with {!isMuted ? 'synthesized audio' : 'no audio'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Feedback notice for export */}
        {(exportError || exportCompleteMsg) && (
          <div
            role="status"
            className="mt-3 text-center text-xs font-medium text-[#475569]"
          >
            {exportError ? (
              <span className="text-red-700">{exportError}</span>
            ) : (
              <span className="text-[#4338CA]">{exportCompleteMsg}</span>
            )}
          </div>
        )}

        {/* Quiet Editorial Transport Bar */}
        <div
          className={`mt-5 mx-auto flex flex-col sm:flex-row sm:items-center gap-4 border-t border-[#1E293B]/12 pt-4 ${
            aspectMode === '16:9' ? 'w-full' : 'w-full max-w-[680px]'
          }`}
        >
          {/* Left: Playback controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void togglePlay()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-md bg-[#1E293B] text-[#F7F4EE] hover:bg-[#4338CA] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA]"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void restart()}
              aria-label="Restart"
              title="Restart (R)"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#1E293B] hover:bg-[#1E293B]/8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA]"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="ml-2 font-mono text-xs tabular-nums text-[#475569] whitespace-nowrap">
              {formatTimecode(displayTime)} / 00:20.0
            </span>
          </div>

          {/* Center: Precision hairline scrubber */}
          <div className="relative flex-1 flex items-center min-w-[160px] py-2">
            <div className="relative w-full flex items-center">
              {/* Chapter notch ticks along track */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 flex items-center h-[2px]">
                {[4, 9, 15].map((sec) => (
                  <span
                    key={sec}
                    className="absolute w-[1.5px] h-2.5 bg-[#1E293B]/25"
                    style={{ left: `${(sec / VIDEO_DURATION) * 100}%` }}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={VIDEO_DURATION}
                step={0.05}
                value={displayTime}
                aria-label="Scrub timeline"
                onChange={(e) => void seekTo(parseFloat(e.target.value), isPlaying)}
                className="editorial-scrubber relative z-10 w-full"
              />
            </div>
          </div>

          {/* Right: Audio, Loop, Format, Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleMute()}
              aria-label={soundActive ? 'Mute audio cues' : 'Enable audio cues'}
              title={soundActive ? 'Mute audio (M)' : 'Unmute subtle audio cues (M)'}
              className={`h-9 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA] ${
                soundActive
                  ? 'text-[#1E293B] hover:bg-[#1E293B]/8'
                  : 'text-[#4338CA] bg-[#4338CA]/8 hover:bg-[#4338CA]/14'
              }`}
            >
              {soundActive ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{soundActive ? 'Audio' : 'Sound On'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              aria-label={loopEnabled ? 'Disable loop' : 'Enable loop'}
              aria-pressed={loopEnabled}
              title="Loop playback"
              className={`w-9 h-9 inline-flex items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA] ${
                loopEnabled
                  ? 'bg-[#4338CA]/12 text-[#4338CA]'
                  : 'text-[#475569] hover:text-[#1E293B] hover:bg-[#1E293B]/8'
              }`}
            >
              <Repeat className="w-4 h-4" aria-hidden="true" />
            </button>

            <div
              role="group"
              aria-label="Aspect ratio"
              className="flex items-center p-0.5 rounded-md bg-[#1E293B]/8"
            >
              {(['16:9', '9:16'] as AspectMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAspectMode(mode)}
                  aria-pressed={aspectMode === mode}
                  className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#4338CA] ${
                    aspectMode === mode
                      ? 'bg-[#F7F4EE] text-[#1E293B] shadow-xs'
                      : 'text-[#475569] hover:text-[#1E293B]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Fullscreen"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#475569] hover:text-[#1E293B] hover:bg-[#1E293B]/8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA]"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Unboxed 4-Beat Editorial Sequence Strip */}
        <section
          aria-label="Timed script sequence"
          className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6"
        >
          {SCENES.map((scene) => {
            const isActive = activeScene.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => void seekTo(scene.start, true)}
                className={`text-left pt-3 border-t transition-colors group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4338CA] ${
                  isActive
                    ? 'border-[#4338CA]'
                    : 'border-[#1E293B]/15 hover:border-[#1E293B]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#64748B]">
                  <span className={isActive ? 'text-[#4338CA] font-medium' : ''}>
                    {scene.index} · {scene.title}
                  </span>
                  <span>
                    {scene.start}s–{scene.end}s
                  </span>
                </div>
                <p
                  className={`mt-2 font-serif text-[15px] leading-snug transition-colors ${
                    isActive
                      ? 'text-[#1E293B] font-semibold'
                      : 'text-[#475569] group-hover:text-[#1E293B]'
                  }`}
                >
                  {scene.transcript}
                </p>
              </button>
            );
          })}
        </section>
      </main>
    </div>
  );
}
