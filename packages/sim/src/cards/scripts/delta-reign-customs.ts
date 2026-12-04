import { registerCustom } from '../../customs.js';
import { def } from '../../context.js';
import { findSlot, rand, emit } from '../../state.js';

registerCustom('delta.roar', (env, s, f, _args, answer) => {
  const target = findSlot(s, f.slot)?.slot;
  if (!target) return 'next';
  const ps = s.p[f.player];
  const top = ps.deck.slice(-4);
  const opts = top.filter(c => def(env.ctx, c).basicEnergy);
  if (opts.length > 1 && answer === undefined) {
    s.pending = { decision: { player: f.player, kind: 'cards', prompt: "Ruler's Roar: choose a Basic Energy", min: 1, max: 1, values: opts }, resume: { k: 'frame', as: '__a', mode: 'cards' } };
    return 'wait';
  }
  const picked = Array.isArray(answer) ? answer[0] : opts[0];
  if (picked !== undefined && !opts.includes(picked)) throw Error("Invalid Ruler's Roar choice");
  ps.deck.splice(ps.deck.length - top.length, top.length);
  ps.knownTop = Math.max(0, ps.knownTop - top.length);
  if (picked !== undefined) {
    target.energy.push(picked);
    emit(env, { type: 'attach', player: f.player, slot: target.id, card: picked });
  }
  const rest = top.filter(c => c !== picked);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s, f.player) * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  ps.deck.unshift(...rest);
  return 'next';
});
