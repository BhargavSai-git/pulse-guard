# PulseGuard — Client-Side IT Employee Stress & Posture Detection

Browser-based workplace wellbeing monitor using **MediaPipe Pose, Face Mesh (with ARKit Blendshapes), and Hand Landmarks**, a **Temporal Stress Engine** with persistence/debouncing, a **3D Rocketbox Avatar Interactive Demo**, and an Apple Liquid Glass UI.

All webcam video stays 100% local in the browser — zero video frames leave your device.

## Detected Signals

- **Posture**: Desk Slump / Head Down (`DESK_SLUMP`), Forward Hunch (`FORWARD_HUNCH`), Raised Shoulders (`SHOULDER_TENSION`)
- **Stress Gestures**: Hand on Forehead / Temple Massage (`HAND_ON_FOREHEAD`), Head in Hands (`HEAD_IN_HANDS`), Neck Rub (`NECK_RUB`)
- **Expression & Fatigue**: Brow Furrow (`BROW_FURROW`), Mouth Frown / Jaw Tension (`TENSE_EXPRESSION`), Eye Closure / Blink Rate / Yawn Fatigue (`EYE_FATIGUE`)
- **Movement**: Restless Fidgeting & Anchored Desk Finger-Drumming (`HIGH_FIDGETING`)

## Local Development

```bash
pnpm install --config.dangerously-allow-all-builds=true
pnpm dev
```

To test, typecheck, and build:

```bash
pnpm test
npx tsc --noEmit
pnpm build
```

## Deploying to GitHub Pages

This repository includes `.github/workflows/deploy.yml` and local copies of all MediaPipe WASM/model tasks and 3D `.glb` avatars in `public/` with subpath-safe `import.meta.env.BASE_URL` routing.

1. Push the `main` branch to GitHub.
2. Open **Settings → Pages** in your GitHub repository and set **Source** to **GitHub Actions**.
3. The workflow automatically runs `pnpm test` and `pnpm build` with your repository subpath and publishes your shareable HTTPS URL (`https://<username>.github.io/<repo-name>/`).
