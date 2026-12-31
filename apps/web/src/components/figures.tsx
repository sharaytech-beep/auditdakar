'use client';
import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const COUNT = 700;
const COLORS = ['#0f5e6b', '#2b93a3', '#d4a017'];
const SHAPES = ['Balance', 'Audit', 'Visa'] as const;
const TURN = 5200;

interface Target {
  x: number;
  y: number;
  color: number;
}

/** Une balance : numéros de compte à gauche, débit et crédit alignés à droite, total en moutarde. */
function ledger(): Target[] {
  const out: Target[] = [];
  const rows = 25;
  for (let r = 0; r < rows; r++) {
    const total = r === rows - 1;
    const y = 5 + (r * 90) / (rows - 1) + (total ? 3 : 0);
    for (let c = 0; c < 4; c++) out.push({ x: 5 + c * 2.9, y, color: total ? 2 : 1 });
    for (const right of [58, 96])
      for (let c = 0; c < 12; c++)
        out.push({ x: right - c * 2.7 - Math.floor(c / 3) * 1.3, y, color: total ? 2 : 0 });
  }
  return out;
}
/** Points régulièrement répartis dans un dessin fait au trait. */
function sampled(draw: (c: CanvasRenderingContext2D) => void): Target[] {
  const SIZE = 400;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.scale(SIZE / 100, SIZE / 100);
  c.lineCap = c.lineJoin = 'round';
  draw(c);
  const { data } = c.getImageData(0, 0, SIZE, SIZE);
  const points: Target[] = [];
  // Un chiffre est plus haut que large : cet écart les garde lisibles, sans qu'ils se touchent.
  for (let y = 6; y < SIZE; y += 11.6)
    for (let x = 5; x < SIZE; x += 9.4) {
      const i = (Math.floor(y) * SIZE + Math.floor(x)) * 4;
      if (data[i + 3]! > 128)
        points.push({ x: (x * 100) / SIZE, y: (y * 100) / SIZE, color: data[i]! > 150 ? 2 : 0 });
    }
  return points.slice(0, COUNT);
}
const line = (c: CanvasRenderingContext2D, color: string, width: number, path: string) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(new Path2D(path));
};
const letter = () =>
  sampled((c) => {
    line(c, COLORS[0]!, 13, 'M13 92 43 17q7-12 14 0l30 75');
    line(c, COLORS[2]!, 9, 'm38 70 11 11 16-20');
  });
const seal = () =>
  sampled((c) => {
    line(c, COLORS[0]!, 7, 'M50 5a45 45 0 1 1-.01 0');
    line(c, COLORS[0]!, 3, 'M50 19a31 31 0 1 1-.01 0');
    line(c, COLORS[2]!, 10, 'm36 52 10 10 19-23');
  });

