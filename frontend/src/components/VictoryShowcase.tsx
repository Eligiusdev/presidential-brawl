import { renderCharacterPreview } from '../engine/pixelRenderer';
import { useEffect, useRef } from 'react';
import type { PresidentData } from '../types/game';
import { victoryTheme } from '../data/victoryThemes';
import { fighterAsset, fighterArtPath, paintSprite, preloadFighter } from '../engine/fighterSprites';

const customCelebrations = new Set(['bolivar', 'lincoln', 'gengis']);

export function VictoryShowcase({ fighter }: { fighter: PresidentData }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const { colors, motif } = victoryTheme(fighter);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0;
    let disposed = false;
    let celebration: HTMLImageElement | undefined;
    const path = fighterArtPath(fighter);
    const procedural = path ? null : document.createElement('canvas');
    if (procedural) {
      procedural.width = procedural.height = 112;
      renderCharacterPreview(procedural, fighter, 'victory', 60, 1, true);
    }
    if (path && customCelebrations.has(fighter.id)) {
      const image = new Image();
      image.src = fighterAsset(path, 'victory.webp');
      void image.decode().then(() => {
        if (!disposed) {
          celebration = image;
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(draw);
        }
      }).catch(() => { /* The base atlas still provides a victory pose. */ });
    }

    function draw(now: number) {
      if (!ctx || disposed) return;
      const tick = reduced ? 54 : Math.min(150, (now - start) * .06);
      ctx.clearRect(0, 0, 420, 168);
      const halo = ctx.createRadialGradient(210, 111, 8, 210, 111, 104);
      halo.addColorStop(0, '#ffd064b0');
      halo.addColorStop(1, '#ffd06400');
      ctx.fillStyle = halo;
      ctx.fillRect(106, 7, 208, 161);

      for (let burst = 0; burst < 4; burst++) {
        const x = [48, 99, 365, 320][burst];
        const y = [61, 35, 56, 85][burst];
        const age = Math.min(1, Math.max(.18, (tick + burst * 12) / 80));
        for (let ray = 0; ray < 20; ray++) {
          const angle = ray * Math.PI / 10;
          const length = (22 + ray % 5 * 3) * age;
          const dx = Math.cos(angle), dy = Math.sin(angle);
          ctx.globalAlpha = (1 - age * .55) * (.5 + (ray % 3) * .2);
          ctx.strokeStyle = ray % 3 === 0 ? colors[burst % colors.length] : '#ffe7a5';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + dx * length * .55, y + dy * length * .55);
          ctx.lineTo(x + dx * length, y + dy * length);
          ctx.stroke();
        }
      }
      ctx.save();
      ctx.translate(30, 30);
      for (let i = 0; i < 6; i++) {
        const offset = Math.floor(i / 2) * 13;
        const side = i % 2 ? -1 : 1;
        ctx.strokeStyle = i < 2 ? '#ffe29a' : colors[i % colors.length];
        ctx.globalAlpha = .72;
        ctx.lineWidth = i < 2 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(180 + side * 36, 113 - offset);
        ctx.quadraticCurveTo(180 + side * 68, 62 - offset, 180 + side * (125 + offset), 78 - offset);
        ctx.stroke();
        if (motif === 'laurels') {
          ctx.fillStyle = ctx.strokeStyle;
          for (let leaf = 0; leaf < 4; leaf++) {
            ctx.beginPath();
            ctx.ellipse(180 + side * (56 + leaf * 13), 100 - offset - leaf * 6, 6, 2.5,
              side * -.52, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
      }

      for (let i = 0; i < 30; i++) {
        const age = (tick * .013 + i * .131) % 1;
        const side = i % 2 ? -1 : 1;
        const x = 180 + side * (35 + age * 136) + Math.sin(i * 71) * 9;
        const y = 112 - Math.sin(age * Math.PI) * (52 + i % 6 * 8);
        const size = 2 + i % 4;
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = .75 * (1 - age);
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
        if (motif === 'stars' || motif === 'sun') {
          ctx.fillRect(Math.round(x - size / 2), Math.round(y + 1), size * 2, 1);
          ctx.fillRect(Math.round(x + 1), Math.round(y - size / 2), 1, size * 2);
        }
      }

      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(210, 155);
      if (celebration) {
        const width = celebration.naturalWidth / 3;
        const pose = tick < 10 ? 0 : tick < 23 ? 1 : 2;
        const scale = .82;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(celebration, pose * width, 0, width, celebration.naturalHeight,
          -width * scale / 2, -176 * scale, width * scale, celebration.naturalHeight * scale);
      } else if (procedural) {
        ctx.drawImage(procedural, -76, -133, 152, 152);
      } else {
        paintSprite(ctx, fighter, 'victory', tick + 10, 1, 1.74);
      }
      ctx.restore();
      if (!reduced && tick < 150) frame = requestAnimationFrame(draw);
    }

    frame = requestAnimationFrame(draw);
    void preloadFighter(fighter)?.then(() => {
      if (!disposed) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      }
    });
    return () => { disposed = true; cancelAnimationFrame(frame); };
  }, [fighter]);

  return <canvas ref={ref} width={420} height={168} className="victory-showcase"
    role="img" aria-label={`Celebración de ${fighter.name}`} />;
}
