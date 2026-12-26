# Blink Log
By Jeffrey Dyer · [Open Blink Log](https://coolcode.ca/blinklog/)

Measure changes at up to three fixed points in a video. Open a short stationary shot, find a frame with bright lights, tap their centres and select Measure. Use the change list to jump to an event. CSV export contains only times, brightness and state. No audio, filename or video leaves the browser. On CoolCode the common site scripts count tool opens in aggregate.

<!-- coolcode:guide -->
In the simulated outage, fibre dims at 3.2 seconds and Internet follows at 4.7. Select the Peggy’s Cove example and load Lightkeeper to see other Canadian lights with similar timing. In Hum Hunt, five simulated bursts start 54 seconds apart. Listen at 00:06 and check the next expected start at 04:36.
<!-- /coolcode:guide -->

## Hum Hunt

[Open Hum Hunt](https://coolcode.ca/blinklog/hum/) to time a recurring noise. Try the simulated ceiling hum, high chirps and irregular knocks. Open a recording in a browser-supported format such as WAV or MP3 (up to 48 MiB and 10 minutes). Prefer a quiet recording with at least three bursts. For longer sessions, [log levels locally](recorder/#hum-hunt) with a Raspberry Pi or computer. Open up to 12 hours of consecutive level readings. CSV times are seconds since the start of a clip. No audio or measurements are uploaded. A name, voice or location may be present in a recording, so keep it private. Site counters identify the parent tool only.

Switch frequency bands, adjust the rise and minimum duration, then untick any unrelated bursts. Selecting a row highlights it in the chart. Left and right arrows move the selection. Listen plays up to four seconds of the burst and a short lead-in and tail. **Keep this timing** retains one summary in the open tab for comparison with another file. **Save events** exports all detections with inclusion choices. **Save level log** exports readings that can be reopened without the original audio. Reload to forget the session.

The analyzer applies a Hann window to consecutive 100 ms frames of the first channel at 10,240 Hz, then measures one-sided FFT power in the chosen band. The output is relative to digital full scale. A reading clears the 30th-percentile floor by the specified rise, with a minimum threshold of −90 dBFS. We bridge a single quiet frame, discard bursts below the minimum length and report each event’s strongest 10 Hz bin in its loudest frame. The predicted start adds the median start-to-start gap to the last burst. Each of at least two gaps must be within 8% of the median or 0.2 seconds, whichever is larger. Four qualifying gaps give a steady rating. If a predicted burst is overdue beyond that tolerance, no new start is reported.

This method cannot identify a noise source, measure calibrated sound pressure or reliably catch continuous hums. Microphone gain, filtering and clipping affect results. The samples are generated in the browser. Timing estimates are approximate.

## What the graph shows

At 0.1 second intervals from the start of the clip, the tool seeks to a video frame. It averages the brightest quarter of a small patch using the strongest colour channel, on a 0–255 scale. Each signal has its own midpoint threshold. A range below 18 counts as steady. Roundoff, video codecs, autoexposure and motion can affect the timing. Skipped frames and fast blinks may go unnoticed. The samples are illustrative. The graph is not a fault diagnostic or navigation aid.

The [Point and Wharf](https://notmar.gc.ca/publications/list-lights/atl/atl327-en.php) examples use Canadian Coast Guard list numbers 487 and 486, synchronized for illustration. The optional [Lightkeeper list](https://coolcode.ca/lightkeeper/data/lights.json) supplies dated records, attribution, source links and bright/dark durations. Only records with timing detail can be compared. The algorithm tries each possible starting flash in a group, checks each complete lit and dark interval within 0.2 seconds and requires two full groups. No automatic colour or position detection. The two built-in references also compare single-flash periods. Always consult official current publications for navigation.

## Expand or customize

For Hum Hunt, edit web/hunt/config.mjs to add samples, frequency bands and limits. Enter each simulated tone’s pitch in Hz, burst length, ordered starts and total recording duration in seconds. Put specific bands before the broad fallback and cover the sample pitch. Choose endpoints in 10 Hz increments from 10 through 4000. Match changes to the 12-hour log limit in recorder/hum.py and the documentation. Edit common-pages/hum.html and its manifest together. The new page adds no external feeds or scheduled refresh.

Edit web/config.mjs to add a single-flash reference as [seconds lit, period, label], change the comparison tolerance, contrast, page size or select a copy of the Lightkeeper JSON. For a self-hosted site set source to ./lights.json and save the attributed file in web before building. The live version requests the list only on demand and uses its retrieval date. There is no scheduled collector. New timing groups are read from the list automatically.

## Run and publish

Use Python 3.12 and Node 24. Run node --test tests/*.test.mjs, python3 -m unittest discover -s tests -v, python3 scripts/build.py and python3 -m http.server --directory dist 8080. Visit http://localhost:8080/. For the optional smoke test install tests/browser-requirements.txt with pip, run python3 -m playwright install chromium and python3 tests/browser_smoke.py. Only dist is public. Push tested changes to main for the Pages workflow. Forks should update tool.json and set Pages to GitHub Actions. Shared CoolCode navigation and counters belong to the main site.

Contains information published by the Canadian Coast Guard and Department of Fisheries and Oceans licensed under the Canadian Coast Guard Open Information Licence. This Information is available in its original format for free download on the Canadian Coast Guard website and the Monthly Edition of the Notices to Mariners (NOTMAR) website.

## Longer recordings

The optional [Python recorder](recorder/) reads a webcam or local video and logs brightness without writing images. Use the camera mode for UTC timestamps to compare with network events.
