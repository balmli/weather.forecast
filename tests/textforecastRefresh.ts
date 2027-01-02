import {ParsedSingleResourceCache} from '../lib/parsed_resource_cache';
import {createDevice, metResponse} from './homeyStub';

const textforecast = (text: string) => ({
    type: 'FeatureCollection',
    lang: 'no',
    lastChange: '2026-07-16T10:00:00Z',
    features: [
        {
            type: 'Feature',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [10, 59],
                        [11, 59],
                        [11, 60],
                        [10, 60],
                        [10, 59],
                    ],
                ],
            },
            when: {interval: ['2026-07-16T10:00:00Z', '2026-07-16T22:00:00Z']},
            properties: {area: 'Oslo', text, title: 'Oslo'},
        },
    ],
});

const inOneHour = () => new Date(Date.now() + 3_600_000).toUTCString();

describe('textual forecast action', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('reuses the shared response until it expires, then returns the new forecast', async () => {
        const originalGet = ParsedSingleResourceCache.prototype.get;
        const cache = new ParsedSingleResourceCache<any>();
        let now = new Date();
        // A cache of its own, with a clock that the test controls.
        ParsedSingleResourceCache.prototype.get = ((fetcher: any, parser: any) =>
            originalGet.call(cache, fetcher, parser, now)) as any;

        try {
            const validators: (string | undefined)[] = [];
            let text = 'Sun';
            globalThis.fetch = (async (_uri: string, options: any) => {
                validators.push(options.headers['If-Modified-Since']);
                return metResponse(textforecast(text), {'last-modified': text, expires: inOneHour()});
            }) as any;
            const devices = [await createDevice(), await createDevice()];
            const forecasts = async () =>
                Promise.all(devices.map(async device => (await device.textforecastAction({day: '0'})).forecast));

            expect(await forecasts()).to.deep.equal(['Sun', 'Sun']);
            expect(await forecasts()).to.deep.equal(['Sun', 'Sun']);
            expect(validators).to.deep.equal([undefined]);

            text = 'Rain';
            expect(await forecasts()).to.deep.equal(['Sun', 'Sun']);
            now = new Date(now.getTime() + 2 * 3_600_000);
            expect(await forecasts()).to.deep.equal(['Rain', 'Rain']);
            expect(validators).to.deep.equal([undefined, 'Sun']);
        } finally {
            ParsedSingleResourceCache.prototype.get = originalGet;
        }
    });
});
