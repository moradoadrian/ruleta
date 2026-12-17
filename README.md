# Fire Blaze Studio · Ruleta Americana Doble Cero (0 · 00)

Recreación web profesional de una ruleta de casino estilo **Live Studio** con cilindro oficial de **38 casillas (`0`, `00` y `1–36`)**, física sincronizada en Canvas 2D High-DPI, audio procedural con Web Audio API y tapete interactivo de cristal oscuro (vista horizontal y vertical responsive).

## Arquitectura

- **Stack**: Svelte 5 + Vite + TypeScript estricto + HTML5 Canvas 2D High-DPI + Web Audio API + Vitest.
- **`src/engine/`**: motor de juego 100% desacoplado de la interfaz (secuencia americana de 38 casillas, generador criptográfico sin sesgo `crypto.getRandomValues`, catálogo completo de apuestas internas y externas, cálculo de pagos, gestión de saldo virtual y estadísticas).
- **`src/animation/wheelPhysics.ts`**: cinemática realista en 4 fases matemáticamente sincronizada con el resultado predeterminado.
- **`src/canvas/WheelRenderer.ts`**: renderizador 2D con caché *offscreen*, aro LED pulsante, estela de bola, chispas de impacto y foco dorado.
- **`src/audio/SoundEngine.ts`**: síntesis de sonido procedural (fichas, rodamiento, deflectores, trastes y victoria).

## Comandos

```bash
pnpm install
pnpm dev       # Servidor de desarrollo
pnpm test      # Pruebas unitarias (Vitest)
pnpm run check # Verificación estricta de Svelte y TypeScript
pnpm run build # Compilación de producción
```

> Nota: Aplicación de entretenimiento con créditos exclusivamente virtuales (sin dinero real ni pasarelas de pago).
