import {readFileSync} from 'node:fs';
import path from 'node:path';

const manifest = JSON.parse(readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
const triggers: any[] = manifest.flow.triggers;
const SILENT_RAIN_TRIGGERS = ['measure_rain.next_1_hour', 'measure_rain.next_30_minutes', 'measure_rain.next_6_hours'];

describe('capability-change Flow triggers', () => {
    it('have the id that Homey fires when the capability changes', () => {
        // The app fires 01_weather_changed itself.
        const automatic = triggers.filter(({id, deprecated}) => id !== '01_weather_changed' && !deprecated);
        expect(automatic).to.have.length(12);
        for (const {id, args, tokens} of automatic) {
            const capability = tokens[0].name;
            expect(id).to.equal(`${capability}_changed`);
            expect(args[0].filter).to.equal(`driver_id=myr&capabilities=${capability}`);
        }
    });

    it('keep the old rain triggers for existing Flows, hidden from new ones', () => {
        for (const id of SILENT_RAIN_TRIGGERS) {
            const old = triggers.find(trigger => trigger.id === id);
            const replacement = triggers.find(trigger => trigger.id === `${id}_changed`);
            expect(old?.deprecated, id).to.equal(true);
            expect(replacement, id).to.deep.equal({
                ...replacement,
                title: old.title,
                tokens: old.tokens,
                args: old.args,
            });
        }
        expect(triggers.filter(({deprecated}) => deprecated)).to.have.length(SILENT_RAIN_TRIGGERS.length);
    });
});
