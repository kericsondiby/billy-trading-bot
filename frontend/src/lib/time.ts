import { useEffect, useState } from 'react'

/** Horloge partagée par les comptes à rebours : une minute suffit à leur précision. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function countdown(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000))
  if (minutes < 60) return `dans ${minutes} min`
  const h = Math.floor(minutes / 60)
  if (h < 24) return `dans ${h} h ${String(minutes % 60).padStart(2, '0')}`
  return `dans ${Math.floor(h / 24)} j ${h % 24} h`
}
