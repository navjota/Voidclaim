// "How to play" cards — PM-REVIEW-V1.md §3.3, verbatim. Do not paraphrase.
// ---- "How to play" cards — PM-REVIEW-V1.md §3.3, verbatim. Do not paraphrase. ----
export function HowToPlayCard() {
  return (
    <div>
      <h3 className="font-display text-xl font-bold">How to play</h3>
      <p className="mt-2 text-sm leading-relaxed">
        You're building a space-mining company. There are only three things to learn:
      </p>
      <ol className="mt-3 list-none space-y-3 text-sm leading-relaxed">
        <li>
          <strong>1. Launch.</strong> Tap Launch Expedition. Your ship flies out (about a minute), mines, and sells everything automatically. Tap DRILL while it mines to earn up to +25% more. When something happens mid-flight, pick an option — there's always a safe choice, and you can never lose more than 10%.
        </li>
        <li>
          <strong>2. Buy a rig.</strong> After your first haul you can afford your first chapel rig (₡300 — the Guild subsidises it). Rigs mine on their own, even while the app is closed (half rate, up to 8 hours). This is how your company grows while you sleep.
        </li>
        <li>
          <strong>3. Spend to earn faster.</strong> Everything else in the game is just spending what you earn, on things that make you earn faster.
        </li>
      </ol>
      <p className="mt-3 text-sm leading-relaxed">
        No fail state. No bankruptcy. If you're ever unsure what to do: launch, drill, buy a rig.
      </p>
    </div>
  );
}

export function CurrenciesCard() {
  return (
    <div className="arch-card brass-frame mt-3 bg-[var(--surface2)] px-4 py-3.5">
      <h3 className="font-display text-lg font-bold">The currencies</h3>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Credits (₡)</strong> — the money. Earned from hauls and rigs. Buys rigs, ships, claims and upgrades.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Lumen (✦)</strong> — earned from expeditions, claims and milestones. Spend it in Tech to light rose-window panes — permanent bonuses that last until you prestige.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Charter Shards (◆)</strong> — earned only by prestiging. Each shard is +3% to everything, forever. This is the score that never resets.
      </p>
    </div>
  );
}

export function LongGameCard() {
  return (
    <div className="arch-card brass-frame mt-3 bg-[var(--surface2)] px-4 py-3.5">
      <h3 className="font-display text-lg font-bold">The long game</h3>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Claims</strong> are richer mining areas. Charter a new one when you can afford it — richer rocks are the fastest way to grow.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Skills</strong> (Mining, Piloting, Engineering, Negotiation) level up on their own as you play. Higher skills mean better event odds and small permanent bonuses. When a perk choice appears in Skills, pick whichever sounds fun — there are no wrong answers.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Tech</strong> is the rose window. Lighting panes costs Lumen and credits and gives permanent bonuses. Follow the glowing "Light this next?" suggestion until you have your own plan.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Prestige.</strong> Earn ₡1,000,000 in a single run and you can renew your charter: credits, rigs, claims and panes reset, you sail to a new sector — and you keep your skills, your perks, and your new Charter Shards. Prestige is the game. Everything before it is the tutorial the game forgot to label.
      </p>
    </div>
  );
}
