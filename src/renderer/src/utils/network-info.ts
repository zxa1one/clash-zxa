export type IPProvider = 'ip.sb' | 'ipwho.is' | 'ipapi.is' | 'internetdata'

export interface IPInfo {
  ip: string
  country?: string
  countryCode?: string
  city?: string
  region?: string
  asn?: number
  org?: string
  isp?: string
  isProxy?: boolean
  isVPN?: boolean
  timezone?: string
  latitude?: number
  longitude?: number
}

export const IP_ENDPOINTS: Record<IPProvider, string> = {
  'ip.sb': 'https://api.ip.sb/geoip',
  'ipwho.is': 'https://ipwho.is/',
  'ipapi.is': 'https://api.ipapi.is/',
  internetdata: 'https://api.internetdata.io/myip'
}

export function parseProvider(provider: IPProvider, data: Record<string, unknown>): IPInfo {
  if (provider === 'ip.sb') {
    return {
      ip: data.ip as string,
      country: data.country as string | undefined,
      countryCode: data.country_code as string | undefined,
      city: data.city as string | undefined,
      asn: data.asn as number | undefined,
      org: data.asn_organization as string | undefined,
      latitude: data.latitude as number | undefined,
      longitude: data.longitude as number | undefined
    }
  }
  if (provider === 'ipwho.is') {
    const conn = data.connection as Record<string, unknown> | undefined
    const tz = data.timezone as Record<string, unknown> | undefined
    return {
      ip: data.ip as string,
      country: data.country as string | undefined,
      countryCode: data.country_code as string | undefined,
      city: data.city as string | undefined,
      region: data.region as string | undefined,
      asn: conn?.asn as number | undefined,
      org: conn?.org as string | undefined,
      isp: conn?.isp as string | undefined,
      timezone: tz?.id as string | undefined,
      latitude: data.latitude as number | undefined,
      longitude: data.longitude as number | undefined
    }
  }
  if (provider === 'internetdata') {
    const loc = data.location as Record<string, unknown> | undefined
    const asn = data.asn as Record<string, unknown> | undefined
    const company = data.company as Record<string, unknown> | undefined
    return {
      ip: data.ip as string,
      country: loc?.country_name as string | undefined,
      countryCode: loc?.country as string | undefined,
      city: loc?.city as string | undefined,
      region: loc?.region as string | undefined,
      asn: asn?.asn as number | undefined,
      org: (company?.name ?? asn?.name) as string | undefined,
      timezone: loc?.timezone as string | undefined,
      latitude: loc?.latitude as number | undefined,
      longitude: loc?.longitude as number | undefined
    }
  }
  const loc = data.location as Record<string, unknown> | undefined
  const asn = data.asn as Record<string, unknown> | undefined
  return {
    ip: data.ip as string,
    country: loc?.country as string | undefined,
    countryCode: loc?.country_code as string | undefined,
    city: loc?.city as string | undefined,
    region: loc?.state as string | undefined,
    asn: asn?.asn as number | undefined,
    org: asn?.org as string | undefined,
    isProxy: data.is_proxy as boolean | undefined,
    isVPN: data.is_vpn as boolean | undefined,
    timezone: loc?.timezone as string | undefined,
    latitude: loc?.latitude as number | undefined,
    longitude: loc?.longitude as number | undefined
  }
}

export interface LatencyTarget {
  name: string
  url: string
  custom?: boolean
}

export const DEFAULT_LATENCY_TARGETS: LatencyTarget[] = [
  { name: 'Google', url: 'https://www.google.com/generate_204' },
  { name: 'Cloudflare', url: 'https://www.cloudflare.com/cdn-cgi/trace' },
  { name: 'GitHub', url: 'https://github.com/' }
]
