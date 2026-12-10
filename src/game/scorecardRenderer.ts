import { TileState } from './lexEngine';
import { ScorecardSpec, ScorecardTileColors } from './scorecardSpec';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function getTileColors(
  state: TileState,
  tileColors?: ScorecardTileColors
): { fill: string; stroke: string } {
  switch (state) {
    case 'correct':
      return tileColors
        ? { fill: tileColors.correct.bg, stroke: tileColors.correct.border }
        : { fill: '#10B981', stroke: '#34D399' };
    case 'present':
      return tileColors
        ? { fill: tileColors.misplaced.bg, stroke: tileColors.misplaced.border }
        : { fill: '#F59E0B', stroke: '#FBBF24' };
    case 'absent':
      return tileColors
        ? { fill: tileColors.absent.bg, stroke: tileColors.absent.border }
        : { fill: '#222C3E', stroke: '#324059' };
    case 'empty':
    default:
      return { fill: '#111824', stroke: '#1E293B' };
  }
}

export interface RenderedScorecard {
  dataUrl: string;
  blob: Blob | null;
}

/**
 * Renders the spoiler-free DailyLex scorecard onto an offscreen high-DPI canvas (2x),
 * ensuring generous safe margins so nothing clips in Telegram chat previews.
 */
export async function renderScorecardImage(spec: ScorecardSpec): Promise<RenderedScorecard> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = spec.width * scale;
  canvas.height = spec.height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  ctx.scale(scale, scale);
  const W = spec.width;
  const H = spec.height;
  const pad = spec.safePadding;

  // 1. Deep Obsidian Canvas Background
  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, W, H);

  // Subtle emerald radial atmosphere behind left grid
  const glow = ctx.createRadialGradient(200, 220, 20, 200, 220, 340);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  glow.addColorStop(1, 'rgba(11, 15, 23, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame inside safe margin
  drawRoundedRect(ctx, 16, 16, W - 32, H - 32, 24);
  ctx.fillStyle = '#101622';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  // 2. Left Zone: Compact Spoiler-Free 5x6 Result Grid
  const tileSize = 48;
  const tileGap = 8;
  const gridW = 5 * tileSize + 4 * tileGap; // 272
  const gridH = 6 * tileSize + 5 * tileGap; // 328
  const wellPad = 16;
  const wellX = pad + 6;
  const wellY = (H - (gridH + wellPad * 2)) / 2;

  drawRoundedRect(ctx, wellX, wellY, gridW + wellPad * 2, gridH + wellPad * 2, 18);
  ctx.fillStyle = '#0C111B';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.stroke();

  const gridStartX = wellX + wellPad;
  const gridStartY = wellY + wellPad;

  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 5; c++) {
      const state = spec.grid[r]?.[c] ?? 'empty';
      const x = gridStartX + c * (tileSize + tileGap);
      const y = gridStartY + r * (tileSize + tileGap);
      const { fill, stroke } = getTileColors(state, spec.tileColors);

      drawRoundedRect(ctx, x, y, tileSize, tileSize, 10);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      // Subtle inner highlight for solved/present tiles
      if (state === 'correct' || state === 'present') {
        drawRoundedRect(ctx, x + 3, y + 3, tileSize - 6, 8, 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fill();
      }
    }
  }

  // 3. Right Zone: Brand Lockup, Result, Streak/Rank Badges, and "Play Now" CTA
  const rightX = wellX + gridW + wellPad * 2 + 34;
  const rightW = W - pad - rightX;

  // Brand icon (2x2 mini tile motif)
  const logoSize = 36;
  const logoY = wellY + 4;
  drawRoundedRect(ctx, rightX, logoY, logoSize, logoSize, 9);
  ctx.fillStyle = '#131A26';
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const mini = 11;
  drawRoundedRect(ctx, rightX + 5.5, logoY + 5.5, mini, mini, 3);
  ctx.fillStyle = '#10B981';
  ctx.fill();
  drawRoundedRect(ctx, rightX + 19.5, logoY + 5.5, mini, mini, 3);
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  drawRoundedRect(ctx, rightX + 5.5, logoY + 19.5, mini, mini, 3);
  ctx.fillStyle = '#253044';
  ctx.fill();
  drawRoundedRect(ctx, rightX + 19.5, logoY + 19.5, mini, mini, 3);
  ctx.fillStyle = '#10B981';
  ctx.fill();

  // Brand title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 28px "Outfit", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.title, rightX + logoSize + 12, logoY + logoSize / 2 + 1);

  // Subtitle (Daily #343 · Player)
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(spec.subtitle, rightX, logoY + logoSize + 24);

  // Hero Score & Headline
  const scoreY = logoY + logoSize + 68;
  ctx.fillStyle = spec.won ? '#10B981' : '#FB7185';
  ctx.font = '800 44px "Outfit", system-ui, sans-serif';
  ctx.fillText(spec.scoreLabel, rightX, scoreY);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 20px "Outfit", system-ui, sans-serif';
  ctx.fillText(spec.resultHeadline, rightX, scoreY + 38);

  // Streak & Rank Stat Boxes
  const statY = scoreY + 66;
  const statGap = 12;
  const statW = (rightW - statGap) / 2;
  const statH = 62;

  // Streak box
  drawRoundedRect(ctx, rightX, statY, statW, statH, 12);
  ctx.fillStyle = '#141C2B';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();

  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(spec.streakLabel, rightX + 14, statY + 24);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Time ${spec.timeLabel}`, rightX + 14, statY + 45);

  // Rank box
  const rankBoxX = rightX + statW + statGap;
  drawRoundedRect(ctx, rankBoxX, statY, statW, statH, 12);
  ctx.fillStyle = '#141C2B';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#2DD4BF';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText(spec.rankLabel, rankBoxX + 14, statY + 24);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Level & Tier', rankBoxX + 14, statY + 45);

  // 4. Prominent "Play Now" CTA Banner
  const ctaY = wellY + gridH + wellPad * 2 - 58;
  const ctaH = 56;
  drawRoundedRect(ctx, rightX, ctaY, rightW, ctaH, 14);
  ctx.fillStyle = '#10B981';
  ctx.fill();

  ctx.fillStyle = '#042419';
  ctx.font = '800 19px "Outfit", system-ui, sans-serif';
  ctx.fillText(`▶  ${spec.ctaLabel}`, rightX + 18, ctaY + 22);

  ctx.fillStyle = '#064E3B';
  ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(spec.ctaSublabel, rightX + 18, ctaY + 41);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/png')
  );

  return { dataUrl, blob };
}
