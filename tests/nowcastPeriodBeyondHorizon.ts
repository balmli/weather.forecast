import {createDevice, metResponse, nowcastForecast, weatherForecast} from './homeyStub';

const api = require('../api');

const nowcastCapabilities = (device: any) =>
    ['measure_minutes_raining', 'measure_rain.next_30_minutes'].filter(id => device.hasCapability(id));

describe('nowcast for a device with a forecast period beyond the nowcast', () => {
    const originalFetch = globalThis.fetch;
    let requests: any[];
    let respond: () => Response;

    beforeEach(() => {
        requests = [];
        globalThis.fetch = (async (_uri: string, options: any) => {
            requests.push(options.headers['If-Modified-Since']);
            return respond();
        }) as any;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    const getForecast = (device: any) => {
        device._weatherData = weatherForecast(59.9139, 10.7522, 10, 5);
        return api.getForecast({
            homey: {drivers: {getDriver: () => ({getDevice: () => device})}},
            params: {deviceId: '1'},
            query: {},
        });
    };

    for (const period of ['2', '2:0']) {
        it(`keeps the nowcast for caching and the API with period ${period}`, async () => {
            const expires = new Date(Date.now() + 20 * 60_000).toUTCString();
            respond = () => metResponse(nowcastForecast(59.9139, 10.7522), {'last-modified': 'first', expires});
            const device = await createDevice({period});
            await device.addCapability('measure_minutes_raining');
            await device.addCapability('measure_rain.next_30_minutes');

            await device.doFetchNowcast();

            expect(nowcastCapabilities(device)).to.deep.equal([]);
            expect(device._nowcastData).not.to.equal(null);
            expect(device._nowcastLastModified).to.equal('first');
            expect(device._nowcastExpires).to.equal(expires);
            expect(device._nowcastLocationKey).to.equal('59.9139:10.7522');
            const delays = [...device.timers].map(({milliseconds}: any) => milliseconds);
            expect(delays.some(delay => delay > 19 * 60_000 && delay <= 20 * 60_000)).to.equal(true);
            expect((await getForecast(device)).nowcast.available).to.equal(true);

            respond = () => metResponse(null, {}, 304);
            device._forceUpdateNowcastDevice = true;
            await device.doFetchNowcast();
            expect(requests).to.deep.equal([undefined, 'first']);
            expect(device._nowcastData).not.to.equal(null);
        });
    }

    it('adds the nowcast capabilities from the kept data when the period is changed back', async () => {
        respond = () => metResponse(nowcastForecast(59.9139, 10.7522));
        const device = await createDevice({period: '2'});
        await device.doFetchNowcast();
        device.settings.period = '0';
        await device.doUpdateNowcastDevice();
        expect(nowcastCapabilities(device)).to.have.length(2);
    });

    it('still clears nowcast data that is outdated or without radar coverage', async () => {
        const outdated = nowcastForecast(59.9139, 10.7522);
        outdated.properties.meta.updated_at = new Date(Date.now() - 3_600_000).toISOString();

        for (const body of [outdated, nowcastForecast(59.9139, 10.7522, 'no coverage')]) {
            respond = () => metResponse(body, {'last-modified': 'first'});
            const device = await createDevice({period: '2'});
            await device.doFetchNowcast();
            expect(device._nowcastData).to.equal(null);
            expect(device._nowcastLastModified).to.equal(undefined);
            expect((await getForecast(device)).nowcast.available).to.equal(false);
        }
    });
});
