import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { NagraDrmConfiguration } from './NagraDrmConfiguration';
import { NagraDrmFairPlayContentProtectionIntegration } from './NagraDrmFairPlayContentProtectionIntegration';

export class NagraDrmFairPlayContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: NagraDrmConfiguration): ContentProtectionIntegration {
        return new NagraDrmFairPlayContentProtectionIntegration(configuration);
    }
}
