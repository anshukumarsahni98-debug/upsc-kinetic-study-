import { type AspectMode, VIDEO_DURATION, getActiveScene } from './timeline';

// Color palette — Editorial warm paper & deep slate ink with indigo accent
const PAPER = '#F7F4EE';
const INK = '#1E293B';
const INK_MUTED = '#475569';
const INK_SOFT = 'rgba(30, 41, 59, 0.38)';
const GRID_LINE = 'rgba(30, 41, 59, 0.055)';
const HAIRLINE = 'rgba(30, 41, 59, 0.16)';
const INDIGO = '#4338CA';
const INDIGO_SOFT = 'rgba(67, 56, 202, 0.22)';

const FONT_SERIF = '"Fraunces", Georgia, serif';
const FONT_SANS = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';

// Easing utilities (calm, snappy editorial settling)
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const invLerp = (a: number, b: number, t: number): number =>
  clamp01((t - a) / (b - a));

const easeOutExpo = (x: number): number =>
  x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);

const easeOutQuint = (x: number): number =>
  1 - Math.pow(1 - x, 5);

const easeInCubic = (x: number): number =>
  x * x * x;

const easeInOutCubic = (x: number): number =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

export class KineticTypographyRenderer {
  private grainPattern: CanvasPattern | null = null;
  private grainCanvas: HTMLCanvasElement;

  constructor() {
    this.grainCanvas = this.buildPaperGrainTile();
  }

  private buildPaperGrainTile(): HTMLCanvasElement {
    const size = 220;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const tctx = tile.getContext('2d');
    if (!tctx) return tile;

    // Seeded pseudo-random noise for deterministic archival cotton paper grain
    let seed = 202705;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const img = tctx.createImageData(size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = rand();
      // Very subtle warm speckling (barely perceptible, tactile warmth)
      const isDark = n > 0.5;
      data[i] = isDark ? 48 : 255;
      data[i + 1] = isDark ? 42 : 252;
      data[i + 2] = isDark ? 34 : 244;
      data[i + 3] = Math.floor(Math.abs(n - 0.5) * 16);
    }
    tctx.putImageData(img, 0, 0);

    // Subtle micro-fibers
    tctx.strokeStyle = 'rgba(30, 41, 59, 0.018)';
    tctx.lineWidth = 0.7;
    for (let f = 0; f < 26; f++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 6 + rand() * 14;
      const ang = rand() * Math.PI * 2;
      tctx.beginPath();
      tctx.moveTo(x, y);
      tctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      tctx.stroke();
    }
    return tile;
  }

  public getResolution(mode: AspectMode): { width: number; height: number } {
    return mode === '16:9'
      ? { width: 1920, height: 1080 }
      : { width: 1080, height: 1920 };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    rawTime: number,
    mode: AspectMode
  ): void {
    const t = Math.max(0, Math.min(VIDEO_DURATION, rawTime));
    const isPortrait = mode === '9:16';

    ctx.save();

    // 1. Archival warm paper fill
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);

