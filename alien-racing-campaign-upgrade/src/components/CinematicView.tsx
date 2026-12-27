import { useEffect, useRef, useState } from 'react';
import { IntroCinematic } from '../game/cinematic/introCinematic';

interface CinematicViewProps {
  onFinished: () => void;
}

/**
 * Hosts the opening cinematic: the 3D canvas, dramatic captions, a white flash at scene
 * cuts, a skip button and a tap-to-begin gate (browsers need a tap before audio can play).
 */
export function CinematicView({ onFinished }: CinematicViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cinematicRef = useRef<IntroCinematic | null>(null);
  const [started, setStarted] = useState(false);
  const [caption, setCaption] = useState<{ text: string; sub: string | null } | null>(null);
  const [scene, setScene] = useState(-1);
  const [flash, setFlash] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    const cinematic = new IntroCinematic(canvasRef.current, {
      onCaption: (text, sub) => setCaption(text ? { text, sub } : null),
      onScene: (index) => setScene(index),
      onFlash: () => {
        setFlash(true);
        window.setTimeout(() => setFlash(false), 220);
      },
      onEnd: () => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        onFinished();
      },
    });
    cinematicRef.current = cinematic;
    return () => {
      cinematic.dispose();
      cinematicRef.current = null;
    };
  }, [onFinished]);

  const begin = () => {
    setStarted(true);
    cinematicRef.current?.begin();
  };

  const skip = () => cinematicRef.current?.skip();

  return (
    <div className="fixed inset-0 bg-black select-none overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Letterbox bars for a cinematic frame */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9vh] bg-black" />

      {started && caption && (
        <div key={caption.text} className="pointer-events-none absolute inset-x-0 bottom-[16vh] flex flex-col items-center gap-1 px-6 text-center animate-[fadeUp_0.9s_ease-out]">
          <div
            className="font-black tracking-wide text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]"
            style={{ fontSize: 'clamp(18px, 4.6vh, 36px)' }}
          >
            {caption.text}
          </div>
          {caption.sub && (
            <div className="font-semibold text-cyan-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]" style={{ fontSize: 'clamp(12px, 3vh, 20px)' }}>
              {caption.sub}
            </div>
          )}
        </div>
      )}

      {started && scene === 4 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/70 animate-[fadeUp_1s_ease-out]">
          <div className="text-[11px] font-bold tracking-[0.5em] text-cyan-300">INTERGALACTIC CHAMPIONSHIP</div>
          <div className="mt-2 font-black leading-none" style={{ fontSize: 'clamp(40px, 16vh, 120px)' }}>
            <span className="bg-gradient-to-r from-lime-300 via-cyan-300 to-fuchsia-400 bg-clip-text text-transparent">ALIEN</span>{' '}
            <span className="text-white">RACING</span>
          </div>
          <div className="mt-3 text-xs font-semibold tracking-[0.3em] text-fuchsia-200">LEVEL 1 · THE FIRST INTERGALACTIC RACE</div>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-white transition-opacity duration-200" style={{ opacity: flash ? 0.35 : 0 }} />

      {!started && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-violet-950/80 to-black/90 p-6">
          <button
            type="button"
            onClick={begin}
            className="rounded-2xl border border-cyan-300/50 bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-400 px-10 py-4 font-black tracking-[0.25em] text-white shadow-2xl shadow-fuchsia-700/50 active:scale-95"
            style={{ fontSize: 'clamp(14px, 4vh, 20px)' }}
          >
            ▶ TAP TO BEGIN
          </button>
        </div>
      )}

      {started && (
        <button
          type="button"
          onClick={skip}
          className="absolute bottom-[max(12px,env(safe-area-inset-bottom))] right-[max(14px,env(safe-area-inset-right))] rounded-xl border border-white/30 bg-black/50 px-4 py-2 text-xs font-bold tracking-widest text-white active:scale-95"
          aria-label="Skip introduction"
        >
          SKIP ▸▸
        </button>
      )}
    </div>
  );
}
