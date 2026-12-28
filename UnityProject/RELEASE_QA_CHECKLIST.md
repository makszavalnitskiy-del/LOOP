# LOOP — Release QA / Publishing Gate

This checklist is a release gate, not a claim that the checks have already passed.
Record the build number, platform, device/browser, tester, date, and result for every run.
Do not publish the Unity build until all P0/P1 items are verified in a real build.

## Gameplay — all 20 levels
- [ ] Every level loads from menu and has the correct chapter/title/objective/lore.
- [ ] Spawn is safe; player never begins inside a collider, hazard, or falling volume.
- [ ] Every bridge can be solved from a reachable lamp/crystal configuration.
- [ ] Required bridges, sensors, gates, companion relay, and portal sequence are correct.
- [ ] Every puzzle has a valid route to the exit; no soft-lock or one-way trap.
- [ ] Moving crystals/barriers use correct axis, range, speed, and collision height.
- [ ] Checkpoint, retry, pause, level select, completion, and next-level flows work.
- [ ] Level 20 ending and return-to-menu loop are complete.
- [ ] First-time player can understand objective and controls without external help.
- [ ] Verify keyboard, gamepad (if shipped), touch buttons, lamp drag, and UI pointer behavior.

## Physics / bug hunt
- [ ] Player collider matches visible model; slopes/edges/gaps do not snag unexpectedly.
- [ ] Ground check remains stable on bridge, platform, and after respawn.
- [ ] Jump cannot trigger repeatedly in air; input does not get stuck after pause/focus loss.
- [ ] Rigidbody remains on side-view plane and camera never clips through level geometry.
- [ ] Trigger volumes fire once; scene transitions cannot double-trigger.
- [ ] Missing references show clear development warnings and do not crash.
- [ ] Test pause/resume, focus loss, scene reload, slow frame rate, and window resize.

## Graphics / lighting / textures
- [ ] Arzon and Pushi silhouette, proportions, animation, and facing are consistent.
- [ ] Character feet visibly contact platform; no floating or shadow-only character.
- [ ] URP lighting and crystal shadows are readable on dark and bright chapter themes.
- [ ] Materials use correct URP shaders; no pink shader fallback or missing textures.
- [ ] Texture import compression, filtering, mipmaps, and platform memory budgets are checked.
- [ ] VFX do not hide platform edges, hazards, sensor progress, or interactive lamp.
- [ ] UI safe areas, font size, contrast, localization overflow, and 16:9 / ultrawide / phone aspect ratios checked.
- [ ] Mobile landscape/portrait behavior is intentional and never crops essential controls.
- [ ] Low-end device performance target: stable 60 FPS where device supports it; test thermal throttling.

## Audio
- [ ] Chapter music loops without audible clicks or silence gaps.
- [ ] Music changes crossfade; pause, retry, menu, and completion transitions behave correctly.
- [ ] Ambient layers and puzzle cues are mixed below music; no harsh or repetitive loud sounds.
- [ ] Every essential puzzle action has a clear optional audio cue and visual equivalent.
- [ ] Music/SFX/ambience volume settings persist across relaunch.
- [ ] Mute, focus loss, mobile interruption, and headphone/speaker behavior tested.
- [ ] All audio licenses and attribution records stored with project; original/free assets only.

## Platform and store readiness
- [ ] Windows/macOS/Linux builds (only the platforms actually targeted) launch and save settings.
- [ ] Android/iOS builds have touch UI, safe areas, pause on interruption, and performance tests.
- [ ] WebGL/Yandex Games build has acceptable load time, memory use, browser compatibility, and input.
- [ ] No paid SDK, API, asset, or runtime dependency; no secret/API key embedded in client.
- [ ] Yandex Games SDK is integrated (required for publication); test gameplay start/stop, fullscreen, ads/rewarded ads and cloud saves only as needed.\n- [ ] On browser focus loss, audio pauses/stops and resumes correctly; guest play is available and progress remains saved.\n- [ ] Any payments are routed only through the platform SDK; no external checkout or paid service is embedded.\n- [ ] Current Yandex technical, UX, content, ad, localization and promotional-material requirements are reviewed before upload.
- [ ] Store icon, screenshots, short/long description, age rating, controls, language, and privacy disclosure prepared.
- [ ] Save data migration/versioning and reset behavior tested.
- [ ] Final release candidate tested on clean install; no development console/errors.
- [ ] Build artifacts, version, changelog, and rollback build archived.

## Publishing reality
A Unity project folder is not itself a playable store upload. Yandex Games typically requires a browser-compatible game package (commonly WebGL) and its SDK integration. Other stores require their own platform build and policy review. Confirm current publisher requirements before submission; do not promise approval or earnings.
