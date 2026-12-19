HANDOFF: work done in Claude Duet while Claude Code was unavailable (2026-12-19)

WHY THIS EXISTS
The user hit their Claude Code usage limit and switched to Claude Duet for a while. Claude Duet worked directly in this repo from a cloud container and pushed everything to main (05c5940..HEAD, 12 commits). Read this before continuing; the git log has the per-commit detail.

The user wants to play the game fresh: do not tell them story, secrets or monster behaviour. Keep the tone (dark, abandoned, oppressive). Do not add things they did not ask for (the stairwell grille below was one of those).

WHAT THE USER REPORTED (all 15 were confirmed with them)
Audio
 1. Rain sounded like white noise and drowned out footsteps.
 2. Footsteps too quiet.
 3. Low-stamina breathing sounded like a steam engine / locomotive; they kept mistaking it for the monster.
Doors
 4. About 90% of doorways could not be walked through, even though earlier Claude Code sessions said doorway collision was fixed. It was not.
 5. Doorways too narrow, and almost none had doors (only the stairwell).
 6. Door handles floated off the doors, asymmetric, casting odd shadows.
 7. The thing above fire doors was meant to be a door closer but looked nothing like one, was not connected to the door and sat too high.
Props and layout
 8. Floating props (monitor and white box in the lobby security office), and they wanted the whole building checked, not one spot.
 9. A grille/roller shutter in the ground-floor stairwell blocked the way up. Nobody asked for it; an earlier session added it.
10. Restrooms in the underground parking. Rooms should make sense for their floor.
11. Consistency: stair doors aligned on every floor, identical step rise and run, consistent patterns.
Other
12. Flashlight drifted up and left in doorways, then snapped back.
13. Turnstiles just disabled collision. They should turn when pushed and slow you down because you physically push the arm, not because of a slow zone.
14. Freezes and lag spikes when opening doors.
15. Some doors (stair doors) could only be used from one side.
They also asked for extensive playtesting and building-wide checks so one instance is not fixed while the rest stay broken.

ROOT CAUSES FOUND
 4/5: Floor.addDoor never added door.root to the scene. All 67 floor doors were invisible but their collision was live, so every closed doorway looked empty and was solid. Present since the initial commit. The old tools/conn.mjs swung every door open before testing, so it never caught this. Openings were also one cell (1 m) with thick jambs.
 6/7: Hardware was positioned in world space with guessed offsets, not attached to the leaf.
 8: Wall faces sit at X+0.4 and X+0.6 for a wall in grid column X (the centre subcell), but many props were placed as if the wall were on the grid line X.0, so they ended up 0.4 to 1.0 m in the air. Also small gaps in props (chair gas lift, desk pulls, sawhorse legs and so on).
 9: An unrequested fire shutter in stair.js, with collision.
 10: coreDressing() put restrooms on every floor, basements included.
 12: Flashlight convergence followed the gaze-hit distance, which collapses to ~0.3 m when the ray hits a jamb, so the beam swung to converge there.
 14: The first time a floor came into view (opening its stair door) the renderer compiled new shaders and uploaded that floor's textures (measured: +8 shaders on B2, +3 on B1, up to 94 textures on floor 15). Causes: the boot compile() only saw visible lights and objects; and the street car headlights were hidden or shown as you moved inside or out, which changes the light count, so every material in view recompiled. Secondary: the monster path search (it reacts to door noise) took 30-40 ms worst case because of a string-keyed Map lookup per neighbour and array-destructuring heap swaps.
 15: Interaction used a ray-sphere pick at one point on one side; stair-zone raycasts did not pass through the open stair door into the floor.
 1/3: Rain was thousands of identical tiny noise bursts (adds up to filtered white noise) plus a brown-noise rumble indoors. Breathing was two band-passed noise bursts on a fixed ~1 s beat with linear ramps.

