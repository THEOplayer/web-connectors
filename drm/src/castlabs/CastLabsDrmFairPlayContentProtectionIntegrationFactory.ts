import type { ContentProtectionIntegration, ContentProtectionIntegrationFactory } from 'theoplayer';
import type { CastLabsDrmConfiguration } from './CastLabsDrmConfiguration';
import { CastLabsDrmFairPlayContentProtectionIntegration } from './CastLabsDrmFairPlayContentProtectionIntegration';

export class CastLabsDrmFairPlayContentProtectionIntegrationFactory implements ContentProtectionIntegrationFactory {
    build(configuration: CastLabsDrmConfiguration): ContentProtectionIntegration {
        return new CastLabsDrmFairPlayContentProtectionIntegration(configuration);
    }
}
