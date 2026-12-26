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

## Hum Hunt

Use the existing virtual environment or a fresh Python 3.11+ environment. The sound meter needs NumPy. Live microphone mode additionally needs sounddevice and a working PortAudio input. No webcam or OpenCV is needed for this feature.

```sh
python3 -m pip install numpy
python3 recorder/hum.py --wav my-room.wav --out room.csv
python3 -m pip install sounddevice
python3 recorder/hum.py --microphone --seconds 1800 --low 30 --high 240 --out ceiling.csv
```

Use **Open audio or log** in [Hum Hunt](https://coolcode.ca/blinklog/hum/) to inspect the CSV. Events, gaps and the next expected start are computed in the browser. Keep separate logs for separate sessions. Logs contain relative time, sound level and peak frequency. They can reveal activity patterns. Record only where you have permission. Microphone mode reads the default input at 48 kHz and saves no playable sound.

Choose whole seconds up to 43,200 (12 hours). Without an explicit duration the microphone runs for 60 seconds and WAV mode reads up to 12 hours. Ctrl+C stops a session. Completed readings remain in the new file. The utility refuses to overwrite an existing path. An input overflow ends the log so a dropped interval cannot look continuous.

Use a 16-bit PCM WAV file, preferably 44.1 or 48 kHz. Only the first channel is analysed. The default band is 30 to 240 Hz. Specify endpoints from 10 to 4,000 Hz in multiples of 10. The upper endpoint must be below half the sampling rate. Each log keeps just one band. A different band requires another pass over the original WAV or another recording. The original sample rate and the browser’s resampled audio can give slightly different readings. Run `python3 recorder/hum.py --help` to check options.
