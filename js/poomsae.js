// Secuencias de los Taegeuk 1-8.
//
// Cada línea es: dirección | posición | brazos | patada | técnica
//   dirección: grados respecto al inicio; 90 = hacia tu izquierda, -90 = hacia tu derecha, 180 = atrás
//   posición:  ap (ap seogi), kubi (ap kubi), dwit (dwit kubi), beom (beom seogi),
//              juchum, junto (moa, pyeonhi, oen/oreun seogi), kkoa (dwikkoa seogi)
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
};

export const POOMSAE = Object.fromEntries(Object.entries(FORMS).map(([name, text]) => [
  name,
  text.trim().split('\n').map((line, i) => {
    const [dir, stance, arms, kick, tech] = line.trim().split('|');
    return { n: i + 1, dir: Number(dir), stance, arms, kick: kick === 'x', tech };
  }),
]));

export const STANCE_NAMES = {
  ap: 'Ap seogi', kubi: 'Ap kubi', dwit: 'Dwit kubi', beom: 'Beom seogi',
  juchum: 'Juchum seogi', junto: 'Pies juntos', kkoa: 'Dwikkoa seogi', '-': '',
};
export const DIRECTION_NAMES = { 0: 'al frente', 90: 'a tu izquierda', '-90': 'a tu derecha', 180: 'atrás' };
