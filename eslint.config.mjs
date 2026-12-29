// ESLint del proyecto (decisión de Liber del 13/12/2026): sólo reglas que marcan errores reales, no estilo. La que
// encontró 13 descuidos en las pruebas (no-useless-assignment, auditoría del 12/12, A1-03) y las que señalan código que
// nunca corre o que hace otra cosa de la que parece. Corre en GitHub con `npm run lint`.
export default [
  { ignores: ['sitio/formkit/**', 'sitio/acceso/**', 'sitio/errores-y-avisos/**', 'sitio/vendor/**', 'docs/**', 'maquetas/**', 'node_modules/**', 'verificacion/**'] },
  {
    files: ['sitio/app/**/*.js', 'herramientas/**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      'no-useless-assignment': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-dupe-else-if': 'error',
      'no-unreachable': 'error',
      'no-self-assign': 'error',
      'no-const-assign': 'error',
      'no-func-assign': 'error',
      'no-unsafe-finally': 'error',
      'no-compare-neg-zero': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error'
    }
  },
  {
    files: ['sitio/app/**/*.js'],
    languageOptions: { sourceType: 'script' },
    // Lo que un Safari sin actualizar no entiende y detiene la pantalla sin avisar (pruebas por navegador, 29/12/2026)
    rules: {
      'no-restricted-syntax': ['error',
        { selector: 'Literal[regex.pattern=/\\(\\?<[!=]/], Literal[value=/\\(\\?<[!=]/], TemplateElement[value.raw=/\\(\\?<[!=]/]', message: 'Safari anterior a 16.4 no entiende (?<!…) ni (?<=…): se cae el archivo completo.' },
        { selector: 'CallExpression > MemberExpression.callee[property.name="checkVisibility"]', message: 'checkVisibility() no existe antes de Safari 17.4: usa getClientRects().length.' }]
    }
  }
];