    if (!this.grainPattern) {
      this.grainPattern = ctx.createPattern(this.grainCanvas, 'repeat');
    }
    if (this.grainPattern) {
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, width, height);
    }

    // Soft editorial paper edge vignette (whisper light)
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      Math.min(width, height) * 0.34,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(247, 244, 238, 0)');
    vig.addColorStop(1, 'rgba(205, 196, 178, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Master fade out at 19.25s -> 20.00s
    const fadeOutAlpha = 1 - easeInOutCubic(invLerp(19.22, 19.96, t));

    ctx.save();
    ctx.globalAlpha = fadeOutAlpha;

    // 2. Swiss editorial background grid & registration frame
    const introGridAlpha = easeOutExpo(invLerp(0.0, 0.48, t));
    this.drawEditorialFrame(ctx, width, height, t, isPortrait, introGridAlpha);

    // 3. Timed Kinetic Scenes
    if (t < 4.0) {
      this.renderScene1(ctx, width, height, t, isPortrait);
    } else if (t < 9.0) {
      this.renderScene2(ctx, width, height, t, isPortrait);
    } else if (t < 15.0) {
      this.renderScene3(ctx, width, height, t, isPortrait);
    } else {
      this.renderScene4(ctx, width, height, t, isPortrait);
    }

    // 4. Thin quiet horizontal progress bar along bottom edge
    this.drawProgressBar(ctx, width, height, t);

    ctx.restore();
    ctx.restore();
  }

  private drawEditorialFrame(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isPortrait: boolean,
    alpha: number
  ): void {
    const mx = isPortrait ? w * 0.09 : w * 0.095;
    const my = isPortrait ? h * 0.068 : h * 0.088;
    const innerW = w - mx * 2;
    const innerH = h - my * 2;

    ctx.save();
    ctx.globalAlpha *= alpha;

    // Whisper-faint vertical column hairlines
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1.5;
    const cols = isPortrait ? 3 : 6;
    for (let i = 0; i <= cols; i++) {
      const x = mx + (innerW * i) / cols;
      ctx.beginPath();
      ctx.moveTo(x, my);
      ctx.lineTo(x, h - my);
      ctx.stroke();
    }

    // Faint top & bottom margin rules
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(w - mx, my);
    ctx.moveTo(mx, h - my);
    ctx.lineTo(w - mx, h - my);
    ctx.stroke();

    // Subtle printmaker corner crop ticks
    const tick = isPortrait ? 18 : 20;
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.24)';
    ctx.lineWidth = 1.75;
    const corners: Array<[number, number, number, number]> = [
      [mx, my, 1, 1],
      [w - mx, my, -1, 1],
      [mx, h - my, 1, -1],
      [w - mx, h - my, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
      ctx.stroke();
    }

    // Whisper-quiet editorial running header
    const scene = getActiveScene(t);
    const metaSize = isPortrait ? 24 : 21;
    ctx.font = `500 ${metaSize}px ${FONT_MONO}`;
    ctx.fillStyle = INK_SOFT;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText(`${scene.index} / 04`, mx, my - (isPortrait ? 16 : 14));

    ctx.textAlign = 'right';
    ctx.fillText('UPSC · 2027', w - mx, my - (isPortrait ? 16 : 14));

    // Tiny active scene title caption bottom-left above progress
    ctx.font = `400 ${metaSize - 2}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(30, 41, 59, 0.34)';
    ctx.fillText(scene.title, mx, h - my + (isPortrait ? 18 : 16));

    // Tiny total timecode bottom-right
    ctx.font = `400 ${metaSize - 2}px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    const whole = Math.floor(t);
    const tenths = Math.floor((t - whole) * 10);
    ctx.fillText(`00:${String(whole).padStart(2, '0')}.${tenths}`, w - mx, h - my + (isPortrait ? 18 : 16));

    ctx.restore();
  }

  private drawProgressBar(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number
  ): void {
    const barH = h > 1400 ? 6 : 5;
    const y = h - barH;
    const progress = clamp01(t / VIDEO_DURATION);

    // Subtle track
    ctx.fillStyle = 'rgba(30, 41, 59, 0.1)';
    ctx.fillRect(0, y, w, barH);

    // Indigo leading progress fill
    ctx.fillStyle = INDIGO;
    ctx.fillRect(0, y, w * progress, barH);

    // Subtle chapter boundary notch marks at 4s, 9s, 15s
    ctx.fillStyle = PAPER;
    for (const mark of [4, 9, 15]) {
      const mx = (mark / VIDEO_DURATION) * w;
      ctx.fillRect(mx - 1.5, y, 3, barH);
    }
  }

  /**
   * Draws text emerging cleanly out of a crisp horizontal mask clip line.
   */
  private drawMaskedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    baselineY: number,
    fontSize: number,
    fontSpec: string,
    color: string,
    align: CanvasTextAlign,
    enterProgress: number,
    exitProgress = 0,
    letterSpacing = 0
  ): number {
    ctx.save();
    ctx.font = fontSpec;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) {
      (ctx as unknown as { letterSpacing: string }).letterSpacing = `${letterSpacing}px`;
    }

    const metrics = ctx.measureText(text);
    const width = metrics.width;
    const ascent = fontSize * 1.08;
    const descent = fontSize * 0.34;

    const clipLeft =
      align === 'center' ? x - width / 2 - 40 : align === 'right' ? x - width - 40 : x - 40;
    const clipWidth = width + 80;
    const clipTop = baselineY - ascent;
    const clipHeight = ascent + descent;

    ctx.beginPath();
    ctx.rect(clipLeft, clipTop, clipWidth, clipHeight);
    ctx.clip();

    const enterOffset = (1 - easeOutExpo(enterProgress)) * (fontSize * 1.18);
    const exitOffset = -easeInCubic(exitProgress) * (fontSize * 1.2);
    const alpha = clamp01(enterProgress * 1.6) * (1 - clamp01(exitProgress * 1.15));

    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.fillText(text, x, baselineY + enterOffset + exitOffset);

    ctx.restore();
    return width;
  }

  /**
   * Draws an organic, calligraphic fountain-pen stroke along a gentle arc.
   */
  private drawPenStroke(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    progress: number,
    color: string,
    maxWidth: number,
    bow = 4,
    alpha = 1
  ): void {
    const p = easeOutQuint(clamp01(progress));
    if (p <= 0.005) return;

    const cx = (x1 + x2) * 0.5;
    const cy = (y1 + y2) * 0.5 + bow;
    const steps = 36;
    const endStep = Math.max(1, Math.floor(steps * p));

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw tapered calligraphic segments
    for (let i = 0; i < endStep; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;

      const p0x = (1 - u0) * (1 - u0) * x1 + 2 * (1 - u0) * u0 * cx + u0 * u0 * x2;
      const p0y = (1 - u0) * (1 - u0) * y1 + 2 * (1 - u0) * u0 * cy + u0 * u0 * y2;
      const p1x = (1 - u1) * (1 - u1) * x1 + 2 * (1 - u1) * u1 * cx + u1 * u1 * x2;
      const p1y = (1 - u1) * (1 - u1) * y1 + 2 * (1 - u1) * u1 * cy + u1 * u1 * y2;

      // Slight pen-nib pressure variation
      const taper = Math.sin(u0 * Math.PI) * 0.38 + 0.62;
      ctx.lineWidth = maxWidth * taper;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawHorizontalRule(
    ctx: CanvasRenderingContext2D,
    x1: number,
    x2: number,
    y: number,
    progress: number,
    color = HAIRLINE,
    lineWidth = 2,
    alpha = 1
  ): void {
    const p = easeOutExpo(clamp01(progress));
    if (p <= 0.005) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x1 + (x2 - x1) * p, y);
    ctx.stroke();
    ctx.restore();
  }

  private drawCheckmarkBox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    boxProgress: number,
    tickProgress: number,
    exitAlpha: number
  ): void {
    ctx.save();
    ctx.globalAlpha *= exitAlpha;

    // Quiet unboxed hairline frame
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
    ctx.lineWidth = 2.6;
    const bp = easeOutExpo(clamp01(boxProgress));
    if (bp > 0.01) {
      ctx.save();
      ctx.globalAlpha *= bp;
      ctx.strokeRect(x, y, size, size);
      ctx.restore();
    }

    // Subtle indigo tint fill once checked
    if (tickProgress > 0.1) {
      ctx.fillStyle = `rgba(67, 56, 202, ${0.06 * clamp01(tickProgress)})`;
      ctx.fillRect(x, y, size, size);
    }

    // Hand-drawn checkmark extending slightly past top-right corner
    const p = easeOutQuint(clamp01(tickProgress));
    if (p > 0.01) {
      const a = { x: x + size * 0.2, y: y + size * 0.54 };
      const b = { x: x + size * 0.43, y: y + size * 0.78 };
      const c = { x: x + size * 0.96, y: y + size * 0.14 };

      ctx.strokeStyle = INDIGO;
      ctx.lineWidth = Math.max(4, size * 0.1);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (p <= 0.38) {
        const seg = p / 0.38;
        ctx.lineTo(a.x + (b.x - a.x) * seg, a.y + (b.y - a.y) * seg);
      } else {
        ctx.lineTo(b.x, b.y);
        const seg = (p - 0.38) / 0.62;
        ctx.lineTo(b.x + (c.x - b.x) * seg, b.y + (c.y - b.y) * seg);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // SCENE 1 (0s – 4s): "2027. ONE GOAL. ONE DISCIPLINE."
  // =========================================================================
  private renderScene1(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isPortrait: boolean
  ): void {
    const mx = isPortrait ? w * 0.11 : w * 0.125;
    const exitBase = invLerp(3.54, 3.96, t);
    const exit2 = invLerp(3.58, 3.97, t);
    const exit3 = invLerp(3.62, 3.98, t);

    const yearSize = isPortrait ? 196 : 210;
    const headSize = isPortrait ? 92 : 108;

    const baseY1 = isPortrait ? h * 0.36 : h * 0.42;
    const baseY2 = baseY1 + (isPortrait ? 132 : 138);
    const baseY3 = baseY2 + (isPortrait ? 124 : 134);

    // Subtle hairline accent rule beside 2027
    const ruleP = invLerp(0.45, 1.05, t);
    const ruleExit = 1 - easeInCubic(exitBase);
    const yearW = this.drawMaskedText(
      ctx,
      '2027.',
      mx,
      baseY1,
      yearSize,
      `700 ${yearSize}px ${FONT_SERIF}`,
      INDIGO,
      'left',
      invLerp(0.14, 0.78, t),
      exitBase,
      -5
    );

    if (!isPortrait) {
      this.drawHorizontalRule(
        ctx,
        mx + yearW + 42,
        w - mx,
        baseY1 - yearSize * 0.28,
        ruleP,
        HAIRLINE,
        2,
        ruleExit
      );
      // Quiet right-aligned edition tag on the rule line
      const tagAlpha = clamp01(invLerp(0.75, 1.25, t)) * ruleExit;
      ctx.save();
      ctx.globalAlpha *= tagAlpha;
      ctx.font = `500 22px ${FONT_MONO}`;
      ctx.fillStyle = INK_SOFT;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('STUDY PLAN', w - mx, baseY1 - yearSize * 0.28 - 14);
      ctx.restore();
    } else {
      this.drawHorizontalRule(
        ctx,
        mx,
        w - mx,
        baseY1 + 26,
        ruleP,
        HAIRLINE,
        2,
        ruleExit
      );
    }

    // "ONE GOAL."
    this.drawMaskedText(
      ctx,
      'ONE GOAL.',
      mx,
      baseY2,
      headSize,
      `700 ${headSize}px ${FONT_SANS}`,
      INK,
      'left',
      invLerp(0.88, 1.48, t),
      exit2,
      -2.5
    );

    // "ONE DISCIPLINE." with animated indigo pen-stroke underline beneath "DISCIPLINE."
    const prefix = 'ONE ';
    const keyWord = 'DISCIPLINE.';
    const sansFont = `700 ${headSize}px ${FONT_SANS}`;

    ctx.save();
    ctx.font = sansFont;
    if ('letterSpacing' in ctx) {
      (ctx as unknown as { letterSpacing: string }).letterSpacing = '-2.5px';
    }
    const prefixW = ctx.measureText(prefix).width;
    const keyW = ctx.measureText(keyWord).width;
    ctx.restore();

    if (isPortrait) {
      // Two crisp stacked lines on portrait reel for bold framing
      this.drawMaskedText(
        ctx,
        'ONE',
        mx,
        baseY3,
        headSize,
        sansFont,
        INK,
        'left',
        invLerp(1.58, 2.15, t),
        exit3,
        -2.5
      );
      const line4Y = baseY3 + 114;
      const wKey = this.drawMaskedText(
        ctx,
        keyWord,
        mx,
        line4Y,
        headSize,
        sansFont,
        INK,
        'left',
        invLerp(1.72, 2.28, t),
        exit3,
        -2.5
      );
      this.drawPenStroke(
        ctx,
        mx - 4,
        line4Y + 20,
        mx + wKey + 2,
        line4Y + 18,
        invLerp(2.14, 2.74, t),
        INDIGO,
        7,
        5,
        1 - easeInCubic(exit3)
      );
    } else {
      this.drawMaskedText(
        ctx,
        prefix,
        mx,
        baseY3,
        headSize,
        sansFont,
        INK,
        'left',
        invLerp(1.58, 2.18, t),
        exit3,
        -2.5
      );
      this.drawMaskedText(
        ctx,
        keyWord,
        mx + prefixW + 4,
        baseY3,
        headSize,
        sansFont,
        INK,
        'left',
        invLerp(1.68, 2.26, t),
        exit3,
        -2.5
      );
      this.drawPenStroke(
        ctx,
        mx + prefixW + 2,
        baseY3 + 22,
        mx + prefixW + keyW + 8,
        baseY3 + 19,
        invLerp(2.14, 2.76, t),
        INDIGO,
        7.5,
        5.5,
        1 - easeInCubic(exit3)
      );
    }
  }

  // =========================================================================
  // SCENE 2 (4s – 9s): "Don't just read PYQs." -> "Decode their demand."
  // =========================================================================
  private renderScene2(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isPortrait: boolean
  ): void {
    const mx = isPortrait ? w * 0.11 : w * 0.125;
    const centerX = w * 0.5;

    // Beat 2A: 4.0s – 6.28s ("Don't just read PYQs.")
    if (t < 6.32) {
      const exitA = invLerp(5.84, 6.26, t);
      const sizeA = isPortrait ? 84 : 98;
      const fontSans = `500 ${sizeA}px ${FONT_SANS}`;
      const fontSerif = `italic 600 ${sizeA + 8}px ${FONT_SERIF}`;

      if (isPortrait) {
        const y1 = h * 0.44;
        const y2 = y1 + 114;
        const y3 = y2 + 122;

        this.drawMaskedText(ctx, "Don't", mx, y1, sizeA, fontSans, INK_MUTED, 'left', invLerp(4.06, 4.58, t), exitA, -1.5);
        const jrW = this.drawMaskedText(ctx, 'just read', mx, y2, sizeA, fontSans, INK, 'left', invLerp(4.18, 4.7, t), exitA, -1.5);
        // Indigo diagonal pen strikethrough across "just read"
        this.drawPenStroke(
          ctx,
          mx - 6,
          y2 - sizeA * 0.24,
          mx + jrW + 10,
          y2 - sizeA * 0.36,
          invLerp(5.04, 5.56, t),
          INDIGO,
          6.5,
          -3,
          1 - easeInCubic(exitA)
        );
        this.drawMaskedText(ctx, 'PYQs.', mx, y3, sizeA + 8, fontSerif, INK, 'left', invLerp(4.42, 4.96, t), exitA, -2);
      } else {
        const lineY = h * 0.52;
        ctx.save();
        ctx.font = fontSans;
        if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '-2px';
        const wDont = ctx.measureText("Don't ").width;
        const wJust = ctx.measureText('just read ').width;
        const wJustExact = ctx.measureText('just read').width;
        ctx.font = fontSerif;
        const wPyq = ctx.measureText('PYQs.').width;
        ctx.restore();

        const totalW = wDont + wJust + wPyq;
        const startX = centerX - totalW / 2;

        this.drawMaskedText(ctx, "Don't", startX, lineY, sizeA, fontSans, INK_MUTED, 'left', invLerp(4.05, 4.58, t), exitA, -2);
        this.drawMaskedText(ctx, 'just read', startX + wDont, lineY, sizeA, fontSans, INK, 'left', invLerp(4.16, 4.68, t), exitA, -2);
        this.drawMaskedText(ctx, 'PYQs.', startX + wDont + wJust, lineY, sizeA + 8, fontSerif, INK, 'left', invLerp(4.42, 4.96, t), exitA, -2);

        // Decisive indigo pen strikethrough over "just read"
        this.drawPenStroke(
          ctx,
          startX + wDont - 6,
          lineY - sizeA * 0.23,
          startX + wDont + wJustExact + 8,
          lineY - sizeA * 0.37,
          invLerp(5.05, 5.56, t),
          INDIGO,
          7,
          -4,
          1 - easeInCubic(exitA)
        );
      }
    }

    // Beat 2B: 6.18s – 9.00s ("Decode their demand.")
    if (t >= 6.15) {
      const exitB = invLerp(8.56, 8.96, t);
      const exitAlpha = 1 - easeInCubic(exitB);
      const sizeDecode = isPortrait ? 132 : 148;
      const sizeRest = isPortrait ? 78 : 96;

      if (isPortrait) {
        const y1 = h * 0.45;
        const y2 = y1 + 114;
        const y3 = y2 + 94;

        const dw = this.drawMaskedText(
          ctx,
          'Decode',
          mx,
          y1,
          sizeDecode,
          `italic 700 ${sizeDecode}px ${FONT_SERIF}`,
          INDIGO,
          'left',
          invLerp(6.18, 6.86, t),
          exitB,
          -3.5
        );
        this.drawPenStroke(
          ctx,
          mx - 4,
          y1 + 22,
          mx + dw + 4,
          y1 + 18,
          invLerp(6.68, 7.22, t),
          INDIGO,
          7.5,
          6,
          exitAlpha
        );
        this.drawMaskedText(
          ctx,
          'their',
          mx,
          y2,
          sizeRest,
          `600 ${sizeRest}px ${FONT_SANS}`,
          INK_MUTED,
          'left',
          invLerp(6.48, 7.04, t),
          exitB,
          -2
        );
        this.drawMaskedText(
          ctx,
          'demand.',
          mx,
          y3,
          sizeRest + 10,
          `700 ${sizeRest + 10}px ${FONT_SANS}`,
          INK,
          'left',
          invLerp(6.6, 7.16, t),
          exitB,
          -2.5
        );
      } else {
        const yTop = h * 0.46;
        const yBot = yTop + 148;

        // Quiet hairline alignment tick above Decode
        this.drawHorizontalRule(
          ctx,
          centerX - 60,
          centerX + 60,
          yTop - sizeDecode * 0.96,
          invLerp(6.18, 6.56, t),
          INDIGO_SOFT,
          2.5,
          exitAlpha
        );

        const dw = this.drawMaskedText(
          ctx,
          'Decode',
          centerX,
          yTop,
          sizeDecode,
          `italic 700 ${sizeDecode}px ${FONT_SERIF}`,
          INDIGO,
          'center',
          invLerp(6.18, 6.86, t),
          exitB,
          -3.5
        );

        this.drawPenStroke(
          ctx,
          centerX - dw / 2 - 4,
          yTop + 20,
          centerX + dw / 2 + 6,
          yTop + 17,
          invLerp(6.68, 7.22, t),
          INDIGO,
          7.5,
          6,
          exitAlpha
        );

        this.drawMaskedText(
          ctx,
          'their demand.',
          centerX,
          yBot,
          sizeRest,
          `700 ${sizeRest}px ${FONT_SANS}`,
          INK,
          'center',
          invLerp(6.52, 7.14, t),
          exitB,
          -2.5
        );
      }
    }
  }

  // =========================================================================
  // SCENE 3 (9s – 15s): "Crisp Structure." / "3 Solid Examples." / "1 Hand-Drawn Diagram."
  // =========================================================================
  private renderScene3(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isPortrait: boolean
  ): void {
    const mx = isPortrait ? w * 0.1 : w * 0.125;
    const contentW = w - mx * 2;
    const rowH = isPortrait ? 248 : 196;
    const topY = isPortrait ? h * 0.28 : h * 0.255;

    const exitBase = invLerp(14.54, 14.95, t);
    const globalExitAlpha = 1 - easeInCubic(exitBase);

    const items: Array<{
      tStart: number;
      lead: string;
      accent: string;
      kind: 'structure' | 'examples' | 'diagram';
    }> = [
      { tStart: 9.2, lead: 'Crisp ', accent: 'Structure.', kind: 'structure' },
      { tStart: 11.0, lead: '3 Solid ', accent: 'Examples.', kind: 'examples' },
      { tStart: 12.8, lead: '1 Hand-Drawn ', accent: 'Diagram.', kind: 'diagram' },
    ];

    // Top rule
    this.drawHorizontalRule(ctx, mx, w - mx, topY, invLerp(9.05, 9.42, t), HAIRLINE, 2, globalExitAlpha);

    const fontSize = isPortrait ? 60 : 72;
    const checkSize = isPortrait ? 48 : 54;

    items.forEach((item, idx) => {
      const rowTop = topY + idx * rowH;
      const rowMid = rowTop + rowH * 0.5;
      const rowExit = invLerp(14.54 + idx * 0.04, 14.94 + idx * 0.03, t);
      const rowExitAlpha = 1 - easeInCubic(rowExit);

      // Checkmark
      const cbX = mx;
      const cbY = rowMid - checkSize * 0.52;
      this.drawCheckmarkBox(
        ctx,
        cbX,
        cbY,
        checkSize,
        invLerp(item.tStart - 0.08, item.tStart + 0.18, t),
        invLerp(item.tStart, item.tStart + 0.36, t),
        rowExitAlpha
      );

      // Text placement
      const textX = cbX + checkSize + (isPortrait ? 32 : 46);
      const baselineY = rowMid + fontSize * 0.32;

      if (isPortrait) {
        // Two-line compact lockup on vertical Reels format so nothing clips
        const leadY = rowMid - 12;
        const accentY = rowMid + fontSize * 0.94;
        this.drawMaskedText(
          ctx,
          item.lead.trim(),
          textX,
          leadY,
          fontSize - 4,
          `600 ${fontSize - 4}px ${FONT_SANS}`,
          INK,
          'left',
          invLerp(item.tStart + 0.08, item.tStart + 0.58, t),
          rowExit,
          -1.6
        );
        const accW = this.drawMaskedText(
          ctx,
          item.accent,
          textX,
          accentY,
          fontSize + 4,
          `italic 600 ${fontSize + 4}px ${FONT_SERIF}`,
          INDIGO,
          'left',
          invLerp(item.tStart + 0.18, item.tStart + 0.68, t),
          rowExit,
          -1.5
        );
        this.drawPenStroke(
          ctx,
          textX - 2,
          accentY + 14,
          textX + accW + 2,
          accentY + 12,
          invLerp(item.tStart + 0.55, item.tStart + 1.0, t),
          INDIGO_SOFT,
          4.5,
          3,
          rowExitAlpha
        );
      } else {
        const sansSpec = `600 ${fontSize}px ${FONT_SANS}`;
        const serifSpec = `italic 600 ${fontSize + 6}px ${FONT_SERIF}`;

        ctx.save();
        ctx.font = sansSpec;
        if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '-1.8px';
        const leadW = ctx.measureText(item.lead).width;
        ctx.restore();

        this.drawMaskedText(
          ctx,
          item.lead,
          textX,
          baselineY,
          fontSize,
          sansSpec,
          INK,
          'left',
          invLerp(item.tStart + 0.08, item.tStart + 0.58, t),
          rowExit,
          -1.8
        );
        const accW = this.drawMaskedText(
          ctx,
          item.accent,
          textX + leadW + 2,
          baselineY,
          fontSize + 6,
          serifSpec,
          INDIGO,
          'left',
          invLerp(item.tStart + 0.18, item.tStart + 0.68, t),
          rowExit,
          -1.6
        );
        this.drawPenStroke(
          ctx,
          textX + leadW,
          baselineY + 16,
          textX + leadW + accW + 4,
          baselineY + 14,
          invLerp(item.tStart + 0.52, item.tStart + 0.98, t),
          INDIGO_SOFT,
          5,
          3,
          rowExitAlpha
        );
      }

      // Minimal right-side editorial schematic glyph (pure ink lines, no clutter)
      const glyphP = invLerp(item.tStart + 0.25, item.tStart + 1.05, t);
      const glyphX = isPortrait ? w - mx - 122 : w - mx - 180;
      const glyphW = isPortrait ? 112 : 168;
      this.drawMethodGlyph(ctx, item.kind, glyphX, rowMid, glyphW, glyphP, rowExitAlpha);

      // Divider rule under each row
      this.drawHorizontalRule(
        ctx,
        mx,
        w - mx,
        rowTop + rowH,
        invLerp(item.tStart + 0.45, item.tStart + 0.92, t),
        HAIRLINE,
        2,
        rowExitAlpha
      );
    });

    // Ensure no unused warning
    void contentW;
  }

  private drawMethodGlyph(
    ctx: CanvasRenderingContext2D,
    kind: 'structure' | 'examples' | 'diagram',
    x: number,
    midY: number,
    width: number,
    progress: number,
    exitAlpha: number
  ): void {
    const p = clamp01(progress);
    if (p <= 0.01) return;

    ctx.save();
    ctx.globalAlpha *= exitAlpha;

    if (kind === 'structure') {
      // Minimal 3-part answer blueprint (Intro / Body / Conclusion)
      const y1 = midY - 26;
      const y2 = midY;
      const y3 = midY + 26;
      this.drawHorizontalRule(ctx, x, x + width * 0.44, y1, invLerp(0.0, 0.35, p), INDIGO, 4.5, 1);
      this.drawHorizontalRule(ctx, x, x + width, y2 - 6, invLerp(0.2, 0.65, p), INK_SOFT, 3, 1);
      this.drawHorizontalRule(ctx, x, x + width * 0.88, y2 + 6, invLerp(0.32, 0.78, p), INK_SOFT, 3, 1);
      this.drawHorizontalRule(ctx, x, x + width * 0.56, y3, invLerp(0.55, 0.95, p), INK, 3.5, 1);
    } else if (kind === 'examples') {
      // 3 clean Roman numeral tally dots: I · II · III
      const numerals = ['I', 'II', 'III'];
      const step = width / 3;
      numerals.forEach((n, i) => {
        const localP = easeOutExpo(invLerp(i * 0.24, i * 0.24 + 0.45, p));
        if (localP <= 0.01) return;
        const cx = x + step * i + step * 0.5;
        ctx.save();
        ctx.globalAlpha *= localP;
        ctx.strokeStyle = i === 2 ? INDIGO : HAIRLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, midY, 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = `600 20px ${FONT_SERIF}`;
        ctx.fillStyle = i === 2 ? INDIGO : INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n, cx, midY + 1);
        ctx.restore();
      });
    } else if (kind === 'diagram') {
      // Minimal hand-drawn triangle node diagram
      const cx = x + width * 0.5;
      const top = { x: cx, y: midY - 34 };
      const bl = { x: cx - 44, y: midY + 26 };
      const br = { x: cx + 44, y: midY + 26 };

      this.drawPenStroke(ctx, top.x, top.y, bl.x, bl.y, invLerp(0.0, 0.4, p), INK, 3, -3, 1);
      this.drawPenStroke(ctx, bl.x, bl.y, br.x, br.y, invLerp(0.24, 0.62, p), INK, 3, 3, 1);
      this.drawPenStroke(ctx, br.x, br.y, top.x, top.y, invLerp(0.45, 0.85, p), INK, 3, 3, 1);

      const nodeScale = easeOutExpo(invLerp(0.55, 0.98, p));
      if (nodeScale > 0.02) {
        [top, bl, br].forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, (idx === 0 ? 8.5 : 6.5) * nodeScale, 0, Math.PI * 2);
          ctx.fillStyle = idx === 0 ? INDIGO : PAPER;
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = idx === 0 ? INDIGO : INK;
          ctx.stroke();
        });
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // SCENE 4 (15s – 20s): "Write daily. Refine weekly." -> "Enter 2027 ready."
  // =========================================================================
  private renderScene4(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    isPortrait: boolean
  ): void {
    const centerX = w * 0.5;
    const mx = isPortrait ? w * 0.11 : w * 0.125;

    // Beat 4A: 15.0s – 16.92s ("Write daily. Refine weekly.")
    if (t < 16.96) {
      const exitA = invLerp(16.46, 16.9, t);
      const exitAlpha = 1 - easeInCubic(exitA);
      const size = isPortrait ? 86 : 94;

      if (isPortrait) {
        const y1 = h * 0.45;
        const y2 = y1 + 122;
        this.drawMaskedText(ctx, 'Write daily.', mx, y1, size, `700 ${size}px ${FONT_SANS}`, INK, 'left', invLerp(15.04, 15.56, t), exitA, -2);
        const rw = this.drawMaskedText(ctx, 'Refine weekly.', mx, y2, size + 6, `italic 600 ${size + 6}px ${FONT_SERIF}`, INDIGO, 'left', invLerp(15.54, 16.08, t), exitA, -2);
        this.drawPenStroke(ctx, mx - 2, y2 + 18, mx + rw + 4, y2 + 15, invLerp(15.92, 16.36, t), INDIGO, 6.5, 4.5, exitAlpha);
      } else {
        const y1 = h * 0.445;
        const y2 = y1 + 132;
        this.drawMaskedText(ctx, 'Write daily.', centerX, y1, size, `700 ${size}px ${FONT_SANS}`, INK, 'center', invLerp(15.04, 15.56, t), exitA, -2);
        const rw = this.drawMaskedText(ctx, 'Refine weekly.', centerX, y2, size + 8, `italic 600 ${size + 8}px ${FONT_SERIF}`, INDIGO, 'center', invLerp(15.54, 16.08, t), exitA, -2);
        this.drawPenStroke(ctx, centerX - rw / 2 - 4, y2 + 20, centerX + rw / 2 + 4, y2 + 17, invLerp(15.92, 16.36, t), INDIGO, 6.5, 5, exitAlpha);
      }
    }

    // Beat 4B: 16.88s – 20.00s ("Enter 2027 ready." — holds cleanly before fading out)
    if (t >= 16.84) {
      const enterMain = invLerp(16.88, 17.58, t);
      const enterYear = invLerp(16.96, 17.66, t);
      const enterReady = invLerp(17.08, 17.76, t);

      if (isPortrait) {
        const size = 128;
        const y1 = h * 0.41;
        const y2 = y1 + 148;
        const y3 = y2 + 136;

        this.drawMaskedText(ctx, 'Enter', centerX, y1, size - 14, `400 ${size - 14}px ${FONT_SERIF}`, INK, 'center', enterMain, 0, -2);
        const yw = this.drawMaskedText(ctx, '2027', centerX, y2, size + 36, `700 ${size + 36}px ${FONT_SERIF}`, INDIGO, 'center', enterYear, 0, -4);
        this.drawPenStroke(ctx, centerX - yw / 2 - 8, y2 + 24, centerX + yw / 2 + 8, y2 + 20, invLerp(17.44, 18.02, t), INDIGO, 8.5, 6.5, 1);
        this.drawMaskedText(ctx, 'ready.', centerX, y3, size - 14, `italic 400 ${size - 14}px ${FONT_SERIF}`, INK, 'center', enterReady, 0, -2);
      } else {
        const size = 136;
        const lineY = h * 0.525;
        const regFont = `400 ${size}px ${FONT_SERIF}`;
        const boldFont = `700 ${size + 12}px ${FONT_SERIF}`;
        const italicFont = `italic 400 ${size}px ${FONT_SERIF}`;

        ctx.save();
        ctx.font = regFont;
        if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '-2.5px';
        const wEnter = ctx.measureText('Enter ').width;
        ctx.font = boldFont;
        const wYear = ctx.measureText('2027').width;
        const wYearSpace = ctx.measureText('2027 ').width;
        ctx.font = italicFont;
        const wReady = ctx.measureText('ready.').width;
        ctx.restore();

        const totalW = wEnter + wYearSpace + wReady;
        const startX = centerX - totalW / 2;

        // Subtle framing hairline above the finale lockup
        this.drawHorizontalRule(
          ctx,
          centerX - 48,
          centerX + 48,
          lineY - size * 1.18,
          invLerp(16.95, 17.45, t),
          HAIRLINE,
          2,
          1
        );

        this.drawMaskedText(ctx, 'Enter', startX, lineY, size, regFont, INK, 'left', enterMain, 0, -2.5);
        this.drawMaskedText(ctx, '2027', startX + wEnter, lineY, size + 12, boldFont, INDIGO, 'left', enterYear, 0, -3.5);
        this.drawMaskedText(ctx, 'ready.', startX + wEnter + wYearSpace, lineY, size, italicFont, INK, 'left', enterReady, 0, -2.5);

        // Confident signature indigo underline beneath "2027"
        this.drawPenStroke(
          ctx,
          startX + wEnter - 8,
          lineY + 24,
          startX + wEnter + wYear + 10,
          lineY + 20,
          invLerp(17.44, 18.02, t),
          INDIGO,
          8.5,
          6.5,
          1
        );

        // Quiet single-line subtitle settling beneath finale
        const subAlpha = easeOutExpo(invLerp(17.75, 18.25, t));
        ctx.save();
        ctx.globalAlpha *= subAlpha;
        ctx.font = `500 22px ${FONT_MONO}`;
        ctx.fillStyle = INK_SOFT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('ONE GOAL  ·  ONE DISCIPLINE', centerX, lineY + 62);
        ctx.restore();
      }
    }
  }
}
