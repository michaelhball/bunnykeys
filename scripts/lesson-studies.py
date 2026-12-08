"""Original supplementary studies for lessons 5–12; called by build-lessons.py.
Keep music, instructions and difficulty together. No downloaded arrangements.
"""
from copy import deepcopy

def study(number, id, title, events, instructions, key='C'):
    assert sum(e['beats'] for e in events) % 4 == 0, (number, id)
    exercise=dict(title=title,events=events,keySignature=key,description='4/4: four quarter-note beats per bar. Choose a comfortable tempo; the written rhythm stays the same.')
    course['lessons'][number-1].setdefault('studies',[]).append(dict(id=id,title=title,exercise=exercise,instructions=instructions.strip()))

def tune(bars, fingers=None, bass=False, bass_beats=(0,)):
    result=[]
    for bar in bars:
        for beat, n in enumerate(bar):
            handfinger=(fingers or {60:1,62:2,64:3,65:4,67:5})[n]
            result.append(event([n],[48] if bass and beat in bass_beats else [],rf=[handfinger],lf=[5]))
    return result

def accompaniment(order, compact=False, broken=False, staggered=False):
    result=[]
    for name in order:
        pitches,bass=chords[name]
        if not compact:pitches=root_chords[name]
        if broken:
            for i,j in enumerate([0,1,2,1]):result.append(event([pitches[j]],[bass] if i in (0,2) else [],rf=[[1,3,5][j]],lf=[5]))
        elif staggered:
            for i in range(4):result.append(event(pitches,[bass] if i in (0,2) else [],rf=[1,3,5],lf=[5]))
        else:
            for _ in range(2):result.append(event(pitches,[bass],2,[1,3,5],[5]))
    return result

for item in course['lessons']:
    if 5<=item['id']<=12:
        item['studies']=[]
        item['duration']=35
        item['practiceInstructions']=''
        item['sessionNote']='About 30–40 minutes of material; split across sessions as needed.'

main_titles={5:'A · Melody with a bass note',6:'A · Eight-bar study',7:'A · C-major scale and melody',8:'A · C and Am: chord changes',9:'A · C–Am–F–G accompaniment',10:'A · Sixteen bars with compact chords',11:'A · Ode to Joy opening',12:'A · Find the phrase in C'}
main_steps={
5:'''1. Right thumb on C4; fingers 2 and 3 over D4 and E4. Left little finger 5 on C3.
2. Play the right hand once on its own. Then play just both hands' first notes together, and release.
3. Play the two bars together: left C on each beat 1, release it on beat 2 while the right hand continues.
4. Check the join with right E–D–E–D over counts 3–4–1–2. Add left C only on 1. Then select B for a different coordination task.''',
6:'''1. Right fingers 1–5 over C4–G4; left little finger on C3. Read the first two bars before listening.
2. Play bars 1–2 with the right hand, then add left C on beat 1 of each bar. Release the left key on beat 2.
3. Learn bars 3–4, 5–6 and 7–8 separately. For each join, play the last two notes of one group into the first two notes of the next.
4. Play the eight bars, then start directly at bar 5. If that start is uncertain, read bar 5 before another full attempt.''',
7:'''1. Right thumb on C4. Ascend 1–2–3–1–2–3–4–5; descend 5–4–3–2–1–3–2–1. Left hand rests.
2. Bars 1–4 are the scale; play the top C twice as written. Practise E–F slowly before joining the whole ascent.
3. Bars 5–12 form the melody. Learn bars 5–8, then 9–12. Before bar 10, move the hand to put thumb on F4 for F–A–C5.
4. Play from bar 8 into bar 10 without shortening the half note. Use B to work on the crossing, then C or D for new music.''',
8:'''1. Right-hand C major: C4–E4–G4 with 1–3–5. A minor: A3–C4–E4 with 1–3–5. Left hand rests.
2. Sound each chord on count 1, hold through 2, release on 3 and use counts 3–4 to prepare the next shape.
3. Learn bars 1–4: C, C, Am, Am. Then bars 5–8: C, Am, Am, C. Check that the three notes start together.
4. After one accurate full reading, select B to turn the same chords into a moving accompaniment.''',
9:'''1. Right fingers 1–3–5 play the four root-position shapes in the table below. Left finger 5 moves to each bass root.
2. Read C–Am–F–G with the right hand first. Add one bass note and chord together on 1 and again on 3; hold each for two beats.
3. Practise Am→F over beats 3–4–1–2, then G→C over the same counts. Look toward the next shape before moving.
4. Play both four-bar cycles. Select B if the bass jumps are uncertain, or C for the broken-chord version.''',
10:'''1. Right hand: C–E–G, C–E–A, C–F–A, B–D–G. Use 1–3–5, moving the whole hand slightly. Left hand uses the bass roots from Lesson 9.
2. Play bars 1–4 without bass, then add bass and chord together on counts 1 and 3.
3. Bars 5–12 repeat that loop. The ending in bars 13–16 is C–F–G–C. Practise the join from bar 12 into 13.
4. Compare the distance your right hand travels with Lesson 9. Then select C to hear the compact shapes as broken chords.''',
11:'''1. Right fingers 1–5 over C4–G4; start on E4 with finger 3. Left hand rests.
2. Read bars 1–3 as quarter notes. In bar 4, play E on 1, short D on 2 &, then D on 3 and hold through 4.
3. Bars 5–7 repeat the opening; bar 8 ends D–C–C with that same dotted rhythm. Read the changed ending.
4. Join bars 3–5, then play the whole eight-bar theme. Select B for counted rhythm practice or C for a new melody.''',
12:'''1. Right thumb on C4; fingers 2–5 over D4–G4. The first note is E4 with finger 3. Left hand rests.
2. Listen to the first two bars without watching the keys. Try them from memory or by ear, then check the score.
3. Play the eight-bar theme, including the dotted rhythm learned in Lesson 11.
4. Select B and move your hand to G4–D5. Compare the two versions: the starting note changes from E4 to B4, while the finger pattern and rhythm stay the same.'''
}
for n in range(5,13):
    item=course['lessons'][n-1];item['exercise']['title']=main_titles[n];item['practiceInstructions']=main_steps[n]

