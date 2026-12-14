\version "2.26.0"
\header { title = "Silent Night" subtitle = "C major · 6/8 · Piano" composer = "Franz Xaver Gruber" tagline = ##f }
#(set-global-staff-size 18)
\paper { top-margin = 10\mm bottom-margin = 10\mm ragged-last-bottom = ##t }
\layout { \context { \Voice \override Fingering.output-attributes = #'((class . "score-fingering")) } }
\score { \new PianoStaff <<
\new Staff = "up" { \clef treble \key c \major \numericTimeSignature \time 6/8 \tempo 8 = 108
g'8.-3 a'16-4 g'8-3 e'4.-1 | % bar 1
g'8.-3 a'16-4 g'8-3 e'4.-1 | % bar 2
d''4-5 d''8-5 b'4.-3 | \break % bar 3
c''4-4 c''8-4 g'4.-1 | % bar 4
a'4-2 a'8-2 c''8.-4 b'16-3 a'8-2 | % bar 5
g'8.-3 a'16-4 g'8-3 e'4.-1 | \break % bar 6
a'4-2 a'8-2 c''8.-4 b'16-3 a'8-2 | % bar 7
g'8.-3 a'16-4 g'8-3 e'4.-1 | % bar 8
d''4-3 d''8-3 f''8.-5 d''16-3 b'8-1 | \break % bar 9
c''4.-2 e''4.-4 | % bar 10
c''8-5 g'8-3 e'8-1 g'8.-5 f'16-4 d'8-2 | % bar 11
c'2.-1 | \break % bar 12
\bar "|." }
\new Staff = "down" { \clef bass \key c \major \numericTimeSignature \time 6/8 \tempo 8 = 108
c2.-5 | % bar 1
c2.-5 | % bar 2
g2.-1 | \break % bar 3
c2.-5 | % bar 4
f2.-2 | % bar 5
c2.-5 | \break % bar 6
f2.-2 | % bar 7
c2.-5 | % bar 8
g2.-1 | \break % bar 9
c2.-5 | % bar 10
g2.-1 | % bar 11
c2.-5 | \break % bar 12
\bar "|." }
>> \layout { } \midi { } }
