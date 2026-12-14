"""Build the playable material for the second half of the course.

uv run --locked python scripts/build-repertoire.py
Each bar contains four written beats. The optional performed lengths affect
playback and timed MIDI targets, never the printed positions.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT / "content/course.json"


def keys(spec):
    """E41 = E4, thumb. Eb42 = E-flat 4, second finger."""
    result = []
    for key in spec.split():
        name, octave, finger = key[:-2], int(key[-2]), int(key[-1])
        midi = 12 * (octave + 1) + "C D EF G A B".index(name[0])
        if name.endswith("b"):
            midi -= 1
        if name.endswith("#"):
            midi += 1
        assert 48 <= midi <= 81 and 1 <= finger <= 5, key
        note = dict(midi=midi, finger=finger)
        if name.endswith("b"):
            note["flat"] = True
        result.append(note)
    assert len({n["finger"] for n in result}) == len(result)
    return result


def hit(r="", l="", beats=1, chord=None, play=None):
    e = dict(right=keys(r), left=keys(l), beats=beats)
    if chord:
        e["chord"] = chord
    if play is not None:
        e["playBeats"] = play
    return e


def line(notes, left=False, swing=False, unit=1):
    """A slash divides one pulse into two attacks. A dash is a rest."""
    events = []
    for group in notes.split():
        pair = group.split("/")
        for i, key in enumerate(pair):
            key = "" if key == "-" else key
            duration = unit * (2-i)/3 if swing and len(pair) == 2 else None
            events.append(hit("" if left else key, key if left else "", unit/len(pair), play=duration))
    return events


def study(code, title, instructions, bars, **options):
    events = []
    for i, bar in enumerate(bars, 1):
        assert sum(e["beats"] for e in bar) == 4, (title, i)
        assert abs(sum(e.get("playBeats", e["beats"]) for e in bar)-4) < 1e-8
        events.extend(bar)
    exercise = dict(title=title, events=events, **options)
    return dict(id=code, title=title, instructions=instructions, exercise=exercise)


def lesson(number, slug, studies, checks, minutes=35):
    main, *others = studies
    assert main["id"] == "main" and len({s["id"] for s in studies}) == len(studies)
    directory = ROOT/"content/lessons"
    filename = f"{number}-{slug}.md"
    assert (directory/filename).exists(), filename
    data = course["lessons"][number-1]
    assert data["id"] == number
    data.update(status="ready", file=filename, defaultView="notation", duration=minutes,
                exercise=main["exercise"], practiceInstructions=main["instructions"],
                studies=others, checkpoints=checks)


course = json.loads(COURSE.read_text())
# Split each seventh chord between a bass root and three upper voices.
voicing = {
    "C": ("C41 E43 G45", "C35"), "C7": ("E41 G43 Bb45", "C35"),
    "F7": ("Eb41 A43 C55", "F32"), "G7": ("D41 F42 B45", "G31"),
    "Cmaj7": ("E41 G43 B45", "C35"), "Cm7": ("Eb41 G43 Bb45", "C35"),
    "Dm7": ("D41 F42 C55", "D34"),
}


def change(symbol, mode="rest"):
    right, left = voicing[symbol]
    if mode == "split":
        return [hit(l=left, beats=2, chord=symbol), hit(right, beats=2)]
    if mode == "twice":
        return [hit(right, left, 2, symbol), hit(right, left, 2)]
    if mode == "hold":
        return [hit(right, left, 4, symbol)]
    return [hit(right, left, 2, symbol), hit(beats=2)]


def changes(symbols, mode="rest"):
    return [change(c, mode) for c in symbols.split()]


lesson(13, "dominant-sevenths", [
    study("main", "A · Three seventh chords",
          "Start with fingers 5, 2 and 1 over the left-hand roots C3, F3 and G3. Press both hands together on beat 1 and lift on 3. Use the two silent beats to find the next right-hand shape.",
          changes("C7 C7 F7 C7 G7 F7 C7 C")),
    study("compare", "B · Hear the seventh",
          "Compare the first two chords with the same C in the bass. Listen for the new top note. In the last two bars hear how the B in G7 leads up to C when the harmony returns home.",
          changes("C C7 G7 C")),
    study("split", "C · Bass then chord",
          "Play the root on 1, release it on 3 and answer with the right hand for two beats. On the way back from F7 to C7, listen for E-flat moving up one key to E natural.",
          changes("C7 F7 C7 G7", "split")),
], ["I can find B♭ and E♭ and name the four notes of C7.",
    "I can change between C7, F7 and G7 without pausing before beat 1.",
    "I can hear the change from G7 to C."])

blues = "C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7".split()
fifths = {"C7": ("C35","G31"), "F7": ("F35","C41"), "G7": ("G35","D41")}


def shuffle_bar(symbol):
    root, fifth = fifths[symbol]
    shape = voicing[symbol][0]
    return [hit(l=root, chord=symbol), hit(shape), hit(l=fifth), hit(shape)]


lesson(14, "blues-form", [
    study("main", "A · Twelve bars with a turnaround",
          "Play bass on 1 and 3, then the right hand on 2 and 4. Count the bars in groups of four. After the last G7, go straight back to C7. Use the separate ending for the last time through.",
          [shuffle_bar(c) for c in blues]),
    study("bass", "B · Root and fifth",
          "Use left 5 and 1 on each pair. The right hand rests. Play the root on 1 and the fifth on 3, leaving 2 and 4 empty. Move the entire hand between pairs without stretching.",
          [[hit(l=a,chord=c),hit(),hit(l=b),hit()] for c in ["C7","F7","G7","C7"] for a,b in [fifths[c]]]),
    study("finish", "C · Final four bars",
          "Use this ending instead of bars 9 to 12 the last time through. Keep the two hands alternating until the final bar. Land together on C and hold it while you count all four beats.",
          [shuffle_bar(c) for c in blues[8:11]] + changes("C","hold")),
], ["I can point to the changes in bars 5, 7, 9 and 10.",
    "I can keep the pulse through the jump from G7 to F7.",
    "I can loop with G7 or stop on C at the end of bar 12."])

swing = {"description": "Swing the eighths. The demo plays each pair long then short."}
swing_line = ["C41/Eb42 F43/G45 G45 -", "F43/Eb42 C41 - -",
              "C41/Eb42 F43/G45 G45 -", "G45/F43 Eb42 C41 -",
              "F43/F43 G45/F43 Eb42 -", "C41/Eb42 F43 G45 -",
              "G45/F43 Eb42/C41 Eb42 -", "C41 - - -"]
lesson(15, "swing", [
    study("main", "A · Swing and space",
          "Keep your thumb on C4 and little finger on G4. Tap a steady beat while you wait for each short note. Listen for the rests in bars 2 and 8. Leave them empty even if you are playing slowly.",
          [line(s, swing=True) for s in swing_line], **swing),
    *[study(code, title,
            "Tap four even beats. Play the first bar on E4 with your middle finger and the next one on C, E and G. Compare B and C at the same tempo. The written rhythm stays the same in both.",
            [line(s, swing=swung) for s in ["E43/E43 E43/E43 E43/E43 E43/E43", "C41/E43 G45/E43 C41 -"]],
            description=description)
      for code,title,swung,description in [("even","B · Straight eighths",False,"Play equal eighths."),
                                            ("long-short","C · Swung eighths",True,swing["description"])]],
], ["I can play straight and swung pairs at the same beat speed.",
    "My next beat lands on time after a short eighth note.",
    "I leave the rests in the answer empty."], 30)

calls = ["C41/Eb42 F43 G45 -", "F43/Eb42 C41 - -", "C41/Eb42 F43 G45 -", "G45/F43 Eb42 C41 -",
         "F43/G45 F43 Eb42 -", "C41/Eb42 F43 - -", "C41/Eb42 F43 G45 -", "G45/F43 Eb42 C41 -",
         "G45/F43 Eb42 F43 -", "F43/Eb42 C41 - -", "C41/Eb42 F43/Eb42 C41 -", "C41 - - -"]


def chorus(gaps):
    bars = []
    for i, s in enumerate(calls):
        bar = line(s if not (gaps and i%2) else "- - - -", swing=True)
        chord = blues[i] if i<11 else "C"
        bar[0].update(chord=chord, left=keys(voicing[chord][1]))
        bars.append(bar)
    return bars


lesson(16, "improvisation", [
    study("main", "A · A blues chorus",
          "Learn the first two right-hand bars. Notice where the opening returns and where its answer changes. The left hand touches one root per bar. Use the answer gaps in B to try your own ideas.",
          chorus(False), **swing),
    study("gaps", "B · Your turn in the even bars",
          "Wait through four clicks. Listen on odd bars and play a one-bar answer on even bars, over the bass note. Choose C4, E-flat 4, F4 or G4. Leave beat 4 silent so you can hear the next call.",
          chorus(True), countIn=True, **swing),
    study("colour", "C · Add two colours",
          "Use a separate upper position for G4, B-flat 4 and C5. Return to the lower position during the rest. In bar 3 compare the black key between F and G with its two neighbours.",
          [line(s, swing=True) for s in ["C41 Eb42 F43 G45","G41 Bb43 C55 -","F43 Gb44 G45 -","G45 F43 Eb42 C41"]], **swing),
], ["I can recognise the same short idea when it returns.",
    "I can answer in the empty bars and leave time for the next call.",
    "I can finish a twelve-bar chorus on C."])

lesson(17, "jazz-chords", [
    study("main", "A · Three sounds over C",
          "Play the same bass C for every chord. Change just the top note for Cmaj7 to C7. Then change just the bottom right-hand note for C7 to Cm7. Follow the symbols back in the other direction.",
          changes("Cmaj7 C7 Cm7 C7 Cmaj7 C7 Cm7 Cmaj7")),
    study("seventh", "B · Move the seventh",
          "Use left 5 for C3 and right 1 and 5 for E4 and the upper note. Keep the thumb on E. Compare the sound of B natural and B-flat against the same bass note. Lift both hands between attacks.",
          [[hit(r,"C35",2,c),hit(beats=2)] for r,c in [("E41 B45","Cmaj7"),("E41 Bb45","C7")]*2]),
    study("third", "C · Move the third",
          "Play C3 with left 5. Right 5 returns to B-flat each time while the thumb changes between E and E-flat. Keep the bottom two notes quiet enough to hear the top note stay the same.",
          [[hit(r,"C35",2,c),hit(beats=2)] for r,c in [("E41 Bb45","C7"),("Eb41 Bb45","Cm7")]*2]),
], ["I can spell Cmaj7, C7 and Cm7.",
    "I can change one note to turn C7 into either of the other chords.",
    "I can tell whether it was the third or the seventh that moved."])

cadence = "Dm7 G7 Cmaj7 Cmaj7"
guides = {"Dm7":"F41 C55", "G7":"F41 B45", "Cmaj7":"E41 B45"}
lesson(18, "two-five-one", [
    study("main", "A · A two-five-one in C",
          "Use the left-hand roots D, G and C. Keep F in the first two shapes and B in the next two. Play once per bar to start, then play twice per bar on the repeat. Listen for both hands arriving together.",
          changes(cadence) + changes(cadence,"twice")),
    study("pair", "B · Guide tones",
          "Play just two notes with right 1 and 5. Let the little finger move from C to B while the thumb stays on F. Next leave 5 on B while the thumb moves to E. Re-strike both keys on every downbeat.",
          [[hit(guides[c],beats=2,chord=c),hit(beats=2)] for c in cadence.split()]),
    study("roots", "C · Roots and pairs",
          "Add one bass note to each right-hand pair. Let finger 4 play D3, thumb play G3 and finger 5 play C3. Hold the three-note sound for two beats and prepare the next shape during the rest.",
          [[hit(guides[c],voicing[c][1],2,c),hit(beats=2)] for c in cadence.split()]),
], ["I can find degrees 2, 5 and 1 in C major.",
    "I can play F–C, F–B and E–B above the correct roots.",
    "I can play the eight bars without pausing before the change of rhythm."])

tune = ["F42 A44 G43 F42", "G43 B45 A44 G43", "E41 G43 B45 G43", "E41 G43 E41 -",
        "F42 A44 F42 E41", "G43 F42 E41 D41", "E43 D42 C41 D42", "C41 - - -"]
symbols = (cadence + " " + cadence).split()


def lead_sheet(style):
    bars = []
    for c, s in zip(symbols, tune):
        bar = line(s)
        bar[0]["chord"] = c
        if style != "melody":
            bar[0]["left"] = keys(voicing[c][1])
        if style == "two":
            bar[2]["left"] = keys(voicing[c][1])
        bars.append(bar)
    return bars


lesson(19, "lead-sheets", [
    study("main", "A · Lead sheet in C",
          "Read the right-hand melody first. The symbols above the staff name the harmony. In a second pass add one short left-hand root on the first beat of each bar. Use B to check that version.",
          lead_sheet("melody")),
    study("roots", "B · One bass note",
          "Play each left-hand root on beat 1 and lift on 2. Check bars 6 and 7 separately. After playing D4 with your thumb, reposition so finger 3 takes E4 and the thumb can reach C4.",
          lead_sheet("one")),
    study("pulse", "C · Two bass notes",
          "Keep the melody unchanged and repeat the bass on beat 3. Count through the last bar even though the melody has finished. Decide which bass version gives you more room to phrase the tune.",
          lead_sheet("two")),
], ["I can follow a melody while reading chord symbols.",
    "I can choose the correct bass root from each symbol.",
    "I can play the same tune with two different accompaniments."])

# Original short classical-style piece. Both hands move together in quarters.
classical = [
    ("E43 G45 F44 E43","C35 G31 E33 G31"),
    ("D42 F44 E43 D42","D34 G31 D34 G31"),
    ("C41 E43 G45 E43","C35 G31 E33 G31"),
    ("F44 E43 D42 -","D34 G31 D34 -"),
    ("E43 G45 F44 E43","C35 G31 E33 G31"),
    ("F44 G45 F44 D42","D34 G31 D34 G31"),
    ("E43 D42 C41 D42","C35 G31 E33 G31"),
    ("C41 - - -","C35 - - -"),
]


def together(right, left):
    return [hit(r.strip("-"), l.strip("-")) for r,l in zip(right.split(),left.split(),strict=True)]


lesson(20, "classical-study", [
    study("main", "A · Question and reply",
          "Read each four-bar phrase separately. In the first phrase the melody pauses on D. In the second it comes home to C. Bring out the right-hand line and listen for a much softer left hand.",
          [together(*p) for p in classical]),
    study("bass", "B · Broken bass",
          "Set left 5 on C3, 4 on D3, 3 on E3 and 1 on G3. Start with one cycle of low, high, middle, high. In the next bar the low note changes to D3 and alternates with the same thumb.",
          [line(l,left=True) for _,l in classical[:4]]),
    study("close", "C · Two endings",
          "Play the last two bars of the question, then the last two bars of the answer. Count each rest out loud and notice how the second ending sounds more settled. Play the closing C softly.",
          [together(*classical[i]) for i in [2,3,6,7]]),
], ["I can play the broken bass without moving my whole hand.",
    "I can hear the difference between the two endings.",
    "I can play all eight bars with a softer accompaniment."])

pop = {
    "C": ("C41 E43 G45","C35"), "Am": ("C41 E43 A45","A31"),
    "F": ("C41 F43 A45","F32"), "G": ("B31 D42 G45","G31")
}


def pop_bar(c, pattern):
    r, l = pop[c]
    result = [hit(r.split()[i], l if j == 0 else "") for j,i in enumerate(pattern)]
    result[0]["chord"] = c
    return result


loop = ["C","Am","F","G"]
lesson(21, "pop-pattern", [
    study("main", "A · Broken chords over roots",
          "Play the lower, middle, upper and middle keys in each right-hand shape. Add a short bass note on beat 1. In bar 5 keep the same chord order but swap to low, high, middle, high.",
          [pop_bar(c,pattern) for pattern in [(0,1,2,1),(0,2,1,2)] for c in loop]),
    study("blocks", "B · Four shapes",
          "Play the four chords as blocks. Use the two beats of silence to move the left hand from C to A, then back to F and G. Keep your right thumb on C for the first three shapes.",
          [[hit(r,l,2,c),hit(beats=2)] for c in loop for r,l in [pop[c]]]),
    study("turn", "C · Back to C",
          "Practise the join from F and G back to C. Listen for the move from B3 up to C4 at the bottom of the right-hand shapes. Leave room to shift the left hand back to C3.",
          [pop_bar(c,(0,1,2,1)) for c in ["F","G","C","C"]]),
], ["I can change between the four shapes as blocks.",
    "I can keep the pulse while I change the order of the notes.",
    "I can return to C after G without a gap."])

# Each pair of eighths shares a beat. Keep the first half for the bass.
def offbeat(c, melody):
    bass = pop[c][1]
    result = []
    for i, key in enumerate(melody.split()):
        result.extend([hit(l=bass, beats=.5, chord=c if not i else None),
                       hit(key if key != "-" else "", beats=.5)])
    return result


rhythm = ["E43 E43 G45 -","E43 E43 C41 -","F44 F44 C41 -","D42 G45 D42 -",
          "G45 E43 - G45","E43 C41 - E43","F44 C41 - F44","D42 D42 - -"]
lesson(22, "backing-track", [
    study("main", "A · Play between the beats",
          "Listen to the bass and fit the right hand halfway between its notes. The first phrase leaves the last offbeat empty. In the second phrase, count the gap on 3 and come back on the last offbeat.",
          [offbeat(c,s) for c,s in zip(loop*2,rhythm)], countIn=True),
    study("track", "B · Bass backing track",
          "After four clicks the bass plays C, A, F and G, one bar on each. Play the right hand from A over these eight bars. If you lose your place, wait for the return of C at the start of bar 5.",
          [[hit(l=pop[c][1],chord=c if i==0 else None) for i in range(4)] for c in loop*2], countIn=True),
    study("pulse", "C · One key on the offbeats",
          "Use right 3 on E4 for every offbeat. Tap your foot with each bass note. Start with the bass alone, then add the E exactly between each pair of bass attacks. Keep counting through bar 2.",
          [offbeat("C","E43 E43 E43 E43") for _ in range(2)], countIn=True),
], ["I can enter after a four-beat count-in.",
    "I can place the right hand halfway between bass attacks.",
    "I can recover at the next bar without restarting the backing track."])

lesson(23, "synthesizer", [
    study("main", "A · A familiar melody",
          "Play the first four bars of Question and reply. Compare the attack and brightness of the same line at the same speed. Use the synth controls on the guided step to change one sound setting at a time.",
          [line(r) for r,_ in classical[:4]], synth=True),
    study("hold", "B · Long notes",
          "Play the same C, E and G with a short attack, then a slow one. Hold each key for two beats. Listen through the space after you lift your fingers. Compare that with a quicker passage.",
          [[hit(k,beats=2),hit(beats=2)] for k in ["C41","E43","G45","C41"]], synth=True),
    study("pad", "C · A chord pad",
          "Play the four shapes as whole notes, releasing each just before the new chord. Start with a low cutoff and raise it. Listen to the high frequencies change without altering the notes.",
          [[hit(pop[c][0],beats=4,chord=c)] for c in loop], synth=True),
], ["I can distinguish a slow attack from a soft note.",
    "I can darken a chord by lowering the filter cutoff.",
    "I can choose a sound that keeps a short melody clear."], 30)

# Independent preparatory studies only. The two personal scores stay local.
lesson(24, "roses", [
    study("main", "A · Bass shifts and chord attacks",
          "Use a low E3 and D3 with left 4 and 5. C3 is the lowest key needed for this drill. Place the right hand over E minor, then D major. Practise each hand before playing them together.",
          [together(r,l) for r,l in [("E41 - G43 -","E34 B31 E34 B31"),
                                    ("D41 - F#43 -","D35 A32 D35 A32")]] +
          [[hit(r,l),hit(l=fifth),hit(r,l),hit(l=fifth)] for r,l,fifth in [
              ("E41 G43 B45","E34","B31"), ("D41 F#43 A45","D35","A32")]], keySignature="G"),
    study("subdivide", "B · Straight and swung sixteenths",
          "Count four equal subdivisions per beat for bar 1. In bar 2 keep the first and third subdivisions fixed and delay the other two. Start on one E4 with the right middle finger and a slow pulse.",
          [line("E43/E43 E43/E43 E43/E43 E43/E43 E43/E43 E43/E43 E43/E43 E43/E43",swing=i==1,unit=.5)
           for i in range(2)], description="Bar 1 straight. Bar 2 swung."),
    study("link", "C · Shift to the upper register",
          "Start with fingers 1, 2 and 4 over D4, E4 and G4. Use the rest to move your hand one octave higher. Keep the wrist free, look at the new D before moving, then repeat the shape.",
          [line(s) for s in ["D41 E42 G44 -","D51 E52 G54 -","G54 E52 D51 -","G44 E42 D41 -"]]),
], ["I can separate the two hands in a short section of the verse.",
    "I can count the delayed sixteenths and keep the beat steady.",
    "I can join two bars of the chorus and isolate a difficult move in the intro."], 45)

COURSE.write_text(json.dumps(course, ensure_ascii=False, indent=2) + "\n")
