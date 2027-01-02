export const round1 = (val: number) => Math.round(val * 10) / 10;
export const round2 = (val: number) => Math.round(val * 100) / 100;

/**
 * Truncates toward zero to four decimals. `val * 10000` can end up just below or above the exact
 * product, so the nearest four-decimal value is used unless it is further from zero than `val`.
 */
export const truncate4 = (val: number) => {
    const scaled = Math.round(Math.abs(val) * 10000);
    const truncated = scaled / 10000 > Math.abs(val) ? (scaled - 1) / 10000 : scaled / 10000;
    return val < 0 && truncated !== 0 ? -truncated : truncated;
};

export function guid() {
    function s4() {
        return Math.floor((1 + Math.random()) * 0x10000)
            .toString(16)
            .substring(1);
    }

    return s4() + s4() + '-' + s4() + '-' + s4() + '-' + s4() + '-' + s4() + s4() + s4();
}
