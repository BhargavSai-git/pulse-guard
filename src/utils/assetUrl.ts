/**
 * Resolves a file inside `public/` against Vite's configured `BASE_URL` so
 * static WASM, MediaPipe tasks, and 3D `.glb` models load both at `/` locally
 * and at `/<repo>/` on GitHub Pages.
 */
export function getPublicAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}
