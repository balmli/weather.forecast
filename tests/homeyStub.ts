/** Minimal stand-ins for the parts of the Homey SDK that the weather device uses. */
import {mkdtempSync} from 'node:fs';
import Module from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';

import {forecastFileStore} from '../lib/forecast_store';

// Saved forecasts go to a folder of this test run, as /userdata only exists on a Homey.
forecastFileStore.directory = mkdtempSync(path.join(tmpdir(), 'weather-forecast-'));
let deviceCount = 0;

export const DEFAULT_CAPABILITIES = [
    'forecast_time',
    'weather_description',
    'measure_temperature',
    'sunrise_time',
    'sunset_time',
    'measure_wind_strength1',
    'measure_gust_strength1',
];

interface Timer {
    callback: () => void;
    milliseconds: number;
}

class Device {
    settings: Record<string, any> = {lat: 59.9139, lon: 10.7522, altitude: 10, period: '0', raining_threshold: 0.1};
    store: Record<string, any> = {syncTime: 1800};
    capabilities = new Map<string, any>(DEFAULT_CAPABILITIES.map(id => [id, null]));
    available = true;
    /** Every setting, store, capability and Flow change, in order. */
    changes: string[] = [];
    timers = new Set<Timer>();
    log = () => {};
    error = () => {};
    homey = {
        __: (key: string) => key,
        manifest: {version: '1.0.0'},
        i18n: {getLanguage: () => 'en'},
        flow: {
            getDeviceTriggerCard: (id: string) => ({
                trigger: async () => {
                    this.changes.push(`trigger ${id}`);
                },
            }),
        },
        // Timers are recorded, not run.
        setTimeout: (callback: () => void, milliseconds: number) => {
            const timer = {callback, milliseconds};
            this.timers.add(timer);
            return timer;
        },
        clearTimeout: (timer: Timer) => this.timers.delete(timer),
    };

    id = `device-${++deviceCount}`;
    getData = () => ({id: this.id});
    getName = () => 'Weather';
    getSettings = () => ({...this.settings});
    getSetting = (key: string) => this.settings[key];
    setSettings = async (settings: Record<string, any>) => {
        this.changes.push('settings');
        Object.assign(this.settings, settings);
    };
    getStoreValue = (key: string) => this.store[key];
    setStoreValue = async (key: string, value: any) => {
        this.changes.push(`store ${key}`);
        this.store[key] = value;
    };
    getCapabilities = () => [...this.capabilities.keys()];
    hasCapability = (id: string) => this.capabilities.has(id);
    addCapability = async (id: string) => {
        this.changes.push(`add ${id}`);
        this.capabilities.set(id, null);
    };
    removeCapability = async (id: string) => {
        this.changes.push(`remove ${id}`);
        this.capabilities.delete(id);
    };
    getCapabilityValue = (id: string) => this.capabilities.get(id);
    setCapabilityValue = async (id: string, value: any) => {
        this.changes.push(`set ${id}`);
        this.capabilities.set(id, value);
    };
    getAvailable = () => this.available;
    setAvailable = async () => {
        this.available = true;
    };
    setUnavailable = async () => {
        this.available = false;
    };
    setWarning = async () => {};
    unsetWarning = async () => {};
}

/**
 * Creates an initialized weather device. Its scheduled fetches only run when a test calls them.
 * With the id of an earlier device, it starts as that device does after a restart.
 */
export async function createDevice(settings: Record<string, any> = {}, id?: string): Promise<any> {
    const loader = Module as any;
    const originalLoad = loader._load;
    loader._load = (request: string, ...rest: any[]) =>
        request === 'homey' ? {__esModule: true, default: {Device}} : originalLoad(request, ...rest);
    let YrDevice: any;
    try {
        YrDevice = require('../drivers/myr/device');
    } finally {
        loader._load = originalLoad;
    }
    const device = new YrDevice();
    Object.assign(device.settings, settings);
    device.id = id ?? device.id;
    await device.onInit();
    device.changes.length = 0;
    return device;
}

/** A successful or failed MET response for a mocked `fetch`. */
export function metResponse(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
    return new Response(status === 200 ? JSON.stringify(body) : null, {status, headers});
}

const hour = 3_600_000;

/** Hourly forecast that starts at the current hour. */
export function weatherForecast(lat: number, lon: number, altitude: number, temperature: number): any {
    const start = Math.floor(Date.now() / hour) * hour;
    return {
        geometry: {type: 'Point', coordinates: [lon, lat, altitude]},
        properties: {
            meta: {updated_at: new Date().toISOString(), units: {wind_speed_of_gust: 'm/s'}},
            timeseries: Array.from({length: 72}, (_, index) => ({
                time: new Date(start + index * hour).toISOString(),
                data: {
                    instant: {details: {air_temperature: temperature}},
                    next_1_hours: {summary: {symbol_code: 'cloudy'}, details: {precipitation_amount: 0}},
                },
            })),
        },
    };
}

/** Radar forecast for the next 90 minutes, in 5-minute steps. */
export function nowcastForecast(lat: number, lon: number, radarCoverage = 'ok'): any {
    const start = Math.floor(Date.now() / 300_000) * 300_000;
    return {
        geometry: {type: 'Point', coordinates: [lon, lat, 10]},
        properties: {
            meta: {updated_at: new Date().toISOString(), units: {}, radar_coverage: radarCoverage},
            timeseries: Array.from({length: 19}, (_, index) => ({
                time: new Date(start + index * 300_000).toISOString(),
                data: {instant: {details: {precipitation_rate: 1.2}}},
            })),
        },
    };
}
