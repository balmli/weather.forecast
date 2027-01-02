import {RateLimitBackoff} from '../lib/rate_limit';
import {createDevice, metResponse, nowcastForecast, weatherForecast} from './homeyStub';

const OSLO = {lat: 59.9139, lon: 10.7522, altitude: 10};
const BERGEN = {lat: 60.3936, lon: 5.316};

describe('fetches that fail or are rate limited', () => {
    const originalFetch = globalThis.fetch;
    const originalRegister429 = RateLimitBackoff.prototype.register429;
    let respond: (uri: string) => Response;
    let uris: string[];

    beforeEach(() => {
        uris = [];
        // The backoff is shared by the whole app, so it would also stop requests in other tests.
        RateLimitBackoff.prototype.register429 = (() => {}) as any;
        globalThis.fetch = (async (uri: string) => {
            if (uri.includes('/sunrise/')) {
                return metResponse({properties: {sunrise: {time: null}, sunset: {time: null}}});
            }
            uris.push(uri);
            return respond(uri);
        }) as any;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        RateLimitBackoff.prototype.register429 = originalRegister429;
    });

    for (const status of [500, 429]) {
        it(`updates the altitude and the values at the first success after HTTP ${status}`, async () => {
            const device = await createDevice(OSLO);
            const oldSettings = device.getSettings();
            const newSettings = {...oldSettings, ...BERGEN};
            await device.onSettings({oldSettings, newSettings, changedKeys: ['lat', 'lon']});
            Object.assign(device.settings, newSettings);

            respond = () => metResponse(null, {}, status);
            await device.doFetchWeather();
            await device.doFetchNowcast();
            expect(device._clearAltitude).to.equal(true);
            expect(device._forceUpdateDevice).to.equal(true);
            expect(device._forceUpdateNowcastDevice).to.equal(true);

            respond = uri =>
                metResponse(
                    uri.includes('nowcast')
                        ? nowcastForecast(BERGEN.lat, BERGEN.lon)
                        : weatherForecast(BERGEN.lat, BERGEN.lon, 42, 8),
                );
            await device.doFetchWeather();
            await device.doFetchNowcast();

            expect(uris.slice(0, 3).some(uri => uri.includes('altitude='))).to.equal(false);
            expect(uris[3]).to.contain('altitude=42');
            expect(device.settings).to.include({...BERGEN, altitude: 42});
            expect(device.getCapabilityValue('measure_temperature')).to.equal(8);
            expect(device.getCapabilityValue('measure_rain.next_30_minutes')).to.be.a('number');
            expect(device._clearAltitude).to.equal(false);
            expect(device._forceUpdateDevice).to.equal(false);
            expect(device._forceUpdateNowcastDevice).to.equal(false);
        });

        it(`keeps the planned weather update after HTTP ${status}`, async () => {
            const device = await createDevice(OSLO);
            device._weatherData = weatherForecast(OSLO.lat, OSLO.lon, OSLO.altitude, 20);
            respond = () => metResponse(null, {}, status);

            // One deadline that passes during the fetch, and one that is still ahead.
            for (const deadline of [Date.now() - 1000, Date.now() + 60_000]) {
                device._updateDeviceSchedule.scheduleAt(deadline);
                await device.doFetchWeather();
                expect(device._updateDeviceSchedule.deadline).to.equal(deadline);
            }
        });
    }

    it('keeps the planned nowcast update when rate limited', async () => {
        const device = await createDevice(OSLO);
        respond = () => metResponse(nowcastForecast(OSLO.lat, OSLO.lon));
        await device.doFetchNowcast();
        const deadline = Date.now() - 1000;
        device._updateNowcastDeviceSchedule.scheduleAt(deadline);

        respond = () => metResponse(null, {}, 429);
        await device.doFetchNowcast();

        expect(device._nowcastData).not.to.equal(null);
        expect(device._updateNowcastDeviceSchedule.deadline).to.equal(deadline);
    });
});
