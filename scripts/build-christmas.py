"""Build the five instrumental carols. Run with uv run --locked python scripts/build-christmas.py.

Each row contains melody pitches, durations, right-hand fingers and one held
bass pitch. Durations use eighths, or sixteenths if divisions=16. A dash is a
rest. Only the melody is adapted from the reference, with new accompaniment,
practice sections and suggested fingering. No reference files are needed.
"""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'content/songs'
PITCHES = 'C C# D D# E F F# G G# A A# B'.split()


def midi(pitch):
    return 12 * (int(pitch[-1]) + 1) + PITCHES.index(pitch[:-1])


def arrange(slug, title, artist, meter, tempo, summary, count, fingering,
            practice, source, rows, sections, *, minor=False, pickup=0,
            divisions=8, width=4):
    beats, unit = meter
    position = 0
    first = 0 if pickup else 1
    bass = 'E3 F3 G3 A3 B3' if minor else 'C3 D3 E3 F3 G3'
    left = dict(zip(bass.split(), range(5, 0, -1)))
    notes = []
    guide = [f'## {title}', '', '| Bar | Right hand | Left hand |', '| --- | --- | --- |']
    for bar, row in enumerate(rows, first):
        melody, lengths, fingers, low = row.split('|')
        pitches = melody.split()
        durations = [int(n) * unit / divisions for n in (lengths if len(pitches) > 1 else [lengths])]
        length = pickup if bar == 0 else beats
        assert sum(durations) == length and len(pitches) == len(durations) == len(fingers), (slug, bar, row)
        guide.append(f'| {bar or "Pickup"} | {melody} | {low} |')
        if low != '-':
            notes.append(dict(hand='left', midi=midi(low), start=position, beats=length, finger=left[low]))
        for pitch, duration, finger in zip(pitches, durations, fingers):
            if pitch != '-':
                assert 57 <= midi(pitch) <= 84
                notes.append(dict(hand='right', midi=midi(pitch), start=position, beats=duration, finger=int(finger)))
            position += duration
    last = first + len(rows) - 1
    passages = [{'id': 'full', 'from': first, 'to': last, 'label': f'Whole tune · {last} bars'}]
    start = first
    for name, end in sections:
        assert start <= end <= last
        label = f'{name} · {"pickup + " if start == 0 else ""}bars {max(1, start)}–{end}'
        passages.append({'id': 'opening' if start == first else str(start), 'from': start, 'to': end, 'label': label})
        start = end + 1
    assert start == last + 1
    key = 'A minor' if minor else 'C major'
    heading = f'{key} · {beats}/{unit}'
    metadata = dict(id=slug, title=title, artist=artist, category='Christmas',
                    status='Beginner' if not minor else 'Late beginner', summary=summary,
                    materialTitle=heading, materialDescription='Play the whole tune or select a passage to repeat.',
                    notationAlt=f'{title} in {key}, melody and bass.', defaultPassage='full',
                    tempo=dict(bpm=tempo, unit=unit, label='Arrangement tempo'))
    practice = f'## Practice\n\n{practice.strip()}\n\n[Melody reference · {title}]({source})'
    return dict(metadata=metadata, meter=meter, tempo=tempo, pickup=pickup,
                key='a' if minor else 'c', mode='minor' if minor else 'major',
                subtitle=f'{heading} · Piano', description=count, notes=notes, passages=passages,
                practice=practice, notesText='\n'.join(guide), barsPerLine=width,
                fingeringNote=fingering + f' Left hand from little finger to thumb: {bass}.')