WHAT CHANGED, BY ISSUE (file by file)
 4/5/6/7/15 Doors
  - src/game/doors.js: Door rewritten. Opening along the wall a0..a1; leaf width = opening - 2*(JAMB+GAP); constants JAMB 0.045, GAP 0.004, H_LEAF 2.13, HEAD 2.2, LEAF_T 0.045. All hardware is a child of the leaf and touches it: hinges, lever sets on both faces (symmetric), key cylinder, glass-door pulls, fire-door kick plates, vision panel, push bar on the push side and pull handle on the pull side. Closer: body on the pull-face top rail, shoe on the frame head, two-link arm solved each frame in updateArm(). Frame jambs and head. limitSwing(grid) stops the leaf before furniture. collide() is a leaf capsule plus jamb boxes. rayHit(eye, dir) intersects the leaf's own box via pivot.matrixWorld, from either side.
  - src/world/floor.js: prepareDoorways() widens each door to a ~0.9 m clear leaf by trimming one wall arm subcell (hinge side first) where the wall allows; unwiden() undoes it if furniture crowds the swing strip; addDoor() now adds door.root to the scene.
  - src/game/interact.js: items with hitTest use the leaf ray hit, occlusion via world.raycast skipping the door itself.
  - src/world/grid.js: raycast() takes a skip object; tiny -0 direction components zeroed (they stepped at t = -0).
  - src/world/world.js: the stair-zone raycast continues through an open stair door into that floor's grid, and tests stair doors at floor and ceiling of the ray's level.
  - src/levels/stairdoors.js: barricade dressing re-seated on the real wall and leaf faces.
 8 Floating props (every floor)
  - src/world/builder.js: ?trace records every piece's bbox, call stack and bundle line (mesh.userData.pieces). seatPlanes() seats upright wall planes (signs, posters) 2 mm off whatever is behind them, up to 0.15 m.
  - Hand fixes in src/levels/lobby.js, b1.js, b2.js, f4.js, f8.js, f11.js, f15.js, f19.js, roof.js, common.js, src/world/props.js, exterior.js, elevator.js, floor.js, src/game/things.js: signs, screens, boards, brackets, the NOC video wall, displays, clipboards, extinguishers, chain and padlock, call panels, elevator handrail brackets, mobile-shelving handwheel hubs, the chair gas lift, exec desk pulls, sawhorse legs, pallet jack, cable reels, studio stool, dish masts, BMU, pipe labels (now curved bands round the pipe), emergency lights (redesigned, flush).
 9 Grille: removed from src/world/stair.js, visual and collision.
 10 Rooms: common.js coreDressing(restrooms:false) below ground; new serviceRooms() puts an electrical room and a storage room in that core on B1 and B2.
 11 Consistency: stair.js exports SD = {a0: 20.0, a1: 21.2}, the one stair door opening every floor uses (walls, doors, collision). Stairs were already uniform; the audit now proves it.
 12 Flashlight: src/game/lights.js, gaze distance floored at 1.6 m, convergence clamped 1.6..14 m and damped.
 13 Turnstiles: src/levels/lobby.js buildTurnstiles(). Six tripod lanes. No speed zone anywhere: the arms are solid colliders (g.dyn) and the player stops against them. The rotor has weight and friction (COUPLE 2.6/s, FRICTION 2.4 rad/s^2, WMAX 1.6 rad/s): your push spins it up over a moment, so for that moment the arm holds you back, then it indexes to the next 120 degree stop and coasts a little when you let go. A coasting arm never swings into the player. Works both directions. The monster passes through (arms turn for it, no block); monster.js sets grid.agent = 'monster' around its collide.
 14 Freeze: src/main.js warmUp() draws one frame behind the loading screen with everything visible and nothing culled (compiles every shader as used in play, uploads every texture), then restores. exterior.js: headlights go dark instead of being hidden. grid.js findPath: typed-array heap, flat direction tables, and a per-cell navCell table rebuilt by floor.navPrep() before each search (replaces the per-neighbour string Map lookup). About 4x faster.
 1/2/3 Audio
  - src/game/audio.js makeRain(): separate impacts of every size (ticks, rising bubble 'plips', a few big near drops) over a grainy, fluttering wash. Kurtosis 6.8 against 3.4 before (white noise is 3). rainLo and rainIn now use the same rain buffer (filtered as heard through glass indoors), not pink or brown noise.
  - src/game/game.js ambience levels lowered (indoor rainIn x0.25, was x0.45; outside rainHi 0.07, rainLo 0.03; roof 0.11 and 0.04).
  - src/game/player.js: footstep vol 0.9 -> 3.2. Breathing schedule: inhale then exhale, 30-40 breaths a minute at worst, slowing as stamina returns, rev 0, irregular timing.
  - src/game/breath.js (new): renderBreath() makes each breath fresh: noise through mouth formants (open 'h' out, thinner in), slow rise and fall, turbulence, a faint voiced edge on the hardest exhales. About 9 dB quieter than the old one. steps.js now exports Biquad.

