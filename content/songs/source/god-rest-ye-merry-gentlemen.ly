\version "2.26.0"
\header { title = "God Rest Ye Merry, Gentlemen" subtitle = "A minor · 4/4 · Piano" composer = "Traditional English carol" tagline = ##f }
#(set-global-staff-size 18)
\paper { top-margin = 10\mm bottom-margin = 10\mm ragged-last-bottom = ##t }
\layout { \context { \Voice \override Fingering.output-attributes = #'((class . "score-fingering")) } }
\score { \new PianoStaff <<
\new Staff = "up" { \clef treble \key a \minor \numericTimeSignature \time 4/4 \tempo 4 = 136
\partial 4
a'4-1 | % bar 0
a'4-1 e''4-5 e''4-5 d''4-4 | % bar 1
c''4-4 b'4-3 a'4-2 g'4-1 | % bar 2
a'4-1 b'4-2 c''4-3 d''4-4 | % bar 3
e''2.-5 a'4-1 | \break % bar 4
a'4-1 e''4-5 e''4-5 d''4-4 | % bar 5
c''4-4 b'4-3 a'4-2 g'4-1 | % bar 6
a'4-1 b'4-2 c''4-3 d''4-4 | % bar 7
e''2.-5 e''4-4 | \break % bar 8
f''4-4 d''4-2 e''4-3 f''4-4 | % bar 9
g''4-4 a''4-5 e''4-2 d''4-1 | % bar 10
c''4-3 a'4-1 b'4-2 c''4-3 | % bar 11
d''2-3 c''4-2 d''4-3 | \break % bar 12
e''2-4 f''4-5 e''4-4 | % bar 13
e''4-5 d''4-4 c''4-3 b'4-2 | % bar 14
a'2-1 c''8-3 b'8-2 a'4-1 | % bar 15
d''2-3 c''4-2 d''4-3 | \break % bar 16
e''4-2 f''4-3 g''4-4 a''4-5 | % bar 17
e''4-5 d''4-4 c''4-3 b'4-2 | % bar 18
a'1-1 | % bar 19
\bar "|." }
\new Staff = "down" { \clef bass \key a \minor \numericTimeSignature \time 4/4 \tempo 4 = 136
\partial 4
r4 | % bar 0
a1-2 | % bar 1
g1-3 | % bar 2
f1-4 | % bar 3
a1-2 | \break % bar 4
a1-2 | % bar 5
g1-3 | % bar 6
f1-4 | % bar 7
a1-2 | \break % bar 8
f1-4 | % bar 9
g1-3 | % bar 10
a1-2 | % bar 11
f1-4 | \break % bar 12
a1-2 | % bar 13
e1-5 | % bar 14
a1-2 | % bar 15
f1-4 | \break % bar 16
f1-4 | % bar 17
e1-5 | % bar 18
a1-2 | % bar 19
\bar "|." }
>> \layout { } \midi { } }