# 5: remain within C, D, E in each hand; new parts, not a longer loop.
echo=[]
for r,l in [([60,62],[52,50]),([64,62],[50,48]),([60,64],[52,48]),([62,60],[50,48])]:
    echo+=melody(r,[{60:1,62:2,64:3}[n] for n in r])
    echo+=[event(left=[n],lf=[{48:5,50:4,52:3}[n]]) for n in l]
study(5,'answer','B · One hand answers the other',echo,'''1. Keep the same C positions. The right hand plays counts 1–2; the left hand answers on 3–4. The other hand rests.
2. First bar: right C4–D4, then left E3–D3. Second bar: right E4–D4, then left D3–C3. Read the remaining answers from the score.
3. Count all four beats aloud. Practise the handover from count 2 to 3 without adding a pause.
4. Play all four bars. Then play bars 3–4 first to check that you can read the later answers independently.''')
basschange=[]
for bar in [[60,62,64,62],[64,62,60,62],[60,64,62,64],[64,62,60,60]]:
    for i,n in enumerate(bar):basschange.append(event([n],[48 if i==0 else 52] if i in (0,2) else [],rf=[{60:1,62:2,64:3}[n]],lf=[5 if i==0 else 3]))
study(5,'two-bass-notes','C · Bass notes on 1 and 3',basschange,'''1. Right fingers stay on C4, D4 and E4. Left finger 5 is on C3 and finger 3 on E3.
2. Play only the left hand: C3 on 1, release on 2; E3 on 3, release on 4. Each note lasts one beat.
3. Add the right hand for one bar. Say “both, right, both, right” over the four counts.
4. Join the four bars. If a bass note makes the melody hesitate, isolate those two beats, then play the bar before that join as well.''')
study(5,'short-piece','D · Eight-bar question and answer',tune([[60,62,64,62],[64,64,62,60],[62,64,62,62],[64,62,60,60],[60,64,64,62],[62,60,62,64],[64,62,64,62],[62,60,60,60]],bass=True),'''1. Same positions as A. The left C3 sounds only on beat 1, then rests for three beats.
2. Read bars 1–2, then 3–4. Play the last two notes of bar 2 into the first two of bar 3 before joining the four-bar phrase.
3. Learn the different answer in bars 5–8. Circle the first note that differs from bars 1–4 in your mind before playing it.
4. Play the complete piece. On a second pass, make the left hand quieter while keeping the right-hand rhythm unchanged. Log the bar where coordination first became uncertain.''')
# 6: steps, skips and rhythmic variants remain in the five-note position.
study(6,'steps-skips','B · Steps and skips',tune([[60,62,64,65],[67,65,64,62],[60,64,62,65],[64,67,65,60]]),'''1. Right fingers 1–5 stay over C4–G4; the left hand rests. All notes last one beat.
2. Bars 1–2 mostly move by step. Say each letter before playing its key.
3. Bars 3–4 add skips. Read the destination note before moving, especially F4→C4 at the end.
4. Play the last two notes of bar 2 into the first two of bar 3. Then read all four bars without watching the keyboard continuously.''')
study(6,'long-notes','C · Melody with longer endings',sum([melody(ns,[{60:1,62:2,64:3,65:4,67:5}[n] for n in ns],ds) for ns,ds in [([60,62,64],[1,1,2]),([65,64,62],[1,1,2]),([64,65,67],[1,1,2]),([65,64,60],[1,1,2]),([67,65,64],[1,1,2]),([62,64,65],[1,1,2]),([64,62,62],[1,1,2]),([62,60,60],[1,1,2])]],[]),'''1. Use the same right-hand five-note position. The left hand rests.
2. Each bar has two quarter notes followed by one half note: play on 1, 2 and 3; keep holding on 4.
3. Learn bars 1–4, then the new answer in bars 5–8. Do not strike a held note again on count 4.
4. Join bars 4–5 by including the full half note before the next G. Compare this slower rhythm with the quarter-note movement in A.''')
study(6,'bass-variation','D · New tune with two bass entries',tune([[60,64,67,64],[65,64,62,60],[62,64,65,62],[64,62,60,60],[67,65,64,67],[65,64,62,65],[64,62,65,64],[62,60,60,60]],bass=True,bass_beats=(0,2)),'''1. Right hand stays C4–G4. Left finger 5 plays C3 on 1 and 3; release it on 2 and 4.
2. Read the right hand alone for bars 1–2. Add the bass on those two beats, keeping its sound quieter.
3. Learn bars 3–4 and 5–8 separately. Practise the join from bar 4's final C to bar 5's G.
4. Play all eight bars. Compare how two bass entries change the feel from A's single entry. Choose one bar for another attempt, naming the exact problem first.''')
# 7: moving beyond one five-finger position.
study(7,'crossing','B · Crossings in short phrases',sum([melody(ns,fs) for ns,fs in [([62,64,65,67],[2,3,1,2]),([67,65,64,62],[2,1,3,2]),([60,62,64,65],[1,2,3,1]),([65,64,62,60],[1,3,2,1])]],[]),'''1. Right hand only. Start D4 with finger 2. In bars 1 and 3, move thumb 1 to F after finger 3 plays E.
2. Descending in bars 2 and 4, move finger 3 to E after thumb 1 plays F. Let the whole hand travel; do not pin the thumb down.
3. Practise E–F–G, then G–F–E, without a click. Add one surrounding note on each side when those movements feel comfortable.
4. Read the four bars evenly. Stop after a clean pass and test the crossing inside A's melody rather than drilling it indefinitely.''')
triadline=[]
for ns in [[60,64,67],[65,69,72],[60,64,67],[67,64,60],[65,69,72],[72,69,65],[60,64,67],[64,62,60]]:triadline+=melody(ns,[1,3,5] if ns[0]<ns[-1] else ([3,2,1] if ns==[64,62,60] else [5,3,1]),[1,1,2])
study(7,'broken-shapes','C · Two positions, one melody',triadline,'''1. Right hand only. C4–E4–G4 uses fingers 1–3–5. F4–A4–C5 uses 1–3–5 after moving the whole hand right.
2. Each bar has two quarter notes and a half note. Keep the final note sounding through count 4; release before changing position.
3. Read bars 1–4, then 5–8. The descending versions reverse the finger order. Bar 8 ends E4–D4–C4 with 3–2–1.
4. Practise the last note of bar 1 into bar 2, then bar 6 into bar 7. Check that you shift position instead of stretching from a fixed thumb.''')
new7=[]
for ns,fs in [([60,64,62,65],[1,3,2,4]),([67,69,71,72],[1,2,3,4]),([72,69,67,65],[5,3,2,1]),([64,62,60,60],[3,2,1,1]),([65,69,67,72],[1,3,2,5]),([71,69,67,65],[4,3,2,1]),([64,65,64,62],[3,4,3,2]),([60,64,62,60],[1,3,2,1])]:new7+=melody(ns,fs)
study(7,'reading-piece','D · Eight-bar reading piece',new7,'''1. Right hand only. Read one bar at a time; all notes are quarter notes. Use Show fingering for planning, then hide it for reading.
2. Start with thumb on C4. Before bar 2, move thumb to G4 for G–A–B–C5. Before bar 3, use finger 5 on C5 to come down C–A–G–F.
3. Bars 5–6 use the F4–C5 area; return toward C4 in bars 7–8. Mark each hand move mentally before attempting the join.
4. Play bars 1–4 and 5–8 as separate phrases, then join them. After a break, try starting at bar 5 without replaying the opening.''')
# 8: use the same two chords in genuinely different rhythms and melodies.
broken8=[]
for name in ['C','Am','C','Am','Am','C','Am','C']:
    ns=root_chords[name];broken8+=melody([ns[i] for i in [0,1,2,1]],[1,3,5,3])
