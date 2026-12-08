import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { NagraDrmConfiguration } from './NagraDrmConfiguration';
import { NagraDrmWidevineContentProtectionIntegration } from './NagraDrmWidevineContentProtectionIntegration';

export class NagraDrmWidevineContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: NagraDrmConfiguration): ContentProtectionIntegration {
        return new NagraDrmWidevineContentProtectionIntegration(configuration);
    }
}
