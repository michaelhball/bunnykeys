"""Playback timing transforms and MIDI export for linked piano scores."""
from copy import deepcopy
import math
import struct


def swing_performance(performance, unit=16, ratio=(2, 1)):
    """Swing pairs of subdivisions; keep score positions and bar boundaries.

Event beats use the meter's denominator. Note lengths are full attack lengths,
including at held-note events. Transform their endpoints, not each fragment.
"""
    if unit not in (8, 16) or len(ratio) != 2 or any(x <= 0 for x in ratio):
        raise ValueError('Use eighth/sixteenth swing with two positive ratio values')
    result = deepcopy(performance)
    pair = 2 * result['meter'][1] / unit
    split = ratio[0] / sum(ratio)
    def warp(time):
        whole = math.floor(time / pair + 1e-10)
        position = (time - whole * pair) / pair
        return pair * (whole + (position * 2 * split if position <= .5 else
                               split + (position - .5) * 2 * (1 - split)))
    time = 0
    lengths = {}
    for event in result['events']:
        duration = event['beats']
        event['beats'] = warp(time + duration) - warp(time)
        event['beat'] = warp(event['beat'])
        for hand in ('right', 'left'):
            for note in event[hand]:
                if note['attack']:
                    lengths[note['id']] = warp(time + note['length']) - warp(time)
                if note['id'] not in lengths:
                    raise ValueError('Held note has no preceding attack')
                note['length'] = lengths[note['id']]
        time += duration
    result['swing'] = dict(unit=unit, ratio=list(ratio))
    return result


def write_performance_midi(performance, path, tempo):
    """Write the actual player timing, including swing, as two named MIDI tracks."""
    tpq = 960  # Exact ordinary, triplet and 32nd-note boundaries.
    unit = tpq * 4 / performance['meter'][1]
    def variable(value):
        parts = [value & 127]
        while value >> 7:
            value >>= 7
            parts.insert(0, (value & 127) | 128)
        return bytes(parts)
    def meta(kind, content):
        return bytes([255, kind]) + variable(len(content)) + content
    def track(events, end):
        data = bytearray(); previous = 0
        for tick, priority, message in sorted(events):
            data += variable(tick-previous) + message; previous = tick
        data += variable(end-previous) + meta(47, b'')
        return b'MTrk' + struct.pack('>I', len(data)) + data
    total = round(sum(e['beats'] for e in performance['events']) * unit)
    meter = performance['meter']
    tracks = [track([(0, 0, meta(81, round(60_000_000/tempo).to_bytes(3, 'big'))),
                     (0, 1, meta(88, bytes([meter[0], int(math.log2(meter[1])), 24, 8])))], total)]
    for channel, (hand, name) in enumerate([('right', b'up:piano'), ('left', b'down:piano')]):
        events = [(0, 0, meta(3, name)), (0, 1, bytes([192+channel, 0]))]
        time = 0
        for event in performance['events']:
            for note in event[hand]:
                if note['attack']:
                    start = round(time * unit); end = round((time+note['length'])*unit)
                    events.extend([(start, 3, bytes([144+channel, note['midi'], 80])),
                                   (end, 2, bytes([128+channel, note['midi'], 0]))])
            time += event['beats']
        tracks.append(track(events, total))
    path.write_bytes(b'MThd'+struct.pack('>IHHH', 6, 1, len(tracks), tpq)+b''.join(tracks))
