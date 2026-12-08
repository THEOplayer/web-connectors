import type { AzureDrmConfiguration } from './AzureDrmConfiguration';

/** Checks whether the configuration includes an Azure token. */
export function isAzureDrmDRMConfiguration(configuration: AzureDrmConfiguration): boolean {
    return configuration.integrationParameters.token !== undefined;
}
