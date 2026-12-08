import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { AzureDrmConfiguration } from './AzureDrmConfiguration';
import { AzureDrmWidevineContentProtectionIntegration } from './AzureDrmWidevineContentProtectionIntegration';

/** Factory for the legacy {@link AzureDrmConfiguration | Azure Media Services} Widevine integration. */
export class AzureDrmWidevineContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: AzureDrmConfiguration): ContentProtectionIntegration {
        return new AzureDrmWidevineContentProtectionIntegration(configuration);
    }
}
