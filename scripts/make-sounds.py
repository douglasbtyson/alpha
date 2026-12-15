"""Synthesizes troonooz's six sounds (no samples from anywhere): hum, pulse, boop, zap, warp, whoosh.

Needs numpy. Writes hum.wav, pulse.wav, boop.wav, zap.wav, warp.wav and whoosh.wav into the folder given:

    python3 scripts/make-sounds.py /some/folder

The app plays boop.wav, zap.wav, warp.wav and whoosh.wav as they are, and the two loops as AAC, which is far smaller:

    ffmpeg -i hum.wav -c:a aac -b:a 64k -ar 44100 -ac 1 hum.m4a
    ffmpeg -i pulse.wav -c:a aac -b:a 64k -ar 44100 -ac 1 pulse.m4a

Then copy the six into mobile/assets/sounds. Their loudness in the app is SOUND in
mobile/src/lib/soundPlan.ts, not here.
"""
import sys, wave
import numpy as np

out = sys.argv[1]
SR = 44100
rng = np.random.default_rng(58)

def save(name, x, peak):
    x = x / np.max(np.abs(x)) * peak
    pcm = (x * 32767).astype("<i2")
    with wave.open(f"{out}/{name}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print(name, f"{len(x)/SR:.2f}s", f"rms {20*np.log10(np.sqrt(np.mean(x**2))):.1f} dBFS")

def looped_noise(n, lo, hi, tilt=1.0):
    """Noise that repeats exactly every n samples, between lo and hi Hz, falling off toward the top."""
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.zeros_like(f)
    band = (f >= lo) & (f <= hi)
    mag[band] = 1 / np.maximum(f[band], 1) ** tilt
    spec = mag * np.exp(1j * rng.uniform(0, 2 * np.pi, len(f)))
    x = np.fft.irfft(spec, n)
    return x / np.max(np.abs(x))

# ---- The hum: a low, airy starship drone that loops every 24 seconds ----
L = 24.0
n = int(SR * L)
t = np.arange(n) / SR
whole = lambda f: round(f * L) / L          # a whole number of cycles in the loop, so it joins up
lfo = lambda period, phase=0.0, depth=1.0: 1 - depth * (0.5 + 0.5 * np.sin(2 * np.pi * t / period + phase))
hum = np.zeros(n)
# An open fifth, stacked: A and E, each a few slightly detuned sines that beat slowly against each other.
for f, amp, period, phase in [
    (55.0, 0.25, 24, 0.0), (110.0, 0.60, 12, 1.0), (164.81, 0.60, 8, 2.1), (220.0, 0.80, 24, 0.7), (246.94, 0.16, 12, 5.0),
    (329.63, 0.55, 12, 3.3), (440.0, 0.32, 8, 4.0), (493.88, 0.11, 24, 2.6), (659.26, 0.14, 6, 5.2), (880.0, 0.07, 12, 0.3),
]:
    for detune, a in [(0.0, 1.0), (1 / 6, 0.6), (-1 / 8, 0.6)]:
        hum += amp * a * lfo(period, phase + detune * 20, 0.45) * np.sin(2 * np.pi * whole(f + detune) * t + rng.uniform(0, 6.28))
# A faint high shimmer that comes and goes.
for f, amp, period, phase in [(1318.5, 0.030, 8, 0.0), (1760.0, 0.022, 6, 2.0), (2637.0, 0.012, 12, 4.0)]:
    hum += amp * lfo(period, phase, 1.0) ** 2 * np.sin(2 * np.pi * whole(f) * t)
# Air: soft noise, like ventilation on a starship's bridge, swelling slowly.
hum += 0.22 * looped_noise(n, 220, 2400, 0.8) * lfo(12, 1.5, 0.5)
# It breathes, and dips a little where the loop joins.
hum *= 1 + 0.14 * np.sin(2 * np.pi * t / 12)
edge = 1.2
dip = np.ones(n)
k = int(SR * edge)
ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
dip[:k] = 0.45 + 0.55 * ramp
dip[-k:] = 0.45 + 0.55 * ramp[::-1]
save("hum", hum * dip, 0.5)

# ---- The pulse while a review runs: a soft throb, six to a 4-second loop ----
L = 4.0
n = int(SR * L)
t = np.arange(n) / SR
beat = L / 6
ph = (t % beat) / beat
env = np.sin(np.pi * ph) ** 4                      # swells and falls away, silent between throbs
warble = 1 + 0.004 * np.sin(2 * np.pi * 5 * t)
pulse = env * (0.9 * np.sin(2 * np.pi * 220.0 * t * warble) + 0.6 * np.sin(2 * np.pi * 329.63 * t) + 0.4 * np.sin(2 * np.pi * 440.0 * t) + 0.2 * np.sin(2 * np.pi * 659.26 * t) + 0.07 * np.sin(2 * np.pi * 1318.5 * t))
# Every other throb a little brighter, like a scanner sweeping back and forth.
alt = (np.floor(t / beat) % 2 == 1)
pulse += alt * env * 0.3 * np.sin(2 * np.pi * 493.88 * t)
save("pulse", pulse, 0.5)

# ---- The boop when a review is done: two soft rising notes ----
n = int(SR * 0.62)
t = np.arange(n) / SR
def note(f, start, decay):
    tt = np.clip(t - start, 0, None)
    env = (1 - np.exp(-tt / 0.006)) * np.exp(-tt / decay) * (t >= start)
    return env * (np.sin(2 * np.pi * f * tt) + 0.28 * np.sin(2 * np.pi * 2 * f * tt) + 0.08 * np.sin(2 * np.pi * 3 * f * tt))
boop = note(659.26, 0.0, 0.10) + 1.05 * note(987.77, 0.115, 0.16)
boop[-int(SR * 0.03):] *= np.linspace(1, 0, int(SR * 0.03))
save("boop", boop, 0.6)

# ---- The zap when a screen is tapped: a soft, quick spark across a circuit ----
n = int(SR * 0.14)
t = np.arange(n) / SR
f = 520 + 2600 * np.exp(-t / 0.022)                # falls fast from high to low
phase = 2 * np.pi * np.cumsum(f) / SR
env = (1 - np.exp(-t / 0.0015)) * np.exp(-t / 0.032)
buzz = 0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 140 * t))   # a little electric grain
crackle = looped_noise(n, 1500, 5200, 0.3) * np.exp(-t / 0.012) * 0.35
zap = env * (np.sin(phase) * buzz + 0.25 * np.sin(2 * phase)) + crackle * (1 - np.exp(-t / 0.001))
# Soften the top: a short moving average.
zap = np.convolve(zap, np.ones(5) / 5, mode="same")
zap[-int(SR * 0.02):] *= np.linspace(1, 0, int(SR * 0.02))
save("zap", zap, 0.5)