study(8,'broken','B · Broken-chord accompaniment',broken8,'''1. Right hand only. C major plays C4–E4–G4–E4; A minor plays A3–C4–E4–C4. Use fingers 1–3–5–3, one note per beat.
2. Read the chord order from the score. Bars 1–4 alternate C and Am; bars 5–8 begin with Am.
3. Practise each shape alone, then join the last E4 of bar 1 to the A3 at bar 2. Move the whole hand left.
4. Play all eight bars. Compare this moving pattern with A's block chords: the chord notes are unchanged, but they sound one at a time.''')
pulse8=[]
for name in ['C','Am','C','Am','Am','C','Am','C']:
    pulse8 += [event(root_chords[name],beats=d,rf=[1,3,5]) for d in [1,1,2]]
study(8,'rhythm','C · Chords in a new rhythm',pulse8,'''1. Use the same two right-hand shapes; left hand rests. Each bar has chord attacks on 1, 2 and 3.
2. Hold the third chord through count 4. Do not add a fourth attack. Release before changing to the next shape.
3. Count one bar without playing, then add C. Add Am only when the rhythm is clear.
4. Play bars 1–4 and 5–8. Listen for all three notes arriving together at each attack, particularly immediately after a move.''')
phrase8=[]
for ns,fs in [([60,64,67],[1,3,5]),([67,64,60],[5,3,1]),([57,60,64],[1,3,5]),([64,60,57],[5,3,1]),([60,67,64],[1,5,3]),([57,64,60],[1,5,3]),([57,60,64],[1,3,5]),([67,64,60],[5,3,1])]:phrase8+=melody(ns,fs,[1,1,2])
study(8,'melody','D · Melody made from the two chords',phrase8,'''1. Right hand only. Use the C4–E4–G4 or A3–C4–E4 shape that fits each bar. The notes are now ordered as a melody.
2. Play the first two notes on counts 1 and 2, then hold the third through counts 3–4.
3. Learn bars 1–4 first. Bars 5–8 rearrange the notes; read the skips rather than assuming the same rising pattern.
4. Join the eight bars. Then play C major and A minor as block chords once each and hear how the melody's notes fit those shapes.''')
# 9: bass preparation, arpeggiation and a distinct longer progression.
bass9=[]
for n in [48,45,41,43]:bass9 += [event(left=[n],beats=2,lf=[5]),event(left=[n],beats=2,lf=[5])]
study(9,'bass-route','B · Bass route',bass9,'''1. Left hand only. Move little finger 5 between C3, A2, F2 and G2. Locate all four before playing.
2. Each note sounds on 1 and 3, lasting two beats each time. Release before moving; look toward the next key.
3. Practise the last G2 into the first C3, then the A2→F2 move. Use the bass-clef landmarks below to read the destination.
4. Return to A and add the right-hand chords for just one four-bar cycle. Keep the bass quieter than the chords.''')
study(9,'broken','C · Broken chords with bass',accompaniment(['C','Am','F','G']*2,broken=True),'''1. Right hand plays the root, middle, top, middle note of each shape: for C, C4–E4–G4–E4 with 1–3–5–3. Each is one beat.
2. Left hand plays the matching root on 1 and 3 for one beat, releasing on 2 and 4. This differs from A's two-beat bass notes.
3. Learn the right-hand shapes alone, then combine one bar at a time. Both hands start together on 1 and 3.
4. Join bars 4–5, then the full eight bars. Listen for a steady quarter-note line above the two bass entries.''')
study(9,'long-accompaniment','D · Sixteen-bar accompaniment',accompaniment(['C','F','C','G','Am','F','G','C','Am','F','C','G','C','Am','G','C']),'''1. Use the same root-position shapes and bass notes. Play both hands on 1 and 3, holding each for two beats.
2. Learn the first phrase: C–F–C–G. Then the answer: Am–F–G–C. The chord order is different from A.
3. Read bars 9–12 (Am–F–C–G), then 13–16 (C–Am–G–C). Rehearse bars 8–9 and 12–13 as overlapping joins.
4. Play the whole accompaniment once. On another pass, make bars 9–12 quieter, then return to the earlier level for the ending. Keep the tempo unchanged.''')
# A complete blues form using only the chords and rhythms already taught in 9.
blues_order=['C']*4+['F']*2+['C']*2+['G','F','C','C']
study(9,'first-blues','E · First 12-bar blues',accompaniment(blues_order),'''1. Right hand 1–3–5 plays C4–E4–G4, F4–A4–C5 or G4–B4–D5. Left finger 5 moves to C3, F2 or G2. Leave Am out.
2. Play the right hand alone on counts 1 and 3, holding each chord for two beats. Read C–C–C–C, then F–F–C–C, then G–F–C–C. Each chord name is one complete bar.
3. Add the left root on the same attacks. Learn the three four-bar groups, then overlap bars 4–5 and 8–10 so the changes do not interrupt the pulse.
4. Play all twelve bars slowly. One trip through this form is one chorus. Hold the final C through count 4; for another chorus, return to bar 1 on the next beat. This is a straight-rhythm triad version; seventh chords and shuffle come later.''')
# 10: voicing and application; no extra theory needed beyond this lesson.
shapes10=[]
for name in ['C','Am','F','G']:shapes10.append(event(chords[name][0],beats=4,rf=[1,3,5]))
study(10,'shape-comparison','B · Hear the compact shapes',shapes10,'''1. Right hand only. Play C4–E4–G4, C4–E4–A4, C4–F4–A4 and B3–D4–G4, one whole-note chord per bar.
2. Hold each for all four beats. Between C and Am, only the upper note changes from G to A; between Am and F, E changes to F.
3. Release and rearticulate each chord; common notes are not tied. Prepare the small shift into the G shape.
4. Play the same chord names in Lesson 9's root-position shapes, then return here. Listen for the same chord identities with a different ordering of notes.''')
study(10,'broken','C · Compact broken-chord accompaniment',accompaniment(['C','Am','F','G','C','F','G','C'],compact=True,broken=True),'''1. Right hand uses the compact shapes from the table. Play lowest, middle, highest, middle with 1–3–5–3, one note per beat.
2. Left finger 5 plays the chord root on 1 and 3 for one beat, then rests on 2 and 4. The bass root may differ from the lowest right-hand note.
3. Practise Am→F and F→G separately. Check each chord's note names before adding the bass.
4. Play the four-bar loop and its different C–F–G–C ending. Keep the melody notes even while moving the left hand to the new roots.''')
study(10,'rhythmic-accompaniment','D · Chords above a lighter bass',accompaniment(['C','Am','F','G','Am','F','G','C'],compact=True,staggered=True),'''1. Play the compact right-hand chord on every numbered beat: 1, 2, 3, 4. Each lasts one beat.
2. Add the left root only on 1 and 3, releasing on 2 and 4. Say “both, right, both, right”. Keep the bass quieter.
3. The first four bars are C–Am–F–G; the answer is Am–F–G–C. Practise G→Am at the join between bars 4 and 5.
4. Play all eight bars on acoustic piano, then try electric piano. Keep the written attacks identical; compare the sound rather than changing the rhythm.''')
study(10,'compact-blues','E · Twelve-bar blues with compact chords',accompaniment(blues_order,compact=True,staggered=True),'''1. Keep the 12-bar order from Lesson 9: C–C–C–C | F–F–C–C | G–F–C–C. Each name is one bar, not one beat.
2. Right hand 1–3–5 plays C4–E4–G4 for C, C4–F4–A4 for F, and B3–D4–G4 for G. Left finger 5 uses C3, F2 or G2. Move the hands without holding a stretch.
3. Play the right-hand chord on every numbered beat, one beat long. Add a quieter left root on 1 and 3; release it on 2 and 4. Practise one C bar, then the F and G bars separately.
4. Join bars 4–5, 6–7 and 8–10 before playing the complete chorus. Compare with Lesson 9 E: the form is unchanged, but the right-hand moves are smaller and its chord rhythm is more active. These quarter notes stay even; do not guess a shuffle rhythm yet.''')
# 11: rhythm examples and a second melody, ending in a complete 16-bar study.
rhythm11=[]
for ns,ds in [([64,64,64,64],[1,1,1,1]),([64,65,64,62,60],[.5,.5,1,1,1]),([64,62,62],[1.5,.5,2]),([62,60,60],[1.5,.5,2])]:rhythm11+=melody(ns,[{60:1,62:2,64:3,65:4}[n] for n in ns],ds)
study(11,'rhythm','B · Quarter, eighth and dotted rhythms',rhythm11,'''1. Right fingers 1–5 stay over C4–G4; left hand rests. Count “1 & 2 & 3 & 4 &” throughout.
2. Bar 1 has four quarter notes. In bar 2, play E on 1, F on 1 &, then E on 2, D on 3 and C on 4.
3. Bar 3: E on 1, D on 2 &, D on 3 held through 4. Bar 4 uses the same timing on D–C–C.
4. Clap one bar before playing it. Join bars 2–3 without changing the speed of the spoken subdivisions.''')
answer11=[]
for ns,ds in [([60,62,64,65],[1,1,1,1]),([67,64,62],[1.5,.5,2]),([65,64,62,64],[1,1,1,1]),([62,60,60],[1.5,.5,2]),([64,65,67,64],[1,1,1,1]),([65,64,62],[1.5,.5,2]),([60,62,65,64],[1,1,1,1]),([62,60,60],[1.5,.5,2])]:answer11+=melody(ns,[{60:1,62:2,64:3,65:4,67:5}[n] for n in ns],ds)
study(11,'answer','C · New melody with dotted endings',answer11,'''1. Right hand in C4–G4; left hand rests. This original melody alternates a bar of quarter notes with a dotted ending.
2. Learn bars 1–2. Bar 2 is G on 1, E on 2 &, then D on 3 held through 4.
3. Learn bars 3–4, then 5–8. Read each dotted bar's pitches before playing; their rhythm is the same but their notes differ.
4. Join the eight bars. Make each two-bar ending a little quieter while keeping its long and short notes in proportion.''')
study(11,'theme-answer','D · Theme followed by a new answer',deepcopy(ex11)+deepcopy(answer11),'''1. Right hand only, in the same five-note position. Bars 1–8 are the Ode to Joy opening; bars 9–16 are the original answer from C.
2. Play the theme once, then start directly at bar 9 and read the answer. This is a course study, not Beethoven's complete work.
3. Rehearse bars 8–9: hold the final C for its full two beats, then rearticulate C to begin the answer.
4. Play the 16 bars at one tempo. Compare the two phrases: similar note range and dotted endings, but a different melodic path.''')
# 12: connect actual key-signature reading to transposition and the hymn.
item=course['lessons'][11]
item.update(title='Key signatures and playing in G',focus='Key signatures, G major and transposition',description='Read F-sharps from a key signature, compare C and G, and apply the idea to Lord of the Dance.')
item['exercise'].update(events=deepcopy(ex11),keySignature='C')
gode=deepcopy(ex11)
for e in gode:
    for n in e['right']:n['midi']+=7
