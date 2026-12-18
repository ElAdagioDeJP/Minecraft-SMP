# Notas de diseño — lenguaje visual de minecraft.net

Fuente: HTML + CSS real de `webSDK.min.css`, `mc-components.min.css` y `clientlib-site.css`, y las páginas *about-minecraft*, *minecraft-tips-for-beginners*, *play-with-friends* y home (consultadas 2026-12-17). Temas: `MC_Theme_Vanilla`, `MC_Bg_Inherit_Light/Dark`.

## 1. Paleta de colores (tokens reales)

| Rol | HEX | Notas |
|---|---|---|
| Verde CTA / marca | `#3C8527` | `green-5`; fondo de botón primario y enlaces en claro |
| Verde sombra (bevel inferior) | `#2A641C` | `green-6`; texto de sombra y estado activo |
| Verde luz (bevel superior) | `#52A535` | `green-4` |
| Verde claro / hover / enlace | `#6CC349` / `#86D562` / `#A0E081` | `green-3/2/1`; hover de nav y enlaces de footer |
| Fondo oscuro principal | `#0C0B0B` / `#171615` | negro cálido; el sitio usa también `#000` y `#262423` |
| Superficie / panel oscuro | `#343E40` / `#3D3938` | hover de botón outline y gradiente gris |
| Tarjeta / pergamino claro | `#FCF5F1` / `#EDE5E2` | `off-white`, `grey-1`; tarjetas CardD y fondos claros |
| Piedra UI / borde claro | `#D0C5C0` / `#ABA09C` | `grey-2/3`; botón secundario gris |
| Texto principal | `#FFFFFF` en oscuro, `#313131` en claro | cuerpo secundario `#D0C5C0` / `#ABA09C` |
| Bordes duros | `#171615` / `#262423` | 2–4 px (hasta 16 px en CardD); nunca grises suaves de 1 px |
| Acento oro/naranja | `#FFC42B` / `#FFD953` / `#FF791A` | badges, Marketplace, promos |
| Acento cian / rosa / azul | `#70DFFF` / `#E833C2` / `#0855DB` | Legends, Realms, Education |
| Realms / fiestas | `#7345E5` (sombra `#4A1CAC`, luz `#A163F2`) | botón `MC_Style_DeepBlue` |
| Texturas (recreación) | tierra `#79553A/#966C4A/#5D4037`; hierba `#5D923A/#7CBD56/#4F7F2E`; piedra `#7F7F7F/#8A8A8A/#6F6F6F`; madera `#9C7F4E/#B8945F/#6B5133` | paleta recomendada para patrones CSS/SVG |
| Gradientes oficiales | verde `linear-gradient(180deg,#6CC349,#52A535 50%,#3C8527)`; gris `180deg,#3D3938,#262423 50%,#171615`; claro `180deg,#FCF5F1,#EDE5E2 50%,#D0C5C0` | solo en fondos amplios, no en botones |

## 2. Tipografías y sustitutos (Google Fonts)

Oficiales: `MinecraftTenv2`/`MinecraftTen` (titulares del tema Vanilla), `MinecraftSeven-v2` (card headings y UI secundaria), `MinecraftFive-v2`/`MinecraftSixteen` (Dungeons), y **Noto Sans** para cuerpo, nav y botones. Stacks reales: `--mc-vanilla-fontlist:"MinecraftTenv2","MinecraftTen","Noto Sans",...`; `--mc-default--fontlist:"Noto Sans",...`.

