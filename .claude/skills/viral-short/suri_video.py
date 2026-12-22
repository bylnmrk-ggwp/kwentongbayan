"""Audits a finished reel (any engine): a labelled sheet of frames and automatic checks of picture and sound.

    suri_video.py <mp4> [--out <dir>] [--frame 16:9]

Writes audit_sheet.jpg and audit.json (next to the mp4, or in --out), prints one line per problem
(MALI = must be fixed, BABALA = a warning) and exits 1 when there is any MALI. --frame 16:9 is for a YouTube reel: it must
be 1920x1080 with no black bars at its sides (without it the reel must be 1080x1920).
Standard library + ffmpeg/ffprobe only.
"""
import json, os, re, shutil, subprocess, sys, tempfile

STRIP, MAX_FRAMES = 40, 16
# each frame: its size, the red safe area (9:16: the same as anim.py sheet; 16:9: clear of YouTube's bar at the bottom), and
# the sheet's thumbnails (their width and height, how many in a row)
FRAMES = {
    '9:16': dict(size=(1080, 1920), top=220, bottom=1500, side=100, thumb=(270, 480), per_row=5),
    '16:9': dict(size=(1920, 1080), top=60, bottom=1010, side=100, thumb=(480, 270), per_row=4),
}

FONTS = ['C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/segoeui.ttf',
         '/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
         '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']


# ---------- pure parts ----------

def oras_ng_frame(duration):
    """0.5 s, 25/50/75/95 %, then a frame halfway into any gap still > 8 s (biggest first), then the last frame; <= 16."""
    last = max(0.0, round(duration - 0.05, 3))
    ts = sorted({0.5, round(duration * .25, 3), round(duration * .5, 3), round(duration * .75, 3),
                 round(duration * .95, 3), last})
    ts = [t for t in ts if t <= last] or [last]
    while len(ts) < MAX_FRAMES:
        gaps = [(b - a, a, b) for a, b in zip(ts, ts[1:])]
        big = max(gaps) if gaps else None
        if not big or big[0] <= 8:
            break
        ts = sorted(ts + [round((big[1] + big[2]) / 2, 3)])
    return ts


def parse_blackdetect(text):
    return [(float(a), float(b)) for a, b in
            re.findall(r'black_start:([\d.]+)\s+black_end:([\d.]+)', text)]


def parse_freezedetect(text):
    starts = [float(x) for x in re.findall(r'freeze_start:\s*([\d.]+)', text)]
    durs = [float(x) for x in re.findall(r'freeze_duration:\s*([\d.]+)', text)]
    return [(s, d) for s, d in zip(starts, durs)]


def parse_ebur128(text):
    """-> {'integrated': LUFS, 'peak': dBTP} from the Summary block (the per-frame lines are ignored)."""
    tail = text.split('Summary:')[-1] if 'Summary:' in text else ''
    i = re.search(r'Integrated loudness:\s*I:\s*(-?[\d.]+|-inf)\s*LUFS', tail)
    p = re.search(r'True peak:\s*Peak:\s*(-?[\d.]+|-inf)\s*dBFS', tail)
    f = lambda m: None if not m else float(m.group(1))
    return {'integrated': f(i), 'peak': f(p)}


def parse_silencedetect(text, duration):
    """-> [(start, end)]; a silence still open at the end of the file ends at the duration."""
    out, start = [], None
    for m in re.finditer(r'silence_(start|end):\s*(-?[\d.]+)', text):
        v = max(0.0, float(m.group(2)))
        if m.group(1) == 'start':
            start = v
        elif start is not None:
            out.append((start, v)); start = None
    if start is not None:
        out.append((start, duration))
    return out


def parse_cropdetect(text):
    """-> (w, h, x, y), the part of the picture that is ever not black (cropdetect with reset=0 only grows), or None"""
    found = re.findall(r'crop=(-?\d+):(-?\d+):(\d+):(\d+)', text)
    return tuple(int(v) for v in found[-1]) if found else None


