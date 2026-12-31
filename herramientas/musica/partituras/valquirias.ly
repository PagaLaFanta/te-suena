\version "2.24.0"
% La Cabalgata de las Valquirias (Wagner): el tema de las trompas, dos veces, con un acompañamiento sencillo.
tema = {
  b8. fis16 b8 d'4. b4. | d'8. b16 d'8 fis'4. d'4. | fis'8. d'16 fis'8 a'4. a4. | d'8. a16 d'8 fis'2. |
  d'8. a16 d'8 fis'4. d'4. | fis'8. d'16 fis'8 a'4. fis'4. | a'8. fis'16 a'8 cis''4. cis'4. | fis'8. cis'16 fis'8 ais'2. |
}
graves = { b,2. b,4. | b,2. b,4. | d2. d4. | d2.~ d4. | d2. d4. | d2. d4. | fis2. fis4. | fis2.~ fis4. | }
pulso = {
  \repeat unfold 18 { <b d' fis'>8 } \repeat unfold 18 { <a d' fis'>8 }
  \repeat unfold 18 { <a d' fis'>8 } \repeat unfold 18 { <ais cis' fis'>8 }
}
timbal = { b,4. r4. r4. | b,4. r4. r4. | d4. r4. r4. | d4. r4. d8 d d | d4. r4. r4. | d4. r4. r4. | fis4. r4. r4. | fis4. r4. fis8 fis fis | }
\score {
  << \new Staff { \key b \minor \time 9/8 \tema }
     \new Staff { \clef bass \key b \minor \graves }
     \new Staff { \key b \minor \pulso }
     \new Staff { \clef bass \key b \minor \timbal } >>
  \midi { \tempo 4. = 92 }
}