| Uso | Fuente recomendada | Reglas |
|---|---|---|
| Display / hero / logo (poco texto) | **Press Start 2P** | 400; mayúsculas; 24–36 px móvil, 40–64 px desktop; tracking 0 a `.02em`; nunca párrafos |
| H2, H3, subtítulos de sección | **Silkscreen** (400/700) | Alternativa más estrecha y elegante que Press Start 2P; 24–48 px desktop; uppercase o capitalización de frase |
| Botones, badges, labels, kickers | **Silkscreen** 700 | 12–18 px, uppercase, `letter-spacing:.04em–.08em` |
| H4, chips, tags, cifras destacadas | **Pixelify Sans** (400–700) | 18–24 px; más legible en tamaños medios; no usar en párrafos largos |
| Stats tipo consola / contadores | **VT323** | Solo números/código; 22–28 px; evitar en titulares (parece terminal, no Minecraft) |
| Cuerpo, nav, formularios | **Noto Sans** (400/500/700/800) | 16–18 px, línea 1.5–1.65; es la fuente oficial del cuerpo |

Detalles: `text-shadow: 0 2px 0 #2A641C` (o `#171615`) en titulares pixel sobre imagen; `-webkit-font-smoothing: none` en fuentes pixel; tamaños en múltiplos de 4/8 px. Máximo 2 fuentes pixel + 1 sans.

## 3. Botones CTA (valores reales de `.MC_Button`)

- **Primario sólido (`MC_Button_Primary`, verde):** fondo `#3C8527`; `border:2px solid #171615`; `border-radius:0`; `box-shadow: inset 0 -6px 0 #2A641C`; texto blanco Noto Sans 600, 16 px/1, `letter-spacing:.03em`; `min-width:90px; padding:12px 13px`; capa `::before` con `inset 2px 2px 0 rgba(255,255,255,.2), inset -2px -2px 0 rgba(255,255,255,.1)`. Hover: overlaya blanca al 20 % (`linear-gradient(0deg,rgba(255,255,255,.2),rgba(255,255,255,.2))`). Activo: fondo `#2A641C`, `box-shadow:none`.
- **Hero con muescas (`MC_Button_NotchedHero` + `Green_1`):** texto Minecraft Ten mayúsculas, 24 px, peso 800, `letter-spacing:.03em`, `text-shadow:0 2px 0 #2A641C`; `padding:15px 22px; min-width:76px`; fondo `#3C8527`; `box-shadow: inset 0 -4px 0 #2A641C, inset 0 4px 0 #52A535`; `filter:drop-shadow(0 4px 0 rgba(0,0,0,.25))`; muescas laterales `::before/::after` de 7×42 px en `#2A641C` a −7 px. Hover: oscurece 15–20 %; activo: `#2A641C`, sin drop-shadow.
- **Outline / secundario (header “Buy Now”):** fondo transparente, `border:2px solid #3C8527`, texto `#6CC349`, 800, mayúsculas, `letter-spacing:.03em`, `min-height:50px; padding:8px 24px`; hover `#343E40` + texto `#86D562`; incluye flecha pixel (`clip-path`, 14×8 px) a la derecha.
- **Secundario gris (`Grey_2`):** fondo `#D0C5C0`, sombra `inset 0 -6px 0 #ABA09C`, texto `#262423`, peso 600; activo `#ABA09C`.
- **Variantes de acento:** DeepBlue/Realms `#7345E5` + sombras `#4A1CAC`/`#A163F2`; Gold/Marketplace `#FFC42B` + texto `#171615`; azul Education `#3A87F4`. Misma geometría dura, 0 radius.
- **Tamaños:** CTA estándar alto 44–48 px (móvil, ancho completo en hero), hero 54–60 px; icono/flecha separado 12 px; touch target mínimo 44 px. Foco: `outline:2px solid #fff` o color de foco + contraste, nunca eliminar el foco.

```css
.btn-mc{border:2px solid #171615;border-radius:0;background:#3C8527;color:#fff;padding:14px 22px;
  font:700 16px/1 "Noto Sans",sans-serif;letter-spacing:.03em;text-transform:uppercase;
  box-shadow:inset 0 -6px 0 #2A641C,inset 2px 2px 0 rgba(255,255,255,.2),inset -2px -2px 0 rgba(255,255,255,.1);}
.btn-mc:hover{background:#45962D}.btn-mc:active{background:#2A641C;box-shadow:none;transform:translateY(4px)}
```