/** Des chiffres en désordre qui deviennent une balance, le A d'audit, puis le cachet du visa (décor). */
export function Figures() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState(0);
  const [playing, setPlaying] = useState(true);
  const state = useRef({ shape, playing });
  state.current = { shape, playing };
  const redraw = useRef<() => void>(undefined);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setShape((shape + 1) % SHAPES.length), TURN);
    return () => clearTimeout(t);
  }, [playing, shape]);
  useEffect(() => redraw.current?.(), [shape, playing]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d')!;
    const targets = [ledger(), letter(), seal()];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const parts = Array.from({ length: COUNT }, (_, i) => ({
      x: Math.random() * 130 - 15,
      y: Math.random() * 130 - 15,
      vx: 0,
      vy: 0,
      digit: Math.floor(Math.random() * 10),
      // Pas premier avec COUNT : les chiffres se croisent au lieu de glisser en bloc.
      rank: (i * 271) % COUNT,
      pull: 0.018 + Math.random() * 0.03,
      phase: Math.random() * 7,
    }));
    const mouse = { x: -999, y: -999 };
    let unit = 0;
    let sprites: HTMLCanvasElement;
    let cell = 0;
    let frame = 0;
    let visible = true;

    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 2);
      const width = el.clientWidth;
      el.width = el.height = Math.round(width * ratio);
      unit = el.width / 100;
      // Chaque chiffre est dessiné une seule fois, puis recopié : fluide sur un PC modeste.
      cell = Math.ceil(unit * 4.4);
      sprites = document.createElement('canvas');
      sprites.width = cell * 10;
      sprites.height = cell * COLORS.length;
      const s = sprites.getContext('2d')!;
      s.font = `600 ${unit * 3.5}px ${getComputedStyle(el).fontFamily}`;
      s.textAlign = 'center';
      s.textBaseline = 'middle';
      COLORS.forEach((color, row) => {
        s.fillStyle = color;
        for (let d = 0; d < 10; d++) s.fillText(String(d), (d + 0.5) * cell, (row + 0.5) * cell);
      });
    };
    const draw = (now: number) => {
      const list = targets[state.current.shape]!;
      c.clearRect(0, 0, el.width, el.height);
      for (const p of parts) {
        const place = Math.floor((p.rank * list.length) / COUNT);
        const t = list[place]!;
        // Moins de places que de chiffres : celui qui arrive sur une place déjà prise s'efface.
        const extra = p.rank > 0 && place === Math.floor(((p.rank - 1) * list.length) / COUNT);
        if (still) {
          p.x = t.x;
          p.y = t.y;
        } else {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const d = dx * dx + dy * dy;
          const push = d < 130 ? (130 - d) / 1300 : 0;
          p.vx = (p.vx + (t.x - p.x) * p.pull + dx * push) * 0.8;
          p.vy = (p.vy + (t.y - p.y) * p.pull + dy * push) * 0.8;
          p.x += p.vx;
          p.y += p.vy;
        }
        c.globalAlpha = extra
          ? Math.min(1, Math.max(0, (Math.hypot(p.x - t.x, p.y - t.y) - 2) / 12))
          : 1;
        const sway = still ? 0 : Math.sin(now / 900 + p.phase) * 0.22;
        c.drawImage(
          sprites,
          p.digit * cell,
          t.color * cell,
          cell,
          cell,
          p.x * unit - cell / 2,
          (p.y + sway) * unit - cell / 2,
          cell,
          cell,
        );
      }
    };
    const loop = (now: number) => {
      draw(now);
      frame = visible && !still && state.current.playing ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (frame) return;
      // En pause, un changement de forme s'affiche quand même, d'un coup.
      if (still || !state.current.playing) for (let i = 0; i < (still ? 1 : 160); i++) draw(0);
      else frame = requestAnimationFrame(loop);
    };
    redraw.current = wake;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) * 100) / r.width;
      mouse.y = ((e.clientY - r.top) * 100) / r.height;
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e!.isIntersecting;
      if (visible) wake();
    });
    const sized = new ResizeObserver(() => {
      resize();
      wake();
    });
    void document.fonts.ready.then(() => {
      resize();
      wake();
    });
    seen.observe(el);
    sized.observe(el);
    addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      removeEventListener('pointermove', move);
      redraw.current = undefined;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-[min(33rem,66svh)]">
      <canvas ref={canvas} aria-hidden className="aspect-square w-full" />
      <div className="mt-6 flex justify-center">
        <div
          role="group"
          aria-label="Animation"
          className="flex items-center gap-1 rounded-full border border-trait bg-white/80 p-1.5 text-sm font-medium"
        >
          {SHAPES.map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={i === shape}
              onClick={() => setShape(i)}
              className={`min-h-9 rounded-full px-4 transition-colors ${i === shape ? 'bg-canard text-white' : 'hover:text-canard'}`}
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            aria-label={playing ? "Arrêter l'animation" : "Relancer l'animation"}
            onClick={() => setPlaying(!playing)}
            className="flex size-9 items-center justify-center rounded-full text-gris hover:text-canard"
          >
            {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}
