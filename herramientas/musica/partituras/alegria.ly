\version "2.24.0"
% Himno de la Alegría (Beethoven, 9.ª Sinfonía): melodía original con una armonización sencilla.
melodia = \relative c' {
  fis4 fis g a | a g fis e | d d e fis | fis4. e8 e2 |
  fis4 fis g a | a g fis e | d d e fis | e4. d8 d2 |
  e4 e fis d | e fis8 g fis4 d | e fis8 g fis4 e | d e a, fis'~ |
  fis4 fis g a | a g fis e | d d e fis | e4. d8 d2 |
}
tema = { <fis a d'>1 | <fis a d'>4 <e g cis'> <fis a d'> <e a cis'> | <fis a d'>4 <g b d'> <e a cis'> <fis a d'> | }
acordes = {
  \tema <fis a d'>2 <e a cis'> |
  \tema <e g cis'>2 <fis a d'> |
  <e a cis'>2 <fis a d'> | <e a cis'>4 <e g cis'> <fis a d'>2 | <e a cis'>4 <e g cis'> <fis a d'> <e a cis'> | <fis b d'>4 <e gis d'> <e a cis'>2 |
  \tema <e g cis'>2 <fis a d'> |
}
paso = { d1 | d4 a, d a, | d4 g, a, d | }
bajo = {
  \paso a,2 a, |
  \paso a,2 d |
  a,2 d | a,2 d | a,2 fis,4 e, | b,4 e, a,2 |
  \paso a,2 d |
}
\score {
  << \new Staff { \key d \major \time 4/4 \melodia }
     \new Staff { \key d \major \acordes }
     \new Staff { \clef bass \key d \major \bajo } >>
  \midi { \tempo 4 = 120 }
}
