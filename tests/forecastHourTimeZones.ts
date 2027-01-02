import {getDefaultTimeZone, setDefaultTimeZone, startOfHour} from '../lib/date_time';
import {YrComplete, YrTimeserie, YrTimeseries} from '../lib/types';
import {getDateFromPeriod, getTimeSeries, nextHoursComparer, nextHoursSum} from '../lib/yr_lib';

const logger: any = {debug() {}, info() {}};

const hourlyForecast = (from: string, hours: number): YrTimeseries =>
    Array.from({length: hours}, (_, index) => ({
        time: new Date(Date.parse(from) + index * 3_600_000).toISOString(),
        data: {instant: {details: {}}, next_1_hours: {details: {precipitation_amount: index + 1}}},
    })) as any;

const matchedHours = (now: string, start: number, hours: number, timeseries: YrTimeseries): string[] => {
    const matched: string[] = [];
    nextHoursComparer(now, {start: {id: `${start}`}, hours, value: 0}, timeseries, (ts: YrTimeserie) => {
        matched.push(ts.time);
        return false;
    });
    return matched;
};

const sumOfHours = (now: string, hours: number, timeseries: YrTimeseries): number | undefined => {
    let result: number | undefined;
    nextHoursSum(
        now,
        {start: {id: '0'}, hours, value: 0},
        timeseries,
        ts => ts.data.next_1_hours!.details.precipitation_amount as number,
        sum => {
            result = sum;
            return true;
        },
    );
    return result;
};

describe('forecast hours in different timezones', () => {
    let originalTimeZone: string;

    beforeEach(() => {
        originalTimeZone = getDefaultTimeZone();
    });

    afterEach(() => setDefaultTimeZone(originalTimeZone));

    for (const timeZone of ['Asia/Kolkata', 'Asia/Kathmandu', 'America/St_Johns', 'Europe/Oslo', 'UTC']) {
        it(`finds the current UTC forecast hour in ${timeZone}`, () => {
            setDefaultTimeZone(timeZone);
            const now = '2026-07-16T10:41:48.765Z';
            const timeseries = hourlyForecast('2026-07-16T08:00:00Z', 8);
            const wd = {properties: {timeseries}} as YrComplete;

            expect(getDateFromPeriod('0', now).toISOString()).to.equal('2026-07-16T10:00:00.000Z');
            expect(getTimeSeries(wd, '0', logger, now)?.time).to.equal('2026-07-16T10:00:00.000Z');
            expect(getTimeSeries(wd, '2', logger, now)?.time).to.equal('2026-07-16T12:00:00.000Z');
            expect(matchedHours(now, 1, 2, timeseries)).to.deep.equal([
                '2026-07-16T11:00:00.000Z',
                '2026-07-16T12:00:00.000Z',
            ]);
        });
    }

    for (const [now, hour, amount] of [
        ['2026-10-25T00:30:00Z', '2026-10-25T00:00:00.000Z', 2],
        ['2026-10-25T01:30:00Z', '2026-10-25T01:00:00.000Z', 3],
    ] as const) {
        it(`finds the right hour at ${now} when clocks go back in Oslo`, () => {
            setDefaultTimeZone('Europe/Oslo');
            const timeseries = hourlyForecast('2026-10-24T23:00:00Z', 5);
            const wd = {properties: {timeseries}} as YrComplete;

            expect(startOfHour(now).toISOString()).to.equal(hour);
            expect(getDateFromPeriod('0', now).toISOString()).to.equal(hour);
            expect(getTimeSeries(wd, '0', logger, now)?.time).to.equal(hour);
            expect(matchedHours(now, 0, 1, timeseries)).to.deep.equal([hour]);
            expect(sumOfHours(now, 1, timeseries)).to.equal(amount);
        });
    }
});
