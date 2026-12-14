\version "2.26.0"
\header { title = "Carol of the Bells" subtitle = "A minor · 3/4 · Piano" composer = "Mykola Leontovych · Shchedryk" tagline = ##f }
#(set-global-staff-size 18)
\paper { top-margin = 10\mm bottom-margin = 10\mm ragged-last-bottom = ##t }
\layout { \context { \Voice \override Fingering.output-attributes = #'((class . "score-fingering")) } }
\score { \new PianoStaff <<
\new Staff = "up" { \clef treble \key a \minor \numericTimeSignature \time 3/4 \tempo 4 = 144
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 1
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 2
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 3
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 4
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 5
c''4-3 b'8-2 c''8-3 a'4-1 | \break % bar 6
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 7
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 8
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 9
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 10
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 11
c''4-3 b'8-2 c''8-3 a'4-1 | \break % bar 12
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 13
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 14
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 15
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 16
e''4-5 d''8-4 e''8-5 c''4-3 | % bar 17
e''4-5 d''8-4 e''8-5 c''4-3 | \break % bar 18
e''4-5 d''8-4 e''8-5 c''4-3 | % bar 19
e''4-5 d''8-4 e''8-5 c''4-3 | % bar 20
a''4-5 a''8-5 a''8-5 g''8-4 f''8-3 | % bar 21
e''4-4 e''8-4 e''8-4 d''8-3 c''8-2 | % bar 22
d''4-3 d''8-3 d''8-3 e''8-4 d''8-3 | % bar 23
a'4-1 a'8-1 a'8-1 a'4-1 | \break % bar 24
e'8-1 fis'8-2 gis'8-3 a'8-1 b'8-2 c''8-3 | % bar 25
d''8-4 e''8-5 d''4-4 c''4-3 | % bar 26
e'8-1 fis'8-2 gis'8-3 a'8-1 b'8-2 c''8-3 | % bar 27
d''8-4 e''8-5 d''4-4 c''4-3 | % bar 28
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 29
c''4-3 b'8-2 c''8-3 a'4-1 | \break % bar 30
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 31
c''4-3 b'8-2 c''8-3 a'4-1 | % bar 32
c'4-3 b8-2 c'8-3 a4-1 | % bar 33
c'4-3 b8-2 c'8-3 a4-1 | % bar 34
c'4-3 b8-2 c'8-3 a4-1 | % bar 35
c''4-3 b'8-2 c''8-3 a'8-1 r8 | \break % bar 36
\bar "|." }
\new Staff = "down" { \clef bass \key a \minor \numericTimeSignature \time 3/4 \tempo 4 = 144
r2. | % bar 1
r2. | % bar 2
r2. | % bar 3
r2. | % bar 4
a2.-2 | % bar 5
g2.-3 | \break % bar 6
f2.-4 | % bar 7
e2.-5 | % bar 8
a2.-2 | % bar 9
g2.-3 | % bar 10
f2.-4 | % bar 11
e2.-5 | \break % bar 12
a2.-2 | % bar 13
g2.-3 | % bar 14
f2.-4 | % bar 15
e2.-5 | % bar 16
a2.-2 | % bar 17
g2.-3 | \break % bar 18
f2.-4 | % bar 19
e2.-5 | % bar 20
f2.-4 | % bar 21
a2.-2 | % bar 22
e2.-5 | % bar 23
a2.-2 | \break % bar 24
e2.-5 | % bar 25
a2.-2 | % bar 26
e2.-5 | % bar 27
a2.-2 | % bar 28
a2.-2 | % bar 29
g2.-3 | \break % bar 30
f2.-4 | % bar 31
e2.-5 | % bar 32
e2.-5 | % bar 33
e2.-5 | % bar 34
e2.-5 | % bar 35
a2.-2 | \break % bar 36
\bar "|." }
>> \layout { } \midi { } }
