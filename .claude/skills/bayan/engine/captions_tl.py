"""CAPTIONS for a Tagalog reel: 1 to 3 words per caption, always broken at punctuation and at the end of a script
line, and never ending on a particle (ng, sa, ang, mga, na…): the particle starts the next caption instead.
    PYTHONUTF8=1 python captions_tl.py    # paste over CAPTIONS and DURATION in src/shots.js"""
import json, re, sys

PART = {'ng', 'sa', 'ang', 'mga', 'na', 'ni', 'si', 'at', 'kay', 'nang', 'ay', 'kung', 'pa', 'ka', 'mang', 'aling'}   # Mang, Aling: a title that stays with its name
src = open('src/words.js', encoding='utf-8').read()          # tl_timing.py's words, each with its script line
words = json.loads(re.search(r'WORDS = (\[.*?\]);', src, re.S).group(1))
bare = lambda w: re.sub(r'[^\wñÑ\'-]', '', w['w']).lower()
groups, cur = [], []
content = lambda g: sum(bare(x) not in PART for x in g)
chars = lambda g: len(' '.join(x['w'] for x in g))
def close(g):
    # a long phrase (over 20 characters, 4+ words) splits where a particle run starts, as evenly as it can
    if chars(g) > 20 and len(g) >= 4:
        cuts = [j for j in range(1, len(g)) if bare(g[j]) in PART and bare(g[j - 1]) not in PART - {'na', 'pa'}]   # 'Ayan na', 'basurero pa' may end a phrase
        if cuts:
            j = min(cuts, key=lambda j: max(chars(g[:j]), chars(g[j:])))
            groups.extend([g[:j], g[j:]]); return
    groups.append(g)
for i, w in enumerate(words):
    cur.append(w)
    nxt = words[i + 1] if i + 1 < len(words) else None
    end_line = nxt is None or nxt['line'] != w['line']
    stop = re.search(r'[.,?!;:…]["”]?$', w['w'])
    full = (content(cur) >= 2 and len(cur) >= 3) or chars(cur) >= 18
    if end_line or stop:
        close(cur); cur = []
    elif full:
        # move trailing particles to the next caption (keep at least one content word here)
        k = len(cur)
        while k > 1 and bare(cur[k - 1]) in PART: k -= 1
        close(cur[:k]); cur = cur[k:]
if cur: close(cur)
print('export const CAPTIONS = [')
for i, g in enumerate(groups):
    text = re.sub(r'[.,;:]+$', '', ' '.join(x['w'] for x in g)).replace('"', '').replace("'", "\\'")
    end = f", {g[-1]['e'] + .3:.2f}" if i == len(groups) - 1 else ''
    print(f"  [{g[0]['s']:.2f}, '{text}'{end}],")
print('];')
print(f'export const DURATION = {words[-1]["e"] + .5:.2f};')
