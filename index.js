const patterns = {};
const patternSources = {};

function blankRange() {
    return makeRange(
        true,
        Number.NEGATIVE_INFINITY,
        Number.POSITIVE_INFINITY,
        true
    );
}

function createRegExp(pattern) {
    const replacePattern = /{{([\w]+)}}/g;

    while (replacePattern.test(pattern)) {
        pattern = pattern.replace(replacePattern, (match, wanted) => {
            if (!patternSources[wanted]) {
                throw new Error(
                    `{{${wanted}}} not found during RegExp creation`
                );
            }

            return patternSources[wanted];
        });
    }

    return new RegExp(pattern, 'i');
}

function addPattern(name, pattern) {
    patternSources[name] = pattern;
    patterns[name] = createRegExp(pattern);
}

// Changes the text of a number or infinity into a number.
function toNumber(text) {
    if (patterns.infinity.test(text)) {
        return /^-/.test(text)
            ? Number.NEGATIVE_INFINITY
            : Number.POSITIVE_INFINITY;
    }

    return +text;
}

function setMinimum(range, number, inclusive) {
    number = toNumber(number);

    if (range.min < number) {
        range.min = number;
        range.minInclusive = inclusive;
    } else if (range.min === number && range.minInclusive && !inclusive) {
        range.minInclusive = inclusive;
    }
}

function setMaximum(range, number, inclusive) {
    number = toNumber(number);

    if (range.max > number) {
        range.max = number;
        range.maxInclusive = inclusive;
    } else if (range.max === number && range.maxInclusive && !inclusive) {
        range.maxInclusive = inclusive;
    }
}

function comparison(operator, number, range, lt, gt) {
    if (operator === '<') {
        lt(range, number, false);
    } else if (operator === '<=' || operator === '=<') {
        lt(range, number, true);
    } else if (operator === '=' || operator === '==') {
        lt(range, number, true);
        gt(range, number, true);
    } else if (operator === '>=' || operator === '=>') {
        gt(range, number, true);
    } else if (operator === '>') {
        gt(range, number, false);
    }
}

function rangeIsValid(range) {
    return (
        range.min < range.max ||
        (range.min === range.max &&
            range.minInclusive &&
            range.maxInclusive &&
            Number.isFinite(range.min))
    );
}

function makeRangeSimple(minInclusive, min, max, maxInclusive) {
    const range = {
        minInclusive: minInclusive,
        min: min,
        max: max,
        maxInclusive: maxInclusive
    };

    if (!rangeIsValid(range)) {
        return null;
    }

    return range;
}

function makeRange(minInclusive, min, max, maxInclusive) {
    min = patterns.unlimited.test(min)
        ? Number.NEGATIVE_INFINITY
        : toNumber(min);
    max = patterns.unlimited.test(max)
        ? Number.POSITIVE_INFINITY
        : toNumber(max);

    // Nothing starts at the top or ends at the bottom. These are probably
    // mistakes, so they are not treated as a reversed range.
    if (min === Number.POSITIVE_INFINITY || max === Number.NEGATIVE_INFINITY) {
        return null;
    }

    minInclusive = !!minInclusive;
    maxInclusive = !!maxInclusive;

    if (min > max) {
        let temp = min;
        min = max;
        max = temp;
        temp = minInclusive;
        minInclusive = maxInclusive;
        maxInclusive = temp;
    }

    return makeRangeSimple(minInclusive, min, max, maxInclusive);
}

function combineRanges(a, b) {
    if (a === null || b === null) {
        return null;
    }

    let min = a.min;
    let minInclusive = a.minInclusive;
    let max = a.max;
    let maxInclusive = a.maxInclusive;

    if (min === b.min) {
        minInclusive = minInclusive && b.minInclusive;
    } else if (b.min > min) {
        min = b.min;
        minInclusive = b.minInclusive;
    }

    if (max === b.max) {
        maxInclusive = maxInclusive && b.maxInclusive;
    } else if (b.max < max) {
        max = b.max;
        maxInclusive = b.maxInclusive;
    }

    return makeRangeSimple(minInclusive, min, max, maxInclusive);
}

