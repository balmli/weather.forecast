import {calculateFeelsLike} from '../lib/yr_lib';
import {InstantDetails} from '../lib/types';

describe('calculateFeelsLike', function () {
    describe('Check calculateFeelsLike', function () {
        it('Check 10 degs 1 m/s', function () {
            expect(calculateFeelsLike({air_temperature: 10, relative_humidity: 1, wind_speed: 1} as InstantDetails)).eq(
                4.9,
            );
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 50, wind_speed: 1} as InstantDetails),
            ).eq(7.6);
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 95, wind_speed: 1} as InstantDetails),
            ).eq(10);
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 100, wind_speed: 1} as InstantDetails),
            ).eq(10.3);
        });
        it('Check 10 degs 10 m/s', function () {
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 1, wind_speed: 10} as InstantDetails),
            ).eq(1.8);
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 50, wind_speed: 10} as InstantDetails),
            ).eq(4.4);
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 95, wind_speed: 10} as InstantDetails),
            ).eq(6.9);
            expect(
                calculateFeelsLike({air_temperature: 10, relative_humidity: 100, wind_speed: 10} as InstantDetails),
            ).eq(7.2);
        });
        it('Check 20 degs 10 m/s', function () {
            expect(
                calculateFeelsLike({air_temperature: 20, relative_humidity: 1, wind_speed: 10} as InstantDetails),
            ).eq(13.3);
            expect(
                calculateFeelsLike({air_temperature: 20, relative_humidity: 50, wind_speed: 10} as InstantDetails),
            ).eq(19.4);
            expect(
                calculateFeelsLike({air_temperature: 20, relative_humidity: 95, wind_speed: 10} as InstantDetails),
            ).eq(22.4);
            expect(
                calculateFeelsLike({air_temperature: 20, relative_humidity: 100, wind_speed: 10} as InstantDetails),
            ).eq(22.7);
        });
        it('omits feels-like when any required input is missing', function () {
            expect(calculateFeelsLike({air_temperature: 20} as InstantDetails)).eq(undefined);
            expect(calculateFeelsLike({air_temperature: 20, wind_speed: 3} as InstantDetails)).eq(undefined);
            expect(calculateFeelsLike({air_temperature: 0, wind_speed: 3} as InstantDetails)).eq(undefined);
            expect(calculateFeelsLike({relative_humidity: 50, wind_speed: 3} as InstantDetails)).eq(undefined);
        });
        it('treats humidity just outside the supported range as the nearest supported value', function () {
            for (const air_temperature of [-10, 0, 10, 20, 30]) {
                const feelsLike = (relative_humidity: number) =>
                    calculateFeelsLike({air_temperature, relative_humidity, wind_speed: 3} as InstantDetails);

                expect(feelsLike(0)).to.be.a('number').and.equal(feelsLike(0.1));
                expect(feelsLike(100.1)).to.be.a('number').and.equal(feelsLike(100));
            }
        });
        it('omits feels-like for impossible or non-finite input', function () {
            const valid = {air_temperature: 20, relative_humidity: 50, wind_speed: 3};
            for (const invalid of [
                {wind_speed: -1},
                {relative_humidity: -1},
                ...Object.keys(valid).flatMap(key => [NaN, Infinity, -Infinity].map(value => ({[key]: value}))),
            ]) {
                expect(calculateFeelsLike({...valid, ...invalid} as InstantDetails), JSON.stringify(invalid)).eq(
                    undefined,
                );
            }
        });
    });
});
