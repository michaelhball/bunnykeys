"""Provisional fingering for piano timelines; never a published fingering edition.

Preserves held fingers, orders fingers within chords, and prefers modest hand
shifts. Callers must review difficult passages and label these as suggestions.
"""
from itertools import combinations


def suggest_fingerings(events, fixed=None):
    fixed = fixed or {}
    result = {}
    for hand in ('right', 'left'):
        direction = 1 if hand == 'right' else -1
        # Cost, held ID -> finger, last attack, hand position, assignment history.
        beam = [(0, {}, None, None, {})]
        for event in events:
            notes = sorted(event[hand], key=lambda n: direction * n['midi'])
            if not notes:
                beam = [(cost, {}, last, pos, hist) for cost, _, last, pos, hist in beam]
                continue
            candidates = []
            for cost, held, last, pos, hist in beam:
                for fingers in combinations(range(1, 6), len(notes)):
                    if any((n['id'] in held and held[n['id']] != f) or
                           (n['id'] in fixed and fixed[n['id']] != f)
                           for n, f in zip(notes, fingers)):
                        continue
                    offsets = [0, 2, 4, 5.5, 7]
                    positions = [direction*n['midi'] - offsets[f-1]
                                 for n, f in zip(notes, fingers)]
                    center = sum(positions) / len(positions)
                    extra = sum((x-center)**2 for x in positions)*.4
                    if pos is not None:
                        extra += abs(center-pos)*.18
                    attacks = [(n, f) for n, f in zip(notes, fingers) if n['id'] not in held]
                    last_note = last
                    for n, f in attacks:
                        pitch = direction*n['midi']
                        if f == 1 and n['midi'] % 12 in (1, 3, 6, 8, 10):
                            extra += 1.2
                        if last:
                            oldpitch, oldf = last
                            delta, df = pitch-oldpitch, f-oldf
                            if delta and not df:
                                extra += max(0, 3-abs(delta)*.15)
                            if delta*df < 0:
                                extra += .6 if (delta > 0 and f == 1) or (delta < 0 and oldf == 1) else 7
                            if not delta and df:
                                extra += .2
                            if abs(delta) <= 4 and abs(df) > 2:
                                extra += 1.4
                        last_note = (pitch, f)
                    newheld = {n['id']: f for n, f in zip(notes, fingers)}
                    candidates.append((cost+extra, newheld, last_note, center, {**hist, **newheld}))
            if not candidates:
                raise ValueError(f'No fingering candidate for {hand}')
            unique = {}
            for candidate in sorted(candidates, key=lambda x: x[0]):
                key = (tuple(candidate[1].items()), candidate[2])
                if key not in unique:
                    unique[key] = candidate
            beam = list(unique.values())[:36]
        result.update(min(beam, key=lambda x: x[0])[4])
    return result