## 4. Estructura de páginas (patrones repetidos)

- **Header:** barra fija/absoluta sobre el hero, oscura o transparente, 64 px móvil / 80 px desktop, contenido a 1440 px. Izquierda: logo Minecraft. Centro-izquierda: nav principal `GAMES · SHOP · EXPLORE · COMMUNITY · SUPPORT` en Noto Sans 12–13 px, 700, mayúsculas, tracking `.08em`, blanco, hover `#86D562`; mega-menú desplegable. Derecha: iconos buscar/cuenta y CTA outline “Buy Now”. Móvil: logo + iconos + hamburguesa; panel a pantalla completa y CTA inferior fija.
- **Hero:** imagen/arte a sangre completa (escena del juego con personajes y paisaje voxel), altura ~700 px desktop / 560–640 px móvil; arte centrado, logo/título pixel grande, subtítulo corto y 1 CTA primario (a veces 2.º outline). Degradado oscuro y borde inferior escalonado (`MC_Fade` con `clip-path` escalonado) para fundir con la siguiente sección.
- **Bloques de contenido:** contenedor centrado `max-width:1192–1280px` (oficial 1192 para rejillas, 1440 para footer); secciones cada 64–96 px desktop / 48–56 px móvil. Patrones: `textBannerA` (ilustración/logo grande + H2 + frase + CTA sobre fondo ilustrado), `carousel` horizontal (portada + etiqueta + título + blurb + enlace), `mediaBlockB` 50/50 alternando imagen/icono pixel y texto, `stripeA` como cejilla sobre el título.
- **Cards:** rejillas de 3–4 columnas, `gap:24px`, imagen 16:9 o 1:1; título corto (Minecraft Seven/pixel) + descripción 14 px en `#ABA09C`/`#D0C5C0` + enlace con flecha pixel o botón. Tarjetas destacadas tipo `CardD`: contenido en `#FCF5F1` con borde negro de 16 px y acordeón interior; en móvil pasan a carrusel con scroll-snap o 1 columna.
- **Recorrido real:** *About*: hero → tablets de plataformas/features → carrusel “Discover” → “How Minecraft works” (3 tarjetas: Gather, Survive, Build) → carrusel de modos → bloque “Play with Friends” con acordeones Online/Realms/Co-op → carrusel “Expand your world” → FAQ. *Tips*: stripe → hero con 4 tarjetas-ancla → carruseles “Get started / Beginners / Level up” → FAQ/CTA final. *Friends*: textBanner hero → 2 mediaBlockB → rejilla de experiencias de creadores → banner Realms → rejilla Parties/Co-op → banner final.
- **Separadores:** franjas ilustradas a sangre (`dividerB`) entre secciones; alternan fondos oscuros, arte luminoso y, a veces, color plano (p. ej. azul `#0855DB` o verde `#3C8527`).
- **Footer:** franja social negra centrada (“Follow Minecraft” en mayúsculas + 8 iconos cuadrados); debajo, fondo `#0C0B0B`/negro: bloque de marca a la izquierda (logo, copyright, “Minecraft Usage Guidelines”) y ~5 columnas de enlaces a la derecha (Games, Community, Shop, Support, Account), títulos blancos 14–18 px y enlaces `#A0E081` de 12 px, padding 64 px; fila inferior con selector de idioma y logos Mojang/Microsoft/Xbox.

## 5. Texturas y patrones Minecraft con CSS/SVG

