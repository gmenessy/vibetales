import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ['.next/**', 'node_modules/**', 'data/**', 'out/**'],
  },
  {
    rules: {
      // Allow standard <img> for dynamic data URLs, local /api/media/, and SVG comic panels
      '@next/next/no-img-element': 'off',
    },
  },
];

export default eslintConfig;
