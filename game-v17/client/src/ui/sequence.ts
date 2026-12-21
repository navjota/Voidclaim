// Sequence — a tiny timed-step player (UI-GAMEY-SPEC C9). Composition,
// not a hierarchy: steps are data ({ at, run }) and publish bus events /
// call system verbs; the sequence itself renders nothing. Skippable:
// skip() fast-forwards by running every remaining step immediately.
// dispose() cancels everything.
export interface SequenceStep {
  at: number; // ms after play()
  run: () => void;
}

export class Sequence {
  private timers: number[] = [];
  private steps: SequenceStep[];
  private played = false;
  readonly name: string;

  constructor(name: string, steps: SequenceStep[]) {
    this.name = name;
    this.steps = steps;
  }

  play(): void {
    if (this.played) return;
    this.played = true;
    for (const step of this.steps) {
      this.timers.push(window.setTimeout(step.run, step.at));
    }
  }

  skip(): void {
    if (!this.played) return;
    this.clearTimers();
    for (const step of this.steps) step.run();
    this.steps = [];
  }

  dispose(): void {
    this.clearTimers();
    this.steps = [];
  }

  private clearTimers(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
  }
}
