# Competitive Lab 0.3 — experimental evaluation
The existing 0.2 telemetry records evolved, powered, legalAttack, firstBullet,
firstBenchHit, firstTwoTargets and actual prize events. Keep it on for all lab runs.
The new optional spread pilot uses bounded, determinized own-turn search and
a small evaluation bonus for payable Magical Bullet bench threats. It uses the
engine damage pipeline (including prevention) and does not sum several bench
targets. It is not demonstrated to be stronger; compare greedy, search and
spread on identical seeds and seats before trusting results. Defaults unchanged.

compare_meta: optional opponent_ids, games_per_opponent (even 2..20), seed,
first_pair, pilot. Each opponent has a distinct reproducible seed derived from
its id and the supplied base seed. A/B share seed and seats within the opponent.
The deadline may yield a partial subset; missing opponents and omitted shares
are explicitly identified. Only compare the same opponent subset and independent
seed ranges; a partial subset is NOT a full-meta score. Weighted score gives
draws and turn-cap timeouts half credit, rejects engine errors and aborted games.
The interval is conditional on dated shares and CPU policy, conservative minimum
stratum df, withheld for <6 pairs per stratum or zero variance.
Use multiple small batches for search pilots; aggregate only disjoint complete
seed pairs, not percentages from unequal batches.

Coverage remains fail-closed: seven missing Delta Reign references are not
implemented from incomplete card descriptions. Obtain complete canonical frames
from the DeckPal catalog before authoring scripts and per-card rule tests.
No change to OAuth, credentials, deployment settings or default pilot.
