import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { EzdrmDrmConfiguration } from './EzdrmDrmConfiguration';
import { EzdrmFairplayContentProtectionIntegration } from './EzdrmFairplayContentProtectionIntegration';

export class EzdrmFairplayContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: EzdrmDrmConfiguration): ContentProtectionIntegration {
        return new EzdrmFairplayContentProtectionIntegration(configuration);
    }
}
