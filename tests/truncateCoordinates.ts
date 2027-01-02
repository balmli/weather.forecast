import {truncate4} from '../lib/math';
import {nowcastLocationKey} from '../lib/nowcast';

describe('coordinate truncation', () => {
    it('truncates positive and negative coordinates toward zero', () => {
        expect(truncate4(59.12349)).to.equal(59.1234);
        expect(truncate4(-59.12349)).to.equal(-59.1234);
        expect(truncate4(10.7522)).to.equal(10.7522);
    });

    it('keeps coordinates that already have at most four decimals', () => {
        for (const value of [69.6475, 5.3161, 1.13, 19.99, 0.0001, 0, 59, 180]) {
            expect(truncate4(value)).to.equal(value);
            expect(truncate4(-value)).to.equal(value === 0 ? 0 : -value);
        }
    });

    it('truncates toward zero instead of rounding', () => {
        expect(truncate4(69.647506)).to.equal(69.6475);
        expect(truncate4(-5.31619)).to.equal(-5.3161);
        expect(truncate4(69.6474999999999)).to.equal(69.6474);
        expect(truncate4(0.00009)).to.equal(0);
        expect(truncate4(-1e-7)).to.equal(0);
    });

    it('matches decimal truncation and is idempotent', () => {
        for (let units = 0; units <= 1_800_000; units += 37) {
            const decimal = `${Math.floor(units / 10000)}.${String(units % 10000).padStart(4, '0')}`;
            const expected = Number(decimal);
            for (const digits of ['', '01', '49', '5', '99']) {
                const actual = truncate4(Number(decimal + digits));
                if (actual !== expected || truncate4(actual) !== actual) {
                    expect.fail(`truncate4(${decimal + digits}) returned ${actual}`);
                }
            }
        }
    });

    it('keeps the nowcast location key when MET coordinates are written back to the settings', () => {
        const requested = nowcastLocationKey(truncate4(69.647506), truncate4(18.955324));
        expect(nowcastLocationKey(truncate4(69.6475), truncate4(18.9553))).to.equal(requested);
    });
});
