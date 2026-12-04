/** Narrow, identity-guarded printed-card corrections. No database side effects. */
import type { RawCard } from './transform.js';
export function correctCatalogCard(c:RawCard):RawCard {
  // Delta Reign 014: confirmed by printed Stage 2 / evolves from Floragato and
  // the audited simulator frame. Live DeckPal odds counted both copies as Basic.
  if(c.id==='me06-014'&&c.set.id==='me06'&&c.name==='Meowscarada ex'&&c.category==='Pokemon'){
    return {...c,stage:'Stage2',evolveFrom:'Floragato'};
  }
  return c;
}