# ---- The warp when you go to a new screen: a futuristic zap, a quick rising beam with a shimmer ----
n = int(SR * 0.34)
t = np.arange(n) / SR
f = 260 * (2200 / 260) ** np.clip(t / 0.16, 0, 1)   # sweeps up fast, then holds
env = (1 - np.exp(-t / 0.004)) * np.exp(-np.clip(t - 0.10, 0, None) / 0.06)
warp = np.zeros(n)
for detune, a in [(1.0, 1.0), (1.012, 0.7), (0.5, 0.35)]:   # two beams a hair apart, and one an octave under
    ph = 2 * np.pi * np.cumsum(f * detune) / SR
    warp += a * np.sin(ph + 1.6 * np.sin(2 * np.pi * 31 * t))          # a little wobble, like a phaser
# A glint at the top as it arrives, and a breath of static under it.
glint = np.exp(-np.clip(t - 0.15, 0, None) / 0.07) * (t >= 0.15) * (0.22 * np.sin(2 * np.pi * 3520 * t) + 0.14 * np.sin(2 * np.pi * 5274 * t))
static = looped_noise(n, 2000, 7000, 0.4) * np.exp(-t / 0.05) * 0.18
warp = env * warp + glint + static * (1 - np.exp(-t / 0.002))
warp = np.convolve(warp, np.ones(4) / 4, mode="same")
warp[-int(SR * 0.03):] *= np.linspace(1, 0, int(SR * 0.03))
save("warp", warp, 0.5)

# ---- The whoosh when a screen expands or minimizes: air rushing past, rising and falling away ----
n = int(SR * 0.52)
t = np.arange(n) / SR
x = rng.standard_normal(n)
center = 350 * (3600 / 350) ** np.sin(np.pi * np.clip(t / 0.46, 0, 1)) ** 1.3    # the band sweeps up and back down
# A band-pass whose center moves (a state-variable filter, a sample at a time).
low = band = 0.0
whoosh = np.zeros(n)
for i in range(n):
    g = 2 * np.sin(np.pi * min(center[i], SR / 6) / SR)
    low += g * band
    high = x[i] - low - 0.55 * band
    band += g * high
    whoosh[i] = band
swell = np.sin(np.pi * np.clip(t / 0.5, 0, 1)) ** 1.6
# Under the air, a faint tone gliding up with it: a starship door, not just wind.
glide = 0.12 * np.sin(2 * np.pi * np.cumsum(180 + 420 * np.clip(t / 0.3, 0, 1)) / SR) * swell
whoosh = whoosh / np.max(np.abs(whoosh)) * swell + glide
whoosh[-int(SR * 0.03):] *= np.linspace(1, 0, int(SR * 0.03))
save("whoosh", whoosh, 0.5)
