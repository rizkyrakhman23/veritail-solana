import React, { useEffect, useRef } from 'react';
import type { ParityEvaluation, VerifiedAssetEntry } from '../engine/parityEngine';

interface ParityCurveCanvasProps {
  asset: VerifiedAssetEntry;
  evaluation: ParityEvaluation;
  onSelectTradeSize: (tradeUsd: number) => void;
}

export const ParityCurveCanvas: React.FC<ParityCurveCanvasProps> = ({
  asset,
  evaluation,
  onSelectTradeSize
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let pulse = 0;

    const pad = { left: 66, right: 26, top: 34, bottom: 44 };

    const draw = () => {
      pulse += 0.05;
      const w = canvas.width;
      const h = canvas.height;
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#070D19';
      ctx.fillRect(0, 0, w, h);

      const pts = evaluation.curvePoints;
      const maxX = Math.max(1000, pts[pts.length - 1]?.tradeUsd ?? 15000);
      const rawMaxY = Math.max(40, ...pts.map((p) => p.netProfitUsd));
      const rawMinY = Math.min(-40, ...pts.map((p) => p.netProfitUsd));
      const maxY = rawMaxY * 1.18;
      const minY = rawMinY * 1.15;
      const spanY = Math.max(1, maxY - minY);

      const toX = (usd: number) => pad.left + (Math.min(maxX, Math.max(0, usd)) / maxX) * plotW;
      const toY = (profit: number) => pad.top + ((maxY - profit) / spanY) * plotH;
      const zeroY = toY(0);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 5; i++) {
        const gy = pad.top + (i / 5) * plotH;
        ctx.beginPath();
        ctx.moveTo(pad.left, gy);
        ctx.lineTo(w - pad.right, gy);
        ctx.stroke();

        const val = maxY - (i / 5) * spanY;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = '600 10px Inter, monospace';
        ctx.fillText(`${val >= 0 ? '+' : '-'}$${Math.abs(Math.round(val))}`, 8, gy + 4);
      }

      for (let i = 0; i <= 4; i++) {
        const gx = pad.left + (i / 4) * plotW;
        ctx.beginPath();
        ctx.moveTo(gx, pad.top);
        ctx.lineTo(gx, h - pad.bottom);
        ctx.stroke();
        const xVal = Math.round((i / 4) * maxX);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = '600 10px Inter, monospace';
        ctx.fillText(`$${xVal >= 1000 ? `${(xVal / 1000).toFixed(1)}k` : xVal}`, gx - 14, h - 18);
      }

      // Danger zone shade below $0
      ctx.fillStyle = 'rgba(244, 63, 94, 0.07)';
      ctx.fillRect(pad.left, zeroY, plotW, h - pad.bottom - zeroY);

      // Zero break-even axis
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pad.left, zeroY);
      ctx.lineTo(w - pad.right, zeroY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.fillText('SLIPPAGE LOSS / FAKE-ARB ZONE (< $0 NET)', pad.left + 10, Math.min(h - pad.bottom - 8, zeroY + 16));

      // Fill area under profit curve
      if (pts.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(toX(pts[0].tradeUsd), zeroY);
        for (const p of pts) {
          ctx.lineTo(toX(p.tradeUsd), toY(p.netProfitUsd));
        }
        ctx.lineTo(toX(pts[pts.length - 1].tradeUsd), zeroY);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, pad.top, 0, h - pad.bottom);
        if (evaluation.verdict === 'VERIFIED_EDGE') {
          grad.addColorStop(0, 'rgba(20, 241, 149, 0.35)');
          grad.addColorStop(0.55, 'rgba(141, 198, 63, 0.12)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0.16)');
        } else {
          grad.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0.28)');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        // Main luminous stroke
        ctx.beginPath();
        ctx.moveTo(toX(pts[0].tradeUsd), toY(pts[0].netProfitUsd));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(toX(pts[i].tradeUsd), toY(pts[i].netProfitUsd));
        }
        ctx.strokeStyle =
          evaluation.verdict === 'VERIFIED_EDGE'
            ? '#14F195'
            : evaluation.verdict === 'IMPOSTER_BLOCKED'
              ? '#F43F5E'
              : '#FBBF24';
        ctx.lineWidth = 2.8;
        ctx.shadowColor = evaluation.verdict === 'VERIFIED_EDGE' ? '#14F195' : '#F43F5E';
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();
      }

      // Optimal Q* golden marker
      if (evaluation.optimalTradeUsd > 0 && !asset.isImposterDemo) {
        const ox = toX(evaluation.optimalTradeUsd);
        const oy = toY(evaluation.maxNetProfitUsd);

        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox, h - pad.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(ox, oy, 7 + Math.sin(pulse * 1.8) * 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#FBBF24';
        ctx.shadowColor = '#FBBF24';
        ctx.shadowBlur = 14;
        ctx.fill();

        const label = `Q* OPTIMAL: $${evaluation.optimalTradeUsd.toLocaleString()} (+$${evaluation.maxNetProfitUsd.toFixed(1)})`;
        const lx = Math.min(w - pad.right - 220, Math.max(pad.left + 8, ox - 80));
        ctx.fillStyle = '#FDE68A';
        ctx.font = '700 11px Inter, sans-serif';
        ctx.shadowBlur = 0;
        ctx.fillText(label, lx, Math.max(20, oy - 14));
        ctx.restore();
      }

      // User selected order marker
      const ux = toX(evaluation.userTradeUsd);
      const uy = toY(evaluation.userNetProfitUsd);
      ctx.save();
      ctx.strokeStyle = 'rgba(153, 69, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ux, pad.top);
      ctx.lineTo(ux, h - pad.bottom);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ux, uy, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = evaluation.userNetProfitUsd >= 0 ? '#9945FF' : '#F43F5E';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      const uLabel = `YOUR ORDER: $${evaluation.userTradeUsd.toLocaleString()} (${evaluation.userNetProfitUsd >= 0 ? '+' : '-'}$${Math.abs(evaluation.userNetProfitUsd).toFixed(1)})`;
      const ulx = Math.min(w - pad.right - 200, Math.max(pad.left + 8, ux + 10));
      ctx.fillStyle = '#E9D5FF';
      ctx.font = '700 10.5px Inter, sans-serif';
      ctx.fillText(uLabel, ulx, Math.min(h - pad.bottom - 24, Math.max(pad.top + 16, uy + 18)));
      ctx.restore();

      // Mandatory Attribution Watermark inside chart
      ctx.fillStyle = 'rgba(141, 198, 63, 0.78)';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.fillText('Data by CoinGecko API • Closed-Form AMM x·y=k Parity Curve', w - 332, 20);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [asset, evaluation]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const padLeft = (66 / canvas.width) * rect.width;
    const padRight = (26 / canvas.width) * rect.width;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left - padLeft) / (rect.width - padLeft - padRight)));
    const maxX = evaluation.curvePoints[evaluation.curvePoints.length - 1]?.tradeUsd ?? 15000;
    const picked = Math.max(250, Math.round((relX * maxX) / 100) * 100);
    onSelectTradeSize(picked);
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-emerald-400/20 bg-[#070D19]">
      <canvas
        ref={canvasRef}
        width={760}
        height={320}
        onClick={handleClick}
        className="w-full h-[290px] sm:h-[310px] block cursor-pointer"
      />
      <div className="px-3.5 py-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/60">
        <span>Click anywhere on curve to simulate trade size vs AMM slippage</span>
        <span className="text-lime-400 font-semibold">Click-to-Size Interactive Canvas</span>
      </div>
    </div>
  );
};
