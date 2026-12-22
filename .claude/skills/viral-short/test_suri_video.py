"""Tests suri_video.py's pure parts: frame times, ffmpeg-output parsers and the rules.

    "$PY" -m unittest test_suri_video          (run from this folder)
"""
import os, sys, unittest
from unittest import mock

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


class Robust(unittest.TestCase):
    def test_tiny_video_keeps_one_frame(self):
        for d in (0.3, 0.55, 0.0):
            ts = sv.oras_ng_frame(d)
            self.assertGreaterEqual(len(ts), 1)
            self.assertTrue(all(t >= 0 for t in ts))

    def test_na_duration(self):
        self.assertIsNone(sv.num('N/A'))
        self.assertEqual(sv.num('N/A', 5.0), 5.0)
        self.assertEqual(sv.num('1.5'), 1.5)

    def test_frames_come_from_the_video_duration(self):
        calls = []
        def fake(cmd):
            calls.append(cmd)
            if cmd[0] == 'ffprobe':
                return mock.Mock(returncode=0, stderr='', stdout='{"format":{"duration":"10.10"},"streams":['
                    '{"codec_type":"video","width":1080,"height":1920,"r_frame_rate":"30/1","duration":"10.00"},'
                    '{"codec_type":"audio","duration":"10.10"}]}')
            return mock.Mock(returncode=0, stderr='', stdout='')
        with mock.patch.object(sv, 'run', fake), mock.patch.object(sv, 'make_sheet', lambda m, ts, d, o, f, fr: ts) as _:
            import tempfile, io, contextlib
            with contextlib.redirect_stdout(io.StringIO()), tempfile.TemporaryDirectory() as d:
                self.assertEqual(sv.main(['x.mp4', '--out', d]), 0)
                import json
                with open(os.path.join(d, 'audit.json'), encoding='utf-8') as f:
                    fr = json.load(f)['frames']
        self.assertAlmostEqual(fr[-1], 9.95)

    def test_no_frame_at_all_raises(self):
        def fake(cmd):          # ffmpeg "succeeds" but writes nothing
            return mock.Mock(returncode=0, stderr='', stdout='')
        with mock.patch.object(sv, 'run', fake):
            with self.assertRaises(RuntimeError):
                sv.make_sheet('x.mp4', [1.0, 2.0], 10.0, 'o.jpg', None)

    def test_a_missing_frame_is_skipped_and_the_rest_make_the_sheet(self):
        pngs, tile = [], []
        def fake(cmd):          # no picture at 2.0 s; the others are written, numbered without a gap
            if '-ss' in cmd:
                if cmd[cmd.index('-ss') + 1] != '2.000':
                    open(cmd[-1], 'wb').close(); pngs.append(os.path.basename(cmd[-1]))
            else:
                tile.append(cmd)
            return mock.Mock(returncode=0, stderr='', stdout='')
        with mock.patch.object(sv, 'run', fake):
            used = sv.make_sheet('x.mp4', [1.0, 2.0, 3.0], 10.0, 'o.jpg', None)
        self.assertEqual(used, [1.0, 3.0])
        self.assertEqual(pngs, ['f00.png', 'f01.png'])
        self.assertIn('tile=5x1', tile[0])

    def test_a_frame_that_fails_with_its_label_is_taken_again_without_it(self):
        vfs = []
        def fake(cmd):          # drawtext fails (a font ffmpeg cannot read): no picture with a label
            if '-ss' in cmd:
                vf = cmd[cmd.index('-vf') + 1]; vfs.append(vf)
                if 'drawtext' not in vf:
                    open(cmd[-1], 'wb').close()
            return mock.Mock(returncode=0, stderr='', stdout='')
        with mock.patch.object(sv, 'run', fake):
            used = sv.make_sheet('x.mp4', [1.0, 2.0], 10.0, 'o.jpg', 'C:/Windows/Fonts/arialbd.ttf')
        self.assertEqual(used, [1.0, 2.0])
        self.assertEqual(['drawtext' in v for v in vfs], [True, False, True, False])

    def test_a_sheet_that_fails_keeps_the_checks(self):
        import io, contextlib, tempfile, json
        info_ok = dict(duration=10.0, width=720, height=1280, fps=30.0, has_audio=True, audio_duration=10.0,
                       video_duration=10.0, black=[], freeze=[], peak=-1.5, integrated=-14.0, silences=[])
        def broken(*a):
            raise RuntimeError('tile failed')
        with mock.patch.object(sv, 'probe', return_value=info_ok), mock.patch.object(sv, 'analyse', lambda m, i: i), \
             mock.patch.object(sv, 'make_sheet', broken), tempfile.TemporaryDirectory() as d:
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(sv.main(['x.mp4', '--out', d]), 2)
            with open(os.path.join(d, 'audit.json'), encoding='utf-8') as f:
                saved = json.load(f)
        self.assertEqual([c['check'] for c in saved['checks']], ['size'])
        self.assertRegex(buf.getvalue(), r'MALI   size: picture is 720x1280.*\nsuri_video: error: RuntimeError: tile failed')

    def test_a_crash_exits_2(self):
        import io, contextlib
        with mock.patch.object(sv, 'run', side_effect=FileNotFoundError('ffprobe')):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(sv.main(['x.mp4']), 2)
        self.assertIn('suri_video: error:', buf.getvalue())

    def test_failed_analysis_exits_2(self):
        import io, contextlib
        info = info_ok = dict(duration=10.0, width=1080, height=1920, fps=30.0, has_audio=True,
                              audio_duration=10.0, video_duration=10.0)
        with mock.patch.object(sv, 'probe', return_value=info_ok), \
             mock.patch.object(sv, 'run', return_value=mock.Mock(returncode=1, stderr='boom', stdout='')):
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(sv.main(['x.mp4', '--out', os.getcwd()]), 2)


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


class Wide(unittest.TestCase):
    def test_a_youtube_reel_is_1920x1080_and_only_when_asked(self):
        wide = info(width=1920, height=1080, crop=(1920, 1080, 0, 0))
        self.assertEqual(sv.suriin(wide, '16:9'), [])
        self.assertEqual([c['level'] for c in find(sv.suriin(wide), 'size')], ['MALI'])
        self.assertEqual([c['level'] for c in find(sv.suriin(info(), '16:9'), 'size')], ['MALI'])

    def test_black_bars_at_the_sides_are_mali(self):
        c = find(sv.suriin(info(width=1920, height=1080, crop=(608, 1080, 656, 0)), '16:9'), 'bars')
        self.assertEqual([x['level'] for x in c], ['MALI'])
        self.assertIn('608 of 1920', c[0]['text'])

    def test_cropdetect_reads_the_last_line(self):
        self.assertEqual(sv.parse_cropdetect('x crop=600:1080:660:0\nx crop=1920:1080:0:0\n'), (1920, 1080, 0, 0))
        self.assertIsNone(sv.parse_cropdetect('nothing'))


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
