# Blink Log camera recorder

For a longer watch, use a computer and a fixed USB camera. This optional local companion writes brightness readings and timestamps to CSV. It saves no images, sends no requests and needs no browser or display.

Use Python 3.11 or later. Run from the repository folder.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install opencv-python-headless
python3 recorder/blink.py --camera 0 --point 0.35,0.5 --point 0.65,0.5 --hz 2 --seconds 28800 --out overnight.csv
```

On Windows activate with .venv\\Scripts\\Activate.ps1 in PowerShell. For a dry run use a stationary test clip and replace --camera 0 with --video clip.mp4. Each point is a fraction of the unmirrored frame width and height measured from its top left. Try --seconds 15 first, verify a visible change on each indicator and keep the computer awake. Each extra --point appends a column in that order. Use a new filename for each run. Ctrl+C closes the file early.

The default sample rate is 5 Hz. The brightest quarter of pixels in a small patch contribute to a score from 0 through 255. Inspect the seconds column for gaps, especially if the computer slept. A file uses the decoder timeline and leaves capture_utc blank. For a camera compare its UTC column to other connection logs. Camera exposure and positioning affect results. There is no automatic diagnosis. A failed camera read stops recording and leaves the completed CSV rows intact.
