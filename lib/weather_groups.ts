import {WeatherLegends} from './legends';

/**
 * Choices in the weather conditions that cover every weather type of one kind, such as 'Light snow' and 'Snow showers'.
 * The ids are saved in users' Flows, so never rename them. They must not equal a weather type in WeatherLegends.
 */
const WeatherGroups: Record<string, {desc_en: string; desc_nb: string; keyword: string}> = {
    any_rain: {desc_en: 'Any rain', desc_nb: 'Regn (alle typer)', keyword: 'rain'},
    any_snow: {desc_en: 'Any snow', desc_nb: 'Snø (alle typer)', keyword: 'snow'},
    any_sleet: {desc_en: 'Any sleet', desc_nb: 'Sludd (alle typer)', keyword: 'sleet'},
    any_thunder: {desc_en: 'Any thunder', desc_nb: 'Torden (alle typer)', keyword: 'thunder'},
};

export interface WeatherChoice {
    id: string;
    name: string;
}

/** The choices for the weather argument: the groups first, then the exact weather types by name. */
export const getWeatherChoices = (query: string, language: string): WeatherChoice[] => {
    const toChoice = ([id, {desc_en, desc_nb}]: [string, {desc_en: string; desc_nb: string}]): WeatherChoice => ({
        id,
        name: language === 'no' ? desc_nb : desc_en,
    });
    return [
        ...Object.entries(WeatherGroups).map(toChoice),
        ...Object.entries(WeatherLegends)
            .map(toChoice)
            .sort((a, b) => a.name.localeCompare(b.name, language)),
    ].filter(choice => choice.name.toLowerCase().includes(query.toLowerCase()));
};

/** Does a MET symbol code, such as 'lightsnowshowers_day', match the selected weather type or group? */
export const symbolCodeMatches = (symbolCode: string, choiceId: string): boolean => {
    const weatherType = symbolCode.split('_')[0];
    const group = WeatherGroups[choiceId];
    return group ? weatherType.includes(group.keyword) : weatherType === choiceId;
};

/** Does the text of the 'weather_description' capability match the selected weather type or group? */
export const weatherDescriptionMatches = (description: string, choice: WeatherChoice): boolean => {
    if (!WeatherGroups[choice.id]) {
        return description === choice.name;
    }
    const legend = Object.entries(WeatherLegends).find(
        ([, {desc_en, desc_nb}]) => description === desc_en || description === desc_nb,
    );
    // A type missing from the legends is shown as its symbol code.
    return symbolCodeMatches(legend ? legend[0] : description, choice.id);
};
