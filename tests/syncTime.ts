import {createDevice} from './homeyStub';

describe('device sync time', () => {
    it('keeps a valid value', async () => {
        const device = await createDevice();
        await device.migrate();
        expect(device.store.syncTime).to.equal(1800);
    });

    it('replaces an invalid value with a random time in the hour', async () => {
        for (const invalid of [undefined, null, NaN, 'text']) {
            const device = await createDevice();
            device.store.syncTime = invalid;
            await device.migrate();
            expect(device.store.syncTime, String(invalid)).to.be.within(0, 3600);
        }
    });

    it('still schedules with a pause when the value cannot be saved', async () => {
        const device = await createDevice();
        device.store.syncTime = undefined;
        device.setStoreValue = async () => {
            throw new Error('not saved');
        };
        await device.migrate();
        device._fetchDataSchedule.schedule();
        device._fetchNowcastSchedule.schedule();
        for (const {milliseconds} of device.timers) {
            expect(milliseconds).to.be.at.least(1000);
        }
    });
});
