/**
 * A dev build installs as <id>-dev with only module.json renamed. PACKAGE_ID is the folder it runs
 * from (files, packs, queries); DATA_ID holds settings and flags, so both builds share a world's data.
 */
export const DATA_ID = "outrider-rng";
export const PACKAGE_ID = /\/modules\/([^/]+)\/scripts\//.exec(import.meta.url)?.[1] ?? DATA_ID;
export const I18N = "OMRNG";
export const QUERY = `${PACKAGE_ID}.fate`;
export const QUERY_USED = `${PACKAGE_ID}.used`;
export const QUERY_TIMEOUT = 500;
