# drm-connector-web

A collection of DRM connectors for the THEOplayer Web SDK:

| Provider                     | Package subpath | Script namespace under `THEOplayerDrmConnector` |
| ---------------------------- | --------------- | ----------------------------------------------- |
| Axinom DRM                   | `/axinom`       | `Axinom`                                        |
| Microsoft Azure DRM          | `/azure`        | `Azure`                                         |
| CastLabs DRMtoday            | `/castlabs`     | `CastLabs`                                      |
| Comcast DRM                  | `/comcast`      | `Comcast`                                       |
| EZDRM (FairPlay only)        | `/ezdrm`        | `EZDRM`                                         |
| Irdeto Control               | `/irdeto`       | `Irdeto`                                        |
| BuyDRM KeyOS                 | `/keyos`        | `KeyOS`                                         |
| Nagra DRM                    | `/nagra`        | `Nagra`                                         |
| Arris Titanium DRM           | `/titanium`     | `Titanium`                                      |
| Verimatrix MultiDRM Core DRM | `/verimatrix`   | `Verimatrix`                                    |
| Vualto VuDRM                 | `/vudrm`        | `VuDRM`                                         |

For EZDRM with Widevine or PlayReady, use the player's default implementation.

## Prerequisites

The connector requires THEOplayer Web SDK 7, 8, 9, 10, or 11 and an account with the DRM provider you use.

## Installation

Install using your favorite package manager for Node (such as `npm` or `yarn`):

### Install via npm

```bash
npm install @theoplayer/drm-connector-web
```

### Install via yarn

```bash
yarn add @theoplayer/drm-connector-web
```

## Usage

Prefer importing the subpath for your DRM provider. Register the connector for your provider and key system before assigning the player source. For example, to use Axinom Widevine:

```javascript
import { registerContentProtectionIntegration } from 'theoplayer';
import { AxinomDrmWidevineContentProtectionIntegrationFactory } from '@theoplayer/drm-connector-web/axinom';

registerContentProtectionIntegration('axinom', 'widevine', new AxinomDrmWidevineContentProtectionIntegrationFactory());
```

If you use regular script tags instead, load the provider's UMD bundle after the THEOplayer script:

```html
<script src="path/to/axinom.umd.js"></script>
<script>
    THEOplayer.registerContentProtectionIntegration(
        'axinom',
        'widevine',
        new THEOplayerDrmConnector.Axinom.AxinomDrmWidevineContentProtectionIntegrationFactory()
    );
</script>
```

The root import `@theoplayer/drm-connector-web` and the `drm-connector.umd.js` bundle remain available if you need all integrations.

Set the integration ID and parameters for your source:

```javascript
player.source = {
    sources: [
        {
            src: '<insert-your-stream-here>',
            contentProtection: {
                integration: 'axinom',
                integrationParameters: {
                    // This is specific for Axinom.
                    token: '<insert-your-axinom-token-here>'
                },
                widevine: { licenseAcquisitionURL: '<insert-your-license-url-here>' }
            }
        }
    ]
};
```

## Demo pages

From the repository root, run `npm run build --workspace drm` and `npm run serve --workspace drm`.
Open a demo from `drm/test/<provider>/` and use a compatible browser, a THEOplayer license,
and a working stream and license configuration for that provider and key system.
