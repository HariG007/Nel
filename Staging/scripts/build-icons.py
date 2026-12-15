#!/usr/bin/env python3
"""
Builds Nel's icon fonts from Google's Material Symbols Rounded (Apache 2.0).

Reads apps/mobile/assets/icons/icon-map.json, keeps only the glyphs it names, freezes the variable font
at weight 300 / grade 0 / optical size 24 into two small static fonts (outline and filled), and writes
apps/mobile/src/ui/iconGlyphs.ts. Run it after adding an icon to the map:

    python3 scripts/build-icons.py [path/to/MaterialSymbolsRounded[FILL,GRAD,opsz,wght].ttf]

Without a path it fetches the font from github.com/google/material-design-icons (sparse clone).

The font family names carry a short key of the glyph set (NelSymbols_<key>), so a phone that cached an older
NelSymbols (Expo Go keeps loaded fonts by family name across updates) loads the new file instead of drawing
new code points from a stale font, where they show up as stray characters.

    python3 scripts/build-icons.py --check

checks, without building, that both committed fonts hold every icon in iconGlyphs.ts under the family names it
names (CI runs this).
"""
import hashlib, json, os, re, subprocess, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
MAP = os.path.join(MOBILE, 'assets', 'icons', 'icon-map.json')
OUT_FONTS = os.path.join(MOBILE, 'assets', 'icons')
OUT_TS = os.path.join(MOBILE, 'src', 'ui', 'iconGlyphs.ts')
NAME = 'MaterialSymbolsRounded[FILL,GRAD,opsz,wght]'
WEIGHT = 300


def fetch():
    d = tempfile.mkdtemp(prefix='msym-')
    run = lambda *a: subprocess.run(['git', *a], cwd=d, check=True)
    run('clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout', 'https://github.com/google/material-design-icons.git', '.')
    # Sparse patterns are globs: escape the brackets in the font's name, or nothing matches.
    pat = NAME.replace('[', '\\[').replace(']', '\\]')
    run('sparse-checkout', 'set', '--no-cone', f'variablefont/{pat}.ttf', f'variablefont/{pat}.codepoints')
    run('checkout', '-q')
    return os.path.join(d, 'variablefont', NAME + '.ttf')


def codepoints(ttf):
    path = ttf[:-4] + '.codepoints'
    out = {}
    with open(path) as f:
        for line in f:
            parts = line.split()
            if len(parts) == 2:
                out[parts[0]] = int(parts[1], 16)
    return out


def build(ttf, cps, fill, family, filename):
    font = TTFont(ttf)
    opts = subset.Options()
    opts.layout_features = []          # no ligatures: we address glyphs by code point
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted(cps))
    sub.subset(font)
    font = instancer.instantiateVariableFont(font, {'FILL': 1 if fill else 0, 'wght': WEIGHT, 'GRAD': 0, 'opsz': 24})
    # Unique names, so iOS does not treat the outline and filled fonts as the same face.
    for rec in font['name'].names:
        if rec.nameID in (1, 4, 16):
            rec.string = family
        elif rec.nameID == 6:
            rec.string = family.replace(' ', '')
        elif rec.nameID in (2, 17):
            rec.string = 'Regular'
    font.save(os.path.join(OUT_FONTS, filename))


def family_key(spec, table):
    """Short key of what the fonts hold: the glyphs, their styles and the instance settings."""
    data = json.dumps([sorted((table[g], f) for g, f in spec.values()), WEIGHT], separators=(',', ':'))
    return hashlib.sha1(data.encode()).hexdigest()[:8]


def check():
    src = open(OUT_TS).read()
    fam = dict(re.findall(r"(outline|fill): '([A-Za-z0-9_]+)'", src))
    icons = re.findall(r"'([\w-]+)': \{ cp: 0x([0-9a-f]+), fill: (true|false) \}", src)
    problems = []
    for style, filename in (('outline', 'NelSymbols.ttf'), ('fill', 'NelSymbolsFill.ttf')):
        font = TTFont(os.path.join(OUT_FONTS, filename))
        cmap = font.getBestCmap()
        names = {rec.toUnicode() for rec in font['name'].names if rec.nameID in (1, 4, 16)}
        if fam.get(style) not in names:
            problems.append(f'{filename}: family {fam.get(style)!r} not in the font (has {sorted(names)})')
        missing = [k for k, cp, _ in icons if int(cp, 16) not in cmap]
        if missing:
            problems.append(f'{filename}: no glyph for ' + ', '.join(missing))
    if problems:
        sys.exit('Icon fonts are out of date (run scripts/build-icons.py):\n' + '\n'.join(problems))
    print(f'{len(icons)} icons present in both fonts as {fam["outline"]} and {fam["fill"]}')


def main():
    if sys.argv[1:] == ['--check']:
        return check()
    ttf = sys.argv[1] if len(sys.argv) > 1 else fetch()
    table = codepoints(ttf)
    spec = json.load(open(MAP))['icons']
    missing = sorted({g for g, _ in spec.values() if g not in table})
    if missing:
        sys.exit('Not in Material Symbols: ' + ', '.join(missing))
    cps = {table[g] for g, _ in spec.values()}
    key = family_key(spec, table)
    outline_family, fill_family = f'NelSymbols_{key}', f'NelSymbolsFill_{key}'
    build(ttf, cps, False, outline_family, 'NelSymbols.ttf')
    build(ttf, cps, True, fill_family, 'NelSymbolsFill.ttf')
    lines = [
        '// Generated by scripts/build-icons.py from assets/icons/icon-map.json. Do not edit by hand.',
        '// Glyphs: Material Symbols Rounded (Apache License 2.0), weight %d, grade 0, optical size 24.' % WEIGHT,
        '',
        'export const ICON_GLYPHS = {',
    ]
    for key in sorted(spec):
        glyph, fill = spec[key]
        lines.append("  '%s': { cp: 0x%x, fill: %s }, // %s" % (key, table[glyph], 'true' if fill else 'false', glyph))
    lines += [
        '} as const;', '',
        'export type IconName = keyof typeof ICON_GLYPHS;', '',
        '/** Font family names, versioned by the glyph set so a phone never draws icons from an older cached font. */',
        "export const ICON_FONT = { outline: '%s', fill: '%s' } as const;" % (outline_family, fill_family), '',
    ]
    open(OUT_TS, 'w').write('\n'.join(lines))
    print(f'{len(spec)} icons, {len(cps)} glyphs ->', ', '.join(
        f'{n} {os.path.getsize(os.path.join(OUT_FONTS, n)) // 1024} KB' for n in ('NelSymbols.ttf', 'NelSymbolsFill.ttf')))


if __name__ == '__main__':
    main()
