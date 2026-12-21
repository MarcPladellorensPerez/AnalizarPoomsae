# AnalizarPoomsae

Web app para analizar poomsae de taekwondo con detección de postura. Funciona entera en el navegador: los vídeos no se suben a ningún servidor.

## Qué hace

- **Analizar**: subes un vídeo de tu poomsae y la app detecta el esqueleto fotograma a fotograma ([MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)). Da como resultado:
  - posiciones detectadas (ap kubi, dwit kubi, juchum seogi, ap seogi, moa/naranhi seogi) y una línea de tiempo,
  - número de patadas y su altura,
  - inclinación y estabilidad del tronco,
  - consejos concretos ("en ap kubi la rodilla delantera está poco flexionada…").
- **Comparar**: compara la ejecución de un alumno con una referencia (el maestro). Alinea los dos vídeos aunque vayan a distinto ritmo (*Dynamic Time Warping*) y da:
  - una puntuación de precisión de 0 a 100,
  - una gráfica de similitud a lo largo del poomsae (clic para saltar a ese momento),
  - la puntuación de cada articulación (rodillas, caderas, codos, hombros),
  - los momentos con más error, con el texto de la corrección. Las articulaciones mal colocadas se marcan en rojo sobre el vídeo.
  - La referencia se puede guardar como `.json` y reutilizar.
- **Cámara**: análisis en directo con la webcam (posición y ángulos en tiempo real). Puedes grabar y comparar con la referencia.

## Cómo usarla

No necesita compilación. Sirve la carpeta con cualquier servidor estático:

```bash
npx serve -l 8080 .
```

y abre http://localhost:8080. También se puede publicar con **GitHub Pages**: en Settings → Pages, elige la rama `main` y la carpeta raíz.

> La cámara solo funciona en `https://` o en `localhost`.

### Consejos para grabar

- Cámara fija, a la altura de la cintura y a 3-4 m.
- Todo el cuerpo visible durante todo el poomsae, con buena luz y fondo despejado.
- Para comparar, graba al alumno y a la referencia desde el mismo ángulo.

## Limitaciones

El análisis es en 2D a partir de un solo vídeo. La clasificación de posiciones es heurística y orientativa, sobre todo si la cámara está en diagonal. La puntuación compara ángulos articulares, no la dirección ni el desplazamiento por el tapiz.

## Desarrollo

```
index.html        interfaz (pestañas Analizar / Comparar / Cámara)
css/styles.css
js/analysis.js    lógica pura: ángulos, posiciones, patadas, DTW, puntuación y consejos
js/pose.js        MediaPipe Pose Landmarker (cargado desde CDN) y extracción por fotogramas
js/draw.js        esqueleto superpuesto y gráfica
js/app.js         conexión con la interfaz
tests/            tests de la lógica (Node ≥ 18)
```

```bash
npm test
```
