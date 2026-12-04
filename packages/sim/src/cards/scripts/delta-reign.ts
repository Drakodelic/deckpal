/** Delta Reign: Meowscarada line. */
import type { CardScript } from '../../dsl.js';
import './delta-reign-customs.js';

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
  {
    id: 'me06-080', name: 'Azurill',
    attacks: { 'Bouncy-Bounce Charge': { post: [
      { op: 'if', cond: { gte: [{ pokemon: { zone: 'myBench' } }, 1] }, then: [
        { op: 'chooseSlots', from: 'myBench', min: 1, max: 1, as: 't' },
        { op: 'chooseCards', from: 'deck', filter: { cat: 'energy' }, min: 0, max: 1, as: 'e' },
        { op: 'attach', cards: 'e', to: { v: 't' } },
        { op: 'shuffle' },
      ] },
    ] } },
  },
  {
    id: 'me06-084', name: 'Mega Rayquaza ex',
    abilities: [{ name: "Ruler's Roar", triggers: [{ on: 'playToBench', oncePerTurn: true, optional: true,
      program: [{ op: 'custom', fn: 'delta.roar' }],
    }] }],
    attacks: { 'Storm Emerald': { damage: { mul: [50, { add: [
      { energyInPlay: { zone: 'myPokemon', type: 'Fire' } },
      { energyInPlay: { zone: 'myPokemon', type: 'Lightning' } },
    ] }] } } },
  },
  {
    id: 'me06-088', name: 'Talonflame ex',
    abilities: [{ name: 'Excited Dive', activated: {
      fromHand: true,
      when: { and: [{ gte: [{ pokemon: { zone: 'myPokemon', filter: { type: 'Colorless', mega: true, ex: true } } }, 1] }, { gte: [{ benchRoom: 'self' }, 1] }] },
      program: [{ op: 'move', cards: '__this', to: 'bench', anyStage: true }],
    } }],
    attacks: { 'Talon Hunt': { post: [{ op: 'may', body: [
      { op: 'chooseCards', from: 'deck', min: 0, max: 2, as: 'c' },
      { op: 'move', cards: 'c', to: 'hand' },
      { op: 'shuffle' },
    ] }] } },
  },
  {
    id: 'me06-090', name: 'Adventure Lantern',
    play: [
      { op: 'chooseCards', from: 'deck', oneEach: [{ basicEnergy: true, energyType: 'Fire' }, { basicEnergy: true, energyType: 'Lightning' }], min: 0, max: 2, as: 'c', reveal: true },
      { op: 'move', cards: 'c', to: 'hand' },
      { op: 'shuffle' },
    ],
  },
  {
    id: 'me06-094', name: 'Legendary Pyroduct', pairedStadium: true,
    statics: [{ effect: { k: 'noAbilities' }, scope: 'allPokemon', filter: { stage: 'evolution' } }],
  },
  {
    id: 'me06-101', name: 'Tasty Rice Ball',
    play: [{ op: 'heal', to: 'myActive', amount: { add: [30, { mul: [30, { count: { zone: 'discard', filter: { name: 'Tasty Rice Ball' } } }] }] } }],
  },
];
