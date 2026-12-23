const globals = require('globals');
const js = require('@eslint/js');

module.exports = [
    js.configs.recommended,
    {
        languageOptions: { globals: globals.node, sourceType: 'commonjs' },
        rules: { curly: 'error', eqeqeq: 'error', 'prefer-const': 'error' }
    }
];
