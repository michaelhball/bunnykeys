\version "2.26.0"
\header { title = "Joy to the World" subtitle = "C major · 2/4 · Piano" composer = "Antioch · Lowell Mason" tagline = ##f }
#(set-global-staff-size 18)
\paper { top-margin = 10\mm bottom-margin = 10\mm ragged-last-bottom = ##t }
\layout { \context { \Voice \override Fingering.output-attributes = #'((class . "score-fingering")) } }
\score { \new PianoStaff <<
\new Staff = "up" { \clef treble \key c \major \numericTimeSignature \time 2/4 \tempo 4 = 95
c''4-5 b'8.-4 a'16-3 | % bar 1
g'4.-2 f'8-1 | % bar 2
e'4-3 d'4-2 | % bar 3
c'4.-1 g'8-2 | \break % bar 4
a'4.-3 a'8-3 | % bar 5
b'4.-4 b'8-4 | % bar 6
c''4.-5 c''8-5 | % bar 7
c''8-5 b'8-4 a'8-3 g'8-2 | \break % bar 8
g'8.-3 f'16-2 e'8-1 c''8-5 | % bar 9
c''8-5 b'8-4 a'8-3 g'8-2 | % bar 10
g'8.-3 f'16-2 e'8-1 e'8-3 | % bar 11
e'8-3 e'8-3 e'8-3 e'16-3 f'16-4 | \break % bar 12
g'4.-5 f'16-4 e'16-3 | % bar 13
d'8-2 d'8-2 d'8-2 d'16-2 e'16-3 | % bar 14
f'4.-4 e'16-3 d'16-2 | % bar 15
c'8-1 c''4-5 a'8-3 | \break % bar 16
g'8.-3 f'16-2 e'8-1 f'8-4 | % bar 17
e'4-3 d'4-2 | % bar 18
c'2-1 | % bar 19
\bar "|." }
\new Staff = "down" { \clef bass \key c \major \numericTimeSignature \time 2/4 \tempo 4 = 95
c2-5 | % bar 1
g2-1 | % bar 2
g2-1 | % bar 3
c2-5 | \break % bar 4
f2-2 | % bar 5
g2-1 | % bar 6
c2-5 | % bar 7
c2-5 | \break % bar 8
c2-5 | % bar 9
g2-1 | % bar 10
c2-5 | % bar 11
c2-5 | \break % bar 12
c2-5 | % bar 13
g2-1 | % bar 14
f2-2 | % bar 15
c2-5 | \break % bar 16
c2-5 | % bar 17
g2-1 | % bar 18
c2-5 | % bar 19
\bar "|." }
>> \layout { } \midi { } }
