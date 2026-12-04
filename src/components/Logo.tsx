/**
 * PAR2Monitor logo, redrawn as vector art so it sits on any background without a box around it:
 * a monitor with a heart and ECG trace, plus the "PAR2MONITOR / Vital & AED Simulator" wordmark.
 */
export const LOGO_TEAL = '#3acacb';

export function LogoMark({ size = 96, title }: { size?: number; title?: string }) {
  return (
    <svg
      viewBox="0 0 100 86"
      width={size}
      height={(size * 86) / 100}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className="logo-svg"
    >
      <defs>
        {/* the heart outline breaks where the ECG baseline crosses it */}
        <mask id="p2m-heart-gap">
          <rect x="0" y="0" width="100" height="86" fill="#fff" />
          <rect x="14" y="35.6" width="14" height="8.8" fill="#000" />
          <rect x="72" y="35.6" width="14" height="8.8" fill="#000" />
        </mask>
      </defs>
      <g fill="none" stroke={LOGO_TEAL} strokeLinecap="round" strokeLinejoin="round">
        <rect x="4.5" y="4.5" width="91" height="65" rx="8" strokeWidth="4.6" />
        <path
          mask="url(#p2m-heart-gap)"
          strokeWidth="2.7"
          d="M50 61 C40 55 22.5 45.5 21.5 33 C20.6 21.5 28 13.5 36.5 13.5 C43 13.5 47.2 16.6 50 20.2 C52.8 16.6 57 13.5 63.5 13.5 C72 13.5 79.4 21.5 78.5 33 C77.5 45.5 60 55 50 61 Z"
        />
        <polyline strokeWidth="2.7" points="15.5,40 37.5,40 44,23.5 50.5,51.5 57.5,30 61,40 84.5,40" />
        <path d="M31 81.5 H69" strokeWidth="4.6" />
      </g>
      <rect x="41.5" y="71" width="17" height="9" fill={LOGO_TEAL} />
    </svg>
  );
}

/** Icon above the PAR2MONITOR wordmark and its tagline, for the main menu. */
export function LogoFull({ size = 120 }: { size?: number }) {
  return (
    <div className="logo-full">
      <LogoMark size={size} />
      <h1 className="logo-word" aria-label="PAR2Monitor">
        PAR<span className="logo-two">2</span>MONITOR
      </h1>
      <div className="logo-tagline">Vital &amp; AED Simulator</div>
    </div>
  );
}