// Matches at an exact position; returns the end of the match or -1.
function matchEnd(name, input, position) {
    const regExp = stickyPatterns[name];
    regExp.lastIndex = position;

    return regExp.test(input) ? regExp.lastIndex : -1;
}

// Splits the input into lists of parts. Parts in the same list are joined with
// "and" while the lists themselves are joined with "or". Returns null when the
// input does not follow the grammar.
//
// Some input is ambiguous. "1 -2" could be two numbers or a range and
// "<1 <2,3>" has two different uses of "<". A single regular expression for
// the whole input needs exponential time to try every combination, so this
// works from the end of the input to the beginning and remembers what can be
// parsed from each position. The first option that works is the one used.
//
// "5<x" is only understood when allowReversed is set. "<1,2> x 3-4" is an
// interval and a range, but could also be "<1", "2> x" and "3-4".
function splitInput(input, allowReversed) {
    // What was found when a part starts at a position. Each entry has the end
    // of that part, the next entry, and if the next entry starts a new list.
    const parts = [];

    // Same, but only for when the part is an equation.
    const equations = [];

    function finishPart(start, end) {
        const and = matchEnd('combineAndWs', input, end);

        if (parts[and]) {
            return { start, end, next: parts[and], newList: false };
        }

        const or = matchEnd('combineOrWs', input, end);

        if (parts[or]) {
            return { start, end, next: parts[or], newList: true };
        }

        if (matchEnd('inputEnd', input, end) !== -1) {
            return { start, end, next: null, newList: false };
        }

        return null;
    }

    function parseSimple(name, start) {
        const end = matchEnd(name, input, start);

        return end === -1 ? null : finishPart(start, end);
    }

    // Equations are able to have several comparisons, like ">1 <3".
    function parseEquation(name, start) {
        const end = matchEnd(name, input, start);

        if (end === -1) {
            return null;
        }

        const more = equations[matchEnd('ws', input, end)];

        if (more) {
            return {
                start,
                end: more.end,
                next: more.next,
                newList: more.newList
            };
        }

        return finishPart(start, end);
    }

    for (let start = input.length - 1; start >= 0; start -= 1) {
        // Nothing starts in the middle of a number. Skipping these avoids
        // scanning long numbers repeatedly.
        if (start === 0 || !/[-\d.][\d.]/.test(input.substr(start - 1, 2))) {
            equations[start] =
                parseEquation('simpleEquation', start) ||
                (allowReversed && parseEquation('reversedEquation', start));
            parts[start] =
                parseSimple('number', start) ||
                parseSimple('numberRange', start) ||
                (allowReversed && parseSimple('interval', start)) ||
                equations[start] ||
                parseSimple('equationRange', start) ||
                parseSimple('interval', start);
        }
    }

    if (!parts[0]) {
        return null;
    }

    const lists = [[]];

    for (let part = parts[0]; part; part = part.next) {
        lists[lists.length - 1].push(input.slice(part.start, part.end));

        if (part.newList) {
            lists.push([]);
        }
    }

    return lists;
}

function parsePart(input) {
    for (const i of allowedFormats) {
        const matches = input.match(i.regExp);

        if (matches) {
            return i.handler(matches);
        }
    }

    return null;
}

function textToRange(input) {
    if (typeof input === 'number') {
        return makeRange(true, input, input, true);
    }

    if (typeof input !== 'string') {
        return null;
    }

    input = input.replace(/  +/g, ' ').trim();

    const lists = splitInput(input, false) || splitInput(input, true);

    if (!lists) {
        return null;
    }

    const ranges = lists.map(list => list.map(parsePart).reduce(combineRanges));

    // One conflicting range, such as ">3 <2", makes the whole input invalid.
    if (ranges.includes(null)) {
        return null;
    }

    return ranges.length > 1 ? { or: ranges } : ranges[0];
}

