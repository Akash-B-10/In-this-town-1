"""Align a voice-over to script.json WITHOUT pocketsphinx (only ffmpeg + numpy).

usage: python align_fallback.py <audio> script.json [--tail 0.5]
writes: vo.wav, mix.wav, words.json, data.js (WORDS, CHUNKS, ENV, AUDIO_DUR, LINES)
"""
import glob, json, math, os, re, subprocess, sys, wave
import numpy as np

audio = sys.argv[1] if len(sys.argv) > 1 else 'voiceover.mp3'
script = sys.argv[2] if len(sys.argv) > 2 else 'script.json'
tail = float(sys.argv[sys.argv.index('--tail') + 1]) if '--tail' in sys.argv else 0.5

if not os.path.exists(audio):
    candidates = sorted(glob.glob('*.mp3') + glob.glob('**/*.mp3', recursive=True))
    if candidates:
        print(f'[align] {audio} not found, using {candidates[0]}')
        audio = candidates[0]
    else:
        raise FileNotFoundError(f'Audio file not found: {audio}')

if not os.path.exists(script):
    candidates = sorted(glob.glob('**/script.json', recursive=True))
    if candidates:
        script = candidates[0]
    else:
        raise FileNotFoundError(f'Script file not found: {script}')

run = lambda *a: subprocess.run(a, check=True)
run('ffmpeg', '-y', '-loglevel', 'error', '-err_detect', 'ignore_err', '-i', audio, '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', 'vo.wav')

with wave.open('vo.wav', 'rb') as wv:
    sr = wv.getframerate()
    a = np.frombuffer(wv.readframes(wv.getnframes()), dtype=np.int16).astype(float) / 32768.0

dur = max(0.5, len(a) / max(1, sr))
total = round(dur + tail, 2)

try:
    run('ffmpeg', '-y', '-loglevel', 'error', '-i', 'vo.wav', '-af',
        f'aformat=channel_layouts=stereo,apad=whole_dur={total},loudnorm=I=-15:TP=-1.5:LRA=11',
        '-ar', '44100', '-t', str(total), 'mix.wav')
except subprocess.CalledProcessError:
    run('ffmpeg', '-y', '-loglevel', 'error', '-i', 'vo.wav', '-af',
        f'aformat=channel_layouts=stereo,apad=whole_dur={total}',
        '-ar', '44100', '-t', str(total), 'mix.wav')

# ---------- tokens ----------
toks, line_of = [], []
entries = json.load(open(script, encoding='utf-8'))
for li, (sp, phrase) in enumerate(entries):
    phrase = phrase.replace('—', '— ').replace('-', ' ')
    for w in phrase.split():
        toks.append((w.strip('"“”'), sp))
        line_of.append(li)
n = len(toks)

def syll(w):
    w = re.sub(r"[^a-z]", '', w.lower())
    if not w:
        return 0
    g = len(re.findall(r'[aeiouy]+', w))
    if w.endswith('e') and not w.endswith(('le', 'ee')) and g > 1:
        g -= 1
    return max(1, g)

weight = [0.6 + syll(w) for w, _ in toks]

def brk(w):
    if re.search(r'[.?!…]["”]?$', w):
        return 2
    if re.search(r'[,;:—]["”]?$', w):
        return 1
    return 0

brks = [brk(w) for w, _ in toks]
if brks:
    brks[-1] = 0
bidx = [i for i in range(n) if brks[i]]
P = len(bidx)

# ---------- voiced segments ----------
hop = int(sr * 0.01)
fr = len(a) // max(1, hop)
rms = np.sqrt((a[:fr * hop].reshape(fr, hop) ** 2).mean(axis=1)) if fr > 0 else np.zeros(1)
active_rms = rms[rms > 0.005]
ref = float(np.percentile(active_rms, 95)) if len(active_rms) else max(1e-6, float(rms.max()))
voiced = rms > 0.05 * ref
GMIN = 9
segs, i = [], 0
while i < fr:
    if voiced[i]:
        j = i
        while j < fr and voiced[j]:
            j += 1
        segs.append([i, j])
        i = j
    else:
        i += 1

if segs:
    merged = [segs[0]]
    for s in segs[1:]:
        if s[0] - merged[-1][1] < GMIN:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    segs = [(s[0] / 100, s[1] / 100) for s in merged if (s[1] - s[0]) >= 4]
if not segs:
    segs = [(0.0, dur)]

K = len(segs)
sdur = [b - a_ for a_, b in segs]
gaps = [(segs[k][1], segs[k + 1][0], segs[k + 1][0] - segs[k][1]) for k in range(K - 1)]
G = len(gaps)
print(f'{K} voiced stretches, {G} pauses, {P} punctuation breaks in the script')
r = sum(sdur) / max(1e-6, sum(weight))

def vd(g0, g1):
    return sum(sdur[g0 + 1:g1 + 1])

def wsum(b0, b1):
    t0 = 0 if b0 < 0 else bidx[b0] + 1
    t1 = n if b1 >= P else bidx[b1] + 1
    return sum(weight[t0:t1])

LAM, KH, KS, ABS_H, ABS_S, SKIP = 4.0, 3.0, 1.5, 6.0, 0.6, 1.2
def seg_cost(b0, g0, b1, g1):
    v, w = vd(g0, g1), wsum(b0, b1)
    return LAM * (math.log((v + 0.05) / (w * r + 0.05))) ** 2

