/** Delta Reign frames verified against DeckPal's live catalog (2026-12-04). */
import type { CardFrame } from '../../types.js';

export const FRAMES: Record<string, CardFrame> = {
  'me06-012': {
    cardId: 'me06-012', name: 'Sprigatito', category: 'Pokemon',
    hp: 70, stage: 'Basic', suffix: null, evolvesFrom: null,
    trainerType: null, energyType: null, retreat: 1, types: ['Grass'],
    effect: null, regulationMark: 'J', abilities: [],
    attacks: [{ name: 'Play Rough', cost: 'Grass', damage: '10+', effect: 'Flip a coin. If heads, this attack does 20 more damage.' }],
    weaknesses: [{ type: 'Fire', value: '×2' }], resistances: [],
  },
  'me06-013': {
    cardId: 'me06-013', name: 'Floragato', category: 'Pokemon',
    hp: 90, stage: 'Stage1', suffix: null, evolvesFrom: 'Sprigatito',
    trainerType: null, energyType: null, retreat: 1, types: ['Grass'],
    effect: null, regulationMark: 'J', abilities: [],
    attacks: [{ name: 'Slash', cost: 'Grass,Grass', damage: '60', effect: null }],
    weaknesses: [{ type: 'Fire', value: '×2' }], resistances: [],
  },
  'me06-014': {
    cardId: 'me06-014', name: 'Meowscarada ex', category: 'Pokemon',
    hp: 320, stage: 'Stage2', suffix: 'ex', evolvesFrom: 'Floragato',
    trainerType: null, energyType: null, retreat: 2, types: ['Grass'],
    effect: null, regulationMark: 'J', abilities: [],
    attacks: [{ name: 'Magical Bullet', cost: 'Grass,Grass', damage: '120', effect: "This attack also does 120 damage to 1 of your opponent's Benched Pokémon that has any damage counters on it. (Don't apply Weakness and Resistance for Benched Pokémon.)" }],
    weaknesses: [{ type: 'Fire', value: '×2' }], resistances: [],
  },
};
