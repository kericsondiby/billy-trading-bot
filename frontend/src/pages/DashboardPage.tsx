import { useWebSocket } from '@/hooks/useWebSocket'
import { SummaryCards } from '@/components/SummaryCards'
import { DayCard } from '@/components/DayCard'
import { RiskLimits } from '@/components/RiskLimits'
import { SleevesPanel } from '@/components/SleevesPanel'
import { PriceChart } from '@/components/PriceChart'
import { SleeveStats } from '@/components/SleeveStats'
import { PositionsTable } from '@/components/PositionsTable'
import { LogConsole } from '@/components/LogConsole'

/**
 * Mise en page reprise de la référence : une rangée de cartes de synthèse, un
 * anneau épinglé dans la colonne de droite, et les panneaux de travail qui
 * remplissent la gauche.
 *
 * Les trois poches prennent la place la plus large : c'est là qu'on lit ce que Billy va faire et pourquoi.
 *
 * Les conteneurs des panneaux défilants portent une hauteur *définie*
 * (`h-[…]`, pas `max-h-[…]`) : une hauteur maximale laisse la carte s'étirer à
 * son contenu, et la zone interne en `overflow-y-auto` n'a alors rien à quoi
 * se contraindre — le panneau déborde au lieu d'afficher un ascenseur. Ces
 * hauteurs montent par palier : sur un téléphone, quatre panneaux de 22 rem
 * empilés font une page qu'on ne finit jamais de faire défiler.
 */
export function DashboardPage() {
  useWebSocket()

  return (
    <main className="flex min-w-0 flex-col gap-3 px-3 pb-10 sm:gap-4 sm:px-4 lg:px-6 lg:pb-12">
      <div className="grid min-w-0 gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* colonne de gauche */}
        <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
          <SummaryCards />

          {/* Le graphique a toute la largeur : ses bougies, seuils et trades
              restent lisibles, au lieu de 500 bougies tassées sur 350 px. */}
          <div className="h-[20rem] min-w-0 sm:h-[24rem] lg:h-[28rem] xl:h-[32rem]">
            <PriceChart />
          </div>

          <SleevesPanel />
        </div>

        {/* colonne de droite — la journée, le bilan et les coupe-circuits */}
        <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
          <DayCard />
          <div className="h-[16rem] sm:h-[18rem] xl:h-[20rem]">
            <SleeveStats />
          </div>
          <RiskLimits />
        </div>
      </div>

      <div className="grid min-w-0 gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="h-[17rem] min-w-0 sm:h-[20rem] xl:h-[22rem]">
          <PositionsTable />
        </div>
        <div className="h-[15rem] sm:h-[18rem] xl:h-[22rem]">
          <LogConsole />
        </div>
      </div>
    </main>
  )
}
