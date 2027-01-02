import {createDevice, metResponse, nowcastForecast, weatherForecast} from './homeyStub';

const OSLO = {lat: 59.9139, lon: 10.7522, altitude: 10};
const BERGEN = {lat: 60.3936, lon: 5.316};

const sunrise = {
    properties: {sunrise: {time: '2026-07-16T02:23:00Z'}, sunset: {time: '2026-07-16T20:23:00Z'}},
};

/** Resolves when the device has sent a request to the endpoint. */
class MetMock {
    private readonly waiting = new Map<string, () => void>();
    private readonly pending = new Map<string, (response: Response | Error) => void>();

    fetch = (uri: string): Promise<Response> => {
        const endpoint = new URL(uri).pathname.split('/')[2];
        if (endpoint === 'sunrise') {
            return Promise.resolve(metResponse(sunrise));
        }
        return new Promise((resolve, reject) => {
            this.pending.set(endpoint, response => (response instanceof Error ? reject(response) : resolve(response)));
            this.waiting.get(endpoint)?.();
        });
    };

    async requested(endpoint: string): Promise<void> {
        if (!this.pending.has(endpoint)) {
            await new Promise<void>(resolve => this.waiting.set(endpoint, resolve));
        }
    }

    respond(endpoint: string, response: Response | Error): void {
        this.pending.get(endpoint)!(response);
        this.pending.delete(endpoint);
    }
}

describe('fetches that are outdated when they complete', () => {
    const originalFetch = globalThis.fetch;
    let met: MetMock;

    beforeEach(() => {
        met = new MetMock();
        globalThis.fetch = met.fetch as any;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    const moveToBergen = async (device: any) => {
        const oldSettings = device.getSettings();
        const newSettings = {...oldSettings, ...BERGEN};
        await device.onSettings({oldSettings, newSettings, changedKeys: ['lat', 'lon']});
        Object.assign(device.settings, newSettings);
        device.changes.length = 0;
    };
    const delays = (device: any) => [...device.timers].map(({milliseconds}: any) => milliseconds);

    const responses: Record<string, () => Response | Error> = {
        'a forecast': () =>
            metResponse(weatherForecast(OSLO.lat, OSLO.lon, OSLO.altitude, 20), {'last-modified': 'Oslo'}),
        'a server error': () => metResponse(null, {}, 500),
        'a network error': () => new Error('offline'),
    };

    for (const [name, response] of Object.entries(responses)) {
        it(`ignores ${name} for the previous location`, async () => {
            const device = await createDevice(OSLO);
            const fetching = device.doFetchWeather();
            await met.requested('locationforecast');
            await moveToBergen(device);

            met.respond('locationforecast', response());
            await fetching;

            expect(device.changes).to.deep.equal([]);
            expect(device.settings).to.include(BERGEN);
            expect(device._weatherData).to.equal(null);
            expect(device._weatherLastModified).to.equal(undefined);
            expect(device._clearAltitude).to.equal(true);
            expect(device._forceUpdateDevice).to.equal(true);
            expect(delays(device)).to.include.members([1000, 2000]);

            const next = device.doFetchWeather();
            await met.requested('locationforecast');
            met.respond('locationforecast', metResponse(weatherForecast(BERGEN.lat, BERGEN.lon, 42, 8)));
            await next;
            expect(device.settings).to.include({...BERGEN, altitude: 42});
            expect(device.getCapabilityValue('measure_temperature')).to.equal(8);
        });
    }

    it('ignores a nowcast for the previous location', async () => {
        const device = await createDevice(OSLO);
        const fetching = device.doFetchNowcast();
        await met.requested('nowcast');
        await moveToBergen(device);

        met.respond('nowcast', metResponse(nowcastForecast(OSLO.lat, OSLO.lon), {'last-modified': 'Oslo'}));
        await fetching;

        expect(device.changes).to.deep.equal([]);
        expect(device._nowcastData).to.equal(null);
        expect(device._nowcastLastModified).to.equal(undefined);
        expect(device._forceUpdateNowcastDevice).to.equal(true);
        expect(delays(device)).to.include.members([1000, 2000]);
    });

    it('ignores a fetch that started while the location change was being saved', async () => {
        const device = await createDevice(OSLO);
        const setCapabilityValue = device.setCapabilityValue;
        let fetching: Promise<void> | undefined;
        device.setCapabilityValue = async (id: string, value: any) => {
            fetching ??= device.doFetchWeather();
            await setCapabilityValue(id, value);
        };
        await moveToBergen(device);
        await met.requested('locationforecast');

        met.respond('locationforecast', responses['a forecast']());
        await fetching;

        expect(device.changes).to.deep.equal([]);
        expect(device.settings).to.include(BERGEN);
        expect(delays(device)).to.include(1000);
    });

    it('asks only for the sun times when the forecast day changes', async () => {
        const device = await createDevice(OSLO);
        const fetching = device.doFetchWeather();
        await met.requested('locationforecast');
        met.respond('locationforecast', responses['a forecast']());
        await fetching;
        device.timers.clear();
        const requested: string[] = [];
        globalThis.fetch = ((uri: string) => {
            requested.push(new URL(uri).pathname.split('/')[2]);
            return met.fetch(uri);
        }) as any;

        const oldSettings = device.getSettings();
        const newSettings = {...oldSettings, period: '2:12'};
        await device.onSettings({oldSettings, newSettings, changedKeys: ['period']});
        Object.assign(device.settings, newSettings);
        expect(device.getCapabilityValue('sunrise_time')).to.equal(null);
        for (const timer of [...device.timers]) {
            timer.callback();
        }
        await new Promise(resolve => setImmediate(resolve));
        await new Promise(resolve => setImmediate(resolve));

        expect(requested).to.deep.equal(['sunrise']);
        expect(device.getCapabilityValue('sunrise_time')).to.be.a('string').and.not.equal('-');
    });

    it('keeps the sun time refresh when the forecast day changes during a fetch', async () => {
        const device = await createDevice(OSLO);
        const fetching = device.doFetchWeather();
        await met.requested('locationforecast');
        const oldSettings = device.getSettings();
        const newSettings = {...oldSettings, period: '2:12'};
        await device.onSettings({oldSettings, newSettings, changedKeys: ['period']});

        met.respond('locationforecast', responses['a forecast']());
        await fetching;

        expect(delays(device)).to.include(1000);
    });

    it('does not change a device that was deleted during the fetch', async () => {
        for (const response of Object.values(responses)) {
            const device = await createDevice(OSLO);
            const fetching = [device.doFetchWeather(), device.doFetchNowcast()];
            await met.requested('locationforecast');
            await met.requested('nowcast');
            device.onDeleted();

            met.respond('locationforecast', response());
            met.respond('nowcast', metResponse(nowcastForecast(OSLO.lat, OSLO.lon)));
            await Promise.all(fetching);

            expect(device.changes).to.deep.equal([]);
            expect(device._weatherData).to.equal(null);
            expect(device._nowcastData).to.equal(null);
            expect(delays(device)).to.deep.equal([]);
        }
    });
});
