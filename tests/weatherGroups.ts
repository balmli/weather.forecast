import {WeatherLegends} from '../lib/legends';
import {getWeatherChoices, symbolCodeMatches, weatherDescriptionMatches} from '../lib/weather_groups';

const types = Object.keys(WeatherLegends) as (keyof typeof WeatherLegends)[];
const matching = (choiceId: string) => types.filter(type => symbolCodeMatches(`${type}_day`, choiceId));

describe('Weather groups', () => {
    it('matches every type of its kind and nothing else', () => {
        const withIntensity = (base: string) => [base, `heavy${base}`, `light${base}`];
        const expected = (kind: string) => [
            ...withIntensity(kind),
            ...withIntensity(`${kind}andthunder`),
            ...withIntensity(`${kind}showers`),
            `${kind}showersandthunder`,
            `heavy${kind}showersandthunder`,
            // MET spells these two with a double s
            kind === 'rain' ? 'lightrainshowersandthunder' : `lights${kind}showersandthunder`,
        ];

        for (const kind of ['rain', 'snow', 'sleet']) {
            expect(matching(`any_${kind}`)).to.have.members(expected(kind));
        }
        expect(matching('any_thunder')).to.have.members(types.filter(type => type.endsWith('andthunder')));
        expect(matching('any_thunder')).to.have.length(18);
    });

    it('matches a single type only with itself', () => {
        for (const type of types) {
            expect(matching(type)).to.deep.equal([type]);
        }
    });

    it('matches the weather description in both languages', () => {
        for (const type of types) {
            for (const group of ['any_rain', 'any_snow', 'any_sleet', 'any_thunder']) {
                const choice = {id: group, name: 'ignored'};
                const expected = symbolCodeMatches(type, group);
                expect(weatherDescriptionMatches(WeatherLegends[type].desc_en, choice)).to.equal(expected);
                expect(weatherDescriptionMatches(WeatherLegends[type].desc_nb, choice)).to.equal(expected);
            }
        }
        expect(weatherDescriptionMatches('newsnowtype_day', {id: 'any_snow', name: 'Any snow'})).to.equal(true);
    });

    it('compares the description of a single type by its exact name', () => {
        expect(weatherDescriptionMatches('Snow', {id: 'snow', name: 'Snow'})).to.equal(true);
        expect(weatherDescriptionMatches('Light snow', {id: 'snow', name: 'Snow'})).to.equal(false);
    });

    it('lists the groups first and filters by the query', () => {
        const names = (query: string, language: string) => getWeatherChoices(query, language).map(({name}) => name);

        expect(names('', 'en').slice(0, 5)).to.deep.equal([
            'Any rain',
            'Any snow',
            'Any sleet',
            'Any thunder',
            'Clear sky',
        ]);
        expect(names('', 'en')).to.have.length(types.length + 4);
        expect(names('SNOW', 'en')[0]).to.equal('Any snow');
        expect(names('snø', 'no')[0]).to.equal('Snø (alle typer)');
        expect(names('snow', 'en').every(name => name.toLowerCase().includes('snow'))).to.equal(true);
    });
});
