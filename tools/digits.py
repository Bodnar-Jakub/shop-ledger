"""Makes even, equally wide digits the standard ones in Alegreya Sans, for text painted on signs in the 3D shop, where a font's extras cannot be switched on.
Run once on fresh font files: python3 tools/digits.py (needs fonttools and brotli). Running it again changes nothing."""
from pathlib import Path
from fontTools.ttLib import TTFont

for path in sorted((Path(__file__).parent.parent / 'src/ui/skin').glob('alegreya-sans-*.woff2')):
    font = TTFont(path)
    gsub = font['GSUB'].table
    swaps = {}
    for tag in ('lnum', 'tnum'):
        found = {}
        for record in gsub.FeatureList.FeatureRecord:
            if record.FeatureTag != tag: continue
            for i in record.Feature.LookupListIndex:
                for sub in gsub.LookupList.Lookup[i].SubTable:
                    sub = getattr(sub, 'ExtSubTable', sub)
                    found.update(getattr(sub, 'mapping', {}))
        swaps[tag] = found
    changed = {}
    for table in font['cmap'].tables:
        for code in range(0x30, 0x3a):
            name = old = table.cmap.get(code)
            if not name: continue
            for tag in ('lnum', 'tnum'): name = swaps[tag].get(name, name)
            table.cmap[code] = name
            changed[old] = name
    font.flavor = 'woff2'
    font.save(path)
    print(path.name, changed, {font['hmtx'][n][0] for n in changed.values()})
