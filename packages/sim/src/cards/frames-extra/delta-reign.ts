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
  'me06-080': {"cardId":"me06-080","name":"Azurill","category":"Pokemon","hp":30,"stage":"Basic","suffix":null,"evolvesFrom":null,"trainerType":null,"energyType":null,"retreat":0,"types":["Colorless"],"effect":null,"regulationMark":"J","abilities":[],"attacks":[{"name":"Bouncy-Bounce Charge","cost":null,"damage":null,"effect":"Search your deck for an Energy card and attach it to 1 of your Benched Pokémon. Then, shuffle your deck."}],"weaknesses":[{"type":"Fighting","value":"×2"}],"resistances":[]},
  'me06-084': {"cardId":"me06-084","name":"Mega Rayquaza ex","category":"Pokemon","hp":280,"stage":"Basic","suffix":"ex","evolvesFrom":null,"trainerType":null,"energyType":null,"retreat":2,"types":["Colorless"],"effect":null,"regulationMark":"J","abilities":[{"kind":"Ability","name":"Ruler's Roar","effect":"Once during your turn, when you play this Pokémon from your hand onto your Bench, you may look at the top 4 cards of your deck and attach a Basic Energy card you find there to this Pokémon. Shuffle the other cards and put them on the bottom of your deck."}],"attacks":[{"name":"Storm Emerald","cost":"Fire,Lightning,Colorless","damage":"50×","effect":"This attack does 50 damage for each Fire Energy and each Lightning Energy attached to all of your Pokémon."}],"weaknesses":[{"type":"Lightning","value":"×2"}],"resistances":[{"type":"Fighting","value":"-30"}]},
  'me06-088': {"cardId":"me06-088","name":"Talonflame ex","category":"Pokemon","hp":280,"stage":"Stage2","suffix":"ex","evolvesFrom":"Fletchinder","trainerType":null,"energyType":null,"retreat":0,"types":["Colorless"],"effect":null,"regulationMark":"J","abilities":[{"kind":"Ability","name":"Excited Dive","effect":"Once during your turn, if this Pokémon is in your hand and you have any Colorless Mega Evolution Pokémon ex in play, you may put this Pokémon onto your Bench."}],"attacks":[{"name":"Talon Hunt","cost":"Colorless,Colorless","damage":"150","effect":"You may search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck."}],"weaknesses":[{"type":"Lightning","value":"×2"}],"resistances":[{"type":"Fighting","value":"-30"}]},
  'me06-090': {"cardId":"me06-090","name":"Adventure Lantern","category":"Trainer","hp":null,"stage":null,"suffix":null,"evolvesFrom":null,"trainerType":"Item","energyType":null,"retreat":null,"types":[],"effect":"Search your deck for a Basic Fire Energy card and a Basic Lightning Energy card, reveal them, and put them into your hand. Then, shuffle your deck.","regulationMark":"J","abilities":[],"attacks":[],"weaknesses":[],"resistances":[]},
  'me06-094': {"cardId":"me06-094","name":"Legendary Pyroduct","category":"Trainer","hp":null,"stage":null,"suffix":null,"evolvesFrom":null,"trainerType":"Stadium","energyType":null,"retreat":null,"types":[],"effect":"All Evolution Pokémon in play (both yours and your opponent's) have no Abilities. You can't play this card by itself. You must combine 2 different Legendary Pyroduct cards from your hand to play as 1 Stadium card.","regulationMark":"J","abilities":[],"attacks":[],"weaknesses":[],"resistances":[]},
  'me06-095': {"cardId":"me06-095","name":"Legendary Pyroduct","category":"Trainer","hp":null,"stage":null,"suffix":null,"evolvesFrom":null,"trainerType":"Stadium","energyType":null,"retreat":null,"types":[],"effect":"All Evolution Pokémon in play (both yours and your opponent's) have no Abilities. You can't play this card by itself. You must combine 2 different Legendary Pyroduct cards from your hand to play as 1 Stadium card.","regulationMark":"J","abilities":[],"attacks":[],"weaknesses":[],"resistances":[]},
  'me06-101': {"cardId":"me06-101","name":"Tasty Rice Ball","category":"Trainer","hp":null,"stage":null,"suffix":null,"evolvesFrom":null,"trainerType":"Item","energyType":null,"retreat":null,"types":[],"effect":"Heal 30 damage from your Active Pokémon for each Tasty Rice Ball in your discard pile, plus 30 more damage.","regulationMark":"J","abilities":[],"attacks":[],"weaknesses":[],"resistances":[]},
};
