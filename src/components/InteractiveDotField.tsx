"use client";
import { useEffect, useRef } from "react";

export function InteractiveDotField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    let mouseX = -1000;
    let mouseY = -1000;
    let targetMouseX = -1000;
    let targetMouseY = -1000;

    const spacing = 24;
    const dotRadius = 1.2;
    const influenceRadius = 120;
    const maxDisplacement = 7;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();
    window.addEventListener("resize", resize);

    const onPointerMove = (e: PointerEvent | MouseEvent) => {
      targetMouseX = e.clientX;
      targetMouseY = e.clientY;
    };

    const onPointerLeave = () => {
      targetMouseX = -1000;
      targetMouseY = -1000;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });

    const render = () => {
      mouseX += (targetMouseX - mouseX) * 0.12;
      mouseY += (targetMouseY - mouseY) * 0.12;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const startX = (width % spacing) / 2;
      const startY = (height % spacing) / 2;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const originX = startX + c * spacing;
          const originY = startY + r * spacing;

          const dx = originX - mouseX;
          const dy = originY - mouseY;
          const dist = Math.hypot(dx, dy);

          let drawX = originX;
          let drawY = originY;
          let alpha = 0.22;
          let fill = "255, 255, 255";
          let currentRadius = dotRadius;

          if (dist < influenceRadius && dist > 0) {
            const factor = 1 - dist / influenceRadius;
            const shift = factor * maxDisplacement;
            drawX = originX + (dx / dist) * shift;
            drawY = originY + (dy / dist) * shift;
            alpha = 0.22 + factor * 0.55;
            fill = factor > 0.4 ? "229, 169, 59" : "255, 255, 255";
            currentRadius = dotRadius + factor * 0.6;
          }

          ctx.fillStyle = `rgba(${fill}, ${alpha})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, currentRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