addPattern('space', '\\s');
addPattern('ws', '{{space}}?');
addPattern('digit', '\\d');
addPattern('integer', '[1-9]{{digit}}*|0');
addPattern('number', '-?(?:(?:{{integer}})(?:\\.{{digit}}*)?|\\.{{digit}}+)(?:e[-+]?{{digit}}+)?');
addPattern('unlimited', '[*$]');
addPattern('infinity', '(?:-{{ws}})?inf(?:inity)?');
addPattern('limit', '(?:{{number}}|{{infinity}})');

addPattern('range', '{{ws}}(?:to|:|-|\\.\\.+|~){{ws}}');
addPattern('combineAnd', '(?:&&|&|\\+|and)');
addPattern('combineAndWs', '(?:{{ws}}{{combineAnd}}{{ws}})');
addPattern('combineOr', '(?:,|;|or|\\|\\||\\|)');
addPattern('combineOrWs', '(?:{{ws}}{{combineOr}}{{ws}}|{{space}}+)');
addPattern('rangeEnd', '(?:x{{ws}})?(?:{{limit}}|{{unlimited}})');
addPattern('numberRange', '{{rangeEnd}}{{range}}{{rangeEnd}}');
addPattern('matchNumberRange', '({{rangeEnd}}){{range}}({{rangeEnd}})');
addPattern('comparison', '(?:<=|>=|==|=<|=>|<|>|=)');
addPattern('simpleEquation', '(?:x{{ws}})?{{comparison}}{{ws}}{{limit}}');
addPattern(
    'matchSimpleEquationAnchored',
    '^{{ws}}(?:x{{ws}})?({{comparison}}){{ws}}({{limit}})'
);
addPattern('reversedEquation', '{{limit}}{{ws}}{{comparison}}{{ws}}x');
addPattern(
    'matchReversedEquationAnchored',
    '^{{ws}}({{limit}}){{ws}}({{comparison}}){{ws}}x'
);
addPattern('anyEquation', '(?:{{simpleEquation}}|{{reversedEquation}})');
addPattern('equation', '{{anyEquation}}(?:{{ws}}{{anyEquation}})*');
// Not empty, otherwise "1<=5" is seen as 1 < (nothing) = 5.
addPattern('equationVariableWs', '(?:{{ws}}[a-z]+{{ws}}|{{space}}{{ws}})');
addPattern(
    'equationRange',
    '{{limit}}{{ws}}{{comparison}}{{equationVariableWs}}{{comparison}}{{ws}}{{limit}}'
);
addPattern(
    'matchEquationRange',
    '({{limit}}){{ws}}({{comparison}}){{equationVariableWs}}({{comparison}}){{ws}}({{limit}})'
);
addPattern('intervalStart', '(?:\\{|\\(|\\[|<|\\])');
addPattern('intervalEnd', '(?:\\}|\\)|\\]|>|\\[)');
addPattern('intervalSeparator', '(?:,|;|:)');
addPattern(
    'interval',
    '{{intervalStart}}{{ws}}{{limit}}{{ws}}{{intervalSeparator}}{{ws}}{{limit}}{{ws}}{{intervalEnd}}'
);
addPattern(
    'matchInterval',
    '({{intervalStart}}){{ws}}({{limit}}){{ws}}{{intervalSeparator}}{{ws}}({{limit}}){{ws}}({{intervalEnd}})'
);

addPattern('inputEnd', '{{ws}}$');

const stickyPatterns = {};

for (const name of [
    'combineAndWs',
    'combineOrWs',
    'equationRange',
    'inputEnd',
    'interval',
    'number',
    'numberRange',
    'reversedEquation',
    'simpleEquation',
    'ws'
]) {
    // A range must not stop in the middle of a number, so "4...07" is "4" to
    // ".07" instead of "4" to "0" followed by an unexpected "7".
    const suffix = name === 'numberRange' ? '(?![\\d.])' : '';
    stickyPatterns[name] = new RegExp(patterns[name].source + suffix, 'iy');
}

