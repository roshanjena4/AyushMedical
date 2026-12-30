import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useState } from 'react'
import { useToast } from '@/components/feedback'
import type { Backend, Filter, ListOptions } from './backend'
import { friendlyError } from './errors'
import type { Summary, SummaryPoint } from './types'

export const BackendContext = createContext<Backend | null>(null)
export const useBackend = () => useContext(BackendContext)!

export interface Range { from: string; to: string }
export const inRange = (col: string, r: Range): Filter[] => [
  ...(r.from ? [{ col, op: 'gte' as const, value: r.from }] : []),
  ...(r.to ? [{ col, op: 'lte' as const, value: r.to }] : []),
]

export function useList<T>(source: string, options: ListOptions = {}, enabled = true) {
  const backend = useBackend()
  return useQuery({ queryKey: ['db', source, options], queryFn: () => backend.list<T>(source, options), enabled, placeholderData: keepPreviousData })
}
export function useSummary(range: Range) {
  const backend = useBackend()
  return useQuery({
    queryKey: ['db', 'get_summary', range], placeholderData: keepPreviousData,
    queryFn: async () => (await backend.rpc<Summary[]>('get_summary', { p_from: range.from, p_to: range.to }))[0],
  })
}
export function useSeries(range: Range, grain: 'day' | 'month', enabled = true) {
  const backend = useBackend()
  return useQuery({
    queryKey: ['db', 'get_summary_series', range, grain], placeholderData: keepPreviousData, enabled,
    queryFn: () => backend.rpc<SummaryPoint[]>('get_summary_series', { p_from: range.from, p_to: range.to, p_grain: grain }),
  })
}

/** Runs a save or delete: blocks double taps, refreshes every screen, reports the result. */
export function useAction() {
  const qc = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>, success?: string): Promise<string | null> => {
    if (busy) return 'Still saving. Please wait.'
    setBusy(true)
    try {
      await fn()
      if (success) toast(success)
      return null
    } catch (e) {
      return friendlyError(e)
    } finally {
      setBusy(false)
      void qc.invalidateQueries({ queryKey: ['db'] })
    }
  }
  return { busy, run }
}