TESTS AND PROBES (all in the repo)
Setup used here: Playwright's browser download was blocked, so Chromium came from the npm package @sparticuz/chromium, with its SwiftShader libs (libEGL.so, libGLESv2.so, libvk_swiftshader.so, libvulkan.so.1, vk_swiftshader_icd.json) copied next to the binary. tools/harness.mjs takes CHROME_PATH and adds --no-sandbox --in-process-gpu --no-zygote. On a normal machine: npm install --no-save playwright && npx playwright install chromium, and leave CHROME_PATH unset.

 tools/audit.mjs   npm run dev && node tools/audit.mjs [section ...]   (exits non-zero on failure; uses the dev build and ?trace)
  reveal     fresh page; opening every stair door the first time compiles 0 shaders, uploads 0 textures   -> ok, 22 floors
  doors      every door in the scene, clear opening >= 0.9 m, leaf 2.13 m, all hardware chained to the leaf (3 mm), handles on both faces and symmetric, swing >= 1.2 rad, closer arm joined at several angles   -> ok, 90 doors
  walk       aim at the closed leaf, press E, walk through from both sides at three offsets   -> ok, 438/438
  aim        4 points on each leaf, door shut and open both ways, from <= 1.3 m: E targets that door   -> ok, 1470/1470
  float      every builder piece and every loose mesh (pickups, notes, buttons, wheels) rests on floor, ceiling, wall, glass, shaft or a supported piece (12 mm); prints the source line   -> ok, 0 of 34,282 (1,272 before)
  stairs     every riser and tread identical, top tread flush with the landing, floor heights L*4   -> ok, 44 flights, 166.7 mm rise, 260.3 mm run
  align      stair door positions and every floor's 'S' opening match SD; core rows identical floor to floor; perimeter columns every 6 m   -> ok
  rooms      no restroom fixtures below ground   -> ok
  turnstile  through every lane both ways on foot, rotor turns 120 degrees, slowed only while an arm touches you, full speed walking along the row   -> ok, slowest push 0.07 m/s, beside 1.95 m/s
  flash      walk through every door with the light on; beam within 9 degrees of the crosshair at 3 m   -> ok, worst 6.6
  hitch      open each door with real frames; no new shader programs   -> ok (frame times are meaningless on a software renderer)
 tools/playtest.mjs   scripted play with real input: climbed B2 to the roof landing on foot flight by flight (every landing at the right height), walked out of and back into the stairwell on all 8 floors with an open stair door (pressing E aimed at the leaf), pushed through a turnstile both ways (1.8 s for 2.2 m, 0.52 m/s while pushing, 1.95 m/s free), and saved screenshots to shots/ (gitignored).
 tools/audiolevels.mjs   offline render through the game's Audio class: footsteps over rain 17.8 dB on floor 4, 13.1 dB on floor 19, 7.1 dB outside, 2.8 dB on the roof (storm), 18.6 dB in the stairwell (was about 5 dB inside and 1 dB outside); breath rms -30.8 dB. Levels are copied from Game.ambience(), keep them in step.

RECOMMENDATIONS
 - Run node tools/audit.mjs (about 15 seconds) before every commit that touches levels, doors, props, the grid, lighting or rendering. Treat a failure as a real bug. Never call a fix done from reading code alone; that is what went wrong with the doors.
 - Never test doors by forcing them open first (the conn.mjs blind spot). Test closed doors with E, from both sides.
 - When placing anything on a wall, use the wall face (X+0.4 or X+0.6 for grid column X), or common.js wallMount(), and let the float audit confirm.
 - Run tools/playtest.mjs after changes to the stairwell, player movement or turnstiles, and tools/audiolevels.mjs after mix changes.
 - Don't hide lights to switch them off (set intensity 0), and don't create materials lazily during play, or the door freeze comes back. The reveal section will catch it.

VERIFIED IN THE HEADLESS BROWSER
Everything in the audit and playtest lists above, plus screenshots I looked at: lobby security office door (real door, 1.11 m clear) and its wall screen and box now flush; lobby stair door (push bar, kick plate, vision panel); B1 stair door from the stairwell (closer body, arm and shoe joined); pull handle on the leaf; ground-floor stairwell with no grille; B1 electrical and storage doors; tripod turnstiles; doorways on floors 8, 15 and 19.

NOT VERIFIED
 - Nobody listened to the audio. Rain, steps and breathing were checked by measurement only (loudness, impulsiveness, timing). The user should play and judge.
 - Real-GPU frame times. The software renderer can't measure the hitch in milliseconds; the deterministic proxy (0 shader compiles, 0 texture uploads on first reveal) passes. The warm-up adds load time that was not measured on a real machine.
 - Elevator doors revealing a floor are covered by the same warm-up but have no test of their own.
 - Touch controls, the full story path and the monster (it was disabled in tests so it couldn't interfere).

OPEN OR WORTH A LOOK
 - Turnstiles turn both ways (you may need to go back out). The user did not ask for one-way.
 - The wood door material shows a wavy, zebra-like grain pattern in screenshots. Not reported, not changed.
 - The door open sound is quiet next to the now louder footsteps (about -45 dB against -29 dB in the offline render). Not reported, not changed.
 - One stair door (barricaded by design) is skipped by walk and playtest exits.
