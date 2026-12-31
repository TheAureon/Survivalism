// First steps: a short chain of goals that teaches the early game, then
// hands over to the story's objective. Each goal reads the game state, so
// one finished out of order is simply ticked off when its turn comes.

export const GOALS = [
  { id: 'wood', text: 'Gather fallen branches', tip: 'Driftwood lies on the beach, and fallen sticks in bare patches of grass. Press [E].', target: 3, count: (g) => g.have('wood') },
  { id: 'stone', text: 'Pick up loose stones', tip: 'Loose stones lie in bare patches of grass. Walk over them to pick them up.', target: 3, count: (g) => g.have('stone') },
  { id: 'fiber', text: 'Pull plant fibre from a bush', tip: 'Face a bush and use [LMB].', target: 3, count: (g) => g.have('fiber') + g.have('cordage') * 3 },
  { id: 'flake', text: 'Knap a sharp flake', tip: 'Open [Tab] and craft it from a stone. It can shatter: keep trying.', done: (g) => g.made.has('flake') || g.inv.count('flake') > 0 },
  { id: 'cordage', text: 'Twist fibre into cordage', tip: 'Crafting in [Tab]. Rope from the wreck counts too.', done: (g) => g.made.has('cordage') || g.inv.count('cordage') > 0 },
  { id: 'axe', text: 'Make a stone axe', tip: 'Needs a blade in your pack, 2 stones, a branch and 2 cordage.', done: (g) => g.made.has('axe') || g.inv.count('axe') > 0 },
  { id: 'tree', text: 'Fell a tree', tip: 'Hold the axe, wind up with [LMB] and chop.', done: (g) => g.felled > 0 },
  { id: 'ring', text: 'Build a fire ring', tip: 'Choose Fire Ring under Crafting, place it, then bring the materials.', done: (g) => g.made.has('campfire') },
  { id: 'fire', text: 'Light a fire', tip: 'A bow drill and some fibre as tinder. Shelter helps in the rain.', done: (g) => g.made.has('fire') },
  { id: 'camp', text: "Find the old camp inland", tip: 'Someone was here before you. Look for a lean-to past the beach.', done: (g) => g.journal.includes('camp') },
];

export class Goals {
  constructor() { this.index = 0; this.enabled = true; }

  get current() { return GOALS[this.index] || null; }

  progress(g, goal = this.current) {
    if (!goal) return null;
    if (goal.count) { const n = goal.count(g); return { n: Math.min(n, goal.target), of: goal.target, done: n >= goal.target }; }
    return { done: !!goal.done(g) };
  }

  // Advance past every finished goal; returns the goals just completed
  update(g) {
    const finished = [];
    while (this.current && this.progress(g).done) { finished.push(this.current); this.index++; }
    return finished;
  }
}
