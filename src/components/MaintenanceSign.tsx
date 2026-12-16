/**
 * The maintenance sign (shown by the proxy while MAINTENANCE=1): a pot simmering under its lid, and the app's
 * "nutrition declaration" — the mandatory rows in their legal order, which she knows from the exam.
 */

const ROWS: { name: string; value: string; sub?: boolean }[] = [
  { name: "Energetická hodnota", value: "dobíjí se" },
  { name: "Tuky", value: "shazujeme" },
  { name: "z toho nasycené mastné kyseliny", value: "i ty nejtužší", sub: true },
  { name: "Sacharidy", value: "jen komplexní" },
  { name: "z toho cukry", value: "jen na odměnu", sub: true },
  { name: "Bílkoviny", value: "posilujeme" },
  { name: "Sůl", value: "špetka humoru" },
];

export function MaintenanceSign() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-5 py-10 text-center">
      <SimmeringPot />
      <h1 className="mt-5 font-serif text-[30px] leading-tight font-semibold text-balance text-sage-700">
        Nutri se teď dusí pod pokličkou
      </h1>
      <p className="mt-3 text-pretty text-muted">
        Vaříme novou verzi, takže je appka na chvíli zavřená a přihlásit se nejde. Až bude dovařeno, dáme ti vědět.
      </p>

      <table className="mt-9 w-full border-2 border-ink bg-card text-left text-[15px] leading-snug">
        <thead>
          <tr className="border-b-[5px] border-ink">
            <th scope="col" className="px-3 pt-2.5 pb-1.5 text-[19px] font-extrabold whitespace-nowrap">
              Výživové údaje
            </th>
            <th scope="col" className="px-3 pt-2.5 pb-1.5 text-right align-bottom text-sm font-semibold">
              ve 100 g appky
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.name} className="border-t border-ink first:border-t-0">
              <th scope="row" className={`py-1.5 pr-2 align-top ${r.sub ? "pl-6 font-normal" : "pl-3 font-semibold"}`}>
                {r.name}
              </th>
              <td className="py-1.5 pr-3 text-right align-top whitespace-nowrap">{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 font-serif text-[15px] text-faint italic">Po otevření užívej denně, po malých dávkách.</p>
    </main>
  );
}

/** Three flames under the pot (outer + inner tongue), centred on x. */
const flame = (x: number) => (
  <g key={x}>
    <path d={`M${x} 168 C${x + 8} 176 ${x + 7} 184 ${x} 184 C${x - 7} 184 ${x - 8} 176 ${x} 168 Z`} fill="#a06c16" />
    <path d={`M${x} 175 C${x + 4} 178 ${x + 4} 184 ${x} 184 C${x - 4} 184 ${x - 4} 178 ${x} 175 Z`} fill="#e8bd62" />
  </g>
);

function SimmeringPot() {
  return (
    <svg viewBox="0 0 200 192" className="w-44" role="img" aria-label="Hrnec na plotně, pod pokličkou to bublá">
      {/* steam */}
      {[82, 100, 118].map((x, i) => (
        <path
          key={x}
          d={`M${x} 46 q-6 -7 0 -14 q6 -7 0 -14`}
          fill="none"
          stroke="#b9cbbe"
          strokeWidth={4}
          strokeLinecap="round"
          className="animate-steam"
          style={{ animationDelay: `${i * 0.9}s` }}
        />
      ))}
      {/* handles, rim, body */}
      <rect x={20} y={108} width={30} height={11} rx={5.5} fill="#7f2f3c" />
      <rect x={150} y={108} width={30} height={11} rx={5.5} fill="#7f2f3c" />
      <path d="M46 101 H154 V140 Q154 164 130 164 H70 Q46 164 46 140 Z" fill="#9b3b4a" />
      <rect x={36} y={95} width={128} height={10} rx={5} fill="#7f2f3c" />
      <path d="M58 114 V142" stroke="#fff" strokeOpacity={0.22} strokeWidth={5} strokeLinecap="round" />
      {/* face: content, eyes closed */}
      <g fill="none" stroke="#1e2420" strokeWidth={3.2} strokeLinecap="round">
        <path d="M79 131 q7 -8 14 0" />
        <path d="M107 131 q7 -8 14 0" />
        <path d="M95 140 q5 5 10 0" />
      </g>
      <ellipse cx={75} cy={141} rx={6.5} ry={3.5} fill="#f3b3bb" fillOpacity={0.75} />
      <ellipse cx={125} cy={141} rx={6.5} ry={3.5} fill="#f3b3bb" fillOpacity={0.75} />
      {/* lid: rattles now and then */}
      <g className="origin-bottom animate-lid [transform-box:fill-box]">
        <path d="M44 92 Q100 50 156 92 Z" fill="#2f5d46" />
        <rect x={40} y={88} width={120} height={7} rx={3.5} fill="#1f3f30" />
        <rect x={91} y={61} width={18} height={12} rx={6} fill="#1f3f30" />
      </g>
      {/* stove */}
      {[80, 100, 120].map(flame)}
      <rect x={56} y={185} width={88} height={4} rx={2} fill="#d3cdc0" />
    </svg>
  );
}
