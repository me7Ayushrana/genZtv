import React, { useEffect, useRef, useState } from 'react';

export interface SceneOverlayConfig {
  lamp?: { top: string; left: string; size?: string };
  steam?: { bottom: string; right?: string; left?: string };
  screenGlow?: { top: string; left: string; width: string; height: string; color?: 'red' | 'violet' | 'mixed' };
  dust?: boolean;
}

export interface LandingSceneProps {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
  imageSrc: string;
  imageAlt: string;
  imageSide: 'left' | 'right';
  overlays: SceneOverlayConfig;
  ctaLabel?: string;
  onCtaClick?: () => void;
}

const DUST_PARTICLES = [
  { left: '14%', top: '76%', size: 2, dur: '9s', delay: '0s' },
  { left: '28%', top: '62%', size: 2.5, dur: '11s', delay: '1.8s' },
  { left: '46%', top: '84%', size: 1.5, dur: '10s', delay: '3.2s' },
  { left: '63%', top: '68%', size: 2, dur: '12s', delay: '0.9s' },
  { left: '78%', top: '74%', size: 2.5, dur: '9.5s', delay: '2.5s' },
  { left: '86%', top: '58%', size: 1.5, dur: '13s', delay: '4.1s' },
];

export const SceneShowcase: React.FC<LandingSceneProps> = ({
  id,
  eyebrow,
  title,
  description,
  bullets,
  imageSrc,
  imageAlt,
  imageSide,
  overlays,
  ctaLabel,
  onCtaClick,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
  const [scrollOffset, setScrollOffset] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = window.matchMedia('(pointer: coarse)');
    const update = () => setMotionEnabled(!mq.matches && !coarse.matches);
    update();
    mq.addEventListener?.('change', update);
    coarse.addEventListener?.('change', update);
    return () => {
      mq.removeEventListener?.('change', update);
      coarse.removeEventListener?.('change', update);
    };
  }, []);

  // Subtle vertical parallax on scroll (throttled via requestAnimationFrame)
  useEffect(() => {
    if (!motionEnabled) {
      setScrollOffset(0);
      return;
    }

    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const el = sectionRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        const progress = (rect.top + rect.height / 2 - vh / 2) / vh;
        const clamped = Math.max(-1, Math.min(1, progress));
        setScrollOffset(clamped * -14);
      });
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [motionEnabled]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!motionEnabled || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseOffset({ x: nx * -10, y: ny * -8 });
  };

  const handleMouseLeave = () => {
    setMouseOffset({ x: 0, y: 0 });
  };

  const imageTransform = motionEnabled
    ? `translate3d(${mouseOffset.x.toFixed(1)}px, ${(mouseOffset.y + scrollOffset * 0.5).toFixed(1)}px, 0) scale(1.06)`
    : 'none';

  const overlayShift = motionEnabled
    ? `translate3d(${(mouseOffset.x * 1.35).toFixed(1)}px, ${(mouseOffset.y * 1.35 + scrollOffset * 0.7).toFixed(1)}px, 0)`
    : 'none';

  return (
    <section
      id={id}
      ref={sectionRef}
      className="max-w-6xl mx-auto w-full px-6 py-12 md:py-16 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center"
    >
      {/* Visual Illustration Column */}
      <div
        className={`md:col-span-7 ${imageSide === 'right' ? 'md:order-2' : 'md:order-1'}`}
      >
        <div
          ref={frameRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="scene-card group relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0a0a0f] shadow-2xl transition-all duration-500 ease-out hover:-translate-y-1.5 hover:border-aether-primary/40 hover:shadow-[0_24px_60px_-15px_rgba(229,9,20,0.22),0_12px_40px_-12px_rgba(139,92,246,0.18)]"
        >
          <div className="relative aspect-[16/9] w-full overflow-hidden">
            <img
              src={imageSrc}
              alt={imageAlt}
              loading="lazy"
              decoding="async"
              width={1280}
              height={720}
              style={{ transform: imageTransform }}
              className="w-full h-full object-cover will-change-transform transition-transform duration-300 ease-out"
            />

            {/* Vignette for depth & clean edges */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-tr from-[#07070c]/55 via-transparent to-violet-950/20 pointer-events-none"
            />

            {/* Ambient animated overlays */}
            <div
              aria-hidden="true"
              style={{ transform: overlayShift }}
              className="absolute inset-0 pointer-events-none will-change-transform transition-transform duration-300 ease-out"
            >
              {/* Flickering warm lamp glow */}
              {overlays.lamp && (
                <div
                  className="scene-lamp-glow absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl mix-blend-screen"
                  style={{
                    top: overlays.lamp.top,
                    left: overlays.lamp.left,
                    width: overlays.lamp.size || '34%',
                    height: overlays.lamp.size || '34%',
                    background:
                      'radial-gradient(circle, rgba(255,196,112,0.52) 0%, rgba(255,140,66,0.18) 45%, transparent 75%)',
                  }}
                />
              )}

              {/* Softly glowing screen accent */}
              {overlays.screenGlow && (
                <div
                  className="scene-screen-glow absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl mix-blend-screen"
                  style={{
                    top: overlays.screenGlow.top,
                    left: overlays.screenGlow.left,
                    width: overlays.screenGlow.width,
                    height: overlays.screenGlow.height,
                    background:
                      overlays.screenGlow.color === 'violet'
                        ? 'radial-gradient(circle, rgba(139,92,246,0.42) 0%, rgba(99,102,241,0.12) 55%, transparent 80%)'
                        : overlays.screenGlow.color === 'red'
                          ? 'radial-gradient(circle, rgba(229,9,20,0.34) 0%, rgba(229,9,20,0.08) 55%, transparent 80%)'
                          : 'radial-gradient(circle, rgba(229,9,20,0.28) 0%, rgba(139,92,246,0.24) 48%, transparent 78%)',
                  }}
                />
              )}

              {/* Rising coffee steam wisps */}
              {overlays.steam && (
                <div
                  className="absolute w-12 h-24 pointer-events-none"
                  style={{
                    bottom: overlays.steam.bottom,
                    ...(overlays.steam.right ? { right: overlays.steam.right } : {}),
                    ...(overlays.steam.left ? { left: overlays.steam.left } : {}),
                  }}
                >
                  <span className="scene-steam scene-steam-1" />
                  <span className="scene-steam scene-steam-2" />
                  <span className="scene-steam scene-steam-3" />
                </div>
              )}

              {/* Floating dust motes */}
              {overlays.dust &&
                DUST_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className="scene-dust absolute rounded-full bg-amber-100/70"
                    style={{
                      left: p.left,
                      top: p.top,
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      animationDuration: p.dur,
                      animationDelay: p.delay,
                    }}
                  />
                ))}
            </div>

            {/* Subtle hover sheen */}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-tr from-transparent via-white/[0.04] to-transparent pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* Copy Column */}
      <div
        className={`md:col-span-5 flex flex-col gap-4 ${
          imageSide === 'right' ? 'md:order-1' : 'md:order-2'
        }`}
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-aether-primary">
          {eyebrow}
        </span>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold font-serif text-aether-text leading-tight">
          {title}
        </h2>
        <p className="text-sm text-aether-muted leading-relaxed">{description}</p>

        <ul className="space-y-2 pt-1">
          {bullets.map((item) => (
            <li
              key={item}
              className="text-xs sm:text-[13px] text-aether-text/85 flex items-start gap-2.5"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-aether-primary to-violet-400 mt-1.5 flex-shrink-0"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {ctaLabel && onCtaClick && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onCtaClick}
              className="px-5 py-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] hover:border-aether-primary/50 text-xs font-semibold text-aether-text transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              {ctaLabel}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
