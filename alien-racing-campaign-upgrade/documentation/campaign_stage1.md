# Stage 1 Campaign - Robot Territory

## Races (all playable)
| # | Race | Type | Field | Third-star challenge |
| - | ---- | ---- | ----- | -------------------- |
| 1 | First Contact | Solo tutorial, 2 laps | Human only - no AI, no boss | none (finishing gives the single star) |
| 2 | The Pursuit | Qualifier, 3 laps | ZIPPIT (speedster), SKITTER (motorcycle), BLOOP (hover pod), TRI-JAX (trike) | Overtake 3 opponents |
| 3 | Heavy Metal | Qualifier, 3 laps | GRUMBOL (monster truck), THRUM (hauler), ZIPPIT, VEXIL (kart) | Use 2 PowerGate power-ups |
| 4 | Alien Tactics | Qualifier, 3 laps | BLOOP, TRI-JAX, SKITTER, GRUMBOL, POGO (kart) | Finish within 1:38 |
| 5 | Final Qualification | Qualifier, 3 laps | ZIPPIT, GRUMBOL, SKITTER, BLOOP, THRUM | Finish within 1:28 |
| 6 | Robot Showdown | Boss, 3 laps | R0-Z1K only (cheats the countdown, deploys Pulse Mines) | none - winning unlocks him |

- 8 unique qualifying opponents across 7 distinct vehicle categories
  (speedster, motorcycle, hover pod, trike, monster truck, hauler, kart) plus the boss battle machine.
- Each qualifier fields one of each vehicle category (no repeat silhouettes in a race).
- Qualifying opponents start AHEAD of the player on a staggered grid, so overtaking is required.
- The Robot Champion appears only in Race 6. Qualifying races have no countdown cheat and no mines.

## Stars and unlocking
- Race 1: 1 star for finishing. Races 2-5: 1 star finish + 1 star top three + 1 star challenge = 13 available.
- Each next race unlocks when the previous one is cleared. The Robot Showdown additionally needs >= 9 stars.
- Replaying keeps the best star count; rewards (first clear, first podium, first third star, first boss clear)
  are paid once. Worse results never remove stars or currency.

## Rewards (Tech Parts / Style Tokens)
- Tutorial clear: +20 Tech. Qualifier clear: +30 Tech. Top three (first time): +15 Tech.
  Third star (first time): +10 Tech, +5 Style. Boss defeat (first time): +100 Tech, +25 Style.
- Tech Parts buy 4 upgrades x 5 levels (costs 20/30/45/65/90): Engine (top speed +1.2%/level,
  acceleration +3%/level), Energy Core (gate cooldown -0.3s/level, Volt Surge +0.08s/level),
  Plasma Shield (+0.5s/level), Recovery System (-0.15s disruption and +5% speed kept per level).
- Style Tokens buy cosmetics: kart paints, driver outfits, ion trails. Cosmetics never change performance.

## Characters
- Marcus Vale (hero) from the start. R0-Z1K unlocks permanently after winning the Robot Showdown.
- R0-Z1K drives his own battle-machine kart recoloured with your equipped paint; his ability gives a free
  starting Plasma Shield and +1s shield duration.

## Save
localStorage key `alienRacing.campaign.v1` stores stars, completions, best result per race, currencies,
upgrades, owned/equipped cosmetics, characters, selected character, boss cleared and stage completion.