def carols():
    opening = 'G4 A4 G4 E4|3126|3431|C3'
    middle = ['A4 A4 C5 B4 A4|42312|22432|F3', 'G4 A4 G4 E4|3126|3431|C3']
    yield arrange(
        'silent-night', 'Silent Night', 'Franz Xaver Gruber', [6, 8], 108,
        'A slow melody in 6/8 with one bass note per bar. Start here to practise holding notes.',
        'Count 1 2 3 4 5 6. Feel two groups of three, with the longer notes starting on 4.',
        'Begin with your right thumb on E4 and middle finger on G4. Move right before bar 3.',
        """
1. Play bar 1 with your right hand. Count **1 2 and 3 4 5 6**. Play G on 1, A on the **and** after 2, G on 3, then hold E through 4, 5 and 6.
2. Repeat that bar. Before bar 3, lift your hand and find D5 with your little finger.
3. Add the left hand. Hold C3 for six counts, release and play it again for bar 2. Change to G3 on the first beat of bar 3.
4. In bar 11, move your right hand left after E4 so you can finish on middle C.
""",
        'https://openhymnal.org/Pdf/Silent_Night-Stille_Nacht.pdf',
        [opening, opening, 'D5 D5 B4|426|553|G3', 'C5 C5 G4|426|441|C3'] +
        middle * 2 +
        ['D5 D5 F5 D5 B4|42312|33531|G3', 'C5 E5|66|24|C3',
         'C5 G4 E4 G4 F4 D4|222312|531542|G3', 'C4|12|1|C3'],
        [('Opening', 4), ('Repeated phrase', 8), ('Ending', 12)], divisions=16, width=3)

    yield arrange(
        'o-come-all-ye-faithful', 'O Come, All Ye Faithful', 'Adeste fideles', [4, 4], 104,
        'A verse and the full refrain in C major. Practise moving to a higher hand position.',
        'Count 1 2 3, then play the opening C5 on 4. The bass enters on the next 1.',
        'Start with your right thumb over G4 and finger 4 on C5. Move right for E5 and F5 in bar 3.',
        """
1. Play the pickup and bar 1. Use finger 4 twice on C5, then your thumb on G4 and finger 4 back on C5.
2. In bar 8 the right hand rests. Use that time to put your little finger over G5 for bar 9.
3. Start the refrain with the last note of bar 12. Listen for the three rising statements. Play each one a little louder.
4. Add one bass note on each downbeat. Let the final C in both hands ring for four beats.
""",
        'https://s9.imslp.org/files/imglnks/usimg/9/9a/IMSLP47928-PMLP101516-O_come_all_ye_faithful_-_%28Adeste_Fideles%29_Wade.pdf',
        ['C5|2|4|-',
         'C5 G4 C5|422|414|C3', 'D5 G4|44|51|G3', 'E5 D5 E5 F5|2222|4345|C3', 'E5 D5 C5|422|432|C3',
         'C5 B4 A4|422|321|F3', 'B4 C5 D5 E5|2222|2345|G3', 'B4 A4 G4|431|321|G3', 'G4 -|62|1-|G3',
         'G5 F5 E5|422|543|C3', 'F5 E5 D5|422|432|G3', 'E5 F5 D5 E5|2222|3423|C3', 'B4 G4 C5|422|314|G3',
         'C5 B4 C5 D5|2222|3234|C3', 'C5 G4 E5|422|315|C3', 'E5 D5 E5 F5|2222|4345|C3', 'E5 D5 E5|422|434|C3',
         'F5 E5 D5 C5|2222|5432|F3', 'B4 C5 F5|422|125|G3', 'E5 D5 C5|431|432|G3', 'C5|8|2|C3'],
        [('Opening', 4), ('Low phrase', 8), ('High phrase', 11), ('Refrain with lead-in', 20)], pickup=1)

    yield arrange(
        'joy-to-the-world', 'Joy to the World', 'Antioch · Lowell Mason', [2, 4], 95,
        'The C major scale from Lesson 7, descending with a new rhythm.',
        'Two beats per bar. Count 1 2. In the first bar, B starts on 2 and A comes just before the next 1.',
        'Start with right finger 5 on C5. Pass 3 over your thumb to play E4 in bar 3.',
        """
1. Play **C5 B A G F E D C4** evenly. Use the descending fingering from Lesson 7. Then listen to bars 1–4 and copy the longer and shorter notes.
2. Practise bar 8 alone. Play **C B A G** as four even notes. Count **1 and 2 and**.
3. At bar 16 play middle C with your thumb. Lift and move your hand to play C5 with your little finger. Practise that jump on its own before adding the bass.
""",
        'https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/PDF/Antioch-Joy_To_The_World.pdf',
        ['C5 B4 A4|431|543|C3', 'G4 F4|62|21|G3', 'E4 D4|44|32|G3', 'C4 G4|62|12|C3',
         'A4 A4|62|33|F3', 'B4 B4|62|44|G3', 'C5 C5|62|55|C3', 'C5 B4 A4 G4|2222|5432|C3',
         'G4 F4 E4 C5|3122|3215|C3', 'C5 B4 A4 G4|2222|5432|G3', 'G4 F4 E4 E4|3122|3213|C3',
         'E4 E4 E4 E4 F4|22211|33334|C3', 'G4 F4 E4|611|543|C3',
         'D4 D4 D4 D4 E4|22211|22223|G3', 'F4 E4 D4|611|432|F3',
         'C4 C5 A4|242|153|C3', 'G4 F4 E4 F4|3122|3214|C3', 'E4 D4|44|32|G3', 'C4|8|1|C3'],
        [('Descending scale', 4), ('Rising answer', 7), ('Two runs', 11), ('Repeated notes', 15), ('Octave jump', 19)],
        divisions=16)

    verse = ['A4 E5 E5 D5|2222|1554|A3', 'C5 B4 A4 G4|2222|4321|G3',
             'A4 B4 C5 D5|2222|1234|F3']
    yield arrange(
        'god-rest-ye-merry-gentlemen', 'God Rest Ye Merry, Gentlemen', 'Traditional English carol', [4, 4], 136,
        'A minor melody with a repeated opening and a refrain that reaches A5.',
        'Count 1 2 3, then start on beat 4. The left hand enters on beat 1.',
        'Put your right thumb on A4 and finger 5 on E5. Shift one key left for bar 2.',
        """
1. Play the first two A notes with your thumb, then play E5 with your little finger. Repeat E5 and step down to D5. Keep each note one beat long.
2. The first three bars come back in bars 5–7. In bar 8, count the held E and play it again on 4.
3. In bar 12, hold D for two beats. Play C on 3, then D on 4 to lead into the refrain.
4. In bar 15 hold A for two beats. Play C and B on **3 and**, then return to A on 4.
""",
        'https://openhymnal.org/Pdf/God_Rest_Ye_Merry_Gentlemen-God_Rest_Ye_Merry_Gentlemen.pdf',
        ['A4|2|1|-'] + verse + ['E5 A4|62|51|A3'] + verse + ['E5 E5|62|54|A3',
         'F5 D5 E5 F5|2222|4234|F3', 'G5 A5 E5 D5|2222|4521|G3', 'C5 A4 B4 C5|2222|3123|A3',
         'D5 C5 D5|422|323|F3', 'E5 F5 E5|422|454|A3', 'E5 D5 C5 B4|2222|5432|E3',
         'A4 C5 B4 A4|4112|1321|A3', 'D5 C5 D5|422|323|F3',
         'E5 F5 G5 A5|2222|2345|F3', 'E5 D5 C5 B4|2222|5432|E3', 'A4|8|1|A3'],
        [('Opening', 4), ('Repeat', 8), ('High phrase', 11), ('Refrain with lead-in', 19)], minor=True, pickup=1)

    def bells(low, high=False):
        motif = 'E5 D5 E5 C5|2112|5453|' if high else 'C5 B4 C5 A4|2112|3231|'
        return [motif + bass for bass in low.split()]

    line = 'A3 G3 F3 E3'
    run = ['E4 F#4 G#4 A4 B4 C5|111111|123123|E3', 'D5 E5 D5 C5|1122|4543|A3']
    yield arrange(
        'carol-of-the-bells', 'Carol of the Bells', 'Mykola Leontovych · Shchedryk', [3, 4], 144,
        'The four-note pattern, the higher melody, two rising runs and the closing echo.',
        'Count 1 2 and 3. Beat 2 has two shorter notes. Start the left hand in bar 5.',
        'Rest the right thumb on A4. Use fingers 3 2 3 1 for the opening pattern and 5 4 5 3 for the higher one.',
        """
1. Play just **C B C A**. Count **1 2 and 3**. After four bars, add one bass note on each 1. Keep the two short notes on beat 2 even.
2. At bar 17 keep your thumb near A and shift the tune up to E D E C. For bar 21 move your little finger up to A5.
3. In bars 25–26 start on E4. Play F sharp and G sharp on the black keys, then pass your thumb under to A. Repeat the run.
4. Play bars 33–35 an octave lower. Return to the opening position for the last bar and release the right hand on the **and** of 3.

This piano version follows one pass through **Shchedryk**, with a simplified bass line and a short echo ending.
""",
        'https://s9.imslp.org/files/imglnks/usimg/4/4f/IMSLP304704-PMLP308563-Leontovych-Shchedryk.pdf',
        bells('- - - -') + bells(line) * 3 + bells(line, True) +
        ['A5 A5 A5 G5 F5|21111|55543|F3', 'E5 E5 E5 D5 C5|21111|44432|A3',
         'D5 D5 D5 E5 D5|21111|33343|E3', 'A4 A4 A4 A4|2112|1111|A3'] + run * 2 +
        bells(line) + ['C4 B3 C4 A3|2112|3231|E3'] * 3 + ['C5 B4 C5 A4 -|21111|3231-|A3'],
        [('Right hand', 4), ('Bass enters', 8), ('Build up', 16), ('Higher bells', 20),
         ('High phrase', 24), ('Two runs', 28), ('Return', 32), ('Echo', 36)], minor=True, width=6)


def main():
    with tempfile.TemporaryDirectory(prefix='bunnykeys-carols-') as scratch:
        tmp = Path(scratch)
        spec = tmp / 'arrangement.json'
        for song in carols():
            spec.write_text(json.dumps(song))
            subprocess.run([sys.executable, ROOT/'scripts/build-local-song.py', spec,
                            '--directory', tmp], cwd=ROOT, check=True)

        # Install only after LilyPond, MIDI verification and score linking all succeed.
        entries = json.loads((tmp/'index.json').read_text())['songs']
        for song in entries:
            for file in (tmp/song['id']).iterdir():
                destination = OUT/'source' if file.suffix == '.ly' else OUT
                destination.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, destination/file.name)
        index = OUT.parent/'songs.json'
        catalogue = json.loads(index.read_text())
        ids = {song['id'] for song in entries}
        catalogue['songs'] = [s for s in catalogue['songs'] if s['id'] not in ids] + entries
        index.write_text(json.dumps(catalogue, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    main()
