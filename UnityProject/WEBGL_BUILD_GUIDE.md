# Unity WebGL test build (LOOP)

This workflow produces a downloadable WebGL build artifact. It does not publish to the live Pages site or replace the Phaser game.

## One-time setup (Unity license)

GitHub Actions needs a Unity license to run the Editor build. In repository Settings → Secrets and variables → Actions, configure the secrets supported by GameCI:
- `UNITY_LICENSE` — Unity license file contents / activation license string accepted by GameCI.
- `UNITY_EMAIL` and `UNITY_PASSWORD` — only if using the GameCI activation flow that requires Unity account credentials.

Use a Unity Personal license if eligible; do not purchase a plan just for this project. Never commit license credentials or license files to the repository.

## Run

1. Open Actions → **Unity WebGL test build**.
2. Click **Run workflow** on branch `unity/2-5d-rebuild-foundation`.
3. Wait for the job. A successful run publishes a **LOOP-Unity-WebGL** artifact for 14 days.
4. Download and extract the artifact. Serve the folder from a WebGL-compatible HTTP host; opening `index.html` directly from Files may fail due browser security restrictions.

## Status / caveats

- The workflow has been added but has not yet been run; no Unity WebGL build exists yet.
- Unity Editor compilation, scene playability, mobile browser behavior, and WebGL memory/performance remain unverified.
- This is a test artifact workflow, not an automatic public release.
