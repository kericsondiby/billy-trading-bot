import { useMemo } from 'react'
import { useStatusStore } from '@/store/statusStore'
import { Skeleton } from './ui'

/** « 14:39:59 · [Risque] message » → heure, étiquette éventuelle, message. */
function parse(line: string) {
  const [time, ...rest] = line.split(' · ')
  let msg = rest.join(' · ')
  let tag: string | null = null
  const m = msg.match(/^\[(Risque|SYSTÈME)\]\s*/)
  if (m) {
    tag = m[1] === 'SYSTÈME' ? 'Système' : 'Risque'
    msg = msg.slice(m[0].length)
  }
  const failed = /^(Échec|Le terminal MT5 est sur|.*refusé)/.test(msg)
  return { time, tag, msg, failed }
}

/** Journal du moteur, le plus récent en haut : chaque décision de Billy et sa raison. */
export function JournalScreen() {
  const loaded = useStatusStore((s) => s.hasLoaded)
  const logs = useStatusStore((s) => s.logs)
  const lines = useMemo(() => [...logs].reverse().map(parse), [logs])

  if (!loaded) {
    return (
      <div className="space-y-3 px-4 py-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    )
  }
  return (
    <>
      <p className="px-4 pb-2 pt-3 text-[13px] text-pwa-ink2">Heure UTC · {logs.length} dernières lignes</p>
      {lines.length === 0 && <p className="px-4 py-4 text-[15px] text-pwa-ink2">Aucune activité pour l’instant.</p>}
      <ol className="border-t border-pwa-line">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-3 border-b border-pwa-line px-4 py-2.5">
            <span className="tabular w-[4.2rem] shrink-0 pt-px text-[13px] text-pwa-ink2">{l.time}</span>
            <span className="min-w-0 flex-1 text-[14px] leading-snug">
              {l.tag && (
                <span className="mr-1.5 rounded bg-pwa-bar px-1.5 py-px text-[12px] font-medium text-pwa-ink2">{l.tag}</span>
              )}
              <span className={l.failed ? 'text-pwa-down' : undefined}>{l.msg}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}
