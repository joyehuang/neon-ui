export type SkyPhase =
  | "midnight"
  | "dawn"
  | "morning"
  | "daylight"
  | "golden"
  | "twilight"

export type CitySpec = {
  readonly value: string
  readonly label: string
  readonly code: string
  readonly region: string
  readonly lat: number
  readonly lon: number
  readonly utcOffsetMinutes: number
  readonly utcBadge: string
  readonly sunriseHour: number
  readonly sunsetHour: number
  readonly peakElevation: number
}

export type DrumOption = {
  readonly value: string
  readonly label: string
  readonly secondary?: string
  readonly disabled?: boolean
}

export const CITIES: readonly CitySpec[] = [
  {
    value: "Tokyo",
    label: "Tokyo",
    code: "TYO",
    region: "Japan Standard",
    lat: 35.68,
    lon: 139.69,
    utcOffsetMinutes: 9 * 60,
    utcBadge: "UTC+09:00",
    sunriseHour: 4.9,
    sunsetHour: 18.8,
    peakElevation: 71,
  },
  {
    value: "Zurich",
    label: "Zurich",
    code: "ZRH",
    region: "Central European",
    lat: 47.37,
    lon: 8.54,
    utcOffsetMinutes: 2 * 60,
    utcBadge: "UTC+02:00",
    sunriseHour: 5.8,
    sunsetHour: 19.6,
    peakElevation: 58,
  },
  {
    value: "San Francisco",
    label: "San Francisco",
    code: "SFO",
    region: "Pacific Daylight",
    lat: 37.77,
    lon: -122.42,
    utcOffsetMinutes: -7 * 60,
    utcBadge: "UTC−07:00",
    sunriseHour: 6.1,
    sunsetHour: 19.8,
    peakElevation: 69,
  },
  {
    value: "London",
    label: "London",
    code: "LON",
    region: "British Summer",
    lat: 51.51,
    lon: -0.13,
    utcOffsetMinutes: 1 * 60,
    utcBadge: "UTC+01:00",
    sunriseHour: 5.3,
    sunsetHour: 20.4,
    peakElevation: 57,
  },
  {
    value: "New York",
    label: "New York",
    code: "NYC",
    region: "Eastern Daylight",
    lat: 40.71,
    lon: -74.01,
    utcOffsetMinutes: -4 * 60,
    utcBadge: "UTC−04:00",
    sunriseHour: 5.8,
    sunsetHour: 19.9,
    peakElevation: 66,
  },
  {
    value: "Sydney",
    label: "Sydney",
    code: "SYD",
    region: "Australian Eastern",
    lat: -33.87,
    lon: 151.21,
    utcOffsetMinutes: 10 * 60,
    utcBadge: "UTC+10:00",
    sunriseHour: 6.6,
    sunsetHour: 17.5,
    peakElevation: 44,
  },
  {
    value: "Reykjavik",
    label: "Reykjavik",
    code: "REK",
    region: "Greenwich Mean",
    lat: 64.15,
    lon: -21.94,
    utcOffsetMinutes: 0,
    utcBadge: "UTC+00:00",
    sunriseHour: 4.2,
    sunsetHour: 22.1,
    peakElevation: 43,
  },
] as const

export const CITY_OPTIONS: readonly DrumOption[] = CITIES.map((city) => ({
  value: city.value,
  label: city.label,
  secondary: city.code,
}))

export const HOUR_OPTIONS: readonly DrumOption[] = Array.from(
  { length: 24 },
  (_, index) => {
    const label = String(index).padStart(2, "0")
    return { value: label, label }
  }
)

export const MINUTE_OPTIONS: readonly DrumOption[] = Array.from(
  { length: 12 },
  (_, index) => {
    const label = String(index * 5).padStart(2, "0")
    return { value: label, label }
  }
)

export const DEFAULT_CHRONO = {
  city: "San Francisco",
  hour: "09",
  minute: "40",
} as const

export const AGENT_SUNSET_TARGET = {
  city: "Zurich",
  hour: "19",
  minute: "30",
} as const

export type DemoBeat = {
  readonly id: string
  readonly atMs: number
  readonly city: string
  readonly hour: string
  readonly minute: string
  readonly caption: string
  readonly badge: string
}

export const DEMO_DURATION_MS = 8500

