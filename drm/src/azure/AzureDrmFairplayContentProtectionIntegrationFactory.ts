import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { AzureDrmConfiguration } from './AzureDrmConfiguration';
import { AzureDrmFairplayContentProtectionIntegration } from './AzureDrmFairplayContentProtectionIntegration';

/** Factory for the legacy {@link AzureDrmConfiguration | Azure Media Services} FairPlay integration. */
export class AzureDrmFairplayContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: AzureDrmConfiguration): ContentProtectionIntegration {
        return new AzureDrmFairplayContentProtectionIntegration(configuration);
    }
}
