import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Pulse {
  from: number;
  to: number;
  t: number;
}

const LINK_DISTANCE = 150;
const GOLD_RGB = "92, 225, 255";
const REACTOR_RGB = "155, 123, 255";

function particleCountFor(width: number) {
  return Math.round(Math.min(85, Math.max(26, width / 18)));
}

/**
 * Full-viewport neural-network ambience: drifting nodes, distance-based
 * connecting lines, and the occasional "synapse fire" pulse traveling
 * along a link — the AI motif behind the whole page. Fixed + pointer-events
 * none, sits behind all real content. Renders one static frame instead of
 * looping under prefers-reduced-motion.
 */
export function NeuralBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionEnabled = !window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let width = 0;
    let height = 0;
    // 1.5 is visually indistinguishable for 1px lines and far fewer pixels to fill.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let particles: Particle[] = [];
    let pulses: Pulse[] = [];
    let frameId = 0;

    const resize = () => {
      const widthChanged = window.innerWidth !== width;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // The mobile URL bar fires resize on every scroll; keep the field then.
      if (!widthChanged && particles.length) return;
      particles = Array.from({ length: particleCountFor(width) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
      }));
      pulses = [];
    };
    resize();
    window.addEventListener("resize", resize);

    // Links are grouped into a few opacity buckets and drawn as one path
    // each: four strokes per frame instead of one per link.
    const BUCKETS = 4;
    const LINK_SQ = LINK_DISTANCE * LINK_DISTANCE;
    const drawLinks = () => {
      const paths = Array.from({ length: BUCKETS }, () => new Path2D());
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          if (dx > LINK_DISTANCE || dx < -LINK_DISTANCE) continue;
          const dy = a.y - b.y;
          const sq = dx * dx + dy * dy;
          if (sq >= LINK_SQ) continue;
          const bucket = Math.min(BUCKETS - 1, Math.floor((1 - sq / LINK_SQ) * BUCKETS));
          paths[bucket].moveTo(a.x, a.y);
          paths[bucket].lineTo(b.x, b.y);
        }
      }
      ctx.lineWidth = 1;
      for (let k = 0; k < BUCKETS; k++) {
        ctx.strokeStyle = `rgba(${GOLD_RGB}, ${(0.03 + (0.13 * (k + 1)) / BUCKETS).toFixed(3)})`;
        ctx.stroke(paths[k]);
      }
    };

    const drawNodes = () => {
      ctx.fillStyle = `rgba(${GOLD_RGB}, 0.45)`;
      ctx.beginPath();
      for (const p of particles) {
        ctx.moveTo(p.x + 1.3, p.y);
        ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    const step = (scale: number) => {
      ctx.clearRect(0, 0, width, height);

      if (motionEnabled) {
        for (const p of particles) {
          p.x += p.vx * scale;
          p.y += p.vy * scale;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;
        }
      }

      drawLinks();
      drawNodes();

      if (motionEnabled) {
        if (Math.random() < 0.02 * scale && particles.length > 1) {
          const from = Math.floor(Math.random() * particles.length);
          let to = Math.floor(Math.random() * particles.length);
          if (to === from) to = (to + 1) % particles.length;
          pulses.push({ from, to, t: 0 });
        }

        pulses = pulses.filter((pulse) => pulse.t <= 1);
        for (const pulse of pulses) {
          const a = particles[pulse.from];
          const b = particles[pulse.to];
          if (!a || !b) continue;
          const x = a.x + (b.x - a.x) * pulse.t;
          const y = a.y + (b.y - a.y) * pulse.t;
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${REACTOR_RGB}, 0.85)`;
          ctx.shadowColor = `rgba(${REACTOR_RGB}, 0.9)`;
          ctx.shadowBlur = 6;
          ctx.fill();
          ctx.shadowBlur = 0;
          pulse.t += 0.018 * scale;
        }
      }
    };

    // Ambient motion does not need 60 fps: ~30 fps halves the work, and the
    // loop stops entirely while the tab is hidden.
    const FRAME_MS = 1000 / 30;
    let last = 0;
    const loop = (now: number) => {
      frameId = requestAnimationFrame(loop);
      if (now - last < FRAME_MS - 2) return;
      // Scale movement to the real elapsed time so speed is frame-rate independent.
      const scale = last ? Math.min(3, (now - last) / (1000 / 60)) : 1;
      last = now;
      step(scale);
    };
    const onVisibility = () => {
      cancelAnimationFrame(frameId);
      last = 0;
      if (!document.hidden) frameId = requestAnimationFrame(loop);
    };

    if (motionEnabled) {
      frameId = requestAnimationFrame(loop);
      document.addEventListener("visibilitychange", onVisibility);
    } else {
      step(1);
    }

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 -z-20"
      aria-hidden="true"
    />
  );
}
