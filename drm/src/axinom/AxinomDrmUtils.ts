import type { AxinomDrmConfiguration } from './AxinomDrmConfiguration';

/** Checks whether the configuration includes an Axinom token. */
export function isAxinomDrmDRMConfiguration(configuration: AxinomDrmConfiguration): boolean {
    return configuration.integrationParameters.token !== undefined;
}