def suriin(info, frame='9:16'):
    """info -> [{check, level, text}]. Keys: duration, width, height, fps, has_audio, audio_duration, video_duration,
    black [(s,e)], freeze [(s,d)], peak, integrated, silences [(s,e)], crop (w,h,x,y)."""
    W, H = FRAMES[frame]['size']
    c = []
    add = lambda check, level, text: c.append({'check': check, 'level': level, 'text': text})
    d = info['duration']
    if (info['width'], info['height']) != (W, H):
        add('size', 'MALI', f"picture is {info['width']}x{info['height']}, not {W}x{H}")
    crop = info.get('crop')
    if frame == '16:9' and crop and 0 < crop[0] < info['width'] * .98:
        add('bars', 'MALI', f"black bars at the sides: the picture is only {crop[0]} of {info['width']} px wide")
    if info.get('fps') is not None and abs(info['fps'] - 30) > 0.01:
        add('size', 'BABALA', f"{info['fps']:g} fps, not 30")
    if not info['has_audio']:
        add('sound', 'MALI', 'no audio stream')
    elif abs(info['audio_duration'] - info['video_duration']) > 0.15:
        add('sound', 'BABALA', f"audio {info['audio_duration']:.2f} s and video {info['video_duration']:.2f} s differ by "
                               f"{abs(info['audio_duration'] - info['video_duration']):.2f} s")
    for s, e in info.get('black', []):
        if s < 0.5 or e > d - 0.7:
            add('black', 'MALI', f'black picture t {s:.2f}-{e:.2f} touches the start or the end')
        else:
            add('black', 'BABALA', f'black picture t {s:.2f}-{e:.2f}')
    for s, dur in info.get('freeze', []):
        add('freeze', 'BABALA', f'frozen picture t {s:.2f}-{s + dur:.2f} ({dur:.1f} s)')
    if info.get('peak') is not None and info['peak'] > -1.0:
        add('loudness', 'MALI', f"true peak {info['peak']:.1f} dBTP is over -1.0")
    if info.get('integrated') is not None and not -16 <= info['integrated'] <= -12:
        add('loudness', 'BABALA', f"integrated {info['integrated']:.1f} LUFS, outside -16 to -12")
    sil = info.get('silences', [])
    if info['has_audio'] and sil:   # with music under the voice nothing is silent, so nothing is judged
        if sil[0][0] < 0.05 and sil[0][1] > 0.6:
            add('start', 'BABALA', f'the voice starts at {sil[0][1]:.2f} s, later than 0.6 s')
        tail = d - sil[-1][0] if sil[-1][1] >= d - 0.05 else 0.0
        if tail > 1.0:
            add('end', 'BABALA', f'{tail:.2f} s of silence after the last voice, more than 1.0 s')
        elif tail < 0.2:
            add('end', 'BABALA', f'only {tail:.2f} s of sound after the last voice, less than 0.2 s')
    return c


# ---------- ffmpeg ----------

def find_font():
    return next((f for f in FONTS if os.path.exists(f)), None)


def esc_path(p):
    """a path inside an ffmpeg filter: forward slashes, the drive colon escaped"""
    return p.replace('\\', '/').replace(':', '\\:')


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    return r


def num(x, default=None):
    """float(x), or the default for None, 'N/A' and the like"""
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


def probe(mp4):
    r = run(['ffprobe', '-v', 'error', '-show_entries',
             'stream=codec_type,width,height,r_frame_rate,duration:format=duration', '-of', 'json', mp4])
    if r.returncode:
        raise RuntimeError(f'ffprobe failed: {r.stderr.strip()[:200]}')
    j = json.loads(r.stdout or '{}')
    dur = num(j.get('format', {}).get('duration'))
    if dur is None:
        raise RuntimeError('the file has no duration')
    v = next((s for s in j.get('streams', []) if s['codec_type'] == 'video'), {})
    a = next((s for s in j.get('streams', []) if s['codec_type'] == 'audio'), None)
    fr, den = ((v.get('r_frame_rate') or '0/1').split('/') + ['1'])[:2]
    return {'duration': dur, 'width': v.get('width', 0), 'height': v.get('height', 0),
            'fps': float(fr) / float(den) if float(den) else None,
            'has_audio': a is not None,
            'audio_duration': num(a.get('duration'), dur) if a else 0.0,
            'video_duration': num(v.get('duration'), dur)}


def analyse(mp4, info):
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-i', mp4]
    if info['has_audio']:
        cmd += ['-af', 'ebur128=peak=true,silencedetect=n=-45dB:d=0.1']
    cmd += ['-vf', 'blackdetect=d=0.25:pic_th=0.98,freezedetect=n=0.003:d=2.5,cropdetect=limit=18:round=2:reset=0', '-f', 'null', '-']
    r = run(cmd)
    if r.returncode:
        raise RuntimeError(f'the ffmpeg analysis failed: {r.stderr.strip()[-200:]}')
    text = r.stderr
    info['black'] = parse_blackdetect(text)
    info['freeze'] = parse_freezedetect(text)
    info['crop'] = parse_cropdetect(text)
    if info['has_audio']:
        info.update(parse_ebur128(text))
        info['silences'] = parse_silencedetect(text, info['duration'])
    return info


