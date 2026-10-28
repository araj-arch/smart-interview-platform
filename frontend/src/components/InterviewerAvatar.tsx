import { useEffect, useState, useRef } from 'react';

/**
 * InterviewerAvatar — Flat-illustration professional AI interviewer.
 *
 * Notion / Linear / Figma avatar style: clean shapes, flat colors,
 * realistic proportions, professional attire.
 *
 * Rive-ready: pass `riveSrc` to swap to .riv later.
 * State-machine inputs: mouth(0-6), blink(0/1), headTilt(-10..10),
 * nod(trigger), emotion(string).
 */

type AvatarState = 'idle' | 'speaking' | 'listening' | 'loading' | 'nodding';

interface InterviewerAvatarProps {
  state: AvatarState;
  audioUrl?: string | null;
  visemes?: Array<{ time: number; shape: number }>;
  amplitude?: Array<{ time: number; amplitude: number }>;
  onSpeechEnd?: () => void;
  muted?: boolean;
  emotion?: string;
  externalMouthOpen?: number;
}

const ACCENT: Record<string, string> = {
  happy: '#34D399', impressed: '#8B5CF6', encouraging: '#60A5FA',
  thoughtful: '#F59E0B', concerned: '#FB7185', neutral: '#7C3AED',
  sad: '#94A3B8', excited: '#EC4899',
};

