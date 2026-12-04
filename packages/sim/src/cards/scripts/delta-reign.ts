/** Delta Reign: Meowscarada line. */
import type { CardScript } from '../../dsl.js';

export const DELTA_REIGN: CardScript[] = [
  {
    id: 'me06-012',
    name: 'Sprigatito',
    attacks: {
      // "Flip a coin. If heads, this attack does 20 more damage."
      'Play Rough': {
        pre: [{ op: 'flip', n: 1, as: 'h' }],
        damage: { add: [10, { mul: [20, { v: 'h' }] }] },
      },
    },
  },
  {
    id: 'me06-014',
    name: 'Meowscarada ex',
    attacks: {
      // "This attack also does 120 damage to 1 of your opponent's Benched Pokémon that has any damage counters on it."
      'Magical Bullet': {
        post: [{
          op: 'if',
          cond: { gte: [{ pokemon: { zone: 'oppBench', filter: { damaged: true } } }, 1] },
          then: [
            { op: 'chooseSlots', from: 'oppBench', filter: { damaged: true }, min: 1, max: 1, as: 't', prompt: 'Choose a damaged Benched Pokémon' },
            { op: 'damage', amount: 120, to: { v: 't' } },
          ],
        }],
      },
    },
  },
];
