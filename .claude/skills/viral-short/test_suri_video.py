"""Tests suri_video.py's pure parts: frame times, ffmpeg-output parsers and the rules.

    "$PY" -m unittest test_suri_video          (run from this folder)
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import suri_video as sv

BLACK = '''[blackdetect @ 000001a5e0c2ed00] black_start:0 black_end:0.3 black_duration:0.3
[blackdetect @ 000001a5e0c2ed00] black_start:10 black_end:10.5 black_duration:0.5
'''
FREEZE = '''[freezedetect @ 0000020a1c3b1c80] lavfi.freezedetect.freeze_start: 4.2
[freezedetect @ 0000020a1c3b1c80] lavfi.freezedetect.freeze_duration: 3.1
[freezedetect @ 0000020a1c3b1c80] lavfi.freezedetect.freeze_end: 7.3
'''
EBUR = '''[Parsed_ebur128_0 @ 000001a5e0c2ed00] t: 18.599977  TARGET:-23 LUFS    M: -14.7 S: -16.2     I: -16.4 LUFS       LRA:   1.2 LU  FTPK:  -4.2 dBFS  TPK:  -1.4 dBFS
[Parsed_ebur128_0 @ 000001a5e0c2ed00] Summary:

  Integrated loudness:
    I:         -16.5 LUFS
    Threshold: -26.6 LUFS

  Loudness range:
    LRA:         1.7 LU
    Threshold: -36.6 LUFS
    LRA low:   -17.4 LUFS
    LRA high:  -15.7 LUFS

  True peak:
    Peak:       -1.4 dBFS
'''
SILENCE = '''[silencedetect @ 000001a5e0c2ee40] silence_start: 0
[silencedetect @ 000001a5e0c2ee40] silence_end: 0.82 | silence_duration: 0.82
[silencedetect @ 000001a5e0c2ee40] silence_start: 39.2
'''


def info(**kw):
    base = dict(duration=40.0, width=1080, height=1920, fps=30.0, has_audio=True, audio_duration=40.0,
                video_duration=40.0, black=[], freeze=[], peak=-1.5, integrated=-14.0, silences=[])
    base.update(kw)
    return base


def find(checks, name):
    return [c for c in checks if c['check'] == name]


class Frames(unittest.TestCase):
    def test_all_lengths(self):
        for d in (20, 45, 120):
            ts = sv.oras_ng_frame(d)
            self.assertEqual(ts[0], 0.5)
            self.assertAlmostEqual(ts[-1], d - 0.05)
            self.assertEqual(ts, sorted(set(ts)))
            self.assertLessEqual(len(ts), 16)
            for t in (d * .25, d * .5, d * .75, d * .95):
                self.assertIn(round(t, 3), ts)

    def test_no_big_gap(self):
        for d in (20, 45):
            ts = sv.oras_ng_frame(d)
            self.assertLessEqual(max(b - a for a, b in zip(ts, ts[1:])), 8, d)

    def test_120_is_capped_at_16(self):
        # 16 frames cannot cover 120 s in steps of 8 s with the fixed percent points: the cap wins
        self.assertEqual(len(sv.oras_ng_frame(120)), 16)

    def test_20_has_six(self):
        self.assertEqual(len(sv.oras_ng_frame(20)), 6)


class Parsers(unittest.TestCase):
    def test_black(self):
        self.assertEqual(sv.parse_blackdetect(BLACK), [(0.0, 0.3), (10.0, 10.5)])
        self.assertEqual(sv.parse_blackdetect('nothing'), [])

    def test_freeze(self):
        self.assertEqual(sv.parse_freezedetect(FREEZE), [(4.2, 3.1)])

    def test_ebur128_reads_the_summary_not_the_running_lines(self):
        self.assertEqual(sv.parse_ebur128(EBUR), {'integrated': -16.5, 'peak': -1.4})
        self.assertEqual(sv.parse_ebur128('no summary'), {'integrated': None, 'peak': None})

    def test_silence_open_at_the_end(self):
        self.assertEqual(sv.parse_silencedetect(SILENCE, 40.0), [(0.0, 0.82), (39.2, 40.0)])


class Rules(unittest.TestCase):
    def test_clean(self):
        self.assertEqual(sv.suriin(info()), [])

    def test_black_at_start_is_mali(self):
        c = find(sv.suriin(info(black=[(0.0, 0.3)])), 'black')
        self.assertEqual([x['level'] for x in c], ['MALI'])

    def test_black_at_end_is_mali(self):
        c = find(sv.suriin(info(black=[(39.0, 40.0)])), 'black')
        self.assertEqual([x['level'] for x in c], ['MALI'])

    def test_black_in_the_middle_is_babala(self):
        c = find(sv.suriin(info(black=[(10.0, 10.5)])), 'black')
        self.assertEqual([x['level'] for x in c], ['BABALA'])

    def test_true_peak(self):
        self.assertEqual([x['level'] for x in find(sv.suriin(info(peak=-0.4)), 'loudness')], ['MALI'])
        self.assertEqual(find(sv.suriin(info(peak=-1.5)), 'loudness'), [])

    def test_integrated(self):
        self.assertEqual([x['level'] for x in find(sv.suriin(info(integrated=-18.0)), 'loudness')], ['BABALA'])
        self.assertEqual(find(sv.suriin(info(integrated=-16.0)), 'loudness'), [])

    def test_size_and_fps(self):
        self.assertEqual([x['level'] for x in find(sv.suriin(info(width=720, height=1280)), 'size')], ['MALI'])
        self.assertEqual([x['level'] for x in find(sv.suriin(info(fps=25.0)), 'size')], ['BABALA'])

    def test_sound(self):
        self.assertEqual([x['level'] for x in find(sv.suriin(info(has_audio=False)), 'sound')], ['MALI'])
        self.assertEqual([x['level'] for x in find(sv.suriin(info(audio_duration=40.3)), 'sound')], ['BABALA'])
        self.assertEqual(find(sv.suriin(info(audio_duration=40.1)), 'sound'), [])

    def test_freeze(self):
        self.assertEqual([x['level'] for x in find(sv.suriin(info(freeze=[(4.2, 3.1)])), 'freeze')], ['BABALA'])

    def test_start_and_end(self):
        late = sv.suriin(info(silences=[(0.0, 0.82), (39.55, 40.0)]))
        self.assertEqual([x['level'] for x in find(late, 'start')], ['BABALA'])
        self.assertEqual(find(late, 'end'), [])                       # 0.45 s of tail is fine
        self.assertEqual([x['level'] for x in find(sv.suriin(info(silences=[(38.5, 40.0)])), 'end')], ['BABALA'])
        self.assertEqual([x['level'] for x in find(sv.suriin(info(silences=[(0.0, 0.3)])), 'end')], ['BABALA'])

    def test_music_under_the_voice_is_not_judged(self):
        c = sv.suriin(info(silences=[]))
        self.assertEqual(find(c, 'start') + find(c, 'end'), [])

    def test_font_path_escape(self):
        self.assertEqual(sv.esc_path('C:\\Windows\\Fonts\\arialbd.ttf'), 'C\\:/Windows/Fonts/arialbd.ttf')


if __name__ == '__main__':
    unittest.main()
