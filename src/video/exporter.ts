import { EditorialSoundEngine } from '../audio/soundEngine';
import { KineticTypographyRenderer } from './renderer';
import { type AspectMode, VIDEO_DURATION } from './timeline';

export interface ExportOptions {
  mode: AspectMode;
  includeAudio: boolean;
  onProgress: (progress: number) => void;
  signal: AbortSignal;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return undefined;
}

export async function exportKineticVideo(
  renderer: KineticTypographyRenderer,
  soundEngine: EditorialSoundEngine,
  options: ExportOptions
): Promise<{ blob: Blob; filename: string }> {
  const { mode, includeAudio, onProgress, signal } = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  await document.fonts.ready;

  const { width, height } = renderer.getResolution(mode);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas rendering context.');
  }

  // Paint initial frame
  renderer.render(ctx, width, height, 0, mode);

  const fps = 30;
  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  let audioCleanup: (() => void) | null = null;
  if (includeAudio) {
    const audioObj = soundEngine.scheduleExportAudioStream();
    if (audioObj) {
      audioObj.stream.getAudioTracks().forEach((track) => tracks.push(track));
      audioCleanup = audioObj.stop;
    }
  }

  const combinedStream = new MediaStream(tracks);
  const mimeType = pickSupportedMimeType();

  const recorder = new MediaRecorder(combinedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: mode === '16:9' ? 8_000_000 : 7_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      if (audioCleanup) {
        audioCleanup();
        audioCleanup = null;
      }
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      cleanup();
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    signal.addEventListener('abort', handleAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Recording failed during video encoding.'));
    };

    recorder.onstop = () => {
      signal.removeEventListener('abort', handleAbort);
      if (finished) return;
      finished = true;
      cleanup();
      onProgress(1);
      const blob = new Blob(chunks, { type: mimeType ?? 'video/webm' });
      const ratioTag = mode === '16:9' ? '16x9' : '9x16';
      resolve({ blob, filename: `upsc-2027-study-plan-${ratioTag}.webm` });
    };

    recorder.start(200);
    const startTs = performance.now();

    const step = (now: number) => {
      if (finished || signal.aborted) return;
      const elapsedSec = (now - startTs) / 1000;
      const clampedSec = Math.min(VIDEO_DURATION, elapsedSec);

      renderer.render(ctx, width, height, clampedSec, mode);
      onProgress(clampedSec / VIDEO_DURATION);

      if (elapsedSec >= VIDEO_DURATION + 0.08) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}
