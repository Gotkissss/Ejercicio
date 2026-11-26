// Configuración de los tests (separada de vite.config.ts para que el build de
// producción no necesite Vitest, que es solo dependencia de desarrollo).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
