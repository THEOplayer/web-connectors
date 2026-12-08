import type { AzureDrmConfiguration } from './AzureDrmConfiguration';

/** Checks whether the configuration for the legacy {@link AzureDrmConfiguration | Azure DRM integration} includes a token. */
export function isAzureDrmDRMConfiguration(configuration: AzureDrmConfiguration): boolean {
    return configuration.integrationParameters.token !== undefined;
}
