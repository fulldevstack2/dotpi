# Authored art

Drop files in this folder and name them in `manifest.json`. Anything you leave
out keeps its procedural stand-in, so a partial drop is always an upgrade rather
than a broken page. No rebuild is needed — reload the browser.

## manifest.json

```json
{
  "environment": "studio.hdr",
  "environmentIntensity": 1,
  "models": {
    "origin":  { "file": "origin.glb",  "scale": 1, "position": [0, 0, 0], "rotation": [0, 0, 0] },
    "split":   { "file": "split.glb",   "scale": 1 },
    "pool":    { "file": "pool.glb",    "scale": 1, "replaceShell": true },
    "reserve": { "file": "reserve.glb", "scale": 1, "desktopOnly": true },
    "loop":    { "file": "loop.glb",    "scale": 1 }
  }
}
```

- `position` / `rotation` / `scale` are applied on top of the slot's own
  transform, so export models centred on their own origin.
- `replaceShell: false` keeps the procedural stand-in visible behind your model.
- `desktopOnly: true` skips the model under 700px wide.

## The five slots

Each slot is already positioned, framed by the camera, and lit. Export centred
on the origin, Y up, real-world-ish scale in metres.

| slot | what it is | stand-in it replaces | rough size |
|---|---|---|---|
| `origin` | the protocol's gate — the π mark | extruded π, 4.4 wide × 4.8 high | fits a 5m cube |
| `split` | where a fee divides | a lens on a collar, 2.4 across | fits a 3m cube |
| `pool` | the paired-liquidity vessel | hex cell, 5 across × 0.9 deep | fits a 5.5 × 1.5m disc |
| `reserve` | the treasury that holds positions | hex slab, 9.2 across | fits a 10 × 2m slab |
| `loop` | the reinvestment circuit | ring 7 across + knot | fits a 7.5m ring |

Moving parts stay procedural and keep working over your models: the fee packet,
the liquid surface, the asset tokens, the iris blades, the position cores, the
routes and the particles.

## Export specs

- **Format** `.glb`, single file, meshopt compression is supported (Draco is
  not wired up yet — say the word if you need it).
- **Budget** under 3 MB per model, ideally under 1.5 MB. Under ~120k triangles
  total across all five.
- **Textures** optional. If used: `.webp` or `.png`, 2048px max, packed into the
  glb. Metalness/roughness workflow.
- **Materials** the scene lights with an environment map, so PBR metal/rough
  reads correctly. Avoid emissive above 1.0 — bloom will clip it to white.
- **HDRI** `.hdr` equirectangular, 2k is plenty. It replaces the procedural
  softbox studio for every material at once, so it is the single highest-impact
  file you can add.

## Checking that a drop took effect

Reload, then in the browser console:

```js
window.dotpi.authored   // ["environment", "origin", …] — what actually loaded
```

Anything you named that is missing from that list was skipped, and the console
says why on the line above. `pipeline-test.glb` is a 1.5 KB grey box kept here
as a fixture: point a slot at it to confirm the pipeline works before your real
model is ready, and to see where that slot sits in the scene.

## Two things to avoid

- Emissive values above ~1.0 clip to white through ACES and bloom.
- Near-mirror metal (roughness under ~0.15) with a bright HDRI blows out
  wherever a light hits it square. Keep roughness at 0.2 or above unless you
  want a hot specular there.
