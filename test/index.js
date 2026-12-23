const assert = require('node:assert/strict');
const { test } = require('node:test');
const { rangeToEquation, rangeToInterval, textToRange } = require('..');

[
    // Invalid input
    { input: null, interval: null, equation: null, name: 'null input' },
    { input: '', interval: null, equation: null, name: 'empty string' },
    {
        input: 'asdf',
        interval: null,
        equation: null,
        name: 'unparsable string'
    },
    {
        input: '< 17 & > 18',
        interval: null,
        equation: null,
        name: 'invalid range with AND'
    },

    // Numeric
    { input: 32, interval: '32', equation: '32', name: 'numeric input' },

    // Single number
    { input: ' 123 ', interval: '123' },
    { input: ' 12.34 ', interval: '12.34' },
    { input: '01', interval: null, name: 'octals are not supported' },
    { input: '0', interval: '0' },
    { input: '.345', interval: '0.345' },
    { input: '5.', interval: '5' },
    { input: '-57', interval: '-57' },
    { input: '-.2', interval: '-0.2' },

    // List of numbers
    { input: '2 3', interval: '2, 3', equation: '2, 3' },
    { input: ' 12, 4', interval: '12, 4' },
    { input: '4 ; 5 ', interval: '4, 5' },
    { input: '5+6', interval: null, name: 'conflicting range +' },
    { input: '5,6', interval: '5, 6' },
    { input: '6 & 7 ', interval: null, name: 'conflicting range &' },
    { input: '6 | 7 ', interval: '6, 7' },
    { input: '1, 2, 3', interval: '1, 2, 3' },
    { input: '1 or 2 ; 3', interval: '1, 2, 3' },
    { input: '1 | 2 || 3', interval: '1, 2, 3' },

    // Ranges
    { input: '9 to 13', interval: '[9,13]', equation: '>=9 <=13' },
    { input: ' 1..17 ', interval: '[1,17]' },
    { input: '4-8', interval: '[4,8]' },
    { input: '3:12', interval: '[3,12]' },
    { input: '-9--8', interval: '[-9,-8]' },
    { input: '2~3', interval: '[2,3]' },
    { input: '*-0', interval: '[-Infinity,0]', equation: '<=0' },
    { input: '0-$', interval: '[0,Infinity]', equation: '>=0' },
    { input: '- infinity TO INF', interval: '[-Infinity,Infinity]' },
    { input: 'x 2 - x 5', interval: '(2,5)' },

    // List of ranges
    { input: '1, 2', interval: '1, 2' },
    { input: '1-2 , 3..4', interval: '[1,2], [3,4]' },
    { input: '1:2;3to4', interval: '[1,2], [3,4]' },

    // Equations
    { input: '>10', interval: '(10,Infinity]' },
    { input: '<=10', interval: '[-Infinity,10]' },
    { input: '<51 >=27', interval: '[27,51)' },
    { input: '<5 >5', interval: null, name: 'conflicting operations' },
    { input: '=2', interval: '2' },
    { input: '==22', interval: '22' },

    // Equation Ranges
    { input: '1 <= x <= 12', interval: '[1,12]' },
    { input: '-3>x>-11', interval: '(-11,-3)' },

    // Intervals
    { input: '[1,2]', interval: '[1,2]' },
    { input: '(1,2)', interval: '(1,2)' },
    { input: '<1,2>', interval: '(1,2)' },
    { input: '{1,2}', interval: '(1,2)' },
    { input: ']1,2[', interval: '(1,2)' },

    // Functionality
    { input: '9 to 5', interval: '[5,9]', name: 'reversed min/max' },
    { input: '1, 6-7', interval: '1, [6,7]', name: 'mixed formats' },
    { input: '[3,4],[5,6] 7-8', interval: '[3,4], [5,6], [7,8]' },
    {
        input: '>3 or <6',
        interval: '(3,Infinity], [-Infinity,6)',
        name: 'using OR'
    },
    { input: '>3 and <6', interval: '(3,6)', name: 'using AND' },
    { input: '>=1   <=3', interval: '[1,3]', name: 'multiple spaces' },
    { input: '1-5\n8', interval: '[1,5], 8', name: 'line breaks' },
    { input: '-1 - -5', interval: '[-5,-1]', name: 'reversed negatives' },
    { input: '[5,1)', interval: '(1,5]', name: 'reversed interval' },
    { input: '1-5, 3-8', interval: '[1,5], [3,8]', name: 'overlaps stay' },
    { input: '1-5 & 3-8', interval: '[3,5]', name: 'AND of overlaps' },
    { input: '3-8 & 1-5', interval: '[3,5]', name: 'AND, lower second' },
    { input: '>1 & <5 & <3', interval: '(1,3)', name: 'several ANDs' },
    { input: '>1 & <5, 8', interval: '(1,5), 8', name: 'AND before OR' },
    { input: '>1 & >=1', interval: '(1,Infinity]', name: 'AND, same min' },
    { input: '<=1 & <1', interval: '[-Infinity,1)', name: 'AND, same max' },
    { input: '>=1 >1 <=9 <9', interval: '(1,9)', name: 'strictest wins' },
    { input: '1 = x = 1', interval: '1', name: 'equation with equals' },
    { input: '5 < x < 1', interval: null, name: 'conflicting equation' },
    { input: '1 -2', interval: '1, -2', name: 'number then negative' },
    { input: '>1 <5,6>', interval: '(1,Infinity], (5,6)', name: 'both < uses' },
    { input: '4...07', interval: '[0.07,4]', name: 'dots then decimal' },
    {
        input: '1-999999999',
        interval: '[1,999999999]',
        name: 'huge ranges are not expanded'
    },

    // Open-ended or incomplete input
    { input: '1-', interval: null, name: 'missing end' },
    { input: '1,', interval: null, name: 'trailing separator' },
    { input: '1,,2', interval: null, name: 'empty list item' },
    { input: '1e5', interval: null, name: 'exponents are not supported' },
    { input: NaN, interval: null, name: 'NaN' },

    // A conflicting range anywhere makes everything invalid
    { input: '>3 <2, 1', interval: null, name: 'conflict first in list' },
    { input: '1, >3 <2, 4', interval: null, name: 'conflict inside list' },
    { input: '1, >3 <2', interval: null, name: 'conflict last in list' },
    { input: '1 and 3, 4', interval: null, name: 'conflicting AND in list' }
].forEach(scenario => {
    test(scenario.name || `parses: ${JSON.stringify(scenario.input)}`, () => {
        const range = textToRange(scenario.input);
        const equation = rangeToEquation(range);
        const interval = rangeToInterval(range);

        if ('equation' in scenario) {
            assert.equal(equation, scenario.equation);
        }

        if ('interval' in scenario) {
            assert.equal(interval, scenario.interval);
        }
    });
});

test('formats that do not include a range', () => {
    assert.equal(rangeToEquation('1'), null);
    assert.equal(rangeToInterval('1'), null);
});

// These took exponential time. With 5000 repeats they would never finish.
for (const [name, text] of [
    ['equations', '>1 '],
    ['numbers or ranges', '1 -'],
    ['equations or intervals', '<1 <2,3> ']
]) {
    test(`fails quickly for invalid input: ${name}`, { timeout: 10000 }, () => {
        const start = Date.now();
        assert.equal(textToRange(`${text.repeat(30)}!`), null);
        assert.ok(Date.now() - start < 1000);
        assert.equal(textToRange(`${text.repeat(5000)}!`), null);
    });
}

test('parses long lists', () => {
    const numbers = Array.from({ length: 20000 }, (_, i) => i);
    const range = textToRange(numbers.join(','));
    assert.deepEqual(range.or.map(r => r.min), numbers);
});
