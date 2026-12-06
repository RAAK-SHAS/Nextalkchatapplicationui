import React, { useEffect, useRef } from 'react';

const PAL = [[34, 211, 238], [99, 102, 241], [236, 72, 153], [34, 211, 238], [99, 102, 241], [236, 72, 153], [249, 115, 22], [234, 179, 8], [34, 197, 94]];

interface Particle { x: number; y: number; bx: number; by: number; vx: number; vy: number; c: number; r: number; life?: number }
interface Ripple { x: number; y: number; r: number; a: number }

/**
 * Interactive constellation: dots drift, are pulled toward the pointer (mouse or
 * finger), and a tap/click sends a ripple and a burst. Sits behind the UI and
 * never captures input.
 */
export const ParticleBackground: React.FC<{ intensity?: number }> = ({ intensity = 1 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return undefined;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const base: Particle[] = [];
    const fx: Particle[] = [];
    const ripples: Ripple[] = [];
    let ptr: { x: number; y: number } | null = null;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();

    const fit = () => {
      w = cv.clientWidth;
      h = cv.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const n = Math.round(Math.min(90, Math.max(24, (w * h) / 16000)));
      while (base.length > n) base.pop();
      while (base.length < n) {
        const a = Math.random() * Math.PI * 2;
        const s = reduce ? 0 : 8 + Math.random() * 14;
        base.push({ x: Math.random() * w, y: Math.random() * h, bx: Math.cos(a) * s, by: Math.sin(a) * s, vx: 0, vy: 0, c: Math.floor(Math.random() * 9), r: 1.2 + Math.random() * 1.8 });
      }
    };

    const local = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const k = r.width ? cv.clientWidth / r.width : 1;
      const x = (e.clientX - r.left) * k;
      const y = (e.clientY - r.top) * k;
      return x >= 0 && y >= 0 && x <= w && y <= h ? { x, y } : null;
    };

    const onMove = (e: PointerEvent) => { ptr = local(e); };
    const onDown = (e: PointerEvent) => {
      ptr = local(e);
      if (!ptr) return;
      ripples.push({ x: ptr.x, y: ptr.y, r: 8, a: 1 });
      for (const q of base) {
        const dx = q.x - ptr.x;
        const dy = q.y - ptr.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 260) { const f = 1 - d / 260; q.vx += (dx / d) * 420 * f; q.vy += (dy / d) * 420 * f; }
      }
      for (let i = 0; i < 14 && base.length + fx.length < 240; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const s = 80 + Math.random() * 220;
        fx.push({ x: ptr.x, y: ptr.y, bx: 0, by: 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: Math.floor(Math.random() * 9), r: 1.5 + Math.random() * 2, life: 1.2 });
      }
    };
    const onUp = (e: PointerEvent) => { if (e.pointerType !== 'mouse') ptr = null; };
    const onOut = (e: PointerEvent) => { if (!e.relatedTarget) ptr = null; };

    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (document.hidden || !w) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const I = Math.min(1.5, intensityRef.current);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      for (const q of base) {
        if (ptr) {
          const dx = ptr.x - q.x;
          const dy = ptr.y - q.y;
          const d = Math.hypot(dx, dy);
          if (d < 200 && d > 1) { const f = 1 - d / 200; q.vx += (dx / d) * 520 * f * dt; q.vy += (dy / d) * 520 * f * dt; }
        }
        q.vx += (q.bx - q.vx) * dt * 0.9;
        q.vy += (q.by - q.vy) * dt * 0.9;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.x < -20) q.x = w + 20; else if (q.x > w + 20) q.x = -20;
        if (q.y < -20) q.y = h + 20; else if (q.y > h + 20) q.y = -20;
      }
      for (let i = fx.length - 1; i >= 0; i -= 1) {
        const q = fx[i];
        q.life = (q.life ?? 0) - dt;
        if ((q.life ?? 0) <= 0) { fx.splice(i, 1); continue; }
        q.vx *= 0.25 ** dt;
        q.vy *= 0.25 ** dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }

      const pts = base.concat(fx);
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const ca = PAL[a.c];
        const la = a.life === undefined ? 1 : Math.min(1, a.life);
        for (let j = i + 1; j < pts.length; j += 1) {
          const b = pts[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (dx > 125 || dx < -125 || dy > 125 || dy < -125) continue;
          const d = Math.hypot(dx, dy);
          if (d > 125) continue;
          const lb = b.life === undefined ? 1 : Math.min(1, b.life);
          ctx.strokeStyle = `rgba(${ca[0]},${ca[1]},${ca[2]},${(1 - d / 125) * 0.32 * I * la * lb})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        if (ptr) {
          const d = Math.hypot(a.x - ptr.x, a.y - ptr.y);
          if (d < 210) {
            ctx.strokeStyle = `rgba(165,180,252,${(1 - d / 210) * 0.7 * I * la})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(ptr.x, ptr.y); ctx.stroke();
          }
        }
      }
      for (const q of pts) {
        const c = PAL[q.c];
        const la = q.life === undefined ? 1 : Math.min(1, q.life);
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.85 * I * la})`;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i];
        r.r += 420 * dt;
        r.a -= dt * 0.9;
        if (r.a <= 0) { ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(165,180,252,${r.a * 0.8 * I})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      }
      if (ptr) {
        const g = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, 170);
        g.addColorStop(0, `rgba(99,102,241,${0.25 * I})`);
        g.addColorStop(1, 'rgba(99,102,241,0)');
        ctx.fillStyle = g;
        ctx.fillRect(ptr.x - 170, ptr.y - 170, 340, 340);
      }
    };

    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(cv);
    if (!ro) window.addEventListener('resize', fit);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    document.addEventListener('pointerout', onOut);
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerout', onOut);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
};
