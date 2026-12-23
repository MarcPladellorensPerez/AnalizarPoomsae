// Secuencias de los Taegeuk 1-8 y de los nueve poomsae de cinturón negro.
//
// Cada línea es: dirección | posición | brazos | patada | técnica
//   dirección: grados respecto al inicio; 90 = hacia tu izquierda, -90 = hacia tu derecha, 180 = atrás;
//              ? = sin confirmar, no se evalúa. En juchum, hacia dónde mira el pecho
//   posición:  ap (ap seogi), kubi (ap kubi), dwit (dwit kubi), beom (beom seogi),
//              juchum, junto (moa, pyeonhi, oen/oreun seogi), kkoa (dwikkoa seogi),
//              hak (hakdari seogi y ogeum seogi)
//   brazos:    altura de la mano más alta al terminar: B (arae), M (momtong), A (eolgul), - (no se evalúa)
//   patada:    x si hay patada antes de terminar en la posición
// La numeración puede variar entre escuelas: para cambiarla basta con editar estas listas.

const FORMS = {
  'Taegeuk 1 (Il Jang)': `
    90|ap|B||Arae makki
    90|ap|M||Momtong bandae jireugi
    -90|ap|B||Arae makki
    -90|ap|M||Momtong bandae jireugi
    0|kubi|B||Arae makki
    0|kubi|M||Momtong baro jireugi
    -90|ap|M||Momtong an makki
    -90|ap|M||Momtong baro jireugi
    90|ap|M||Momtong an makki
    90|ap|M||Momtong baro jireugi
    0|kubi|B||Arae makki
    0|kubi|M||Momtong baro jireugi
    90|ap|A||Eolgul makki
    90|ap|M|x|Ap chagi, momtong bandae jireugi
    -90|ap|A||Eolgul makki
    -90|ap|M|x|Ap chagi, momtong bandae jireugi
    180|kubi|B||Arae makki
    180|kubi|M||Momtong bandae jireugi (kihap)`,
  'Taegeuk 2 (Ee Jang)': `
    90|ap|B||Arae makki
    90|kubi|M||Momtong bandae jireugi
    -90|ap|B||Arae makki
    -90|kubi|M||Momtong bandae jireugi
    0|ap|M||Momtong an makki
    0|ap|M||Momtong an makki
    90|ap|B||Arae makki
    90|kubi|A|x|Ap chagi, eolgul bandae jireugi
    -90|ap|B||Arae makki
    -90|kubi|A|x|Ap chagi, eolgul bandae jireugi
    0|ap|A||Eolgul makki
    0|ap|A||Eolgul makki
    -90|ap|M||Momtong an makki
    90|ap|M||Momtong an makki
    180|ap|B||Arae makki
    180|ap|M|x|Ap chagi, momtong bandae jireugi
    180|ap|M|x|Ap chagi, momtong bandae jireugi
    180|ap|M|x|Ap chagi, momtong bandae jireugi (kihap)`,
  'Taegeuk 3 (Sam Jang)': `
    90|ap|B||Arae makki
    90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    -90|ap|B||Arae makki
    -90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    0|ap|-||Sonnal mok chigi
    0|ap|-||Sonnal mok chigi
    90|dwit|M||Hansonnal momtong bakkat makki
    90|kubi|M||Momtong baro jireugi
    -90|dwit|M||Hansonnal momtong bakkat makki
    -90|kubi|M||Momtong baro jireugi
    0|ap|M||Momtong an makki
    0|ap|M||Momtong an makki
    -90|ap|B||Arae makki
    -90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    90|ap|B||Arae makki
    90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    180|ap|M||Arae makki, momtong baro jireugi
    180|ap|M||Arae makki, momtong baro jireugi
    180|ap|M|x|Ap chagi, arae makki, momtong baro jireugi
    180|ap|M|x|Ap chagi, arae makki, momtong baro jireugi (kihap)`,
  'Taegeuk 4 (Sa Jang)': `
    90|dwit|M||Sonnal momtong makki
    90|kubi|M||Pyeonsonkkeut sewo jjireugi
    -90|dwit|M||Sonnal momtong makki
    -90|kubi|M||Pyeonsonkkeut sewo jjireugi
    0|kubi|A||Jebipum mok chigi
    0|kubi|M|x|Ap chagi, momtong baro jireugi
    0|-|-|x|Yeop chagi (izquierda)
    0|dwit|M|x|Yeop chagi (derecha), sonnal momtong makki
    -90|dwit|M||Momtong bakkat makki
    -90|dwit|M|x|Ap chagi, momtong an makki
    90|dwit|M||Momtong bakkat makki
    90|dwit|M|x|Ap chagi, momtong an makki
    180|kubi|A||Jebipum mok chigi
    180|kubi|-|x|Ap chagi, deungjumeok eolgul ap chigi
    -90|ap|M||Momtong makki
    -90|ap|M||Momtong baro jireugi
    90|ap|M||Momtong makki
    90|ap|M||Momtong baro jireugi
    180|kubi|M||Momtong makki, momtong dubeon jireugi
    180|kubi|M||Momtong makki, momtong dubeon jireugi (kihap)`,
  'Taegeuk 5 (Oh Jang)': `
    90|kubi|B||Arae makki
    90|junto|-||Mejumeok naeryeo chigi
    -90|kubi|B||Arae makki
    -90|junto|-||Mejumeok naeryeo chigi
    0|kubi|M||Momtong an makki doble
    0|kubi|M|x|Ap chagi, deungjumeok ap chigi, momtong an makki
    0|kubi|M|x|Ap chagi, deungjumeok ap chigi, momtong an makki
    0|kubi|-||Deungjumeok eolgul ap chigi
    -90|dwit|M||Hansonnal momtong bakkat makki
    -90|kubi|-||Palkup dollyeo chigi
    90|dwit|M||Hansonnal momtong bakkat makki
    90|kubi|-||Palkup dollyeo chigi
    180|kubi|M||Arae makki, momtong an makki
    180|kubi|M|x|Ap chagi, arae makki, momtong an makki
    -90|kubi|A||Eolgul makki
    -90|kubi|-|x|Yeop chagi, palkup pyojeok chigi
    90|kubi|A||Eolgul makki
    90|kubi|-|x|Yeop chagi, palkup pyojeok chigi
    180|kubi|M||Arae makki, momtong an makki
    180|kkoa|-|x|Ap chagi, deungjumeok eolgul ap chigi (kihap)`,
  'Taegeuk 6 (Yuk Jang)': `
    90|kubi|B||Arae makki
    90|dwit|M|x|Ap chagi, momtong bakkat makki
    -90|kubi|B||Arae makki
    -90|dwit|M|x|Ap chagi, momtong bakkat makki
    0|kubi|-||Hansonnal eolgul bitureo makki
    90|kubi|M|x|Dollyeo chagi, eolgul bakkat makki, momtong baro jireugi
    90|kubi|M|x|Ap chagi, momtong baro jireugi
    -90|kubi|M||Eolgul bakkat makki, momtong baro jireugi
    -90|kubi|M|x|Ap chagi, momtong baro jireugi
    0|junto|B||Arae hecho makki
    0|kubi|-||Hansonnal eolgul bitureo makki
    -90|kubi|B|x|Dollyeo chagi (kihap), arae makki
    -90|dwit|M|x|Ap chagi, momtong bakkat makki
    90|kubi|B||Arae makki
    90|dwit|M|x|Ap chagi, momtong bakkat makki
    0|dwit|M||Sonnal momtong makki (retrocediendo)
    0|dwit|M||Sonnal momtong makki (retrocediendo)
    0|kubi|M||Batangson momtong makki, momtong baro jireugi
    0|kubi|M||Batangson momtong makki, momtong baro jireugi`,
  'Taegeuk 7 (Chil Jang)': `
    90|beom|M||Batangson momtong an makki
    90|beom|M|x|Ap chagi, momtong makki
    -90|beom|M||Batangson momtong an makki
    -90|beom|M|x|Ap chagi, momtong makki
    0|dwit|B||Sonnal arae makki
    0|dwit|B||Sonnal arae makki
    90|beom|M||Batangson geodeureo momtong an makki
    90|beom|-||Deungjumeok eolgul ap chigi
    -90|beom|M||Batangson geodeureo momtong an makki
    -90|beom|-||Deungjumeok eolgul ap chigi
    0|junto|M||Bojumeok
    0|kubi|M||Gawi makki doble
    0|kubi|M||Gawi makki doble
    -90|kubi|M||Momtong hecho makki
    -90|kkoa|M|x|Mureup chigi, dujumeok jechyeo jireugi
    -90|kubi|B||Otgoreo arae makki
    90|kubi|M||Momtong hecho makki
    90|kkoa|M|x|Mureup chigi, dujumeok jechyeo jireugi
    90|kubi|B||Otgoreo arae makki
    180|ap|-||Deungjumeok eolgul bakkat chigi
    180|juchum|-|x|Pyojeok chagi, palkup pyojeok chigi
    180|ap|-||Deungjumeok eolgul bakkat chigi
    180|juchum|-|x|Pyojeok chagi, palkup pyojeok chigi
    180|juchum|M||Hansonnal momtong yeop makki
    180|juchum|M||Momtong yeop jireugi (kihap)`,
  'Taegeuk 8 (Pal Jang)': `
    0|dwit|M||Geodeureo momtong bakkat makki
    0|kubi|M||Momtong baro jireugi
    0|kubi|M|x|Dubal dangseong ap chagi (kihap), momtong makki, dubeon jireugi
    0|kubi|M||Momtong bandae jireugi
    -90|kubi|A||Oe santeul makki
    -90|kubi|-||Danggyo teok jireugi
    90|kubi|A||Oe santeul makki
    90|kubi|-||Danggyo teok jireugi
    0|dwit|M||Sonnal momtong makki
    0|kubi|M||Momtong baro jireugi
    0|beom|M|x|Ap chagi, batangson momtong makki
    90|beom|M||Sonnal momtong makki
    90|kubi|M|x|Ap chagi, momtong baro jireugi
    90|beom|M||Batangson momtong makki
    -90|beom|M||Sonnal momtong makki
    -90|kubi|M|x|Ap chagi, momtong baro jireugi
    -90|beom|M||Batangson momtong makki
    180|dwit|B||Geodeureo arae makki
    180|kubi|M|x|Ap chagi, twio ap chagi (kihap), momtong makki, dubeon jireugi
    -90|dwit|M||Hansonnal momtong bakkat makki
    -90|kubi|-||Palkup dollyeo chigi
    -90|kubi|-||Deungjumeok eolgul ap chigi
    -90|kubi|M||Momtong bandae jireugi
    90|dwit|M||Hansonnal momtong bakkat makki
    90|kubi|-||Palkup dollyeo chigi
    90|kubi|-||Deungjumeok eolgul ap chigi
    90|kubi|M||Momtong bandae jireugi`,

  // Poomsae de cinturón negro (yudanja). Transcritos de las instrucciones de
  // taekwondo.fandom.com y revisados por geometría (qué pie avanza y hacia dónde);
  // falta contrastarlos con el manual del Kukkiwon. Algunas técnicas seguidas en la misma
  // parada van juntas, así que la numeración puede no coincidir con la oficial.
  'Koryo (1.er dan)': `
    90|dwit|M||Sonnal momtong makki
    90|kubi|-|x|Yeop chagi doble, sonnal bakkat chigi
    90|kubi|M||Momtong baro jireugi
    90|dwit|M||Momtong an makki
    -90|dwit|M||Sonnal momtong makki
    -90|kubi|-|x|Yeop chagi doble, sonnal bakkat chigi
    -90|kubi|M||Momtong baro jireugi
    -90|dwit|M||Momtong an makki
    0|kubi|-||Hansonnal arae makki, kaljaebi
    0|kubi|-|x|Ap chagi, hansonnal arae makki, kaljaebi
    0|kubi|-|x|Ap chagi, hansonnal arae makki, kaljaebi (kihap)
    0|kubi|-|x|Ap chagi, mureup kkeokgi
    180|kubi|M||Anpalmok momtong hecho makki
    180|kubi|-|x|Ap chagi, mureup kkeokgi
    180|ap|M||Anpalmok momtong hecho makki
    0|juchum|M||Hansonnal momtong yeop makki
    0|juchum|M||Jumeok pyojeok jireugi
    -90|kubi|-|x|Yeop chagi, pyeonsonkkeut jecho jjireugi
    -90|ap|B||Arae makki
    0|juchum|-||Batangson nulleo makki, palkup yeop chigi
    0|juchum|M||Hansonnal momtong yeop makki
    0|juchum|M||Jumeok pyojeok jireugi
    90|kubi|-|x|Yeop chagi, pyeonsonkkeut jecho jjireugi
    90|ap|B||Arae makki
    0|juchum|-||Batangson nulleo makki, palkup yeop chigi
    0|junto|B||Mejumeok arae pyojeok chigi
    180|kubi|B||Sonnal bakkat chigi, hansonnal arae makki
    180|kubi|B||Sonnal an chigi, hansonnal arae makki
    180|kubi|B||Sonnal an chigi, hansonnal arae makki
    180|kubi|-||Kaljaebi (kihap)`,
  'Keumgang (2.º dan)': `
    0|kubi|M||Anpalmok momtong hecho makki
    0|kubi|-||Batangson teok chigi
    0|kubi|-||Batangson teok chigi
    0|kubi|-||Batangson teok chigi
    0|dwit|M||Hansonnal momtong an makki (retrocediendo)
    0|dwit|M||Hansonnal momtong an makki (retrocediendo)
    0|dwit|M||Hansonnal momtong an makki (retrocediendo)
    0|hak|A||Keumgang makki
    0|juchum|-||Keun doltzeogi
    0|juchum|-||Giro de 360°, keun doltzeogi
    90|juchum|A||Santeul makki (kihap)
    -90|juchum|M||Anpalmok momtong hecho makki
    -90|junto|B||Arae hecho makki
    90|juchum|A||Santeul makki
    0|hak|A||Keumgang makki
    0|juchum|-||Keun doltzeogi
    0|juchum|-||Giro de 360°, keun doltzeogi
    0|hak|A||Keumgang makki
    0|juchum|-||Keun doltzeogi
    0|juchum|-||Giro de 360°, keun doltzeogi
    -90|juchum|A||Santeul makki (kihap)
    90|juchum|M||Anpalmok momtong hecho makki
    90|junto|B||Arae hecho makki
    -90|juchum|A||Santeul makki
    0|hak|A||Keumgang makki
    0|juchum|-||Keun doltzeogi
    0|juchum|-||Giro de 360°, keun doltzeogi`,
  'Taebaek (3.er dan)': `
    90|beom|B||Sonnal arae hecho makki
    90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    -90|beom|B||Sonnal arae hecho makki
    -90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    0|kubi|A||Jebipum mok chigi
    0|kubi|M||Agarre, momtong baro jireugi
    0|kubi|M||Agarre, momtong baro jireugi
    0|kubi|M||Agarre, momtong baro jireugi (kihap)
    -90|dwit|A||Keumgang momtong makki
    -90|dwit|-||Danggyo teok jireugi
    -90|dwit|M||Momtong yeop jireugi
    -90|hak|-||Jageun doltzeogi
    -90|kubi|-|x|Yeop chagi, palkup pyojeok chigi
    90|dwit|A||Keumgang momtong makki
    90|dwit|-||Danggyo teok jireugi
    90|dwit|M||Momtong yeop jireugi
    90|hak|-||Jageun doltzeogi
    90|kubi|-|x|Yeop chagi, palkup pyojeok chigi
    180|dwit|M||Sonnal momtong makki
    180|kubi|M||Pyeonsonkkeut sewo jjireugi
    180|dwit|-||Giro, deungjumeok bakkat chigi
    180|kubi|M||Momtong bandae jireugi (kihap)
    90|kubi|M||Gawi makki
    90|kubi|M|x|Ap chagi, momtong dubeon jireugi
    -90|kubi|M||Gawi makki
    -90|kubi|M|x|Ap chagi, momtong dubeon jireugi`,
  'Pyongwon (4.º dan)': `
    0|junto|B||Sonnal arae hecho makki
    0|junto|-||Tongmilgi
    -90|dwit|B||Hansonnal arae makki
    90|dwit|M||Hansonnal momtong bakkat makki
    90|kubi|-||Palkup ollyeo chigi
    -90|dwit|M|x|Ap chagi, dwidora yeop chagi, sonnal momtong makki
    -90|dwit|B||Sonnal arae makki
    0|juchum|A||Geodeureo eolgul yeop makki
    0|juchum|-||Danggyo teok chigi doble (kihap)
    0|kkoa|-||Meongye chigi
    0|juchum|A||Hecho santeul makki
    0|hak|-||Keumgang makki, jageun doltzeogi
    -90|kubi|-|x|Yeop chagi, palkup ollyeo chigi
    90|dwit|M|x|Ap chagi, dwidora yeop chagi, sonnal momtong makki
    90|dwit|B||Sonnal arae makki
    0|juchum|A||Geodeureo eolgul yeop makki
    0|juchum|-||Danggyo teok chigi doble (kihap)
    0|kkoa|-||Meongye chigi
    0|juchum|A||Hecho santeul makki
    0|hak|-||Keumgang makki, jageun doltzeogi
    90|kubi|-|x|Yeop chagi, palkup pyojeok chigi`,
  'Sipjin (5.º dan)': `
    0|junto|A||Hwangso makki
    90|dwit|M||Sonbadak geodeureo momtong bakkat makki
    90|kubi|M||Pyeonsonkkeut eopeo jjireugi, momtong dubeon jireugi
    180|juchum|A||Hecho santeul makki
    180|juchum|M||Momtong yeop jireugi (kihap)
    0|juchum|-||Meongye chigi
    -90|dwit|M||Sonbadak geodeureo momtong bakkat makki
    -90|kubi|M||Pyeonsonkkeut eopeo jjireugi, momtong dubeon jireugi
    180|juchum|A||Hecho santeul makki
    180|juchum|M||Momtong yeop jireugi (kihap)
    0|juchum|-||Meongye chigi
    180|dwit|M||Sonbadak geodeureo momtong bakkat makki
    180|kubi|M||Pyeonsonkkeut eopeo jjireugi, momtong dubeon jireugi
    180|dwit|B||Sonnal arae makki
    180|kubi|-||Bawi milgi
    -90|juchum|M||Sonnaldeung momtong hecho makki
    -90|juchum|B||Sonnal arae hecho makki
    -90|-|B||Arae hecho makki (subiendo despacio)
    0|kubi|M||Kkeureo olligi
    0|kubi|-||Bawi milgi
    0|kubi|M|x|Ap chagi, chettari jireugi
    0|kubi|M|x|Ap chagi, chettari jireugi
    0|kkoa|-|x|Ap chagi, geodeureo deungjumeok eolgul ap chigi (kihap)
    180|kubi|-||Bawi milgi
    180|beom|B||Sonnal otgoreo arae makki
    180|dwit|M||Sonnaldeung momtong makki
    180|dwit|M||Chettari jireugi
    180|dwit|M||Chettari jireugi`,
  'Jitae (6.º dan)': `
    90|dwit|M||Momtong bakkat makki
    90|kubi|M||Eolgul makki, momtong baro jireugi
    -90|dwit|M||Momtong bakkat makki
    -90|kubi|M||Eolgul makki, momtong baro jireugi
    0|kubi|B||Arae makki
    0|dwit|A||Hansonnal eolgul makki
    0|dwit|B|x|Ap chagi, sonnal arae makki
    0|dwit|M||Momtong bakkat makki
    0|dwit|B|x|Ap chagi, sonnal arae makki
    0|kubi|A||Eolgul makki
    0|kubi|A||Keumgang jireugi
    0|kubi|M||Momtong an makki doble
    0|dwit|B||Hansonnal arae makki (retrocediendo)
    0|kubi|M|x|Ap chagi, momtong dubeon jireugi
    90|juchum|A||Hwangso makki
    90|juchum|B||Arae yeop makki
    90|juchum|M||Hansonnal momtong yeop makki
    90|juchum|M||Mejumeok pyojeok chigi (kihap)
    90|hak|B||Arae yeop makki
    90|hak|-|x|Jageun doltzeogi, yeop chagi, arae yeop makki
    180|kubi|M|x|Jageun doltzeogi, yeop chagi, momtong baro jireugi
    180|kubi|M||Momtong bandae jireugi (kihap)
    90|dwit|B||Sonnal arae makki
    90|dwit|M||Sonnal momtong makki
    -90|dwit|B||Sonnal arae makki
    -90|dwit|M||Sonnal momtong makki`,
  'Cheonkwon (7.º dan)': `
    0|junto|-||Nalgae pyogi
    0|beom|-||Bamjumeok sosum chigi
    0|kubi|-||Hansonnal bitureo makki
    0|kubi|M||Agarre, momtong baro jireugi
    0|kubi|-||Hansonnal bitureo makki
    0|kubi|M||Agarre, momtong baro jireugi
    0|kubi|-||Hansonnal bitureo makki
    0|kubi|B|x|Yeop chagi (kihap), arae makki
    0|kubi|M||Momtong bandae jireugi
    -90|dwit|M||Geodeureo momtong bakkat makki
    -90|dwit|M||Hwidulleo makki, momtong yeop jireugi
    -90|dwit|M||Hwidulleo jabadanggigi, momtong yeop jireugi
    90|dwit|M||Geodeureo momtong bakkat makki
    90|dwit|M||Hwidulleo makki, momtong yeop jireugi
    90|dwit|M||Hwidulleo jabadanggigi, momtong yeop jireugi
    180|kubi|M||Anpalmok momtong bitureo makki
    180|kubi|M||Momtong bandae jireugi
    180|kubi|M|x|Ap chagi, momtong bandae jireugi
    180|dwit|B||Sonnal arae makki
    180|dwit|B||Momtong makki, geodeureo arae makki
    -90|juchum|A||Keumgang yeop jireugi
    -90|juchum|A|x|Dolgae pyojeok chagi, keumgang yeop jireugi
    0|dwit|A||Sonnal oesanteul makki
    180|dwit|A||Sonnal oesanteul makki
    ?|beom|-||Taesan milgi
    ?|beom|-||Taesan milgi`,
  'Hansu (8.º dan)': `
    0|kubi|M||Sonnaldeung momtong hecho makki
    0|kubi|-||Dumejumeok yanggyeopguri chigi
    0|kubi|A||Oesanteul makki
    0|kubi|M||Momtong baro jireugi
    0|kubi|A||Oesanteul makki
    0|kubi|M||Momtong baro jireugi
    0|kubi|A||Oesanteul makki
    0|kubi|M||Momtong baro jireugi
    0|kubi|M||Sonnaldeung momtong hecho makki
    45|kubi|-||Kaljaebi
    45|-|M||Dujumeok jechyeo jireugi (gyeotdari seogi)
    135|juchum|B||Anpalmok arae pyojeok makki
    45|dwit|A||Sonnal keumgang makki
    45|hak|-||Jageun doltzeogi
    135|kubi|A|x|Yeop chagi, jebipum mok chigi
    135|kkoa|-|x|Ap chagi, deungjumeok eolgul ap chigi (kihap)
    -135|juchum|-||Hansonnal yeop chigi
    45|juchum|-|x|Pyojeok chagi, palkup pyojeok chigi
    -45|kubi|-||Kaljaebi
    -45|-|M||Dujumeok jechyeo jireugi (gyeotdari seogi)
    -135|juchum|B||Anpalmok arae pyojeok makki
    -45|dwit|A||Sonnal keumgang makki
    -45|hak|-||Jageun doltzeogi
    -135|kubi|A|x|Yeop chagi, jebipum mok chigi
    -135|kkoa|-|x|Ap chagi, deungjumeok eolgul ap chigi (kihap)
    135|juchum|-||Hansonnal yeop chigi
    -45|juchum|-|x|Pyojeok chagi, palkup pyojeok chigi`,
  'Ilyeo (9.º dan)': `
    0|dwit|M||Sonnal momtong makki
    0|kubi|M||Momtong jireugi
    90|dwit|A||Keumgang momtong makki
    180|dwit|M||Sonnal momtong makki
    180|dwit|M||Momtong baro jireugi
    180|hak|M||Pyeonsonkkeut sewo jjireugi, ogeum seogi (kihap)
    -90|dwit|A|x|Oesanteul makki con yeop chagi, otgoreo eolgul makki
    -90|kubi|M||Agarre, momtong jireugi
    0|dwit|A||Keumgang momtong makki
    90|dwit|M||Sonnal momtong makki
    90|dwit|M||Momtong baro jireugi
    90|hak|M||Pyeonsonkkeut sewo jjireugi, ogeum seogi (kihap)
    180|dwit|A|x|Oesanteul makki con yeop chagi, otgoreo eolgul makki
    180|kubi|M||Agarre, momtong jireugi
    -90|dwit|A||Keumgang momtong makki
    ?|junto|-||Dujumeok heori junbi
    ?|dwit|A|x|Ap chagi, twio yeop chagi, otgoreo eolgul makki
    ?|kubi|M||Agarre, momtong jireugi
    ?|dwit|A||Keumgang momtong makki
    ?|junto|-||Dujumeok heori junbi
    ?|dwit|A|x|Ap chagi, twio yeop chagi, otgoreo eolgul makki`,
};

export const POOMSAE = Object.fromEntries(Object.entries(FORMS).map(([name, text]) => [
  name,
  text.trim().split('\n').map((line, i) => {
    const [dir, stance, arms, kick, tech] = line.trim().split('|');
    return { n: i + 1, dir: dir === '?' ? null : Number(dir), stance, arms, kick: kick === 'x', tech };
  }),
]));

export const STANCE_NAMES = {
  ap: 'Ap seogi', kubi: 'Ap kubi', dwit: 'Dwit kubi', beom: 'Beom seogi',
  juchum: 'Juchum seogi', junto: 'Pies juntos', kkoa: 'Kkoa seogi', hak: 'Hakdari seogi', '-': '',
};
export const DIRECTION_NAMES = { 0: 'al frente', 90: 'a tu izquierda', '-90': 'a tu derecha', 180: 'atrás',
  45: 'en diagonal, al frente y a tu izquierda', '-45': 'en diagonal, al frente y a tu derecha',
  135: 'en diagonal, atrás y a tu izquierda', '-135': 'en diagonal, atrás y a tu derecha' };

export const isBlackBelt = (name) => !name.startsWith('Taegeuk');
