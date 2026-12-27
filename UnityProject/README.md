# LOOP — Unity 2.5D Rebuild

This folder is the new Unity implementation track. The existing Phaser build remains available until the Unity prototype reaches feature parity and passes release checks; the live game is not replaced prematurely.

## Target
- Unity 6 LTS (URP), C#.
- 2.5D side-view gameplay: 3D characters and environments, constrained side-plane movement, cinematic perspective and real-time lighting.
- Free/local-first implementation. No paid assets, cloud APIs, or runtime services.
- Preserve Arzon, Pushi, crystal shadow projection, bridge coverage, sensors, gates, checkpoints, and 20 levels across four chapters.
- Publish separately to WebGL/Yandex Games and native storefronts only after platform-specific integration and QA.

## Setup
1. Install Unity Hub and a Unity 6 LTS editor with Universal Render Pipeline support.
2. Create/open a Unity project in this folder using the 3D (URP) template.
3. Add scripts under `Assets/Scripts` to the project.
4. Set **Active Input Handling** to **Input Manager (Old)** or **Both** for the current keyboard/camera/lamp input code. Touch controls can be wired to UI pointer-down/up and jump buttons.
5. Create a side-view scene with player Rigidbody/CapsuleCollider, ground check, lamp transform and collider, crystal colliders, gap banks, bridge visuals, sensors/gates, and portal.
6. Wire `ShadowBridgeSolver`, `LevelFlowController`, `SideViewCamera`, and `LevelCompletionTrigger` references in Inspector.
7. Add `LoopAudioDirector` with three AudioSources (music, ambience, SFX); assign licensed/original clips and connect chapter audio changes.

## Included systems
- Side-view Arzon Rigidbody movement, jump and animator parameters.
- Keyboard plus UI-driven touch input bridge.
- Lamp drag constrained by bounds.
- Cached crystal lookup and deterministic shadow-to-bridge coverage estimate.
- Crystal idle animation, sensor charge, gate unlock, portal completion flow.\n- Local progression save, continue/reset, pause/restart/menu hooks, scene fade, settings sliders/toggles, checkpoint and hazard recovery.
- Pushi follow and relay interaction.
- Persistent local mix settings, chapter music crossfade, ambience and one-shot sound cues.

## Vertical-slice order
1. Build and compile the Unity project in Editor; resolve all warnings/errors.
2. Assemble a complete playable level 1 scene with proper 3D characters, URP materials, light/shadow, VFX and audio.
3. Validate bridge logic against actual level geometry; add automated EditMode/PlayMode tests.
4. Add menu, pause, settings, save/progression, checkpoints, death/retry, and level transition UX.
5. Port all 20 levels from the original Phaser data and run a recorded playthrough QA matrix.
6. Test WebGL, Android/iOS, and desktop builds separately; fix memory, loading, controls, aspect ratio and audio interruptions.
7. Only then replace the live Phaser deployment and prepare store submissions.

## Level Port Status\nSee [UNITY_LEVEL_PORT_MATRIX.md](UNITY_LEVEL_PORT_MATRIX.md) for all 20 levels and the port/playtest gate. The original Phaser data is the reference; Unity level scenes are still pending.\n\n## Release Gate
See [RELEASE_QA_CHECKLIST.md](RELEASE_QA_CHECKLIST.md). It covers all 20 levels, puzzle solvability, soft-locks, physics, character/art/texture quality, audio loops and mix, device input, performance, and platform/store readiness. Items must be marked complete from real test runs; this file is not evidence that testing has already passed.

## Honest status
This is still a Unity code foundation, not a finished game or store-ready build. Unity Editor compilation, scene assembly, physics tuning, final 3D art/materials, audio asset integration, platform builds, and actual visual/gameplay testing remain required. No manual level completion or release build is claimed here.
