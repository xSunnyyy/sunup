export type Kind = 'event' | 'task' | 'bill' | 'payday' | 'note' | 'goal' | 'link'
export type Repeat = '' | 'daily' | 'weekdays' | 'days' | 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'yearly'

/** Field names are the prototype's, so its data imports unchanged. */
export interface Item {
  kind: Kind
  name: string
  /** Local YYYY-MM-DD. Never a timestamp. Notes have none, and a goal need not. */
  date?: string
  /** Hours as a decimal: 14.25 is 2:15 pm. */
  time?: number | null
  dur?: number | null
  repeat?: Repeat
  dom?: number | null
  /** The weekdays of a 'days' repeat. Sunday is 0. */
  days?: number[]
  /** Where a repeating to-do's pattern started, once one occurrence has been moved. */
  anchor?: string | null
  /** A repeating to-do's usual time, restored when this occurrence is done. */
  was?: { time: number | null; dur: number | null } | null
  done?: string | null
  /** To-do: the day it was last checked off. Event: the final day of a multi-day event. */
  last?: string | null
  /** A bill's or paycheck's, or what a goal is for. */
  amount?: number | null
  /** Goal: what has been put aside. */
  saved?: number
  auto?: boolean
  /** Link: where it goes. Always https. */
  url?: string
  /** Due date -> the day it was marked paid. */
  paid?: Record<string, string>
  /** Repeating bill or event: dates taken out of the series, and the last day it runs. */
  skip?: string[]
  until?: string | null
  /** Payday: paid on the previous business day when it lands on a weekend or bank holiday. */
  early?: boolean
  at?: number
  sample?: boolean
}
export type Items = Record<string, Item>
export type Row = Item & { id: string; date: string }

export interface GEvent {
  id: string
  cal: string
  name: string
  date: string
  last?: string
  time?: number
  dur?: number
  free?: boolean
  link?: string
  place?: string
  join?: string
  /** The real start and end, to work out `date`, `time` and `dur` again when the time zone changes. */
  iso?: [string, string]
}
export interface Calendar { id: string; name: string }
export interface GCal { at: number; cals: Calendar[]; ev: GEvent[]; bad?: number; from?: string; to?: string; zone?: string; sample?: boolean }

/** A calendar file someone added. `id` and `name` are the file's name, so a newer copy takes its place. */
export interface CalFile { id: string; name: string; on: string; zone: string; ev: GEvent[] }

export interface WeatherDay { hi: number; lo: number; p: number; gust: number; type?: string; heavy?: boolean }
export interface Place { name: string; lat: number; lon: number }
/** `hush` hides amounts. `limit` is the most to spend on cards in a month. No `zone` means the device's own. */
export interface Prefs { place?: Place; hush?: boolean; zone?: string; limit?: number; /** The accounts' ids, in the order picked. */ accounts?: string[]; /** And the quick links'. */ links?: string[]; /** Names given to accounts, by id. The bank's own is used for the rest. */ names?: Record<string, string> }
export interface Feeds {
  /** `hours` holds each hour's chance of rain and its weather code. */
  weather?: { at?: number; zone?: string; days: Record<string, WeatherDay>; hours?: Record<string, { p: number[]; c: number[] }> }
  homelab?: {
    /** The last time the status page answered. */
    updated: string
    down: string[]
    /** Since when it has not answered, and how many times in a row. */
    lost?: { since: string; times: number }
    /** The last check could not be made at all. */
    failed?: boolean
    live?: boolean
  }
  sample?: boolean
}
