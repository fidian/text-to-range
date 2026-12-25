Text To Range
=============

Parse text such as `1-5, >8` into objects with numeric minimums and maximums. Many range formats are understood, and the objects can be converted back to text.

There are no dependencies and it also works in browsers when bundled. TypeScript definitions are included.


Usage
-----

    npm install text-to-range

Import what you need. `require('text-to-range')` works as well.

    import { rangeToEquation, rangeToInterval, textToRange } from 'text-to-range';

    const single = textToRange('<10 >7');
    console.log(single);
    // { minInclusive: false, min: 7, max: 10, maxInclusive: false }

    console.log(rangeToEquation(single));
    // >7 <10

    console.log(rangeToInterval(single));
    // (7,10)

    const list = textToRange('1, 4.5 to 8, [12,14)');
    console.log(list);
    // {
    //   or: [
    //     { minInclusive: true, min: 1, max: 1, maxInclusive: true },
    //     { minInclusive: true, min: 4.5, max: 8, maxInclusive: true },
    //     { minInclusive: true, min: 12, max: 14, maxInclusive: false }
    //   ]
    // }

    console.log(rangeToEquation(list));
    // 1, >=4.5 <=8, >=12 <14

    console.log(rangeToInterval(list));
    // 1, [4.5,8], [12,14)

`textToRange()` accepts a string or a number and returns `null` when the input is not understood. Check for `null` before using the result.


Object Format
-------------

Ranges will either be simple ranges or joined ranges. Simple ranges have the minimum, maximum, and flags indicating if the minimum/maximum should be included. If you parse `>4`, `minInclusive` will be `false`, but if you parse `>=4` then it will be set to `true`.

    // Simple range
    {
        minInclusive: boolean;
        min: number | Number.NEGATIVE_INFINITY;
        max: number | Number.POSITIVE_INFINITY;
        maxInclusive: boolean;
    }

The joined ranges have a single `or` property, which is an array of simple ranges. While technically there could be any number of array elements, the practical minimum from the parser is 2.

    // Joined range
    {
        or: SimpleRange[];
    }


Range Specifications
--------------------

This is a pretty flexible library and it supports a wide range of range specifications.

* Single numbers, which are handled as both a minimum and a maximum: `54`
* Decimal numbers are allowed by themselves or at any other time: `28.9276`
* Negative numbers always work too: `-2.3`
* Exponents: `1e5`, `2.5e-3`. Numbers too large for JavaScript, like `1e999`, count as infinity.
* Ranges using "to": `3 to 11`
* Ranges using ".." like bash syntax: `7..14`
* Ranges using hyphens (negatives work too): `5-8, -4--1`
* Ranges using other symbols: `3:12, 14~18`
* Ranges with infinity: `-infinity to 1, 2 to INF`
* Alternate infinity syntax: `*-0, 1-$`
* Infinity in intervals and comparisons: `[1,inf)`, `>=-inf`
* Comparisons: `>10 <=20`
* Comparisons with `x`: `x>10`, `10<x`
* Equalities: `=18, ==19`
* Equation ranges: `1 <= x <= 100`
* Closed intervals, which include the endpoints: `[1,2]`
* Open intervals, which do not include endpoints: `(1,2) <3,4> {5,6} ]7,8[`
* Open intervals with mixed up markers: `(1,2> <3,4}, {5,7[, ]7,8)`
* Mixed open/close intervals using any delimiters: `(1,2] [3,4)`

Reversed ranges are also supported, so `9 to 5` is the same as `5 to 9`.

Any of these can be joined, such as `1 to 5, [6,9]`.

* To match any of the ranges, use spaces, `,`, `;`, `or`, `|` or `||`. This makes a joined range. Ranges are kept as written; they are not sorted and overlaps are not merged.
* To match all of the ranges, use `and`, `&`, `&&` or `+`. This makes the overlap: `1-5 and 3-8` is `[3,5]`.

`null` is returned for anything else, including these.

* Infinity where a range starts at the top or ends at the bottom, like `inf to 5`, and infinity by itself.
* Conflicting ranges, like `>1 <1`, even when only one range in a list conflicts.
* Numbers with a leading zero (`012`).
* Ranges with a missing side, like `5-`. Use `>=5` or `5-*` instead.

Ranges are only described, never expanded to a list of numbers, so `1-999999999` is as cheap as `1-2`. Values are JavaScript numbers; integers beyond `Number.MAX_SAFE_INTEGER` lose precision.


Upgrading to 2.0
----------------

* TypeScript: `textToRange()` returns `Range | null`, so strict projects must check for `null`. It always could return `null`.
* `inf to 5`, `5 to -inf` and `inf to inf` return `null`. They were read as `-inf to 5`, `5 to inf` and everything. The numbers `Infinity` and `-Infinity` also return `null`.
* `rangeToEquation()` returns `-inf <= x <= inf` for a range without limits, not an empty string. Infinity in other results is written as `inf`, not `Infinity`.
* `1<=5` returns `null`. It was read as `5`. The same goes for other comparisons with nothing between them, like `1<<12`; `1<x<12` is the right way.
* New: `[1,inf)`, `>=-inf`, `x>5`, `5<x` and numbers with an exponent, such as `1e5` and `2.5e-3`, are understood.


Development
-----------

Run `npm test` for the tests and linter, or `npm run coverage` for code coverage.


License
-------

[MIT](LICENSE.md)
