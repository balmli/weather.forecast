import {mapForecastInstant} from '../lib/api_forecast';
import {InstantDetails} from '../lib/types';
import {getWeatherCapabilityValues} from '../lib/weather_capabilities';

describe('public API forecast instant', () => {
    it('calculates feels-like temperature from the shared weather inputs', () => {
        const instant = mapForecastInstant({
            air_temperature: 10,
            relative_humidity: 50,
            wind_speed: 10,
        } as InstantDetails);

        expect(instant.temperature).to.equal(10);
        expect(instant.feelsLike).to.equal(4.4);
        expect(instant.feelsLike).not.to.equal(instant.temperature);
    });

    it('omits feels-like when a required input is unavailable', () => {
        const instant = mapForecastInstant({air_temperature: 10} as InstantDetails);
        expect(instant.feelsLike).to.equal(undefined);
    });

    it('keeps the other values when feels-like gets out-of-range input', () => {
        for (const details of [
            {air_temperature: 10, relative_humidity: 0, wind_speed: 3},
            {air_temperature: 30, relative_humidity: 100.1, wind_speed: 3},
            {air_temperature: 20, relative_humidity: 50, wind_speed: -1},
            {air_temperature: 20, relative_humidity: NaN, wind_speed: 3},
            {air_temperature: 20, relative_humidity: 50, wind_speed: Infinity},
        ] as InstantDetails[]) {
            const instant = mapForecastInstant(details);
            const values = getWeatherCapabilityValues({time: '', data: {instant: {details}}} as any);
            const capability = (id: string) => values.find(({capabilityId}) => capabilityId === id)?.value;

            expect(instant.temperature).to.equal(details.air_temperature);
            expect(capability('measure_temperature')).to.equal(details.air_temperature);
            expect(capability('measure_temperature.feels_like')).to.equal(instant.feelsLike);
            expect(instant.feelsLike === undefined || Number.isFinite(instant.feelsLike)).to.equal(true);
        }
    });
});