export const DEMO_BEATS: readonly DemoBeat[] = [
  {
    id: "sf-morning",
    atMs: 0,
    city: "San Francisco",
    hour: "09",
    minute: "40",
    caption: "San Francisco · 09:40 — Crisp Pacific morning ascent",
    badge: "01 / 04 · MORNING",
  },
  {
    id: "tokyo-night",
    atMs: 2100,
    city: "Tokyo",
    hour: "22",
    minute: "15",
    caption: "Tokyo · 22:15 — Midnight obsidian vault & moonrise",
    badge: "02 / 04 · MOONRISE",
  },
  {
    id: "zurich-golden",
    atMs: 4600,
    city: "Zurich",
    hour: "18",
    minute: "30",
    caption: "Zurich · 18:30 — Alpine golden-hour horizon sweep",
    badge: "03 / 04 · GOLDEN HOUR",
  },
  {
    id: "london-noon",
    atMs: 6900,
    city: "London",
    hour: "13",
    minute: "00",
    caption: "London · 13:00 — High meridian daylight zenith",
    badge: "04 / 04 · SOLAR NOON",
  },
] as const

export const DIAL_VIEWBOX = {
  width: 680,
  height: 152,
  padX: 34,
  horizonY: 96,
  amplitudeUp: 66,
  amplitudeDown: 38,
} as const

export function getCitySpec(cityValue: string): CitySpec {
  return (
    CITIES.find(
      (c) => c.value.toLowerCase() === cityValue.trim().toLowerCase()
    ) ?? CITIES[2]
  )
}

export function formatDecimalHour(decimalHour: number): string {
  const normalized = ((decimalHour % 24) + 24) % 24
  const h = Math.floor(normalized)
  const m = Math.round((normalized - h) * 60)
  const finalH = m === 60 ? (h + 1) % 24 : h
  const finalM = m === 60 ? 0 : m
  return `${String(finalH).padStart(2, "0")}:${String(finalM).padStart(2, "0")}`
}

export function formatUtcClock(
  hour: number,
  minute: number,
  utcOffsetMinutes: number
): string {
  const totalLocal = hour * 60 + minute
  const totalUtc = (((totalLocal - utcOffsetMinutes) % 1440) + 1440) % 1440
  const utcH = Math.floor(totalUtc / 60)
  const utcM = totalUtc % 60
  return `${String(utcH).padStart(2, "0")}:${String(utcM).padStart(2, "0")} UTC`
}

export function solarElevationAt(city: CitySpec, decimalHour: number): number {
  const solarNoon = (city.sunriseHour + city.sunsetHour) / 2
  const halfDay = (city.sunsetHour - city.sunriseHour) / 2
  const phase = ((decimalHour - solarNoon) / 12) * Math.PI
  const cosPhase = Math.cos(phase)
  const cosHorizon = Math.cos((halfDay / 12) * Math.PI)
  const normalized =
    cosPhase >= cosHorizon
      ? (cosPhase - cosHorizon) / Math.max(0.08, 1 - cosHorizon)
      : (cosPhase - cosHorizon) / Math.max(0.08, 1 + cosHorizon)
  if (normalized >= 0) {
    return normalized * city.peakElevation
  }
  const maxNightDepth = Math.min(58, 90 - city.peakElevation + 22)
  return normalized * maxNightDepth
}

export function classifySkyPhase(
  elevation: number,
  decimalHour: number,
  solarNoon: number
): { phase: SkyPhase; label: string } {
  const isEvening = decimalHour >= solarNoon
  if (elevation <= -10) {
    return { phase: "midnight", label: "MIDNIGHT" }
  }
  if (elevation <= -1.5) {
    return isEvening
      ? { phase: "twilight", label: "TWILIGHT" }
      : { phase: "dawn", label: "FIRST LIGHT" }
  }
  if (elevation <= 18) {
    return isEvening
      ? { phase: "golden", label: "GOLDEN HOUR" }
      : { phase: "dawn", label: "DAWN BREAK" }
  }
  if (elevation <= 36) {
    return isEvening
      ? { phase: "daylight", label: "LATE SUN" }
      : { phase: "morning", label: "MORNING" }
  }
  return { phase: "daylight", label: "DAYLIGHT" }
}

export type SolarHorizonTelemetry = {
  readonly city: CitySpec
  readonly localTime: string
  readonly utcTime: string
  readonly decimalHour: number
  readonly solarElevation: number
  readonly moonElevation: number
  readonly isNight: boolean
  readonly skyPhase: SkyPhase
  readonly skyPhaseLabel: string
  readonly sunriseText: string
  readonly sunsetText: string
  readonly fullCurvePath: string
  readonly progressCurvePath: string
  readonly bodyX: number
  readonly bodyY: number
  readonly sunX: number
  readonly sunY: number
  readonly moonX: number
  readonly moonY: number
  readonly sunriseX: number
  readonly sunsetX: number
  readonly elevationFormatted: string
  readonly celestialLabel: string
  readonly coordText: string
}

function xForHour(decimalHour: number): number {
  const usableW = DIAL_VIEWBOX.width - DIAL_VIEWBOX.padX * 2
  return DIAL_VIEWBOX.padX + (decimalHour / 24) * usableW
}

