\version "2.26.0"
\header { title = "O Come, All Ye Faithful" subtitle = "C major · 4/4 · Piano" composer = "Adeste fideles" tagline = ##f }
#(set-global-staff-size 18)
\paper { top-margin = 10\mm bottom-margin = 10\mm ragged-last-bottom = ##t }
\layout { \context { \Voice \override Fingering.output-attributes = #'((class . "score-fingering")) } }
\score { \new PianoStaff <<
\new Staff = "up" { \clef treble \key c \major \numericTimeSignature \time 4/4 \tempo 4 = 104
\partial 4
c''4-4 | % bar 0
c''2-4 g'4-1 c''4-4 | % bar 1
d''2-5 g'2-1 | % bar 2
e''4-4 d''4-3 e''4-4 f''4-5 | % bar 3
e''2-4 d''4-3 c''4-2 | \break % bar 4
c''2-3 b'4-2 a'4-1 | % bar 5
b'4-2 c''4-3 d''4-4 e''4-5 | % bar 6
b'2-3 a'4.-2 g'8-1 | % bar 7
g'2.-1 r4 | \break % bar 8
g''2-5 f''4-4 e''4-3 | % bar 9
f''2-4 e''4-3 d''4-2 | % bar 10
e''4-3 f''4-4 d''4-2 e''4-3 | % bar 11
b'2-3 g'4-1 c''4-4 | \break % bar 12
c''4-3 b'4-2 c''4-3 d''4-4 | % bar 13
c''2-3 g'4-1 e''4-5 | % bar 14
e''4-4 d''4-3 e''4-4 f''4-5 | % bar 15
e''2-4 d''4-3 e''4-4 | \break % bar 16
f''4-5 e''4-4 d''4-3 c''4-2 | % bar 17
b'2-1 c''4-2 f''4-5 | % bar 18
e''2-4 d''4.-3 c''8-2 | % bar 19
c''1-2 | \break % bar 20
\bar "|." }
\new Staff = "down" { \clef bass \key c \major \numericTimeSignature \time 4/4 \tempo 4 = 104
\partial 4
r4 | % bar 0
c1-5 | % bar 1
g1-1 | % bar 2
c1-5 | % bar 3
c1-5 | \break % bar 4
f1-2 | % bar 5
g1-1 | % bar 6
g1-1 | % bar 7
g1-1 | \break % bar 8
c1-5 | % bar 9
g1-1 | % bar 10
c1-5 | % bar 11
g1-1 | \break % bar 12
c1-5 | % bar 13
c1-5 | % bar 14
c1-5 | % bar 15
c1-5 | \break % bar 16
f1-2 | % bar 17
g1-1 | % bar 18
g1-1 | % bar 19
c1-5 | \break % bar 20
\bar "|." }
>> \layout { } \midi { } }
