import {createDevice, metResponse, weatherForecast} from './homeyStub';

const forecast = (coordinates?: number[]) => {
    const wd = weatherForecast(60.3936, 5.316, 42, 8);
    return coordinates ? {...wd, geometry: {...wd.geometry, coordinates}} : wd;
};

describe('updating the location from the MET response', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('saves the altitude after a location change, and when it is unknown', async () => {
        for (const [clearAltitude, altitude] of [
            [true, 10],
            [false, -1],
        ] as const) {
            const device = await createDevice({altitude});
            device._clearAltitude = clearAltitude;
            await device.updateLocation(forecast());
            expect(device.settings).to.include({lat: 60.3936, lon: 5.316, altitude: 42});
        }
    });

    it('keeps the settings when the altitude is known and the location is unchanged', async () => {
        const device = await createDevice();
        await device.updateLocation(forecast());
        expect(device.changes).to.deep.equal([]);
    });

    it('resets the altitude when the response for a new location has none, and then looks it up again', async () => {
        const device = await createDevice({lat: 60.3936, lon: 5.316, altitude: 10});
        device._clearAltitude = true;
        const uris: string[] = [];
        let coordinates: number[] | undefined = [5.316, 60.3936];
        globalThis.fetch = (async (uri: string) => {
            if (uri.includes('/sunrise/')) {
                return metResponse({properties: {sunrise: {time: null}, sunset: {time: null}}});
            }
            uris.push(uri);
            return metResponse(forecast(coordinates));
        }) as any;

        await device.doFetchWeather();
        expect(device.settings).to.include({lat: 60.3936, lon: 5.316, altitude: -1});

        coordinates = undefined;
        await device.doFetchWeather();
        expect(device.settings.altitude).to.equal(42);
        expect(uris).to.have.length(2);
        expect(uris.some(uri => uri.includes('altitude='))).to.equal(false);
    });

    it('does not change an unknown altitude when the response has none', async () => {
        const device = await createDevice({altitude: -1});
        await device.updateLocation(forecast([5.316, 60.3936]));
        expect(device.changes).to.deep.equal([]);
    });
});
