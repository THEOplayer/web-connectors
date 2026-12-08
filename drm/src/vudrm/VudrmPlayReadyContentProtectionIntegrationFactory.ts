import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import { VudrmPlayReadyContentProtectionIntegration } from './VudrmPlayReadyContentProtectionIntegration';
import type { VudrmDrmConfiguration } from './VudrmDrmConfiguration';

export class VudrmPlayReadyContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: VudrmDrmConfiguration): ContentProtectionIntegration {
        return new VudrmPlayReadyContentProtectionIntegration(configuration);
    }
}
