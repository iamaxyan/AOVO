import { useEffect, useRef } from 'react';

export function CursorDotEffect() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Check for prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Configuration
    const DOT_SPACING = 24; // Symmetrical grid spacing in px
    const BASE_RADIUS = 1.2; // Base dot radius
    const MAX_SCALE = 1.8; // Peak size increase (1.8x)
    const INTERACTION_RADIUS = 110; // Proximity radius around cursor

    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;

    // Cursor position state with smooth lerping
    let targetX = -1000;
    let targetY = -1000;
    let currentX = -1000;
    let currentY = -1000;
    let targetInfluence = 0; // 1 when mouse is active, 0 when left
    let currentInfluence = 0;

    let animFrameId: number | null = null;

    // Resize handler with High-DPI support
    const handleResize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderFrame();
    };

    // Draw all dots with ocean wave motion + cursor proximity
    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const isBW = document.documentElement.classList.contains('bw-mode');
      const baseColor = isBW
        ? { r: 255, g: 255, b: 255, a: 0.18 }
        : { r: 100, g: 116, b: 139, a: 0.18 };
      const activeColor = isBW
        ? { r: 255, g: 255, b: 255, a: 0.9 }
        : { r: 5, g: 150, b: 105, a: 0.85 };

      const rThreshold = INTERACTION_RADIUS;
      const rThresholdSq = rThreshold * rThreshold;
      const influence = currentInfluence;

      const cols = Math.ceil(width / DOT_SPACING) + 1;
      const rows = Math.ceil(height / DOT_SPACING) + 1;

      const activeDots: { x: number; y: number; radius: number; r: number; g: number; b: number; a: number }[] = [];

      // Single path for trough/base dots
      ctx.beginPath();
      ctx.fillStyle = `rgba(${baseColor.r}, ${baseColor.g}, ${baseColor.b}, ${baseColor.a})`;

      for (let i = 0; i < cols; i++) {
        const x = i * DOT_SPACING;
        for (let j = 0; j < rows; j++) {
          const y = j * DOT_SPACING;

          // Layered ocean swell waves
          const wave1 = Math.sin(x * 0.015 + time * 1.4 + y * 0.007);
          const wave2 = Math.cos(y * 0.013 - time * 1.0 + x * 0.005);
          const crest = (wave1 + wave2) * 0.25 + 0.5; // Normalized 0..1

          const drawX = x + wave2 * 2.5;
          const drawY = y + wave1 * 4.5;

          let cursorEase = 0;
          if (influence > 0.001) {
            const dx = drawX - currentX;
            const dy = drawY - currentY;
            const distSq = dx * dx + dy * dy;
            if (distSq < rThresholdSq) {
              const dist = Math.sqrt(distSq);
              const norm = (1 - dist / rThreshold) * influence;
              cursorEase = norm * norm * (3 - 2 * norm);
            }
          }

          // Combine wave crest highlight with cursor proximity
          const waveHighlight = Math.max(0, (crest - 0.55) / 0.45) * 0.35;
          const highlight = Math.min(1, Math.max(cursorEase, waveHighlight));

          if (highlight > 0.02) {
            const waveScale = 1 + crest * 0.35;
            const dotRadius = BASE_RADIUS * (waveScale + (MAX_SCALE - 1) * cursorEase);
            const r = Math.round(baseColor.r + (activeColor.r - baseColor.r) * highlight);
            const g = Math.round(baseColor.g + (activeColor.g - baseColor.g) * highlight);
            const b = Math.round(baseColor.b + (activeColor.b - baseColor.b) * highlight);
            const a = baseColor.a + (activeColor.a - baseColor.a) * highlight;

            activeDots.push({ x: drawX, y: drawY, radius: dotRadius, r, g, b, a });
            continue;
          }

          ctx.moveTo(drawX + BASE_RADIUS, drawY);
          ctx.arc(drawX, drawY, BASE_RADIUS, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Draw wave crest & cursor proximity dots
      for (let k = 0; k < activeDots.length; k++) {
        const d = activeDots[k];
        ctx.beginPath();
        ctx.fillStyle = `rgba(${d.r}, ${d.g}, ${d.b}, ${d.a.toFixed(3)})`;
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Animation loop (continuous ocean wave + fluid cursor lerp)
    const animate = (timestamp: number) => {
      if (prefersReducedMotion) {
        renderFrame();
        return;
      }

      time = timestamp * 0.001;

      const lerpFactor = 0.22;
      currentX += (targetX - currentX) * lerpFactor;
      currentY += (targetY - currentY) * lerpFactor;
      currentInfluence += (targetInfluence - currentInfluence) * 0.15;

      renderFrame();
      animFrameId = requestAnimationFrame(animate);
    };

    // Mouse / Touch event handlers
    const handleMouseMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      targetInfluence = 1;
    };

    const handleMouseLeave = () => {
      targetInfluence = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        targetX = e.touches[0].clientX;
        targetY = e.touches[0].clientY;
        targetInfluence = 1;
      }
    };

    const handleTouchEnd = () => {
      targetInfluence = 0;
    };

    // Initialize
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });

    if (!prefersReducedMotion) {
      animFrameId = requestAnimationFrame(animate);
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      document.addEventListener('mouseleave', handleMouseLeave, { passive: true });
      window.addEventListener('touchmove', handleTouchMove, { passive: true });
      window.addEventListener('touchend', handleTouchEnd, { passive: true });
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      if (animFrameId) cancelAnimationFrame(animFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 select-none"
      aria-hidden="true"
    />
  );
}
