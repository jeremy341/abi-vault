/* The soft edge along the bottom of the start page: two drifting rows of waves. */

const WAVE = "M0 40 C 30 40 50 14 80 14 C 110 14 130 40 160 40 C 190 40 210 14 240 14 C 270 14 290 40 320 40 V 76 H 0 Z";

function Row({ id, className }: { id: string; className: string }) {
  return (
    <svg className={className} width="100%" height="76">
      <defs>
        <pattern id={id} width="320" height="76" patternUnits="userSpaceOnUse">
          <path d={WAVE} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="76" fill={`url(#${id})`} />
    </svg>
  );
}

export function Wave() {
  return (
    <div className="landing-wave" aria-hidden="true">
      <Row id="landing-wave-back" className="landing-wave-back" />
      <Row id="landing-wave-front" className="landing-wave-front" />
    </div>
  );
}
