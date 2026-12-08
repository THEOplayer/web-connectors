# drm-connector-web

A collection of DRM connectors for the THEOplayer Web SDK:

| Provider                                                    | Package subpath | Integration ID | Script namespace under `THEOplayerDrmConnector` |
| ----------------------------------------------------------- | --------------- | -------------- | ----------------------------------------------- |
| Axinom DRM                                                  | `/axinom`       | `axinom`       | `Axinom`                                        |
| [Microsoft Azure DRM (legacy)](#microsoft-azure-drm-legacy) | `/azure`        | `azure`        | `Azure`                                         |
| CastLabs DRMtoday                                           | `/castlabs`     | `drmtoday`     | `CastLabs`                                      |
| Comcast DRM                                                 | `/comcast`      | `comcast`      | `Comcast`                                       |
| EZDRM (FairPlay only)                                       | `/ezdrm`        | `ezdrm`        | `EZDRM`                                         |
| Irdeto Control                                              | `/irdeto`       | `irdeto`       | `Irdeto`                                        |
| BuyDRM KeyOS                                                | `/keyos`        | `keyos`        | `KeyOS`                                         |
| Nagra DRM                                                   | `/nagra`        | `nagra`        | `Nagra`                                         |
| Arris Titanium DRM                                          | `/titanium`     | `titanium`     | `Titanium`                                      |
| Verimatrix MultiDRM Core DRM                                | `/verimatrix`   | `verimatrix`   | `Verimatrix`                                    |
| Vualto VuDRM                                                | `/vudrm`        | `vudrm`        | `VuDRM`                                         |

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

Registering a connector under a built-in integration ID makes THEOplayer use the connector instead of the built-in preintegration for that ID and key system. To keep using the built-in preintegration, don't register a connector for that pair.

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

### Microsoft Azure DRM (legacy)

This connector was built for [Azure Media Services, which retired on June 30, 2024](https://learn.microsoft.com/en-us/previous-versions/azure/media-services/latest/azure-media-services-retirement).
It only works with compatible servers that accept Bearer-token authentication for license requests and, for FairPlay, provide the compatible certificate and SPC/CKC exchange.

## Demo pages

From the repository root, run `npm run build --workspace drm` and `npm run serve --workspace drm`.
Open a demo from `drm/test/<provider>/` and use a compatible browser, a THEOplayer license,
and a working stream and license configuration for that provider and key system.
The CastLabs and Irdeto Widevine and PlayReady demos and the Comcast PlayReady demo do not register connectors; they use THEOplayer's own DRM handling.
