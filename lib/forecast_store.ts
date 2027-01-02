import {promises as fs} from 'fs';
import path from 'path';

import {YrComplete} from './types';

const FORMAT_VERSION = 1;
/** MET lets a forecast expire after about half an hour. A much later time is not to be trusted. */
const MAXIMUM_EXPIRY_MILLISECONDS = 2 * 60 * 60 * 1000;

export interface StoredForecast {
    /** The location that the forecast was requested for. */
    key: string;
    data: YrComplete;
    lastModified?: string;
    expires?: string;
    retrievedAt?: string;
}

const optionalString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export function forecastKey(lat: number, lon: number, altitude: number): string {
    return `${lat}:${lon}:${altitude}`;
}

export function encodeStoredForecast(forecast: StoredForecast): string {
    return JSON.stringify({version: FORMAT_VERSION, ...forecast});
}

/** Returns the stored forecast when it is for the same location and still has hours to come. */
export function decodeStoredForecast(text: string, key: string, now = new Date()): StoredForecast | undefined {
    let stored: any;
    try {
        stored = JSON.parse(text);
    } catch {
        return undefined;
    }
    const timeseries = stored?.data?.properties?.timeseries;
    if (
        stored?.version !== FORMAT_VERSION ||
        stored.key !== key ||
        !Array.isArray(stored.data?.geometry?.coordinates) ||
        typeof stored.data?.properties?.meta?.units !== 'object' ||
        stored.data.properties.meta.units === null ||
        !Array.isArray(timeseries) ||
        !timeseries.every(entry => typeof entry?.time === 'string' && typeof entry?.data?.instant?.details === 'object')
    ) {
        return undefined;
    }
    const lastTime = Date.parse(timeseries[timeseries.length - 1]?.time);
    if (!Number.isFinite(lastTime) || lastTime < now.getTime()) {
        return undefined;
    }
    let expires = optionalString(stored.expires);
    const expiresAt = expires ? Date.parse(expires) : NaN;
    if (!Number.isFinite(expiresAt) || expiresAt > now.getTime() + MAXIMUM_EXPIRY_MILLISECONDS) {
        expires = undefined;
    }
    return {
        key,
        data: stored.data,
        lastModified: optionalString(stored.lastModified),
        expires,
        retrievedAt: optionalString(stored.retrievedAt),
    };
}

/** Keeps the latest forecast of each device in a file, so that a restart does not have to ask MET again. */
export class ForecastFileStore {
    constructor(public directory: string) {}

    private file(deviceId: string): string {
        return path.join(this.directory, `forecast-${deviceId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
    }

    async load(deviceId: string, key: string, now = new Date()): Promise<StoredForecast | undefined> {
        try {
            return decodeStoredForecast(await fs.readFile(this.file(deviceId), 'utf8'), key, now);
        } catch {
            // No file yet, or it cannot be read. The forecast is then fetched as usual.
            return undefined;
        }
    }

    async save(deviceId: string, forecast: StoredForecast): Promise<void> {
        const file = this.file(deviceId);
        const temporaryFile = `${file}.tmp`;
        // A restart during the write must not leave half a file behind.
        await fs.writeFile(temporaryFile, encodeStoredForecast(forecast), 'utf8');
        await fs.rename(temporaryFile, file);
    }

    async remove(deviceId: string): Promise<void> {
        await fs.rm(this.file(deviceId), {force: true});
    }
}

/** Homey keeps the files that an app writes to /userdata. */
export const forecastFileStore = new ForecastFileStore('/userdata');
