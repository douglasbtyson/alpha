"""Synthesizes troonooz's six sounds (no samples from anywhere): hum, pulse, boop, zap, warp, whoosh;
and the sounds of its game, Troolies: right1 to right5, wrong, beam, burst, win.

They are one starship (the owner asked in December 2026 for sounds that aren't cartoony and that
belong together, like a Star Trek ship's): every one is built on the same engine note, 55 Hz, and
its overtones (110, 165, 220, 275, 330...), with the same engine voice, the same rumble under it and
the same short echo of a ship's corridor after it. The hum is the engine at rest; the pulse is its
core throbbing while a review runs; the boop is the ship's computer answering on two of the engine's
overtones; the zap is a console panel being touched; the warp is the engine surging as the view
moves; and the whoosh (the name is kept from when it was rushing air) is a low, deep machine hum
that swells as a screen opens or closes. The game's are the same ship at play (docs/troolies.md): a
right answer is the computer answering on two overtones, a step higher for each step of the streak
(right1 to right5); a wrong one the engine sagging; the beam its core let out for a moment; the burst
a thud through the deck with a scatter of glass; the win the overtones lighting up one by one; and the
golden bubble's shimmer the same overtones, high up, catching the light.

Needs numpy. Writes hum.wav, pulse.wav, boop.wav, zap.wav, warp.wav, whoosh.wav and the game's into the folder given:

    python3 scripts/make-sounds.py /some/folder

The app plays boop.wav, zap.wav, warp.wav and whoosh.wav as they are, and the two loops as AAC, which is far smaller:

    ffmpeg -i hum.wav -c:a aac -b:a 64k -ar 44100 -ac 1 hum.m4a
    ffmpeg -i pulse.wav -c:a aac -b:a 64k -ar 44100 -ac 1 pulse.m4a

Then copy the six into mobile/assets/sounds, and the game's into mobile/assets/sounds/troolies. Their loudness in the app is SOUND in
mobile/src/lib/soundPlan.ts, not here.
"""
import sys, wave
import numpy as np

out = sys.argv[1]
SR = 44100
rng = np.random.default_rng(58)