export function InterviewerAvatar({
  state,
  audioUrl,
  visemes = [],
  amplitude = [],
  onSpeechEnd,
  muted = false,
  emotion = 'neutral',
  externalMouthOpen,
}: InterviewerAvatarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const visemeIdx = useRef(0);
  const startT = useRef(0);
  const rafId = useRef(0);

  const [blink, setBlink] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [pupilX, setPupilX] = useState(0);
  const [pupilY, setPupilY] = useState(0);
  const [headTilt, setHeadTilt] = useState(0);
  const [nodAngle, setNodAngle] = useState(0);
  const [listeningPulse, setListeningPulse] = useState(0);
  const [speakingPulse, setSpeakingPulse] = useState(0);
  const [particles] = useState(() =>
    Array.from({ length: 6 }, (_, i) => ({
      cx: 20 + Math.random() * 160,
      cy: 20 + Math.random() * 240,
      r: 1.5 + Math.random() * 2,
      dur: 4 + Math.random() * 4,
      delay: i * 0.8,
    }))
  );

  const accent = ACCENT[emotion] || ACCENT.neutral;
  const isSpeaking = state === 'speaking';
  const isListening = state === 'listening';
  const isLoading = state === 'loading';

  /* blink */
  useEffect(() => {
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 120);
    }, 2500 + Math.random() * 2500);
    return () => clearInterval(id);
  }, []);

  /* idle: eye wander + subtle sway */
  useEffect(() => {
    let raf: number;
    const tick = () => {
      const t = Date.now() * 0.001;
      setPupilX(Math.sin(t * 0.4) * 1.8);
      setPupilY(Math.cos(t * 0.25) * 1);
      setHeadTilt(Math.sin(t * 0.3) * 1.5);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* nod */
  useEffect(() => {
    if (state !== 'nodding') { setNodAngle(0); return; }
    let raf: number;
    const tick = () => { setNodAngle(Math.sin(Date.now() * 0.006) * 7); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setNodAngle(0); };
  }, [state]);

  /* listening pulse */
  useEffect(() => {
    if (!isListening) { setListeningPulse(0); return; }
    let raf: number;
    const tick = () => { setListeningPulse((Math.sin(Date.now() * 0.003) + 1) / 2); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setListeningPulse(0); };
  }, [isListening]);

  /* speaking pulse */
  useEffect(() => {
    if (!isSpeaking) { setSpeakingPulse(0); return; }
    let raf: number;
    const tick = () => { setSpeakingPulse((Math.sin(Date.now() * 0.004) + 1) / 2); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setSpeakingPulse(0); };
  }, [isSpeaking]);

  /* speaking: viseme + amplitude → mouth (skip when externalMouthOpen drives it) */
  useEffect(() => {
    if (externalMouthOpen !== undefined) return;
    if (state !== 'speaking' || muted || !audioUrl) {
      if (state !== 'speaking') setMouthOpen(0);
      return;
    }
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    audio.onplay = () => { startT.current = performance.now(); visemeIdx.current = 0; };

    const tick = () => {
      if (!audioRef.current || audioRef.current.paused) return;
      const elapsed = (performance.now() - startT.current) / 1000;
      while (visemeIdx.current < visemes.length - 1 && visemes[visemeIdx.current + 1].time <= elapsed) visemeIdx.current++;

      let open = 0;
      if (visemeIdx.current < visemes.length) open = visemes[visemeIdx.current].shape / 6;

      if (amplitude.length > 0) {
        let a = 0;
        while (a < amplitude.length - 1 && amplitude[a + 1].time <= elapsed) a++;
        if (a < amplitude.length) open = Math.min(1, open + amplitude[a].amplitude * 0.35);
      }
      setMouthOpen(open);
      rafId.current = requestAnimationFrame(tick);
    };

    audio.onended = () => { setMouthOpen(0); onSpeechEnd?.(); };
    audio.play().then(() => { rafId.current = requestAnimationFrame(tick); }).catch(() => onSpeechEnd?.());
    return () => { audio.pause(); audio.src = ''; audioRef.current = null; cancelAnimationFrame(rafId.current); };
  }, [audioUrl, state, muted, visemes, amplitude, onSpeechEnd]);

  const effectiveMouth = externalMouthOpen ?? mouthOpen;
  const eyeH = blink ? 0.8 : 8;
  const tilt = headTilt + nodAngle;
  const mW = 3 + effectiveMouth * 12;
  const mH = 1.2 + effectiveMouth * 5.5;
  const browOffset = state === 'loading' ? -2 : 0;

  return (
    <div className="relative flex flex-col items-center w-full select-none">
      <div className="w-full rounded-2xl overflow-hidden border border-[#E9D5FF] dark:border-[#35234D] flex items-center justify-center aspect-[3/4] relative"
        style={{
          background: 'linear-gradient(160deg, #F5F3FF 0%, #EDE9FE 40%, #F3E8FF 70%, #FAF5FF 100%)',
        }}
      >
        <div className="dark:hidden absolute inset-0 rounded-2xl pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 50% 30%, rgba(139,92,246,0.08) 0%, transparent 70%)' }} />
        <div className="hidden dark:block absolute inset-0 rounded-2xl pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 50% 30%, rgba(139,92,246,0.12) 0%, transparent 70%)' }} />

        <svg viewBox="0 0 200 280" className="w-full h-full relative z-10" style={{ maxWidth: 320 }}>
          <defs>
            <clipPath id="fa-clip"><rect width="200" height="280" rx="18" /></clipPath>
            <linearGradient id="blazer-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4C1D95" />
              <stop offset="50%" stopColor="#3B1F6E" />
              <stop offset="100%" stopColor="#2D1558" />
            </linearGradient>
            <linearGradient id="shirt-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F3F0FF" />
            </linearGradient>
            <linearGradient id="hair-sheen" x1="0.3" y1="0" x2="0.7" y2="1">
              <stop offset="0%" stopColor="#3D2314" />
              <stop offset="40%" stopColor="#2C1810" />
              <stop offset="100%" stopColor="#1A0E06" />
            </linearGradient>
            <radialGradient id="head-shadow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="85%" stopColor="#D4A574" />
              <stop offset="100%" stopColor="#C4956A" />
            </radialGradient>
          </defs>

          <g clipPath="url(#fa-clip)">
            {/* ── Floating particles ── */}
            {particles.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={accent} opacity="0">
                <animate attributeName="opacity" values="0;0.15;0" dur={`${p.dur}s`} begin={`${p.delay}s`} repeatCount="indefinite" />
                <animate attributeName="cy" values={`${p.cy};${p.cy - 12};${p.cy}`} dur={`${p.dur}s`} begin={`${p.delay}s`} repeatCount="indefinite" />
              </circle>
            ))}

            {/* ── Speaking glow ring ── */}
            {isSpeaking && (
              <>
                <circle cx="100" cy="105" r={52 + speakingPulse * 3} fill="none"
                  stroke={accent} strokeWidth={1.5 + speakingPulse * 1} opacity={0.15 + speakingPulse * 0.1} />
                <circle cx="100" cy="105" r={58 + speakingPulse * 5} fill="none"
                  stroke={accent} strokeWidth={0.5 + speakingPulse * 0.5} opacity={0.06 + speakingPulse * 0.04} />
              </>
            )}

            {/* listening glow ring */}
            {isListening && (
              <circle cx="100" cy="105" r={54 + listeningPulse * 4}
                fill="none" stroke={accent} strokeWidth={1.2 + listeningPulse * 0.8}
                opacity={0.1 + listeningPulse * 0.12} />
            )}

            {/* loading spinner */}
            {isLoading && (
              <circle cx="100" cy="105" r="54" fill="none" stroke={accent}
                strokeWidth="2.5" strokeDasharray="32 72" opacity={0.4}>
                <animateTransform attributeName="transform" type="rotate"
                  values="0 100 105;360 100 105" dur="0.85s" repeatCount="indefinite" />
              </circle>
            )}

            {/* ── Character group (tilt + nod) ── */}
            <g transform={`rotate(${tilt} 100 105)`} style={{ transformOrigin: '100px 105px' }}>

              {/* ── Long hair behind shoulders ── */}
              <path d="M52 80 Q48 140 50 200 Q52 220 60 210 Q58 150 56 80Z"
                fill="url(#hair-sheen)" opacity={0.85} />
              <path d="M148 80 Q152 140 150 200 Q148 220 140 210 Q142 150 144 80Z"
                fill="url(#hair-sheen)" opacity={0.85} />

              {/* ── Blazer / Shoulders (gradient) ── */}
              <path d="M-5 280 Q10 218 45 188 Q70 178 100 174 Q130 178 155 188 Q190 218 205 280Z"
                fill="url(#blazer-grad)" />
              {/* lapels */}
              <path d="M65 186 L100 203 L135 186" stroke="#2D1558" strokeWidth="1.5" fill="none" />
              <path d="M65 186 L82 198" stroke="#2D1558" strokeWidth="1" fill="none" opacity={0.5} />
              <path d="M135 186 L118 198" stroke="#2D1558" strokeWidth="1" fill="none" opacity={0.5} />
              {/* pocket square */}
              <rect x="118" y="196" width="10" height="6" rx="1.5" fill={accent} opacity={0.6} />
              <path d="M118 196 L123 192 L128 196" fill={accent} opacity={0.8} />

              {/* ── Necklace ── */}
              <path d="M82 174 Q100 182 118 174" stroke={accent} strokeWidth="0.8" fill="none" opacity={0.5} />
              <circle cx="100" cy="181" r="2" fill={accent} opacity={0.7} />

              {/* ── Blouse (gradient, V-neck) ── */}
              <path d="M72 184 L100 206 L128 184 L128 280 L72 280Z"
                fill="url(#shirt-grad)" className="dark:fill-[#2A2345]" />
              {/* blouse buttons */}
              <circle cx="100" cy="210" r="1" fill="#E9D5FF" className="dark:fill-[#4A3D6B]" />
              <circle cx="100" cy="220" r="1" fill="#E9D5FF" className="dark:fill-[#4A3D6B]" />
              <circle cx="100" cy="230" r="1" fill="#E9D5FF" className="dark:fill-[#4A3D6B]" />
              <circle cx="100" cy="240" r="1" fill="#E9D5FF" className="dark:fill-[#4A3D6B]" />
              {/* blouse collar / neckline */}
              <path d="M78 183 L94 198" stroke="#E8E4F0" className="dark:stroke-[#3D3358]" strokeWidth="1.2" />
              <path d="M122 183 L106 198" stroke="#E8E4F0" className="dark:stroke-[#3D3358]" strokeWidth="1.2" />

              {/* ── Neck (shorter) ── */}
              <rect x="88" y="144" width="24" height="30" rx="10" fill="#D4A574" />
              <ellipse cx="100" cy="171" rx="14" ry="3" fill="#C4956A" opacity={0.3} />

              {/* ── Head shadow ── */}
              <ellipse cx="102" cy="150" rx="38" ry="5" fill="#C4956A" opacity={0.15} />

              {/* ── Head ── */}
              <ellipse cx="100" cy="100" rx="44" ry="48" fill="url(#head-shadow)" />

              {/* ── Hair (gradient + female style) ── */}
              {/* main top hair */}
              <path d="M56 78 Q58 38 100 30 Q142 38 144 78 Q138 52 100 46 Q62 52 56 78Z"
                fill="url(#hair-sheen)" />
              {/* side hair — longer, flowing past ears */}
              <rect x="50" y="62" width="12" height="40" rx="6" fill="url(#hair-sheen)" />
              <rect x="138" y="62" width="12" height="40" rx="6" fill="url(#hair-sheen)" />
              {/* bangs — softer, side-swept */}
              <path d="M55 78 Q58 60 68 54 Q78 48 90 50 Q72 56 60 78Z" fill="url(#hair-sheen)" />
              <path d="M145 78 Q142 60 132 54 Q122 48 110 50 Q128 56 140 78Z" fill="url(#hair-sheen)" />
              {/* side-swept fringe */}
              <path d="M58 68 Q65 50 80 48 Q90 46 100 48 Q80 52 65 70Z" fill="url(#hair-sheen)" opacity={0.9} />
              <path d="M142 68 Q135 50 120 48 Q110 46 100 48 Q120 52 135 70Z" fill="url(#hair-sheen)" opacity={0.9} />
              {/* hair highlights */}
              <path d="M72 46 Q88 40 105 38" stroke="#4A3020" strokeWidth="0.7" fill="none" opacity={0.2} />
              <path d="M78 42 Q92 36 108 36" stroke="#4A3020" strokeWidth="0.5" fill="none" opacity={0.12} />

              {/* ── Ears ── */}
              <ellipse cx="55" cy="102" rx="5.5" ry="8" fill="#D4A574" />
              <ellipse cx="55" cy="102" rx="3" ry="5" fill="#C4956A" opacity={0.3} />
              <ellipse cx="145" cy="102" rx="5.5" ry="8" fill="#D4A574" />
              <ellipse cx="145" cy="102" rx="3" ry="5" fill="#C4956A" opacity={0.3} />

              {/* ── Earrings ── */}
              <circle cx="55" cy="110" r="2" fill={accent} opacity={0.6} />
              <circle cx="55" cy="110" r="1" fill="white" opacity={0.4} />
              <circle cx="145" cy="110" r="2" fill={accent} opacity={0.6} />
              <circle cx="145" cy="110" r="1" fill="white" opacity={0.4} />

              {/* ── Glasses (thinner, more feminine) ── */}
              <g stroke="#4A3D6B" strokeWidth="0.9" fill="none" opacity={0.6}>
                <rect x="65" y="90" width="28" height="17" rx="6" />
                <rect x="107" y="90" width="28" height="17" rx="6" />
                <path d="M93 97 Q100 94 107 97" />
                <line x1="65" y1="97" x2="56" y2="96" />
                <line x1="135" y1="97" x2="144" y2="96" />
              </g>
              {/* lens glare */}
              <ellipse cx="76" cy="94" rx="4" ry="2.5" fill="white" opacity={0.08} />
              <ellipse cx="121" cy="94" rx="4" ry="2.5" fill="white" opacity={0.08} />

              {/* ── Eyebrows (thinner, more arched) ── */}
              <path d={`M68 ${86 + browOffset} Q79 ${80 + browOffset} 94 ${84 + browOffset}`}
                stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              <path d={`M106 ${84 + browOffset} Q121 ${80 + browOffset} 132 ${86 + browOffset}`}
                stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" fill="none" />

              {/* ── Eye whites ── */}
              <ellipse cx="80" cy="98" rx="11" ry={eyeH} fill="white" />
              <ellipse cx="120" cy="98" rx="11" ry={eyeH} fill="white" />

              {/* ── Eyelashes (top) ── */}
              {!blink && (
                <>
                  <path d="M69 93 Q74 90 80 89 Q86 90 91 93" stroke="#2C1810" strokeWidth="1.4" fill="none" />
                  <path d="M109 93 Q114 90 120 89 Q126 90 131 93" stroke="#2C1810" strokeWidth="1.4" fill="none" />
                  {/* lash tips */}
                  <line x1="69" y1="93" x2="68" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="91" y1="93" x2="92" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="109" y1="93" x2="108" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="131" y1="93" x2="132" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                </>
              )}

              {/* ── Iris + pupil + catch light ── */}
              {!blink && (
                <>
                  <circle cx={80 + pupilX} cy={98 + pupilY} r="5.5" fill="#5B3A1A" />
                  <circle cx={80 + pupilX} cy={98 + pupilY} r="3" fill="#1A0E06" />
                  <circle cx={81.5 + pupilX} cy={96.5 + pupilY} r="1.2" fill="white" opacity={0.9} />
                  <circle cx={80.5 + pupilX} cy={100 + pupilY} r="0.6" fill="white" opacity={0.4} />
                  <circle cx={120 + pupilX} cy={98 + pupilY} r="5.5" fill="#5B3A1A" />
                  <circle cx={120 + pupilX} cy={98 + pupilY} r="3" fill="#1A0E06" />
                  <circle cx={121.5 + pupilX} cy={96.5 + pupilY} r="1.2" fill="white" opacity={0.9} />
                  <circle cx={120.5 + pupilX} cy={100 + pupilY} r="0.6" fill="white" opacity={0.4} />
                </>
              )}

              {/* eyelid crease */}
              {!blink && (
                <>
                  <path d="M69 93 Q80 90 91 93" stroke="#C4956A" strokeWidth="0.5" fill="none" opacity={0.25} />
                  <path d="M109 93 Q120 90 131 93" stroke="#C4956A" strokeWidth="0.5" fill="none" opacity={0.25} />
                </>
              )}

              {/* ── Nose (softer) ── */}
              <path d="M98 109 Q100 117 102 109" stroke="#C4956A" strokeWidth="1" fill="none" />
              <circle cx="97.5" cy="111" r="0.7" fill="#C4956A" opacity={0.2} />
              <circle cx="102.5" cy="111" r="0.7" fill="#C4956A" opacity={0.2} />

              {/* ── Cheek blush (always visible, softer) ── */}
              <ellipse cx="65" cy="112" rx="8" ry="4" fill={accent} opacity={isSpeaking ? 0.15 : 0.06}>
                <animate attributeName="opacity" values="0.04;0.14;0.04" dur="1.5s" repeatCount="indefinite" />
              </ellipse>
              <ellipse cx="135" cy="112" rx="8" ry="4" fill={accent} opacity={isSpeaking ? 0.15 : 0.06}>
                <animate attributeName="opacity" values="0.04;0.14;0.04" dur="1.5s" repeatCount="indefinite" />
              </ellipse>

              {/* ── Mouth ── */}
              {isSpeaking ? (
                <g>
                  <rect x={100 - mW / 2} y={124 - mH / 2}
                    width={mW} height={mH} rx={mH / 2 + 0.5}
                    fill="#D4616B" />
                  {mH > 2.5 && (
                    <rect x={100 - mW / 2 + 2} y={124 - mH / 2 + 0.5}
                      width={mW - 4} height={Math.min(mH * 0.35, 2.5)}
                      rx="1" fill="white" opacity={0.5} />
                  )}
                  <path d={`M${100 - mW / 2} ${124 + mH / 2} Q100 ${124 + mH / 2 + 2} ${100 + mW / 2} ${124 + mH / 2}`}
                    stroke="#C45060" strokeWidth="0.8" fill="none" />
                </g>
              ) : isListening ? (
                <ellipse cx="100" cy="124" rx="2.5" ry="2.5" fill="#D4616B" opacity={0.45}>
                  <animate attributeName="ry" values="2;3.5;2" dur="1.3s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0.55;0.35" dur="1.3s" repeatCount="indefinite" />
                </ellipse>
              ) : emotion === 'happy' || emotion === 'excited' ? (
                <path d="M89 121 Q100 130 111 121" stroke="#D4616B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              ) : emotion === 'sad' || emotion === 'concerned' ? (
                <path d="M91 127 Q100 123 109 127" stroke="#D4616B" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              ) : (
                <path d="M92 124 Q100 127 108 124" stroke="#D4616B" strokeWidth="1.8" fill="none" />
              )}

              {/* ── Chin ── */}
              <ellipse cx="100" cy="136" rx="10" ry="2.5" fill="#C4956A" opacity={0.1} />

            </g>

            {/* ── Speaking waveform bars ── */}
            {isSpeaking && (
              <g transform="translate(100, 268)">
                {[0, 1, 2, 3, 4].map((i) => {
                  const barHeight = 3 + speakingPulse * 8 * (i === 2 ? 1.3 : i === 1 || i === 3 ? 1 : 0.7);
                  return (
                    <rect key={i} x={-12 + i * 6} y={-barHeight / 2} width="3" height={barHeight}
                      rx="1.5" fill={accent} opacity={0.3 + speakingPulse * 0.3}>
                      <animate attributeName="height" values={`${barHeight};${3 + (1 - speakingPulse) * 8 * (i === 2 ? 1.3 : 0.7)};${barHeight}`}
                        dur="0.5s" repeatCount="indefinite" begin={`${i * 0.08}s`} />
                    </rect>
                  );
                })}
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* ── Status badge ── */}
      <div className="mt-2 flex items-center gap-1.5">
        <span className={`h-1.5 w-1.5 rounded-full ${
          isSpeaking ? 'bg-brand-500 animate-pulse'
          : isListening ? 'bg-emerald-500 animate-pulse'
          : isLoading ? 'bg-amber-400 animate-pulse'
          : 'bg-gray-400 dark:bg-dark-muted/50'
        }`} />
        <p className="text-xs font-medium text-gray-500 dark:text-dark-muted/70">
          {state === 'idle'     && 'Interviewer'}
          {state === 'loading'  && 'Preparing…'}
          {state === 'speaking' && 'Speaking…'}
          {state === 'listening' && 'Listening…'}
          {state === 'nodding'  && 'Thinking…'}
        </p>
      </div>
    </div>
  );
}

export default InterviewerAvatar;