def make_sheet(mp4, times, duration, out_jpg, font, frame='9:16'):
    """-> the times that made it into the sheet (a frame ffmpeg cannot give is skipped; one it cannot label is taken
    again without its label)"""
    F = FRAMES[frame]
    (W, H), (TW, TH), per_row = F['size'], F['thumb'], F['per_row']
    k = TW / W
    box = (f"drawbox=x={F['side'] * k:.0f}:y={F['top'] * k:.0f}:w={(W - 2 * F['side']) * k:.0f}:"
           f"h={(F['bottom'] - F['top']) * k:.0f}:color=red@0.8:t=2")
    tmp = tempfile.mkdtemp()
    used = []
    try:
        for t in times:
            vf = f'scale={TW}:{TH},{box},pad={TW}:{TH + STRIP}:0:0:black'
            tries = [vf]
            if font:
                label = f'{t:.1f} s \u00b7 {t / duration * 100:.0f} %' if duration else f'{t:.1f} s'
                tries.insert(0, vf + (f",drawtext=fontfile='{esc_path(font)}':text='{label}':expansion=none:fontcolor=white:"
                                      f"fontsize=24:x=(w-text_w)/2:y={TH}+({STRIP}-text_h)/2"))
            png = os.path.join(tmp, f'f{len(used):02d}.png')
            for f in tries:
                run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.3f}', '-i', mp4, '-frames:v', '1', '-vf', f, png])
                if os.path.exists(png):
                    used.append(t)
                    break
        if not used:
            raise RuntimeError('no frame could be taken from the video')
        rows = -(-len(used) // per_row)
        r = run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(tmp, 'f%02d.png'),
                 '-vf', f'tile={per_row}x{rows}', '-frames:v', '1', '-q:v', '3', out_jpg])
        if r.returncode:
            raise RuntimeError(r.stderr.strip())
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return used


def write_audit(out, info, frames, checks):
    with open(os.path.join(out, 'audit.json'), 'w', encoding='utf-8') as f:
        json.dump({'duration': info['duration'], 'frames': frames, 'checks': checks}, f, indent=2)


def audit(mp4, out, frame='9:16'):
    os.makedirs(out, exist_ok=True)
    info = analyse(mp4, probe(mp4))
    vdur = info['video_duration'] if info['video_duration'] and info['video_duration'] > 0 else info['duration']
    times = oras_ng_frame(vdur)           # from the video stream: audio is often a little longer
    # the checks are kept and shown before the sheet is made: a sheet that fails (exit 2) does not lose them
    checks = suriin(info, frame)
    write_audit(out, info, [], checks)
    for lv in ('MALI', 'BABALA'):
        for c in checks:
            if c['level'] == lv:
                print(f"{lv:<6} {c['check']}: {c['text']}")
    font, sheet = find_font(), os.path.join(out, 'audit_sheet.jpg')
    if os.path.exists(sheet):
        os.remove(sheet)                  # an older round's sheet is never mistaken for this one
    used = make_sheet(mp4, times, vdur, sheet, font, frame)
    write_audit(out, info, used, checks)
    if not font:
        print('no font found: the sheet has no labels; frame times: ' + ', '.join(f'{t:.1f}' for t in used))
    if len(used) < len(times):
        print('BABALA sheet: skipped frames at ' + ', '.join(f'{t:.2f}' for t in times if t not in used)
              + ' s (ffmpeg gave no picture)')
    m = sum(c['level'] == 'MALI' for c in checks)
    print(f"suri_video: {m} MALI, {len(checks) - m} BABALA (audit_sheet.jpg, audit.json in {out})")
    return 1 if m else 0


def main(argv):
    """exit 0 clean, 1 a MALI in the reel, 2 the tool itself failed (not the reel's fault)"""
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__); return 2
    mp4 = argv[0]
    out = os.path.dirname(os.path.abspath(mp4))
    if '--out' in argv:
        out = argv[argv.index('--out') + 1]
    frame = argv[argv.index('--frame') + 1] if '--frame' in argv[:-1] else '9:16'
    if frame not in FRAMES:
        print(f"suri_video: error: no such frame: {frame} ({', '.join(FRAMES)})"); return 2
    try:
        return audit(mp4, out, frame)
    except Exception as e:
        print(f'suri_video: error: {type(e).__name__}: {e}')
        return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
