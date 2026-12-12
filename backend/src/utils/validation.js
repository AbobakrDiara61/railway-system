/**
 * Small input validators shared by the booking and ticket endpoints.
 */

/** A positive integer id, or null. Rejects "5abc", 1.5, 0, negative numbers and arrays. */
export const toPositiveInt = (value) => {
    if (typeof value === 'object' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/** A trimmed string of at most `max` characters, or '' for anything else. */
export const clipText = (value, max = 200) =>
    typeof value === 'string' ? value.trim().slice(0, max) : '';
