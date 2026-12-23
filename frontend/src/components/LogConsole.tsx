import { useEffect, useRef } from 'react'
import { useStatusStore } from '@/store/statusStore'
import { cn } from '@/lib/utils'

const MAX_VISIBLE_LOGS = 200

/**
 * Le moteur raconte chaque cycle ici. Les lignes sont teintées selon leur
 * nature — un blocage de risque, une exécution, une action de l'opérateur —
 * pour que les deux qui comptent ressortent du bavardage d'analyse sans avoir
 * à tout lire.
 *
 * Ces motifs doivent suivre les chaînes émises par le backend
 * (billy/engine.py, billy/web.py). Les faire diverger ne casse rien de visible :
 * la coloration s'éteint simplement, en silence.
 */
function toneFor(raw: string): string {
  // Billy préfixe chaque ligne de son heure UTC (« 07:02:15 · ») : les motifs portent sur le message.
  const line = raw.replace(/^\d{2}:\d{2}:\d{2} · /, '')
  if (line.includes('[Risque]')) return 'text-warn'
  if (line.startsWith('Ordre exécuté') || line.includes('clôturé en gain')) return 'text-bull'
  if (line.startsWith('Échec de l’ordre') || line.startsWith("Échec de l'ordre")) return 'text-bear'
  if (line.includes('clôturé en perte')) return 'text-bear'
  if (
    line.includes('[SYSTÈME]') ||
    line.includes("par l'utilisateur") ||
    line.includes('Accès accordé')
  ) {
    return 'text-accent'
  }
  return 'text-ink-muted'
}

export function LogConsole() {
  const logs = useStatusStore((s) => s.logs)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)

  useEffect(() => {
    const el = scrollRef.current
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [logs])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    stickToBottomRef.current = distanceFromBottom < 32
  }

  const visible = logs.length > MAX_VISIBLE_LOGS ? logs.slice(-MAX_VISIBLE_LOGS) : logs

  return (
    // `card-fill` donne à la carte une hauteur définie : sans elle la carte
    // s'étire à son contenu, la zone intérieure n'a rien à quoi se contraindre
    // et le journal déborde au lieu de défiler.
    <section className="card card-fill" aria-label="Journal du moteur">
      <div className="card-header">
        <h2 className="card-title">Journal du moteur <span className="font-normal text-ink-dim">(heure UTC)</span></h2>
        <span className="chip">{logs.length} lignes</span>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-2.5 text-2xs leading-relaxed"
      >
        {visible.length === 0 ? (
          <p className="text-ink-dim">Aucune activité pour l’instant.</p>
        ) : (
          visible.map((line, i) => (
            <div key={i} className={cn('whitespace-pre-wrap break-words', toneFor(line))}>
              {line}
            </div>
          ))
        )}
      </div>
    </section>
  )
}
