"""Original 120 bpm instrumental for the SoYes app walkthrough. No samples."""
import wave
import numpy as np


def write_score(path):
    sr = 48000
    duration = 32
    sound = np.zeros((sr * duration, 2))
    rng = np.random.default_rng(29)

    def mix(time, y, pan=0):
        start = round(time * sr)
        length = min(len(y), len(sound) - start)
        if length > 0:
            sound[start:start+length] += y[:length, None] * np.sqrt([1 - pan, 1 + pan])

    def note(time, midi, seconds, gain, pan, kind):
        t = np.arange(round(seconds * sr)) / sr
        phase = t * (np.pi * 2 * 440 * 2 ** ((midi - 69) / 12))
        envelope = np.minimum(t * 120, 1) * np.clip((seconds - t) * 6, 0, 1)
        if kind == 'key':
            bell = np.sin(phase + .29 * np.exp(-7*t) * np.sin(phase * 3))
            body = .86 * bell + .15 * np.sin(phase * 1.003)
            y = body * np.exp(-3.2 * t)
        elif kind == 'bass':
            y = np.tanh(1.15 * np.sin(phase) + .2 * np.sin(phase * 2)) * np.exp(-1.3*t)
        else:
            y = (.6 * np.sin(phase) + .2 * np.sin(phase * 1.004) + .2 * np.sin(phase * 1.995))
            y *= np.minimum(t * 2.8, 1) * np.minimum((seconds - t) * 2.5, 1)
        mix(time, gain * envelope * y, pan)
        if kind == 'key':
            mix(time + .375, .16 * gain * envelope * y, -pan)
            mix(time + .75, .055 * gain * envelope * y, pan)

    chords = [(38, [57, 60, 64, 65]), (34, [53, 57, 60, 62]),
              (41, [53, 57, 60, 67]), (36, [55, 58, 62, 64])]
    for bar in range(16):
        start = bar * 2
        bass, voices = chords[bar % 4] if bar < 15 else chords[0]
        for k, pitch in enumerate(voices):
            note(start + k * .012, pitch, 2.36, .039, -.6 + k * .4, 'pad')
            if bar not in (12, 13):
                note(start + k * .012, pitch, 1.52, .047, .5 - k * .32, 'key')
        note(start, bass, 1.2, .112 if bar not in (12, 13) else .035, 0, 'bass')
        if bar < 12 or bar == 14:
            note(start + 1.375, bass + 12, .4, .07, -.08, 'bass')
            for j, tone in enumerate(([2, 1, 0], [0, 1, 3], [1, 0, 2], [2, 0, 1])[bar % 4]):
                note(start + (.375, .75, 1.5)[j], voices[tone] + 12, .92,
                     .05 if j == 0 else .042, (-.36, .43, .12)[j], 'key')
        if bar in (12, 13):
            # One distinct mallet strike as the dot crosses its centre marker.
            t = np.arange(sr // 2) / sr
            phase = 2 * np.pi * 660 * t
            mix(start + 1, .17 * (np.sin(phase) + .24 * np.sin(2 * phase)) *
                np.exp(-12*t) * np.minimum(t * 600, 1), 0)
        if 1 <= bar < 12 or bar == 14:
            t = np.arange(sr // 3) / sr
            for q in (0, 1):
                mix(start + q, .21 * np.sin(2*np.pi*(52*t + 2*(1-np.exp(-44*t)))) *
                    np.exp(-13*t) * np.minimum(t*880, 1))
            for q in (.5, 1.5):
                noise = rng.normal(size=len(t))
                y = np.convolve(noise, np.ones(8) / 8, 'same') * np.exp(-30*t)
                mix(start + q, .105 * y + .045 * np.sin(2*np.pi*183*t) * np.exp(-32*t), -.15)
            for q in (.25, .75, 1.25, 1.75):
                y = np.diff(rng.normal(size=len(t)+1)) * np.exp(-51*t)
                mix(start + q, .012 * y, rng.uniform(-.52, .52))

    t = np.arange(len(sound)) / sr
    sound *= (np.minimum(t*6, 1) * np.clip((duration-t)*.71, 0, 1))[:, None]
    sound = .81 * np.tanh(sound / max(0.5, np.max(abs(sound)) * .7))
    with wave.open(str(path), 'wb') as w:
        w.setparams((2, 2, sr, 0, 'NONE', 'NONE'))
        w.writeframes(np.round(sound * 32767).astype('<i2').tobytes())
