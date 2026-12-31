\version "2.24.0"
% Sintonías y efectos de ¿Te suena? Música original del juego.
% Cada \score sale en un MIDI aparte: efectos.mid (entrada), efectos-1.mid (fanfarria),
% efectos-2.mid (acierto), efectos-3.mid (fallo) y efectos-4.mid (listo).

% --- entrada: tres golpes que suben y un acorde brillante ---
\score {
  << \new Staff { \time 4/4 <e' g'>8 <g' c''> <c'' e''> <e'' g'' c'''>2 r8 }
     \new Staff { \clef bass <g, g>8 <g, g> <g, g> <c g c'>2 r8 }
     \new Staff { g''8 c''' e''' g'''2 r8 }
     \new Staff { \clef bass g,8 g, g, c2 r8 }
     \new DrumStaff \drummode { r4. cymc2 r8 } >>
  \midi { \tempo 4 = 150 }
}

% --- fanfarria: la del final de la partida ---
\score {
  << \new Staff { \time 4/4
       <e' c''>8 <e' c''>16 <e' c''> <e' c''>8 <g' e''> <c'' g''>4 <g' e''> |
       <a' f''>8 <a' f''>16 <a' f''> <a' f''>8 <c'' a''> <b' g''>4 <d'' b''> |
       <e'' g'' c'''>1 | }
     \new Staff { \clef bass <e g c'>2 <e g c'> | <f a c'>2 <g b d'> | <g c' e'>1 | }
     \new Staff { \clef bass <c, c>4 <c, c> <g,, g,> <c, c> | <f,, f,>4 <f,, f,> <g,, g,> <g,, g,> | <c, c>1 | }
     \new Staff { \clef bass c8 c16 c c8 g, c4 g, | c8 c16 c c8 c g,4 g, | \repeat unfold 32 { c32 } | }
     \new DrumStaff \drummode { r1 | r2 r4 sn16 sn sn sn | cymc1 | } >>
  \midi { \tempo 4 = 126 }
}

% --- acierto: arpegio luminoso ---
\score {
  << \new Staff { \time 4/4 c'''16 e''' g''' c''''~ c''''2 r4 }
     \new Staff { r8. <c'' e'' g''>16~ <c'' e'' g''>2 r4 }
     \new Staff { c''16 e'' g'' c'''~ c'''2 r4 } >>
  \midi { \tempo 4 = 138 }
}

% --- fallo: dos notas graves que caen ---
\score {
  << \new Staff { \clef bass \time 4/4 <bes, f>8. <a, e>16~ <a, e>2 r4 }
     \new Staff { \clef bass bes,,8. a,,16~ a,,2 r4 }
     \new Staff { \clef bass r8. a,16 r2 r4 } >>
  \midi { \tempo 4 = 96 }
}

% --- listo: dos campanitas, los pulsadores ya están activos ---
\score {
  << \new Staff { \time 4/4 d'''8 g'''4. r2 }
     \new Staff { d''8 g''4. r2 } >>
  \midi { \tempo 4 = 132 }
}