def save(name, x, peak, half=False):
    """`half`: at half the sample rate, for a file half the size (the game's: nothing in them is above 5 kHz)."""
    if half: x = lowpass(x, 7000, 4.0)[::2]
    x = x / np.max(np.abs(x)) * peak
    pcm = (x * 32767).astype("<i2")
    with wave.open(f"{out}/{name}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR // 2 if half else SR); w.writeframes(pcm.tobytes())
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

BASE = 55.0   # the engine's note: everything is this and its overtones

def lowpass(x, cutoff, order=2.0):
    """Takes the top off: gentle above `cutoff` Hz (done on the whole sound's spectrum)."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (f / cutoff) ** (2 * order)) ** 0.5, len(x))

def engine(freq, n, partials=10, rolloff=1.15, spread=0.35):
    """The engine's voice at `freq` Hz (a number, or one for each sample when it glides): its
    overtones, each quieter than the last, twice over a hair apart so they beat slowly."""
    f = np.full(n, float(freq)) if np.isscalar(freq) else freq
    out = np.zeros(n)
    for shift, a in [(0.0, 1.0), (spread, 0.6), (-spread * 0.75, 0.6)]:
        ph = 2 * np.pi * np.cumsum(f + shift) / SR
        for k in range(1, partials + 1):
            if np.max(f) * k > 5000: break
            # The 2nd to 6th overtones carry it: a phone's speaker plays little below 150 Hz.
            lift = 1.5 if 2 <= k <= 6 else (0.4 if k == 1 else 1.0)
            out += a * lift / k ** rolloff * np.sin(k * ph + 1.7 * k * (1 + shift))
    return out

def rumble(n, lo=90, hi=480):
    """The ship's rumble under everything (not looped)."""
    x = lowpass(rng.standard_normal(n + SR)[SR // 2: SR // 2 + n], hi, 1.5)
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = np.fft.rfft(x); spec[f < lo] = 0
    x = np.fft.irfft(spec, n)
    return x / np.max(np.abs(x))

def corridor(x, tail=0.32, wet=0.16):
    """A short echo, as in a ship's corridor: the same for every short sound, so they share a room."""
    k = int(SR * tail)
    room = np.random.default_rng(7).standard_normal(k) * np.exp(-np.arange(k) / (SR * tail / 5))
    room = lowpass(room, 2600, 1.0)
    echo = np.convolve(x, room)
    echo = echo / np.max(np.abs(echo)) * np.max(np.abs(x))
    out = np.zeros(len(echo)); out[:len(x)] = x
    out += wet * echo
    fade = int(SR * 0.04)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out

def swell(t, rise, hold_until, fall):
    """Rises smoothly over `rise` seconds, holds, and from `hold_until` falls away over about `fall`."""
    up = 0.5 - 0.5 * np.cos(np.pi * np.clip(t / rise, 0, 1))
    return up * np.exp(-np.clip(t - hold_until, 0, None) / fall)

# ---- The hum: the engine at rest, a low drone that loops every 24 seconds ----
L = 24.0
n = int(SR * L)
t = np.arange(n) / SR
lfo = lambda period, phase=0.0, depth=1.0: 1 - depth * (0.5 + 0.5 * np.sin(2 * np.pi * t / period + phase))
hum = np.zeros(n)
# The engine's note and its overtones, each three times a hair apart (a whole number of cycles in
# the loop, so it joins up), each swelling and sinking at its own slow pace.
for k in range(1, 13):
    lift = 1.5 if 2 <= k <= 6 else (0.4 if k == 1 else 1.0)
    for shift, a in [(0.0, 1.0), (1 / 6, 0.6), (-1 / 8, 0.6)]:
        hum += a * lift / k ** 1.25 * lfo([24, 12, 8, 6][k % 4], k * 1.3 + shift * 20, 0.4) * np.sin(2 * np.pi * k * (BASE + shift) * t + rng.uniform(0, 6.28))
hum /= np.max(np.abs(hum))
# The rumble of the deck, and a little air from the vents.
hum += 0.24 * looped_noise(n, 90, 480, 0.7) * lfo(12, 1.5, 0.4)
hum += 0.05 * looped_noise(n, 500, 2600, 1.1) * lfo(8, 0.4, 0.6)
# The machinery turns over: a slow, shallow throb.
hum *= 1 + 0.06 * np.sin(2 * np.pi * t / 2) + 0.10 * np.sin(2 * np.pi * t / 12)
edge = 1.2
dip = np.ones(n)
k = int(SR * edge)
ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
dip[:k] = 0.45 + 0.55 * ramp
dip[-k:] = 0.45 + 0.55 * ramp[::-1]
save("hum", hum * dip, 0.5)

# ---- The pulse while a review runs: the engine's core throbbing, six to a 4-second loop ----
L = 4.0
n = int(SR * L)
t = np.arange(n) / SR
beat = L / 6
ph = (t % beat) / beat
env = np.sin(np.pi * ph) ** 3                      # swells and falls away, silent between throbs
# The engine's voice an octave up (110 Hz: whole cycles in the loop), darker than the hum's top.
core = lowpass(engine(2 * BASE, n, partials=6, rolloff=1.4, spread=0.25), 700)
core /= np.max(np.abs(core))
pulse = env * (core + 0.22 * looped_noise(n, 90, 420, 0.7))
# Every other throb a little fuller, as the core's two halves take turns.
alt = (np.floor(t / beat) % 2 == 1)
pulse += alt * env * 0.12 * np.sin(2 * np.pi * 8 * BASE * t)
save("pulse", pulse, 0.5)

# ---- The boop when a review is done: the ship's computer answers, two of the engine's overtones ----
n = int(SR * 0.62)
t = np.arange(n) / SR
def tone(f, start, length):
    tt = np.clip(t - start, 0, None)
    env = swell(tt, 0.018, length, 0.07) * (t >= start)
    # Soft and steady, a hair of chorus: a panel's tone, not a toy's.
    return env * (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * (f + 1.5) * tt) + 0.10 * np.sin(2 * np.pi * 2 * f * tt))
boop = tone(8 * BASE, 0.0, 0.13) + tone(12 * BASE, 0.17, 0.20)          # 440 Hz, then 660 Hz
boop /= np.max(np.abs(boop))
# The engine under it, so it comes from the same ship.
boop += 0.30 * swell(t, 0.05, 0.3, 0.12) * engine(2 * BASE, n, 5, 1.4) / 3
save("boop", corridor(boop), 0.6)

# ---- The zap when a screen is tapped: a fingertip on a console panel, a soft low blip ----
n = int(SR * 0.11)
t = np.arange(n) / SR
env = swell(t, 0.004, 0.012, 0.022)
zap = env * (np.sin(2 * np.pi * 6 * BASE * t) + 0.5 * np.sin(2 * np.pi * 4 * BASE * t) + 0.25 * np.sin(2 * np.pi * 12 * BASE * t))   # 330 Hz over 220 Hz
zap += 0.12 * lowpass(rng.standard_normal(n), 1800) * np.exp(-t / 0.004)      # the touch itself
save("zap", corridor(zap, tail=0.14, wet=0.10), 0.5)

# ---- The warp when you go to a new screen: the engine surges and settles ----
n = int(SR * 0.62)
t = np.arange(n) / SR
f = 2 * BASE + BASE * (0.5 - 0.5 * np.cos(np.pi * np.clip(t / 0.34, 0, 1)))   # 110 Hz gliding up to 165 Hz
env = swell(t, 0.16, 0.30, 0.11)
warp = lowpass(engine(f, n, 9, 1.1), 1300)
warp = env * (warp / np.max(np.abs(warp)) + 0.30 * rumble(n))
save("warp", corridor(warp), 0.5)

# ---- The whoosh when a screen expands or minimizes: a low, deep machine hum (it was rushing air) ----
n = int(SR * 0.95)
t = np.arange(n) / SR
env = swell(t, 0.30, 0.52, 0.16)
machine = lowpass(engine(BASE, n, 12, 1.0, spread=0.5), 520)
machine /= np.max(np.abs(machine))
# A motor's steady shudder, and the deck's rumble with it.
machine *= 1 + 0.18 * np.sin(2 * np.pi * 27.5 * t)
whoosh = env * (machine + 0.35 * rumble(n))
save("whoosh", corridor(whoosh), 0.5)

# ==== Troolies, the game (docs/troolies.md). Kept after the six above, so theirs come out the same as ever. ====

# ---- A right answer: the ship's computer, two overtones, a step higher for each step of the streak ----
def reply(f, start, length, n, bright=0.10):
    t = np.arange(n) / SR
    tt = np.clip(t - start, 0, None)
    env = swell(tt, 0.012, length, 0.085) * (t >= start)
    return env * (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * (f + 1.4) * tt) + bright * np.sin(2 * np.pi * 2 * f * tt))

for step, (low, high) in enumerate([(6, 8), (8, 10), (9, 12), (10, 16), (12, 18)], start=1):   # overtones of 55 Hz
    n = int(SR * 0.46)
    t = np.arange(n) / SR
    x = 0.8 * reply(low * BASE, 0.0, 0.05, n) + reply(high * BASE, 0.085, 0.10, n)
    x /= np.max(np.abs(x))
    x += 0.22 * swell(t, 0.03, 0.16, 0.10) * engine(2 * BASE, n, 5, 1.4) / 3
    save(f"right{step}", corridor(x), 0.55, half=True)

# ---- A wrong one: the engine sags and catches itself ----
n = int(SR * 0.60)
t = np.arange(n) / SR
f = 3 * BASE - 1.45 * BASE * (0.5 - 0.5 * np.cos(np.pi * np.clip(t / 0.36, 0, 1)))      # 165 Hz sinking to 85 Hz
x = lowpass(engine(f, n, 9, 1.15, spread=1.2), 760)
x = swell(t, 0.02, 0.24, 0.13) * (x / np.max(np.abs(x)) + 0.35 * rumble(n))
x += 0.5 * np.exp(-t / 0.05) * np.sin(2 * np.pi * 2 * BASE * t)                          # and a bump underfoot
save("wrong", corridor(x), 0.55, half=True)

# ---- The beams: the core let out for a moment, a clean tone climbing two overtones with air around it ----
n = int(SR * 0.42)
t = np.arange(n) / SR
f = 4 * BASE + 4 * BASE * np.clip(t / 0.10, 0, 1) ** 2                                   # 220 Hz to 440 Hz, then held
x = lowpass(engine(f, n, 7, 0.95, spread=2.2), 2600)
x = x / np.max(np.abs(x)) + 0.30 * looped_noise(n, 700, 3200, 0.8)
x *= swell(t, 0.03, 0.20, 0.07) * (1 + 0.25 * np.sin(2 * np.pi * 55 * t))
save("beam", corridor(x, tail=0.24, wet=0.14), 0.5, half=True)

# ---- Something bursts: a thud through the deck, and glass scattering ----
n = int(SR * 0.95)
t = np.arange(n) / SR
drop = 2 * np.pi * np.cumsum(BASE * (1.1 + 1.9 * np.exp(-t / 0.045))) / SR
x = np.exp(-t / 0.17) * (np.sin(drop) + 0.45 * np.sin(2 * drop) + 0.25 * np.sin(3 * drop))
x += 0.75 * np.exp(-t / 0.11) * rumble(n, 90, 900)
glass = np.zeros(n)
shards = np.random.default_rng(21)
for _ in range(16):
    at = 0.02 + 0.5 * shards.random() ** 1.7
    f = BASE * shards.choice([18, 20, 24, 27, 32, 36, 40])                               # overtones again, high ones
    tt = np.clip(t - at, 0, None)
    glass += (t >= at) * np.exp(-tt / (0.03 + 0.07 * shards.random())) * np.sin(2 * np.pi * f * tt) * (0.4 + 0.6 * shards.random())
x += 0.30 * glass / np.max(np.abs(glass))
save("burst", corridor(x, tail=0.4, wet=0.2), 0.6, half=True)

# ---- A flight well flown: the overtones light up one by one over the engine, and settle together ----
n = int(SR * 1.9)
t = np.arange(n) / SR
x = np.zeros(n)
for i, k in enumerate([4, 6, 8, 10, 12, 16]):
    x += (0.95 - 0.09 * i) * reply(k * BASE, 0.115 * i, 0.95 - 0.115 * i, n, 0.08) * np.exp(-np.clip(t - 1.0, 0, None) / 0.35)
x /= np.max(np.abs(x))
x += 0.45 * swell(t, 0.4, 1.0, 0.3) * lowpass(engine(2 * BASE, n, 8, 1.2), 900) / 3
save("win", corridor(x, tail=0.5, wet=0.2), 0.55, half=True)

# ---- The golden bubble: high overtones catching the light one after another, over a breath of the engine ----
n = int(SR * 0.85)
t = np.arange(n) / SR
x = np.zeros(n)
for i, k in enumerate([16, 20, 24, 32, 36, 40]):
    at = 0.055 * i
    tt = np.clip(t - at, 0, None)
    x += (0.9 - 0.1 * i) * (t >= at) * np.minimum(tt / 0.006, 1) * np.exp(-tt / (0.16 - 0.012 * i)) * (np.sin(2 * np.pi * k * BASE * tt) + 0.5 * np.sin(2 * np.pi * (k * BASE + 2.2) * tt))
x /= np.max(np.abs(x))
x += 0.30 * swell(t, 0.12, 0.30, 0.14) * lowpass(engine(4 * BASE, n, 6, 1.2), 1200) / 3
save("gold", corridor(x, tail=0.45, wet=0.22), 0.5, half=True)
