"""Synthetic timing/fingering regressions, without private score content."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from performance_timing import swing_performance, write_performance_midi
from piano_fingering import suggest_fingerings


def note(id, pitch, length, attack=True):
    return dict(id=id, midi=pitch, length=length, attack=attack, scoreKey=str(id))


class PerformanceTests(unittest.TestCase):
    def example(self):
        return dict(meter=[4,4], events=[
            dict(bar=1,beat=0,beats=.25,right=[note(0,60,.5)],left=[note(2,48,1)]),
            dict(bar=1,beat=.25,beats=.25,right=[note(0,60,.5,False)],left=[note(2,48,1,False)]),
            dict(bar=1,beat=.5,beats=.25,right=[note(1,62,.25)],left=[note(2,48,1,False)]),
            dict(bar=1,beat=.75,beats=.25,right=[],left=[note(2,48,1,False)]),
            dict(bar=1,beat=1,beats=3,right=[],left=[])])

    def test_swing_preserves_eighth_boundaries_ties_rests_and_score(self):
        source=self.example(); swung=swing_performance(source)
        self.assertAlmostEqual(sum(e['beats'] for e in swung['events']),4)
        for actual, expected in zip([e['beats'] for e in swung['events']], [1/3,1/6,1/3,1/6,3]):
            self.assertAlmostEqual(actual,expected)
        self.assertEqual(source['events'][0]['beats'],.25)
        self.assertEqual(swung['events'][1]['right'][0]['length'],.5)
        self.assertFalse(swung['events'][1]['right'][0]['attack'])
        self.assertEqual(swung['events'][1]['right'][0]['scoreKey'],'0')
        self.assertAlmostEqual(swung['events'][2]['right'][0]['length'],1/3)
        self.assertTrue(all(e['left'][0]['length']==1 for e in swung['events'][:4]))
        with self.assertRaises(ValueError): swing_performance(source,unit=4)
        with self.assertRaises(ValueError): swing_performance(source,ratio=[0,1])

    def test_swing_midi_round_trip_and_end_silence(self):
        swung=swing_performance(self.example())
        with TemporaryDirectory() as temp:
            midi=Path(temp)/'test.midi'; output=Path(temp)/'test.json'
            write_performance_midi(swung,midi,109)
            subprocess.run([sys.executable,str(Path(__file__).resolve().parents[1]/'scripts/import-midi.py'),str(midi),str(output),'--meter','4/4','--pickup','0'],check=True,capture_output=True)
            data=json.loads(output.read_text());self.assertAlmostEqual(sum(e['beats'] for e in data['events']),4)
            attacks=[];time=0
            for e in data['events']:
                for hand in ('right','left'):
                    attacks += [(hand,n['midi'],time,n['length']) for n in e[hand] if n['attack']]
                time+=e['beats']
            self.assertIn(('right',60,0,.5),attacks)
            d=next(x for x in attacks if x[1]==62)
            self.assertEqual(d[2],.5);self.assertAlmostEqual(d[3],1/3)

    def test_fingerings_keep_held_notes_and_order_chords(self):
        events=[dict(right=[note(0,60,2),note(1,64,1)],left=[note(3,48,2),note(4,55,2)]),
                dict(right=[note(0,60,2,False),note(2,67,1)],left=[note(3,48,2,False),note(4,55,2,False)])]
        f=suggest_fingerings(events,fixed={0:1})
        self.assertEqual(f[0],1);self.assertLess(f[0],f[1]);self.assertLess(f[0],f[2]);self.assertGreater(f[3],f[4])
        with self.assertRaises(ValueError):suggest_fingerings(events,fixed={0:1,1:1})

if __name__=='__main__': unittest.main()
