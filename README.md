# AnalizarPoomsae

Web app para analizar poomsae de taekwondo con detección de postura. Funciona entera en el navegador: los vídeos no se suben a ningún servidor.

## Qué hace

- **Analizar**: subes un vídeo de tu poomsae y la app detecta el esqueleto fotograma a fotograma ([MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)). Da como resultado:
  - posiciones detectadas (ap kubi, dwit kubi, juchum seogi, ap seogi, moa/naranhi seogi) y una línea de tiempo,
  - número de patadas y su altura,
  - inclinación y estabilidad del tronco,
  - consejos concretos ("en ap kubi la rodilla delantera está poco flexionada…").
- **Localizar a la persona**: busca cuerpos por zonas en varios momentos del vídeo, descarta los objetos que no se mueven y sigue a la persona aunque se la vea pequeña. Si se equivoca, se puede señalar a mano sobre el vídeo.
- **Tramo**: «Empieza aquí» y «Termina aquí» limitan el análisis a una parte del vídeo, útil si trae varias actuaciones.
- **Varias personas a la vez**: con «Analizar a: Todas» sigue a cada persona por separado (hasta 6) y da a cada una su nota, sus movimientos y sus consejos.
- **Evaluar por movimientos**: si eliges tu poomsae (Taegeuk 1-8 o los nueve de cinturón negro, de Koryo a Ilyeo), la app busca cada movimiento en el vídeo y revisa la posición, la dirección, la altura de los brazos y las patadas. Marca los que están bien, los que conviene revisar (medida poco precisa), los que hay que mejorar (y por qué) y los que no encuentra. Pulsa uno para verlo en el vídeo.
- **Comparar**: compara la ejecución de un alumno con una referencia (el maestro). Alinea los dos vídeos aunque vayan a distinto ritmo (*Dynamic Time Warping*) y da:
  - una puntuación de precisión de 0 a 100, donde 0 equivale a quedarse quieto,
  - una gráfica de similitud a lo largo del poomsae (clic para saltar a ese momento),
  - la puntuación de cada articulación (rodillas, caderas, codos, hombros),
  - los tramos de la referencia que faltan,
  - los momentos con más error, con el texto de la corrección. Las articulaciones mal colocadas se marcan en rojo sobre el vídeo.
  - Maestro y alumno se reproducen a la vez y en el mismo movimiento, con cámara lenta, avance paso a paso, repetición de un tramo y los dos esqueletos superpuestos en 3D (se puede girar la vista).
  - La referencia se puede guardar como `.json` y reutilizar.
- **Cámara**: análisis en directo con la webcam (posición y ángulos en tiempo real). Puedes grabar y comparar con la referencia.

## Cómo usarla

Descarga `AnalizarPoomsae.html` y ábrelo con doble clic en Chrome o Edge. No hay que instalar nada. Hace falta internet para descargar el detector de postura.

Para tocar el código, sirve la carpeta con cualquier servidor estático y abre http://localhost:8080:

```bash
npx serve -l 8080 .
```

Después de cambiar algo, regenera el archivo único con `npm install` y `npm run build`.

### Consejos para grabar

- Cámara fija, a la altura de la cintura y a 3-4 m.
- Todo el cuerpo visible durante todo el poomsae, con buena luz y fondo despejado.
- Para comparar, graba al alumno y a la referencia desde el mismo ángulo.

## Limitaciones

El análisis usa la postura 3D que MediaPipe estima con una sola cámara: la profundidad es aproximada y de espaldas se equivoca más. La clasificación de posiciones es heurística y orientativa. La puntuación compara ángulos articulares y la orientación del cuerpo respecto al inicio, no el desplazamiento por el tapiz.

En la evaluación por movimientos hay que empezar mirando a la cámara y marcar una breve pausa al final de cada técnica. De los brazos solo se revisa la altura final, no qué técnica es ni con qué mano. No se comprueba qué pie va delante. La numeración de los movimientos puede variar entre escuelas; se cambia en `js/poomsae.js`.

Las secuencias de cinturón negro salen de [taekwondo.fandom.com](https://taekwondo.fandom.com/wiki/Koryo) y no están contrastadas con el manual del Kukkiwon. Al final de Cheonkwon y de Ilyeo no se evalúa la dirección, porque no se ha podido confirmar.

Las referencias `.json` guardadas con la primera versión no sirven: vuelve a analizar el vídeo y guárdalas de nuevo.

## Desarrollo

```
index.html        interfaz (pestañas Analizar / Comparar / Cámara)
css/styles.css
js/analysis.js    lógica pura: ángulos, posiciones, patadas, DTW, puntuación y consejos
js/poomsae.js     secuencias de los 17 poomsae (editables)
js/movements.js   búsqueda y evaluación de cada movimiento
js/pose.js        MediaPipe Pose Landmarker (cargado desde CDN) y extracción por fotogramas
js/sync.js        reproducción sincronizada y esqueletos superpuestos
js/person.js      localización y seguimiento de la persona dentro de la imagen
js/draw.js        esqueleto superpuesto y gráfica
js/app.js         conexión con la interfaz
tests/            tests de la lógica (Node ≥ 18)
```

```bash
npm test
```
