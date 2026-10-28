import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

interface Props {
  stream: MediaStream | null;
  className?: string;
}

const BAR_COUNT = 6;
const SMOOTHING = 0.7;

function rmsLevel(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / data.length);
}

export function AudioMeter({ stream, className = '' }: Props) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [level, setLevel] = useState(0);
  const rafRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const smoothRef = useRef(0);

  useEffect(() => {
    if (!stream || !stream.active) {
      setLevel(0);
      return;
    }

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = SMOOTHING;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);

    ctxRef.current = ctx;
    analyserRef.current = analyser;

    const buf = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      analyser.getByteTimeDomainData(buf);
      const raw = rmsLevel(buf);
      const pct = Math.min(100, Math.round(raw * 350));
      smoothRef.current = smoothRef.current * 0.6 + pct * 0.4;
      setLevel(Math.round(smoothRef.current));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      source.disconnect();
      analyser.disconnect();
      ctx.close();
      ctxRef.current = null;
      analyserRef.current = null;
      smoothRef.current = 0;
    };
  }, [stream]);

  const activeBars = Math.round((level / 100) * BAR_COUNT);

  return (
    <div className={`flex items-end gap-[3px] ${className}`}>
      {Array.from({ length: BAR_COUNT }, (_, i) => {
        const lit = i < activeBars;
        const pct = (i + 1) / BAR_COUNT;
        let color: string;
        if (!lit) {
          color = isDark ? 'bg-dark-border' : 'bg-gray-200';
        } else if (pct <= 0.5) {
          color = 'bg-emerald-400';
        } else if (pct <= 0.75) {
          color = 'bg-amber-400';
        } else {
          color = 'bg-red-400';
        }
        const h = 10 + i * 3;
        return (
          <div
            key={i}
            className={`w-[6px] rounded-sm transition-all duration-75 ${color}`}
            style={{ height: `${h}px` }}
          />
        );
      })}
    </div>
  );
}
