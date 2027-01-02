import {readFileSync} from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const deviceFilter = (card: any): string => card.args.find((arg: any) => arg.type === 'device').filter;

describe('ultraviolet forecast Flow conditions', () => {
    for (const id of ['71_ultraviolet_next_hours_above', '71_ultraviolet_period_above']) {
        it(`${id} selects devices on the ultraviolet capability`, () => {
            const expected = 'driver_id=myr&capabilities=measure_ultraviolet';
            const source = readJson(`.homeycompose/flow/conditions/${id}.json`);
            const generated = readJson('app.json').flow.conditions.find((card: any) => card.id === id);

            expect(deviceFilter(source)).to.equal(expected);
            expect(deviceFilter(generated)).to.equal(expected);
        });
    }
});