- Clases oficiales: `.MC_Blocks_Dirt`, `.MC_Blocks_Grass`, `.MC_Blocks_Stone` usan PNGs tileables: `https://www.minecraft.net/content/dam/minecraftnet/franchise/component-library/blocks/{dirt,grass,stone}.png`. Para un proyecto propio, recrearlos como SVG inline data-URI de 16×16 ampliado ×4 (`background-size:64px 64px; image-rendering:pixelated`) o textura PNG propia 16×16 con `background-repeat:repeat`.
- **Tierra (dirt):** base `#79553A` con bloques de 1–4 px en `#966C4A`, `#866043` y `#5D4037`. **Hierba:** mismas filas de tierra + franja superior de 4 px (de 16) en verdes `#5D923A/#7CBD56/#4F7F2E` con borde dentado. **Piedra:** base `#7F7F7F` con grupos de píxeles `#8A8A8A/#6F6F6F/#9A9A9A`. **Madera:** tablones horizontales de 16 px (`repeating-linear-gradient(0deg,#B8945F 0 14px,#6B5133 14px 16px)`), vetas `#9C7F4E` y juntas verticales alternadas.
- **Uso:** solo como bandas de 24–56 px entre secciones, fondo de paneles/footer o textura de tarjeta; no detrás de párrafos largos. En tarjetas, piedra + borde `4px solid #171615`; en cortes de sección, franja de hierba/tierra con `box-shadow: inset 0 -4px 0 #171615`.
- **Bordes biselados:** `box-shadow: inset 0 4px 0 rgba(255,255,255,.2), inset 0 -4px 0 rgba(0,0,0,.35)`; esquinas escalonadas con `clip-path: polygon(...)` en 2 pasos de 4 px o pseudo-elementos de 4–8 px; sombra exterior dura `0 4px 0 #171615` o `drop-shadow(0 4px 0 rgba(0,0,0,.25))`. Cero `blur`, cero `border-radius`.
- **Fades escalonados:** bandas de 56–64 px con `clip-path` de “escalera” (rectángulos de 20–40 px) y `background` del color de la sección siguiente, como hace `MC_Fade`.

```css
.tex-dirt{background-color:#79553A;background-size:64px 64px;image-rendering:pixelated;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' shape-rendering='crispEdges'%3E%3Crect width='16' height='16' fill='%2379553a'/%3E%3Cpath fill='%23966c4a' d='M1 2h3v2H1zM9 1h4v2H9zM4 7h3v3H4zM11 9h3v2h-3zM2 12h4v2H2zM12 14h2v1h-2z'/%3E%3Cpath fill='%235d4037' d='M6 3h2v3H6zM13 5h2v3h-2zM1 9h2v2H1zM8 12h3v2H8z'/%3E%3C/svg%3E");}
.tex-grass{border-top:8px solid #5D923A;background-color:#79553A;background-size:64px 64px;image-rendering:pixelated;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' shape-rendering='crispEdges'%3E%3Crect y='4' width='16' height='12' fill='%2379553a'/%3E%3Cpath fill='%237cbd56' d='M0 0h16v4H0z'/%3E%3Cpath fill='%234f7f2e' d='M0 2h5v2H0zM8 1h4v2H8zM13 3h3v2h-3z'/%3E%3Cpath fill='%235d4037' d='M3 7h3v2H3zM10 10h3v2h-3zM6 13h2v2H6z'/%3E%3C/svg%3E");}
```

## 6. Escala tipográfica y espaciado (390 móvil / 1440 desktop)

Escala real de `MC_Heading_*` (desktop): H1 72/72 px, H2 56/56, H3 40/40 (`letter-spacing:.04em`), H4 24/28, H5 18/24, H6 16/20; body 16/24 (1.5); blurb de card 14/24; nav 12–13/12; hero notch 24 px. `letter-spacing` de H1/H2: `-.015em`.

