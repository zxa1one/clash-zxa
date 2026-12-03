import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

const base = parse(readFileSync(new URL('./electron-builder.yml', import.meta.url), 'utf8'))

export default {
  ...base,
  appId: 'party.mihomo.zxa',
  productName: 'Clash ZXA',
  protocols: {
    name: 'Clash ZXA URI Scheme',
    schemes: ['clash-zxa', 'mihomo-zxa']
  },
  fileAssociations: base.fileAssociations.map((association) => ({
    ...association,
    rank: 'Alternate'
  })),
  mac: {
    ...base.mac,
    artifactName: 'clash-zxa-macos-${version}-${arch}.${ext}',
    minimumSystemVersion: '12.0',
    identity: '-',
    entitlements: 'build/entitlements.mac.plist',
    signIgnore: ['/Contents/Resources/(sidecar/|files/party\\.mihomo\\.helper$)']
  },
  pkg: { ...base.pkg, scripts: null }
}
