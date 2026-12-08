import type { DRMConfiguration } from 'theoplayer';
import type { TitaniumIntegrationParameters } from './TitaniumIntegrationParameters';

export type TitaniumIntegrationId = 'titanium';

export interface TitaniumDrmConfiguration extends DRMConfiguration {
    integration: TitaniumIntegrationId;

    integrationParameters: TitaniumIntegrationParameters;
}