| Elemento | 390 px (móvil) | 1440 px (desktop) |
|---|---|---|
| H1 | Press Start 2P 26–30 px / 1.25 (o Silkscreen 34) | Press Start 2P 48–60 px / 1.15 (máx. 2–3 líneas) |
| H2 | Silkscreen 22–24 px / 1.25 | Silkscreen 40–48 px / 1.15 (oficial 56 con Minecraft Ten) |
| H3 | Silkscreen 16–18 px / 1.35 | Silkscreen 24–32 px / 1.25 |
| H4 / lead | Pixelify Sans 18–20 px / 1.35 | Pixelify Sans 22–24 px / 1.35 |
| Cuerpo | Noto Sans 16/26 px | Noto Sans 18/30 px (máx. 65–72 caracteres) |
| Label / nav / botón | Silkscreen 11–12 px; botón 14–16 px | Silkscreen/Noto 12–13 px; botón 16–18 px |
| Contenedor | padding lateral 20 px; todo 1 columna | `max-width:1200–1280px`; padding 32–48 px; 3–4 columnas |
| Header | 64 px | 80 px |
| Hero | 560–620 px alto | 700–780 px alto |
| Secciones | padding vertical 48–56 px; gap 24–32 px | padding vertical 80–96 px; gap 24–32 px; rejillas gap 24–32 px |
| Ritmo | base 4 px: 8/12/16/24/32/48/64 | 8/16/24/32/48/64/80/96 |

Reglas responsive: en móvil, CTA del hero a ancho completo y apilados con gap 12 px; carruseles con scroll-snap y `overflow-x:auto` (sin ocultar el scroll); títulos máx. 390 px sin desbordar (usar `clamp()` y `overflow-wrap`); nunca escalar fuentes pixel con `vw` puro (saltos bruscos): usar breakpoints.

## 7. 10 reglas de oro (y errores a evitar)

1. **Rejilla de píxel antes que nada:** `border-radius:0` global, medidas múltiplos de 4/8, sombras duras o biseles; si aparece una curva suave o blur, ya no es Minecraft.
2. **Base oscura cálida + verde tierra + pergamino:** `#0C0B0B/#171615` de fondo, `#3C8527` para acción, `#FCF5F1/#EDE5E2` para tarjetas; acentos (`#FFC42B`, `#70DFFF`, `#7345E5`) solo en momentos concretos.
3. **Dos idiomas tipográficos:** pixel para títulos/botones/labels (Silkscreen/Press Start 2P) y Noto Sans para leer; párrafos nunca en pixel.
4. **CTA con volumen de bloque:** bevel inferior oscuro de 4–6 px, luz superior, borde oscuro, sombra dura y estado `:active` que “se hunde”; texto en mayúsculas con tracking.
5. **El arte es el héroe:** usar escenas voxel/renders propios a sangre completa (no fotos genéricas ni ilustraciones vectoriales planas) con degradado oscuro para que el texto respire.
6. **Textura como condimento:** tierra, hierba, piedra y madera en bandas, marcos y paneles; no empapelar todo el fondo ni poner texto verde sobre tierra.
7. **Ritmo editorial, no plantilla SaaS:** alternar banner ilustrado → bloque 50/50 → carrusel/rejilla 3–4 → FAQ; incluir “divisores” de paisaje entre secciones.
8. **Detalles de interfaz de juego:** flechas pixel, muescas laterales, bordes escalonados, etiquetas tipo “badge” y acordeones con signo `+`/`−` pixel; microinteracciones de 1–2 px, no animaciones elásticas.
9. **Contraste y foco siempre:** blanco sobre `#3C8527` o `#171615`; foco visible; texto muted `#D0C5C0` sobre oscuro; nunca texto `#86D562` pequeño sobre fondo claro.
10. **Contenido original y rápido:** arte/iconos propios (o recursos con licencia), texturas SVG ligeras, `image-rendering:pixelated` solo en texturas/iconos pixel, lazy-load en arte grande; nada de copiar el logo oficial como si fuera propio.

**Errores que rompen el look:** `rounded-lg`/píldoras, sombras `shadow-xl` difusas, glassmorphism, degradados pastel, emojis como iconos, mezclar 4+ fuentes pixel, usar Press Start 2P en párrafos, verde neón `#00FF00`, aspecto “dashboard oscuro genérico”, texturas pixeladas en renders/fotos de alta resolución (se ven borrosas), abusar de caras Creeper o del logo ajeno, y rellenar de tierra zonas con texto largo.