def skip_cost(g0, g1):
    return SKIP * sum(min(gaps[g][2], 0.7) for g in range(g0 + 1, g1))

def absent(b0, b1):
    return sum(ABS_H if brks[bidx[b]] == 2 else ABS_S for b in range(b0 + 1, b1))

INF = 1e18
f = {(-1, -1): 0.0}
back = {}
for j in range(P):
    kind = KH if brks[bidx[j]] == 2 else KS
    for m in range(G):
        best, arg = INF, None
        for (jb, gm), c in list(f.items()):
            if jb >= j or gm >= m:
                continue
            v = c + seg_cost(jb, gm, j, m) + skip_cost(gm, m) + absent(jb, j) - kind * min(gaps[m][2], 0.7)
            if v < best:
                best, arg = v, (jb, gm)
        if arg is not None:
            f[(j, m)] = best
            back[(j, m)] = arg

final, farg = INF, (-1, -1)
for (jb, gm), c in f.items():
    v = c + seg_cost(jb, gm, P, K - 1) + skip_cost(gm, G) + absent(jb, P)
    if v < final:
        final, farg = v, (jb, gm)

anchors, cur = [], farg
while cur != (-1, -1) and cur in back:
    anchors.append(cur)
    cur = back[cur]
anchors = anchors[::-1]
print('matched breaks:', len(anchors), 'of', P)

# ---------- words inside each span ----------
def spans():
    prev_b, prev_g = -1, -1
    for b, g in anchors + [(P, K - 1)]:
        yield prev_b, prev_g, b, g
        prev_b, prev_g = b, g

W = [None] * n
for b0, g0, b1, g1 in spans():
    t0 = 0 if b0 < 0 else bidx[b0] + 1
    t1 = n if b1 >= P else bidx[b1] + 1
    ss = list(range(g0 + 1, g1 + 1))
    if not ss or t0 >= t1:
        continue
    wts = weight[t0:t1]
    tot = max(1e-6, sum(wts))
    span_v = sum(sdur[k] for k in ss)
    def real(c, side):
        acc = 0.0
        for k in ss:
            if c <= acc + sdur[k] + 1e-9:
                return segs[k][0] + (c - acc)
            acc += sdur[k]
        return segs[ss[-1]][1]
    c = 0.0
    for t, w in zip(range(t0, t1), wts):
        c0, c1 = c, c + w / tot * span_v
        c = c1
        W[t] = [round(real(c0, 'start'), 2), round(real(c1, 'end'), 2), toks[t][0], toks[t][1]]

# Safe linear fallback for any unfilled tokens (including t = 0)
tot_w = max(1e-6, sum(weight))
acc_w = 0.0
for t in range(n):
    w_step = weight[t] / tot_w * dur
    if W[t] is None:
        s_t = W[t - 1][1] if (t > 0 and W[t - 1] is not None) else round(acc_w, 2)
        W[t] = [round(s_t, 2), round(min(dur, s_t + max(0.08, w_step)), 2), toks[t][0], toks[t][1]]
    acc_w += w_step

for t in range(n):
    if W[t][1] <= W[t][0]:
        W[t][1] = round(W[t][0] + 0.08, 2)

json.dump(W, open('words.json', 'w'))
LINES = []
last_end = 0.0
for li in range(len(entries)):
    ws = [W[t] for t in range(n) if line_of[t] == li]
    if ws:
        LINES.append([ws[0][0], ws[-1][1]])
        last_end = ws[-1][1]
    else:
        LINES.append([last_end, round(last_end + 0.2, 2)])

# ---------- caption chunks ----------
ch, cur = [], []
for i, w in enumerate(W):
    cur.append(i)
    nx = W[i + 1] if i + 1 < len(W) else None
    if len(cur) == 3 or re.search(r'[.,?!…—]$', w[2]) or not nx or nx[3] != w[3]:
        ch.append([W[cur[0]][0], W[cur[-1]][1], cur])
        cur = []

# ---------- loudness envelope ----------
env = []
for fi in range(int(total * 30) + 2):
    s = a[int(fi / 30 * sr):int((fi + 1) / 30 * sr)]
    env.append(float(np.sqrt((s ** 2).mean())) if len(s) else 0.0)
env = np.array(env)
active_env = env[env > 0.01]
env_ref = float(np.percentile(active_env, 95)) if len(active_env) else 1.0
env = np.clip(env / max(1e-6, env_ref), 0, 1)

with open('data.js', 'w', encoding='utf-8') as f_out:
    f_out.write(
        f'export const WORDS={json.dumps(W)};\nexport const CHUNKS={json.dumps(ch)};\n'
        f'export const ENV={json.dumps([round(x, 2) for x in env])};\nexport const AUDIO_DUR={dur:.2f};\n'
        f'export const LINES={json.dumps(LINES)};\n'
    )
print(f'{len(W)} words, {len(ch)} caption chunks, audio {dur:.2f}s, video {total}s -> data.js, mix.wav')
for li, (s, e) in enumerate(LINES):
    print(f'{li:2d} {s:6.2f}-{e:6.2f}  {entries[li][1][:60]}')