function yForElevation(elevation: number): number {
  if (elevation >= 0) {
    const ratio = Math.min(1, elevation / 75)
    return DIAL_VIEWBOX.horizonY - ratio * DIAL_VIEWBOX.amplitudeUp
  }
  const ratio = Math.min(1, Math.abs(elevation) / 60)
  return DIAL_VIEWBOX.horizonY + ratio * DIAL_VIEWBOX.amplitudeDown
}

export function computeSolarHorizon(
  cityValue: string,
  hourStr: string,
  minuteStr: string
): SolarHorizonTelemetry {
  const city = getCitySpec(cityValue)
  const hourNum = Number.parseInt(hourStr, 10)
  const minuteNum = Number.parseInt(minuteStr, 10)
  const safeHour = Number.isFinite(hourNum)
    ? Math.max(0, Math.min(23, hourNum))
    : 9
  const safeMinute = Number.isFinite(minuteNum)
    ? Math.max(0, Math.min(59, minuteNum))
    : 40
  const decimalHour = safeHour + safeMinute / 60
  const solarNoon = (city.sunriseHour + city.sunsetHour) / 2
  const solarElevation = solarElevationAt(city, decimalHour)
  const moonElevation = Math.max(
    -42,
    Math.min(58, -solarElevation * 0.92 + 6)
  )
  const isNight = solarElevation < -4
  const { phase: skyPhase, label: skyPhaseLabel } = classifySkyPhase(
    solarElevation,
    decimalHour,
    solarNoon
  )

  const sampleCount = 72
  const fullCommands: string[] = []
  const progressCommands: string[] = []
  for (let i = 0; i <= sampleCount; i += 1) {
    const h = (i / sampleCount) * 24
    const elev = solarElevationAt(city, h)
    const x = xForHour(h)
    const y = yForElevation(elev)
    const cmd = `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`
    fullCommands.push(cmd)
    if (h <= decimalHour) {
      progressCommands.push(cmd)
    }
  }
  const sunX = xForHour(decimalHour)
  const sunY = yForElevation(solarElevation)
  progressCommands.push(`L${sunX.toFixed(1)} ${sunY.toFixed(1)}`)

  const moonX = sunX
  const moonY = yForElevation(Math.max(12, moonElevation))
  const bodyX = isNight ? moonX : sunX
  const bodyY = isNight ? moonY : sunY

  const displayAngle = isNight ? Math.max(12, moonElevation) : solarElevation
  const sign = displayAngle >= 0 ? "+" : "−"
  const elevationFormatted = `${sign}${Math.abs(displayAngle).toFixed(1)}°`
  const celestialLabel = isNight ? "MOON ALT" : "SOLAR ALT"

  const latDir = city.lat >= 0 ? "N" : "S"
  const lonDir = city.lon >= 0 ? "E" : "W"
  const coordText = `${Math.abs(city.lat).toFixed(1)}°${latDir} · ${Math.abs(city.lon).toFixed(1)}°${lonDir}`

  return {
    city,
    localTime: `${String(safeHour).padStart(2, "0")}:${String(safeMinute).padStart(2, "0")}`,
    utcTime: formatUtcClock(safeHour, safeMinute, city.utcOffsetMinutes),
    decimalHour,
    solarElevation,
    moonElevation,
    isNight,
    skyPhase,
    skyPhaseLabel,
    sunriseText: formatDecimalHour(city.sunriseHour),
    sunsetText: formatDecimalHour(city.sunsetHour),
    fullCurvePath: fullCommands.join(" "),
    progressCurvePath: progressCommands.join(" "),
    bodyX,
    bodyY,
    sunX,
    sunY,
    moonX,
    moonY,
    sunriseX: xForHour(city.sunriseHour),
    sunsetX: xForHour(city.sunsetHour),
    elevationFormatted,
    celestialLabel,
    coordText,
  }
}

export const HOUR_GRID_MARKS = [0, 3, 6, 9, 12, 15, 18, 21, 24] as const

export const NIGHT_STARS = [
  { id: "s1", x: 74, y: 24, r: 1.1 },
  { id: "s2", x: 132, y: 42, r: 0.9 },
  { id: "s3", x: 186, y: 18, r: 1.3 },
  { id: "s4", x: 248, y: 36, r: 0.85 },
  { id: "s5", x: 312, y: 21, r: 1.15 },
  { id: "s6", x: 382, y: 31, r: 0.95 },
  { id: "s7", x: 438, y: 19, r: 1.25 },
  { id: "s8", x: 506, y: 39, r: 0.9 },
  { id: "s9", x: 564, y: 23, r: 1.15 },
  { id: "s10", x: 618, y: 34, r: 0.95 },
] as const
