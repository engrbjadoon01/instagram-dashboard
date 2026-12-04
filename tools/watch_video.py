"""Download a public video link (Facebook, Instagram, YouTube, TikTok...) and
prepare it so Claude can "watch" it: metadata, a frame contact sheet and an
audio transcript.

Usage:
    pip install yt-dlp faster-whisper
    python tools/watch_video.py "<link>" [output_folder]

Output folder (default: ./video_check) gets:
    video.mp4, info.json, grid.jpg (12 frames), transcript.txt
"""
import json
import subprocess
import sys
from pathlib import Path


def run(*cmd):
    subprocess.run(cmd, check=True)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    url = sys.argv[1]
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "video_check")
    out.mkdir(parents=True, exist_ok=True)
    video = out / "video.mp4"

    # 1. Download video + metadata
    run(sys.executable, "-m", "yt_dlp", "--no-playlist", "--merge-output-format", "mp4",
        "-o", str(out / "video.%(ext)s"), "--write-info-json", "--force-overwrites", url)
    info_file = out / "video.info.json"
    info = json.loads(info_file.read_text())
    info_file.rename(out / "info.json")
    for key in ("title", "uploader", "upload_date", "duration", "view_count",
                "like_count", "comment_count", "description"):
        print(f"{key}: {info.get(key)}")

    # 2. Contact sheet: 12 evenly spaced frames in a 4x3 grid
    duration = float(info.get("duration") or 30)
    run("ffmpeg", "-v", "error", "-y", "-i", str(video),
        "-vf", f"fps=12/{duration},scale=360:-1,tile=4x3", "-frames:v", "1",
        str(out / "grid.jpg"))

    # 3. Transcript of the speech
    import numpy as np
    from faster_whisper import WhisperModel

    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-f", "s16le",
                          "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    model = WhisperModel("small", device="cpu", compute_type="int8")
    segments, lang = model.transcribe(audio, vad_filter=True)
    lines = [f"[{s.start:5.1f}s] {s.text.strip()}" for s in segments]
    (out / "transcript.txt").write_text(f"language: {lang.language}\n" + "\n".join(lines))
    print("\n".join(lines))
    print(f"\nDone. Look at {out / 'grid.jpg'} and {out / 'transcript.txt'}")


if __name__ == "__main__":
    main()
