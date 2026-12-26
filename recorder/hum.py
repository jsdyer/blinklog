"""Save band levels for Hum Hunt from a microphone or a 16-bit PCM WAV file."""
from __future__ import annotations

import argparse
import csv
from pathlib import Path
import sys
import wave


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    src = parser.add_mutually_exclusive_group(required=True)
    src.add_argument('--microphone', action='store_true', help='Read the default input at 48 kHz')
    src.add_argument('--wav', type=Path, help='Local 16-bit PCM WAV file')
    parser.add_argument('--out', type=Path, required=True, help='New CSV file')
    parser.add_argument('--low', type=int, default=30, help='First 10 Hz bin in Hz')
    parser.add_argument('--high', type=int, default=240, help='Last 10 Hz bin in Hz')
    parser.add_argument('--seconds', type=int, help='Up to 43200 seconds, default 60 for microphone or 43200 for WAV')
    args = parser.parse_args(argv)
    if args.low % 10 or args.high % 10 or not 10 <= args.low <= args.high <= 4000:
        parser.error('Use a range from 10 to 4000 Hz in 10 Hz steps')
    seconds = args.seconds if args.seconds is not None else (60 if args.microphone else 43200)
    if not 1 <= seconds <= 43200:
        parser.error('Choose between 1 and 43200 seconds')
    import numpy as np

    def read_wav():
        with wave.open(str(args.wav), 'rb') as wav:
            rate = wav.getframerate()
            if wav.getsampwidth() != 2 or rate % 10 or not 8000 <= rate <= 192000 or args.high >= rate / 2:
                raise ValueError('Use 16-bit PCM at 44100 or 48000 Hz with the high bin below half the sample rate')
            for _ in range(seconds * 10):
                data = np.frombuffer(wav.readframes(rate // 10), dtype='<i2')[::wav.getnchannels()]
                if len(data) != rate // 10:
                    break
                yield data / 32768.0

    def read_microphone():
        import sounddevice as sd
        with sd.InputStream(channels=1, samplerate=48000, dtype='float32') as stream:
            for _ in range(seconds * 10):
                data, overflow = stream.read(4800)
                if overflow:
                    raise RuntimeError('Microphone overflow. Log ends at the last complete frame.')
                yield data[:, 0]

    generator = read_microphone() if args.microphone else read_wav()
    try:
        if args.out.exists():
            raise FileExistsError('Choose a new CSV path')
        first = next(generator, None)
        if first is None:
            raise ValueError('The recording needs at least one tenth of a second')
        window = np.hanning(len(first)+1)[:-1]
        scale = 2 / (len(first) ** 2 * .375)
        with args.out.open('x', encoding='ascii', newline='') as out:
            writer = csv.writer(out)
            writer.writerow(['time_s', 'level_dbfs', 'peak_hz', 'low_hz', 'high_hz'])
            from itertools import chain
            for i, samples in enumerate(chain([first], generator)):
                power = abs(np.fft.rfft(samples * window)[args.low // 10:args.high // 10 + 1]) ** 2
                level = 10 * np.log10(max(1e-12, power.sum() * scale))
                peak = args.low + int(np.argmax(power)) * 10 if power.max() > 0 else 0
                writer.writerow([i / 10, f'{level:.4f}', peak, args.low, args.high])
                if i % 100 == 0:
                    out.flush()
            print(f'Wrote {(i+1)/10:.1f} seconds of readings to {args.out}')
    finally:
        generator.close()


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit('Stopped. Completed readings are still available.')
    except (ValueError, RuntimeError, OSError, wave.Error, ImportError) as exc:
        sys.exit(str(exc))
