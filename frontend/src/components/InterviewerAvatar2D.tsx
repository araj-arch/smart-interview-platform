import { useEffect, useState, useRef } from 'react';

/**
 * InterviewerAvatar2D — Flat illustration (conversational mode).
 * Matches InterviewerAvatar style, emotion-driven.
 */

type Avatar2DState = 'idle' | 'speaking' | 'listening' | 'loading' | 'nodding';

interface InterviewerAvatar2DProps {
  state: Avatar2DState;
  emotion: string;
  mouthOpen?: number;
  isMuted?: boolean;
}

const ACCENT: Record<string, string> = {
  happy: '#34D399', impressed: '#8B5CF6', encouraging: '#60A5FA',
  thoughtful: '#F59E0B', concerned: '#FB7185', neutral: '#7C3AED',
  sad: '#94A3B8', excited: '#EC4899',
};

export function InterviewerAvatar2D({ state, emotion, mouthOpen }: InterviewerAvatar2DProps) {
  const [blink, setBlink] = useState(false);
  const [mouthVal, setMouthVal] = useState(0);
  const [pupilX, setPupilX] = useState(0);
  const [pupilY, setPupilY] = useState(0);
  const [headTilt, setHeadTilt] = useState(0);
  const [nodAngle, setNodAngle] = useState(0);
  const [listeningPulse, setListeningPulse] = useState(0);
  const animRef = useRef(0);

  const accent = ACCENT[emotion] || ACCENT.neutral;
  const isSpeaking = state === 'speaking';
  const isListening = state === 'listening';
  const isLoading = state === 'loading';

  useEffect(() => {
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 120);
    }, 2500 + Math.random() * 2500);
    return () => clearInterval(id);
  }, []);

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

  useEffect(() => {
    if (mouthOpen !== undefined) {
      setMouthVal(mouthOpen);
      return;
    }
    if (state === 'speaking') {
      const tick = () => {
        const t = Date.now() * 0.001;
        setMouthVal(Math.min(1, (Math.sin(t * 11) + 1) / 2 * 0.7 + Math.random() * 0.12));
        animRef.current = requestAnimationFrame(tick);
      };
      animRef.current = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(animRef.current);
    }
    setMouthVal(0);
  }, [state, mouthOpen]);

  useEffect(() => {
    if (state !== 'nodding') { setNodAngle(0); return; }
    let raf: number;
    const tick = () => { setNodAngle(Math.sin(Date.now() * 0.006) * 7); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setNodAngle(0); };
  }, [state]);

  useEffect(() => {
    if (!isListening) { setListeningPulse(0); return; }
    let raf: number;
    const tick = () => { setListeningPulse((Math.sin(Date.now() * 0.003) + 1) / 2); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setListeningPulse(0); };
  }, [isListening]);

  const eyeH = blink ? 0.8 : 8;
  const tilt = headTilt + nodAngle;
  const browOffset = state === 'loading' ? -2 : 0;
  const browRaise = emotion === 'excited' || emotion === 'impressed' ? -3
    : emotion === 'concerned' || emotion === 'sad' ? 3 : 0;
  const isHappy = emotion === 'happy' || emotion === 'excited';
  const isSad = emotion === 'sad' || emotion === 'concerned';

  return (
    <div className="relative flex flex-col items-center w-full select-none">
      <div className="w-full rounded-2xl overflow-hidden bg-[#F5F3FF] dark:bg-[#1A1228] border border-[#E9D5FF] dark:border-[#35234D] flex items-center justify-center aspect-[3/4]">
        <svg viewBox="0 0 200 280" className="w-full h-full" style={{ maxWidth: 320 }}>
          <defs>
            <clipPath id="fa2-clip"><rect width="200" height="280" rx="18" /></clipPath>
          </defs>

          <g clipPath="url(#fa2-clip)">
            <rect width="200" height="280" fill="#F5F3FF" className="dark:fill-[#1A1228]" />

            {isListening && (
              <circle cx="100" cy="105" r={54 + listeningPulse * 4}
                fill="none" stroke={accent} strokeWidth={1.2 + listeningPulse * 0.8}
                opacity={0.1 + listeningPulse * 0.12} />
            )}
            {isLoading && (
              <circle cx="100" cy="105" r="54" fill="none" stroke={accent}
                strokeWidth="2.5" strokeDasharray="32 72" opacity={0.4}>
                <animateTransform attributeName="transform" type="rotate"
                  values="0 100 105;360 100 105" dur="0.85s" repeatCount="indefinite" />
              </circle>
            )}

            <g transform={`rotate(${tilt} 100 105)`} style={{ transformOrigin: '100px 105px' }}>
              {/* long hair behind shoulders */}
              <path d="M52 80 Q48 140 50 200 Q52 220 60 210 Q58 150 56 80Z" fill="#2C1810" opacity={0.85} />
              <path d="M148 80 Q152 140 150 200 Q148 220 140 210 Q142 150 144 80Z" fill="#2C1810" opacity={0.85} />

              {/* blazer */}
              <path d="M-5 280 Q10 218 45 188 Q70 178 100 174 Q130 178 155 188 Q190 218 205 280Z" fill="#3B1F6E" />
              <path d="M65 186 L100 203 L135 186" stroke="#2D1558" strokeWidth="1.5" fill="none" />
              <path d="M65 186 L82 198" stroke="#2D1558" strokeWidth="1" fill="none" opacity={0.5} />
              <path d="M135 186 L118 198" stroke="#2D1558" strokeWidth="1" fill="none" opacity={0.5} />

              {/* necklace */}
              <path d="M82 174 Q100 182 118 174" stroke={accent} strokeWidth="0.8" fill="none" opacity={0.5} />
              <circle cx="100" cy="181" r="2" fill={accent} opacity={0.7} />

              {/* blouse */}
              <path d="M72 184 L100 206 L128 184 L128 280 L72 280Z" fill="#FFFFFF" className="dark:fill-[#2A2345]" />
              <path d="M78 183 L94 198" stroke="#E8E4F0" className="dark:stroke-[#3D3358]" strokeWidth="1.2" />
              <path d="M122 183 L106 198" stroke="#E8E4F0" className="dark:stroke-[#3D3358]" strokeWidth="1.2" />

              {/* neck (shorter) */}
              <rect x="88" y="144" width="24" height="30" rx="10" fill="#D4A574" />
              <ellipse cx="100" cy="171" rx="14" ry="3" fill="#C4956A" opacity={0.3} />

              {/* head shadow */}
              <ellipse cx="102" cy="150" rx="38" ry="5" fill="#C4956A" opacity={0.15} />

              {/* head */}
              <ellipse cx="100" cy="100" rx="44" ry="48" fill="#D4A574" />

              {/* hair — female style */}
              <path d="M56 78 Q58 38 100 30 Q142 38 144 78 Q138 52 100 46 Q62 52 56 78Z" fill="#2C1810" />
              <rect x="50" y="62" width="12" height="40" rx="6" fill="#2C1810" />
              <rect x="138" y="62" width="12" height="40" rx="6" fill="#2C1810" />
              <path d="M55 78 Q58 60 68 54 Q78 48 90 50 Q72 56 60 78Z" fill="#2C1810" />
              <path d="M145 78 Q142 60 132 54 Q122 48 110 50 Q128 56 140 78Z" fill="#2C1810" />
              <path d="M58 68 Q65 50 80 48 Q90 46 100 48 Q80 52 65 70Z" fill="#2C1810" opacity={0.9} />
              <path d="M142 68 Q135 50 120 48 Q110 46 100 48 Q120 52 135 70Z" fill="#2C1810" opacity={0.9} />
              <path d="M72 46 Q88 40 105 38" stroke="#1A0E06" strokeWidth="0.7" fill="none" opacity={0.2} />

              {/* ears */}
              <ellipse cx="55" cy="102" rx="5.5" ry="8" fill="#D4A574" />
              <ellipse cx="55" cy="102" rx="3" ry="5" fill="#C4956A" opacity={0.3} />
              <ellipse cx="145" cy="102" rx="5.5" ry="8" fill="#D4A574" />
              <ellipse cx="145" cy="102" rx="3" ry="5" fill="#C4956A" opacity={0.3} />

              {/* earrings */}
              <circle cx="55" cy="110" r="2" fill={accent} opacity={0.6} />
              <circle cx="55" cy="110" r="1" fill="white" opacity={0.4} />
              <circle cx="145" cy="110" r="2" fill={accent} opacity={0.6} />
              <circle cx="145" cy="110" r="1" fill="white" opacity={0.4} />

              {/* glasses */}
              <g stroke="#4A3D6B" strokeWidth="0.9" fill="none" opacity={0.6}>
                <rect x="65" y="90" width="28" height="17" rx="6" />
                <rect x="107" y="90" width="28" height="17" rx="6" />
                <path d="M93 97 Q100 94 107 97" />
                <line x1="65" y1="97" x2="56" y2="96" />
                <line x1="135" y1="97" x2="144" y2="96" />
              </g>
              <ellipse cx="76" cy="94" rx="4" ry="2.5" fill="white" opacity={0.08} />
              <ellipse cx="121" cy="94" rx="4" ry="2.5" fill="white" opacity={0.08} />

              {/* eyebrows — thinner, arched */}
              <path d={`M68 ${86 + browOffset + browRaise} Q79 ${80 + browOffset + browRaise} 94 ${84 + browOffset + browRaise}`}
                stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              <path d={`M106 ${84 + browOffset + browRaise} Q121 ${80 + browOffset + browRaise} 132 ${86 + browOffset + browRaise}`}
                stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" fill="none" />

              {/* eyes */}
              <ellipse cx="80" cy="98" rx="11" ry={eyeH} fill="white" />
              <ellipse cx="120" cy="98" rx="11" ry={eyeH} fill="white" />

              {/* eyelashes */}
              {!blink && (
                <>
                  <path d="M69 93 Q74 90 80 89 Q86 90 91 93" stroke="#2C1810" strokeWidth="1.4" fill="none" />
                  <path d="M109 93 Q114 90 120 89 Q126 90 131 93" stroke="#2C1810" strokeWidth="1.4" fill="none" />
                  <line x1="69" y1="93" x2="68" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="91" y1="93" x2="92" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="109" y1="93" x2="108" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                  <line x1="131" y1="93" x2="132" y2="91" stroke="#2C1810" strokeWidth="0.8" />
                </>
              )}

              {!blink && (
                <>
                  <circle cx={80 + pupilX} cy={98 + pupilY} r="5.5" fill="#5B3A1A" />
                  <circle cx={80 + pupilX} cy={98 + pupilY} r="3" fill="#1A0E06" />
                  <circle cx={81.5 + pupilX} cy={96.5 + pupilY} r="1.2" fill="white" opacity={0.9} />
                  <circle cx={120 + pupilX} cy={98 + pupilY} r="5.5" fill="#5B3A1A" />
                  <circle cx={120 + pupilX} cy={98 + pupilY} r="3" fill="#1A0E06" />
                  <circle cx={121.5 + pupilX} cy={96.5 + pupilY} r="1.2" fill="white" opacity={0.9} />
                </>
              )}
              {!blink && (
                <>
                  <path d="M69 93 Q80 90 91 93" stroke="#C4956A" strokeWidth="0.5" fill="none" opacity={0.25} />
                  <path d="M109 93 Q120 90 131 93" stroke="#C4956A" strokeWidth="0.5" fill="none" opacity={0.25} />
                </>
              )}

              {/* nose */}
              <path d="M98 109 Q100 117 102 109" stroke="#C4956A" strokeWidth="1" fill="none" />
              <circle cx="97.5" cy="111" r="0.7" fill="#C4956A" opacity={0.2} />
              <circle cx="102.5" cy="111" r="0.7" fill="#C4956A" opacity={0.2} />

              {/* cheek blush — always visible */}
              <ellipse cx="65" cy="112" rx="8" ry="4" fill={accent} opacity={isSpeaking ? 0.15 : 0.06}>
                <animate attributeName="opacity" values="0.04;0.14;0.04" dur="1.5s" repeatCount="indefinite" />
              </ellipse>
              <ellipse cx="135" cy="112" rx="8" ry="4" fill={accent} opacity={isSpeaking ? 0.15 : 0.06}>
                <animate attributeName="opacity" values="0.04;0.14;0.04" dur="1.5s" repeatCount="indefinite" />
              </ellipse>

              {/* mouth */}
              {isSpeaking ? (
                <g>
                  <rect x={100 - (3 + mouthVal * 12) / 2} y={124 - (1.2 + mouthVal * 5.5) / 2}
                    width={3 + mouthVal * 12} height={1.2 + mouthVal * 5.5}
                    rx={(1.2 + mouthVal * 5.5) / 2 + 0.5} fill="#D4616B" />
                  {mouthVal > 0.3 && (
                    <rect x={100 - (3 + mouthVal * 12) / 2 + 2} y={124 - (1.2 + mouthVal * 5.5) / 2 + 0.5}
                      width={3 + mouthVal * 12 - 4} height={Math.min((1.2 + mouthVal * 5.5) * 0.35, 2.5)}
                      rx="1" fill="white" opacity={0.5} />
                  )}
                </g>
              ) : isHappy ? (
                <path d="M89 121 Q100 130 111 121" stroke="#D4616B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              ) : isSad ? (
                <path d="M91 127 Q100 123 109 127" stroke="#D4616B" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              ) : isListening ? (
                <ellipse cx="100" cy="124" rx="2.5" ry="2.5" fill="#D4616B" opacity={0.45}>
                  <animate attributeName="ry" values="2;3.5;2" dur="1.3s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0.55;0.35" dur="1.3s" repeatCount="indefinite" />
                </ellipse>
              ) : (
                <path d="M92 124 Q100 127 108 124" stroke="#D4616B" strokeWidth="1.8" fill="none" />
              )}

              <ellipse cx="100" cy="136" rx="10" ry="2.5" fill="#C4956A" opacity={0.1} />
            </g>
          </g>
        </svg>
      </div>

      <p className="mt-2 text-xs font-medium text-gray-500 dark:text-dark-muted/70">
        {state === 'idle'     && 'Interviewer'}
        {state === 'loading'  && 'Preparing…'}
        {state === 'speaking' && 'Speaking…'}
        {state === 'listening' && 'Listening…'}
        {state === 'nodding'  && 'Thinking…'}
      </p>
    </div>
  );
}

export default InterviewerAvatar2D;
