import type {
    DeviceBasedTitaniumIntegrationParameters,
    TitaniumIntegrationParameters,
    TokenBasedTitaniumIntegrationParameters
} from './TitaniumIntegrationParameters';
import type { TitaniumDrmConfiguration } from './TitaniumDrmConfiguration';

/** Checks whether the configuration provides token or device authentication. */
export function isTitaniumDRMConfiguration(configuration: TitaniumDrmConfiguration): boolean {
    const integrationParameters = configuration.integrationParameters;
    return (
        isTokenBasedTitaniumDRMConfiguration(integrationParameters) ||
        isDeviceBasedTitaniumDRMConfiguration(integrationParameters)
    );
}

/** Checks whether the integration parameters include a Titanium token. */
export function isTokenBasedTitaniumDRMConfiguration(
    integrationParameters: TitaniumIntegrationParameters
): integrationParameters is TokenBasedTitaniumIntegrationParameters {
    return integrationParameters.authToken !== undefined;
}

/** Checks whether the integration parameters include the required device registration fields. */
export function isDeviceBasedTitaniumDRMConfiguration(
    integrationParameters: TitaniumIntegrationParameters
): integrationParameters is DeviceBasedTitaniumIntegrationParameters {
    return (
        integrationParameters.accountName !== undefined &&
        integrationParameters.customerName !== undefined &&
        integrationParameters.portalId !== undefined
    );
}
