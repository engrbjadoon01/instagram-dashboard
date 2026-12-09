# Avengers: Doomsday — paper-collage documentary (16:9, Urdu voiceover)

- **Final video:** `renders/avengers-doomsday.mp4` — 1920x1080, H.264, AAC, faststart, ~62 s.
  Urdu voice plus paper sound effects, no music (add your own track).
- **Facts:** `FACTS.md` (English Wikipedia, "Avengers: Doomsday", with the revision used).
- **Photo credits:** `CREDITS.txt` — the block at the bottom is ready to paste into the YouTube description.
- **Script:** `SCRIPT.md` (Urdu + English), `script-tts.txt` (what the voice reads).
- **Storyboard:** `STORYBOARD.md`.

## Open and edit

```bash
npx -y hyperframes@0.8.33 preview .
```

That opens HyperFrames Studio. You can scrub the film with the voice playing, see each cutout as a layer, click
any element on the canvas to select and change it, and export a new MP4. Timing lives in `build.mjs`. Every
entrance is tied to a spoken word with `T(line, "word")`, so for bigger changes edit `build.mjs` and rebuild:

```bash
node build.mjs && npx -y hyperframes@0.8.33 lint .
npx -y hyperframes@0.8.33 render . --fps 30 --quality high --crf 14 -o renders/video.mp4
node ../.claude/skills/collage/tools/mix.mjs renders/video.mp4 renders/avengers-doomsday.mp4 61.95 --voice voice.wav
```

## Files

| Path | What |
|---|---|
| `build.mjs` | Writes `index.html` (the composition) and `sfx.json` (sound cues) |
| `collage-kit.mjs` | Shared look and motion helpers, copied from the collage skill |
| `voice.wav`, `lines.json`, `transcript.json` | The voice, its sentence times and its word times |
| `assets/img`, `assets/sfx`, `assets/map.svg` | What the film uses |
| `src/` | Original downloads from Wikimedia Commons |
