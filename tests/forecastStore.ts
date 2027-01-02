import {mkdtempSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

import {decodeStoredForecast, encodeStoredForecast, ForecastFileStore, forecastKey} from '../lib/forecast_store';
import {createDevice, metResponse, weatherForecast} from './homeyStub';

const OSLO = {lat: 59.9139, lon: 10.7522, altitude: 10};
const key = forecastKey(OSLO.lat, OSLO.lon, OSLO.altitude);
const now = new Date();
const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toUTCString();

const stored = (overrides: Record<string, unknown> = {}) => ({
    key,
    data: weatherForecast(OSLO.lat, OSLO.lon, OSLO.altitude, 20),
    lastModified: inMinutes(-10),
    expires: inMinutes(20),
    retrievedAt: now.toISOString(),
    ...overrides,
});

describe('stored forecast', () => {
    it('returns what was stored for the same location', () => {
        const forecast = stored();
        expect(decodeStoredForecast(encodeStoredForecast(forecast), key, now)).to.deep.equal(forecast);
    });

    it('ignores a forecast for another location or altitude', () => {
        const text = encodeStoredForecast(stored());
        expect(decodeStoredForecast(text, forecastKey(60.3936, 5.316, 10), now)).to.equal(undefined);
        expect(decodeStoredForecast(text, forecastKey(OSLO.lat, OSLO.lon, 200), now)).to.equal(undefined);
    });

    it('ignores a forecast without hours to come', () => {
        const text = encodeStoredForecast(stored());
        const nextMonth = new Date(now.getTime() + 30 * 24 * 3_600_000);
        expect(decodeStoredForecast(text, key, nextMonth)).to.equal(undefined);
    });

    it('ignores damaged and unknown content', () => {
        const text = encodeStoredForecast(stored());
        expect(decodeStoredForecast(text.slice(0, 200), key, now)).to.equal(undefined);
        expect(decodeStoredForecast('null', key, now)).to.equal(undefined);
        expect(decodeStoredForecast(text.replace('"version":1', '"version":2'), key, now)).to.equal(undefined);
        expect(decodeStoredForecast(JSON.stringify({version: 1, key, data: {}}), key, now)).to.equal(undefined);
    });

    it('does not wait for an expiry time that is invalid or far away', () => {
        for (const expires of ['soon', inMinutes(24 * 60), undefined]) {
            const forecast = decodeStoredForecast(encodeStoredForecast(stored({expires})), key, now);
            expect(forecast?.expires).to.equal(undefined);
            expect(forecast?.lastModified).to.equal(stored().lastModified);
        }
    });

    it('saves, loads and removes the file of a device', async () => {
        const directory = mkdtempSync(path.join(tmpdir(), 'forecast-store-'));
        const store = new ForecastFileStore(directory);
        const forecast = stored();

        expect(await store.load('a/../b', key, now)).to.equal(undefined);
        await store.save('a/../b', forecast);
        expect(readdirSync(directory)).to.deep.equal(['forecast-a____b.json']);
        expect(await store.load('a/../b', key, now)).to.deep.equal(forecast);
        expect(await store.load('other', key, now)).to.equal(undefined);
        await store.remove('a/../b');
        await store.remove('a/../b');
        expect(readdirSync(directory)).to.deep.equal([]);
    });
});

describe('forecast after a restart', () => {
    const originalFetch = globalThis.fetch;
    let requests: string[];

    beforeEach(() => {
        requests = [];
        globalThis.fetch = (async (uri: string) => {
            const endpoint = new URL(uri).pathname.split('/')[2];
            requests.push(endpoint);
            return endpoint === 'locationforecast'
                ? metResponse(weatherForecast(OSLO.lat, OSLO.lon, OSLO.altitude, 20), {
                      'last-modified': inMinutes(-10),
                      expires: inMinutes(20),
                  })
                : metResponse(null, {}, 500);
        }) as any;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    const delays = (device: any) => [...device.timers].map(({milliseconds}: any) => milliseconds).sort((a, b) => a - b);

    it('uses the saved forecast and waits until it expires before asking again', async () => {
        const first = await createDevice(OSLO);
        await first.doFetchWeather();
        requests.length = 0;

        const restarted = await createDevice(OSLO, first.id);

        expect(requests).to.deep.equal([]);
        expect(restarted._weatherData.properties.timeseries).to.have.length(72);
        expect(restarted._weatherLastModified).to.equal(inMinutes(-10));
        // The device update, the nowcast fetch, and the forecast fetch at the expiry time.
        const [update, nowcast, forecast] = delays(restarted);
        expect([update, nowcast]).to.deep.equal([2000, 5000]);
        expect(forecast).to.be.within(19 * 60_000, 20 * 60_000);

        await restarted.doUpdateDevice();
        expect(restarted.getCapabilityValue('measure_temperature')).to.equal(20);
    });

    it('fetches at startup when the location was changed or the device is new', async () => {
        const first = await createDevice(OSLO);
        await first.doFetchWeather();

        const moved = await createDevice({lat: 60.3936, lon: 5.316, altitude: 10}, first.id);
        const added = await createDevice(OSLO);

        for (const device of [moved, added]) {
            expect(device._weatherData).to.equal(null);
            expect(delays(device)).to.deep.equal([2000, 5000]);
        }
    });

    it('forgets the saved forecast of a deleted device', async () => {
        const first = await createDevice(OSLO);
        await first.doFetchWeather();
        first.onDeleted();
        await new Promise(resolve => setTimeout(resolve, 20));

        const readded = await createDevice(OSLO, first.id);

        expect(readded._weatherData).to.equal(null);
    });
});
