# LOOP — Unity 2.5D Rebuild

This folder is the new Unity implementation track. The existing Phaser build remains available until the Unity prototype reaches feature parity and passes release checks; the live game is not replaced prematurely.

## Target
- Unity 6 LTS (URP), C#.
- 2.5D side-view gameplay: 3D characters and environments, constrained side-plane movement, cinematic perspective and real-time 2D/3D lighting.
- Free/local-first implementation. No paid assets, cloud APIs, or runtime services.
- Preserve the original concept: Arzon, Pushi, crystal shadow projection, bridge coverage, timed sensors, gates, checkpoints, and 20 levels across four chapters.

## Setup
1. Install Unity Hub and a Unity 6 LTS editor with Universal Render Pipeline support.
2. Create/open a Unity project in this folder using the 3D (URP) template.
3. Add the scripts under `Assets/Scripts` to the project.
4. Create a side-view scene with a player Rigidbody, capsule collider, lamp transform, crystal transforms, gap bridge colliders, and sensor/gate references.
5. Wire `ShadowBridgeSolver` and `LevelFlowController` in the inspector.

## Vertical-slice order
1. Character controller + camera framing + interaction.
2. Crystal ray/shadow projection and dynamic bridge activation.
3. Sensor charge, gate feedback, and Pushi companion relay.
4. One polished tutorial level with final art, VFX, audio and mobile/desktop input.
5. Port and validate all 20 levels; only then consider replacing the Phaser deployment.

## Honest status
This is a code foundation, not a finished Unity game. Unity Editor compilation, scene assembly, physics tuning, platform builds, and visual playtesting must be performed in Unity before calling it release-ready.
