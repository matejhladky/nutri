/**
 * A narwhal living in the plan card on Dnes (decoration only): it swims from one side to the other, stops at each
 * end to blow a few bubbles, turns and swims back; meanwhile it bobs, flicks its tail, paddles and blinks. The
 * animations are in globals.css (`narwhal-*`, one 22 s cycle for swimming, turning and bubbles); with reduced motion
 * it rests on the left, facing right.
 */

const BODY = "M27 31 C35 20 52 14.5 70 14.5 C88 14.5 100 23.5 100 34 C100 44.5 89 51 72 51 C53 51 37 46 27 38 Z";

/** Bubbles from the blowhole (72, 16 in the drawing): size in px, x in % of the box, start delay. */
const BUBBLES = [
  { size: 8, x: 58, delay: "0s" },
  { size: 11, x: 61, delay: "0.45s" },
  { size: 6, x: 59.5, delay: "0.9s" },
];

export function Narwhal({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none relative @container ${className}`}>
      <div className="absolute bottom-0 left-0 aspect-[2/1] w-[104px] animate-narwhal-swim lg:w-[112px]">
        <div className="relative size-full animate-narwhal-turn">
          <svg viewBox="0 0 120 60" className="size-full animate-narwhal-bob overflow-visible">
            <defs>
              <clipPath id="narwhal-body">
                <path d={BODY} />
              </clipPath>
            </defs>
            <path
              d="M28 33.5 C21 29.5 15 22 8 21.5 C9.5 27.5 13.5 31.5 18 34 C13.5 36.5 9.5 40.5 8 46.5 C15 46 21 38.5 28 35.5 Z"
              fill="#c4d3cf"
              className="origin-right animate-narwhal-tail [transform-box:fill-box]"
            />
            <path d={BODY} fill="#c4d3cf" />
            <g clipPath="url(#narwhal-body)">
              <ellipse cx={66} cy={55} rx={40} ry={10.5} fill="#eef3ee" />
              <g fill="#a7bab4">
                <ellipse cx={47} cy={24} rx={2.4} ry={1.5} transform="rotate(-15 47 24)" />
                <ellipse cx={57} cy={20.5} rx={1.9} ry={1.2} />
                <ellipse cx={40} cy={28.5} rx={1.6} ry={1.1} transform="rotate(-25 40 28.5)" />
                <ellipse cx={66} cy={18.8} rx={1.4} ry={0.9} />
              </g>
            </g>
            <path d="M70.5 17.2 q2 -1.4 4 0" fill="none" stroke="#8fa59e" strokeWidth={1.2} strokeLinecap="round" />
            <path
              d="M64 44 C63 50 58 54.5 53 55 C55 50.5 58.5 46.5 63 43 Z"
              fill="#b3c5bf"
              className="origin-top-right animate-narwhal-fin [transform-box:fill-box]"
            />
            {/* the tusk: ivory, with a spiral of darker bands */}
            <line x1={96} y1={30} x2={118.5} y2={20.5} stroke="#f4ecd4" strokeWidth={3.6} strokeLinecap="round" />
            <line x1={98} y1={29.2} x2={116.5} y2={21.3} stroke="#cbbd92" strokeWidth={3.6} strokeDasharray="1.1 2.4" />
            <g className="animate-narwhal-blink [transform-box:fill-box] origin-center">
              <circle cx={85} cy={29} r={2.7} fill="#1e2420" />
              <circle cx={86} cy={28} r={0.9} fill="#fff" />
            </g>
            <ellipse cx={89.5} cy={36.5} rx={4} ry={2.2} fill="#f3b3bb" fillOpacity={0.85} />
            <path d="M93 38.6 q2.3 2.2 4.6 0" fill="none" stroke="#1e2420" strokeWidth={1.4} strokeLinecap="round" />
          </svg>
          {BUBBLES.map((b) => (
            <span
              key={b.delay}
              className="absolute rounded-full border-[1.5px] border-cream/75 bg-cream/15 opacity-0 animate-narwhal-bubble"
              style={{ width: b.size, height: b.size, left: `calc(${b.x}% - ${b.size / 2}px)`, top: `calc(26% - ${b.size / 2}px)`, animationDelay: b.delay }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