const allowedFormats = [
    {
        pattern: '({{number}})',
        handler: m => {
            return makeRange(true, m[1], m[1], true);
        }
    },
    {
        pattern: '{{matchNumberRange}}',
        handler: m => {
            let minInclusive = true;
            let maxInclusive = true;
            let min = m[1];
            let max = m[2];

            if (min.charAt(0).toLowerCase() === 'x') {
                min = min.substr(1).trim();
                minInclusive = false;
            }

            if (max.charAt(0).toLowerCase() === 'x') {
                max = max.substr(1).trim();
                maxInclusive = false;
            }

            return makeRange(minInclusive, min, max, maxInclusive);
        }
    },
    // Before equations, which are slow to rule out for "<999...,5>".
    {
        pattern: '{{matchInterval}}',
        handler: m => {
            return makeRange(m[1] === '[', m[2], m[3], m[4] === ']');
        }
    },
    {
        pattern: '{{equation}}',
        handler: m => {
            let input = m[0];
            const range = blankRange();

            while (input) {
                let matches = input.match(patterns.matchSimpleEquationAnchored);

                if (matches) {
                    comparison(
                        matches[1],
                        matches[2],
                        range,
                        setMaximum,
                        setMinimum
                    );
                } else {
                    matches = input.match(
                        patterns.matchReversedEquationAnchored
                    );
                    comparison(
                        matches[2],
                        matches[1],
                        range,
                        setMinimum,
                        setMaximum
                    );
                }

                input = input.slice(matches[0].length);
            }

            if (rangeIsValid(range)) {
                return range;
            }

            return null;
        }
    },
    {
        pattern: '{{matchEquationRange}}',
        handler: m => {
            const range = blankRange();

            comparison(m[2], m[1], range, setMinimum, setMaximum);
            comparison(m[3], m[4], range, setMaximum, setMinimum);

            if (rangeIsValid(range)) {
                return range;
            }

            return null;
        }
    }
];

for (const item of allowedFormats) {
    item.regExp = createRegExp(`^{{ws}}${item.pattern}{{ws}}$`);
}


// Equations use the short name for infinity.
function toEquationNumber(number) {
    return number.toString().replace('Infinity', 'inf');
}


function rangeToEquation(range) {
    if (!range || typeof range !== 'object') {
        return null;
    }

    if (range.or) {
        const values = range.or.map(r => rangeToEquation(r));

        return values.join(', ');
    }

    if (range.minInclusive && range.maxInclusive && range.min === range.max) {
        return range.min.toString();
    }

    const result = [];

    if (!range.minInclusive || range.min !== Number.NEGATIVE_INFINITY) {
        result.push((range.minInclusive ? '>=' : '>') + toEquationNumber(range.min));
    }

    if (!range.maxInclusive || range.max !== Number.POSITIVE_INFINITY) {
        result.push((range.maxInclusive ? '<=' : '<') + toEquationNumber(range.max));
    }

    return result.join(' ') || '-inf <= x <= inf';
}


function rangeToInterval(range) {
    if (!range || typeof range !== 'object') {
        return null;
    }

    if (range.or) {
        const values = range.or.map(r => rangeToInterval(r));

        return values.join(', ');
    }

    if (range.minInclusive && range.maxInclusive && range.min === range.max) {
        return range.min.toString();
    }

    return [
        range.minInclusive ? '[' : '(',
        range.min.toString(),
        ',',
        range.max.toString(),
        range.maxInclusive ? ']' : ')'
    ].join('');
}


module.exports.textToRange = textToRange;
module.exports.rangeToEquation = rangeToEquation;
module.exports.rangeToInterval = rangeToInterval;
module.exports.default = textToRange;