study(12,'in-g','B · The same theme in G',gode,'''1. Right thumb on G4; fingers 2–5 over A4, B4, C5 and D5. Start B4 with finger 3. Left hand rests.
2. The sharp on the top treble line is the key signature: all Fs would be F-sharp. This melody does not use any F, so its notes happen to be white keys.
3. Compare bars 1–4 with A. Each note is seven semitones higher; rhythm and fingers are unchanged.
4. Play all eight bars in G, then the last two bars in C. Name the new starting pitch before each change of position.''',key='G')
gscale=melody([67,69,71,72,74,76,78,79,79,78,76,74,72,71,69,67],[1,2,3,1,2,3,4,5,5,4,3,2,1,3,2,1])
study(12,'g-scale','C · G-major scale: find the F-sharp',gscale,'''1. Right thumb on G4. Ascend G4–A4–B4–C5–D5–E5–F♯5–G5 with 1–2–3–1–2–3–4–5. Left hand rests.
2. F♯ is the left black key in a group of three. Place finger 4 there, then finger 5 on the white G immediately to its right.
3. Descend with 5–4–3–2–1–3–2–1. The top G sounds twice as written, once for each direction.
4. Read the score without adding a sharp beside every F: the signature already supplies it. Check the half steps B–C and F♯–G against C major's E–F and B–C.''',key='G')
reading12=[]
for ns,fs,ds in [([72,71,69,67],[5,4,3,2],[1]*4),([66,66,62,62],[2,2,1,1],[1]*4),([67,69,67,66],[3,4,3,2],[1]*4),([64,66,67],[1,2,3],[1,1,2])]:reading12+=melody(ns,fs,ds)
study(12,'hymn-connection','D · Read F-sharp in a descending line',reading12,'''1. Right hand only. Start C5 with finger 5; descend C–B–A–G with 5–4–3–2. Move the hand left for F♯4 with finger 2, then D4 with thumb 1.
2. The first eight pitches are the descending figure we discussed in Lord of the Dance. Here they are quarter notes across two bars, rather than the hymn's eight eighth notes in one bar.
3. In bars 3–4, use the D4–A4 area: G4 with finger 3, A4 with 4, F♯4 with 2, and E4 with the thumb. The final G is a half note.
4. Read the lower F♯4 from the bottom space even though the key-signature sharp sits on the top F5 line. Then open the song and find its original bar 4. Do not look for a C♯ in this figure.''',key='G')
naturals=[]
for ns,fs in [([66,65,65,67],[3,2,2,4]),([66,64,62,67],[3,2,1,4]),([69,66,65,65],[5,3,2,2]),([66,67,67,67],[3,4,4,4])]:naturals+=melody(ns,fs)
study(12,'naturals','E · Naturals and bar lines',naturals,'''1. Right hand only. Use D4–A4, moving slightly as needed; the suggested fingers appear in Piano view. All notes last one beat.
2. In bar 1, play F♯, then F-natural, F-natural, G. The ♮ beside the second note cancels the signature for F4 for the rest of that bar.
3. Bar 2 starts with F♯ again: the bar line ends that local cancellation. There is no need to print another sharp beside it.
4. Bar 3 cancels F♯ again; bar 4 restores it through the signature. Say “signature, cancellation, bar-line reset” while identifying those places before playing.''',key='G')
item['checkpoints'] += ['I can explain why a sharp on the top treble line changes every F, including F4 in the bottom space.','I can read F-sharp and F-natural correctly across a bar line in a G-major exercise.']
for n in range(5,13):
    item=course['lessons'][n-1]
    for s in item['studies']:
        beat=0
        for e in s['exercise']['events']:
            assert e['beats'] in (.5,1,1.5,2,4)
            beat+=e['beats'];assert beat<=4,(n,s['id'],beat)
            if beat==4:beat=0
            for hand in ('right','left'):
                ns=e[hand];assert len({x['finger'] for x in ns})==len(ns)
        assert beat==0
print('Added',sum(len(l.get('studies',[])) for l in course['lessons']),'supplementary studies with instructions')
