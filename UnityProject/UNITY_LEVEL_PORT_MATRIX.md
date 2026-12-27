# LOOP Unity level migration matrix

Source content lives in the Phaser data file `src/data/levels.js`. This matrix prevents the Unity rebuild from silently dropping a level or mechanic. **Unity scenes and playtests are not complete yet.** The 20 rows below are port targets, not claims of successful Unity completion.

| # | Chapter | Source target | Unity port | Solve/playtest |
|---:|---|---|---|---|
| 01 | Awakening / Пробуждение света | First shadow bridge, lamp tutorial | Pending | Not run |
| 02 | Awakening / Пробуждение света | Two crystals, two bridge spans | Pending | Not run |
| 03 | Awakening / Пробуждение света | Moving crystals, timing and elevated barriers | Pending | Not run |
| 04 | Awakening / Пробуждение света | Shadow sensor charges and removes laser gate | Pending | Not run |
| 05 | Awakening / Пробуждение света | Chapter finale, combine learned mechanics | Pending | Not run |
| 06 | Echoes / Эхо прошлого | Chapter 2 introduction and new puzzle rules | Pending | Not run |
| 07 | Echoes / Эхо прошлого | Crystal/lamp positioning challenge | Pending | Not run |
| 08 | Echoes / Эхо прошлого | Moving obstacle timing | Pending | Not run |
| 09 | Echoes / Эхо прошлого | Sensor, gate and bridge sequence | Pending | Not run |
| 10 | Echoes / Эхо прошлого | Pushi introduction and companion relay tutorial | Pending | Not run |
| 11 | Fracture / Разлом цикла | Chapter 3 mechanics and vertical space | Pending | Not run |
| 12 | Fracture / Разлом цикла | Multi-bridge route and moving crystal | Pending | Not run |
| 13 | Fracture / Разлом цикла | Timing barriers and puzzle sequence | Pending | Not run |
| 14 | Fracture / Разлом цикла | Companion relay + shadow sensor combination | Pending | Not run |
| 15 | Fracture / Разлом цикла | Chapter finale, multi-step route | Pending | Not run |
| 16 | Final Cycle / Последний цикл | Chapter 4 introduction and advanced puzzle | Pending | Not run |
| 17 | Final Cycle / Последний цикл | Multi-crystal bridge puzzle | Pending | Not run |
| 18 | Final Cycle / Последний цикл | Moving platforms/obstacles and relay | Pending | Not run |
| 19 | Final Cycle / Последний цикл | Full mechanics combination, checkpoint challenge | Pending | Not run |
| 20 | Final Cycle / Последний цикл | Final puzzle, ending and return-to-menu flow | Pending | Not run |

## Port requirements per level
- Match original world bounds, platform/gap geometry, crystal IDs, patrol axis/range/speed, lamp bounds/start, player spawn, sensor IDs/hold times, obstacle targets, portal position and text.
- Add an editor-visible start and end marker; ensure spawn is safe and exit reachable.
- Validate bridge solver against actual crystal/light geometry and include at least one alternate solution where the original design permits.
- Run a recorded playthrough from fresh load through exit; test death/retry/checkpoint and pause/focus loss.
- Check keyboard and touch separately; verify camera framing, UI safe area, readability and frame-rate.
- Mark a row complete only after Unity scene compile and actual playtest evidence exists.

## Known port blocker
The current Unity prototype has a code foundation and a Level 1 graybox generator, but it does not yet contain the 20 level scenes/data or final art. The Phaser source remains the reference until parity is proven.
