'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import ActiveGame from '@/components/game/ActiveGame'
import GameDetail from '@/components/game/GameDetail'
import { isSupabaseConfigured } from '@/lib/db/config'
import { useGame } from '@/lib/sync/useGame'

function GameMessage({ title, help }: { title: string; help: string }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader title="Game" showBack />
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
      >
        <div role="alert">
          <p className="font-medium">{title}</p>
          <p className="mt-2 text-sm text-muted">{help}</p>
        </div>
        <Link href="/games" className="min-h-touch inline-flex items-center underline">
          Your games
        </Link>
      </main>
    </div>
  )
}

/** Status branch: active games get the scoring surface, finished or abandoned games get the read-only summary. */
export default function GamePage() {
  // The id comes from the address bar, not from useParams. Offline, the service
  // worker serves one cached shell for every game, and the shell's params name
  // the shell.
  const gameId = usePathname().split('/')[2]

  const {
    game,
    loading,
    unavailableOffline,
    storageFailed,
    saveFailed,
    syncStatus,
    pendingCount,
    upsertEntry,
    finishGame,
    reopenGame,
  } = useGame(gameId)

  if (storageFailed) {
    return (
      <GameMessage
        title="Quiddler could not read your saved games."
        help="Allow website data for this site, then reload."
      />
    )
  }

  if (unavailableOffline) {
    return isSupabaseConfigured() ? (
      <GameMessage
        title="This game is not saved on this device and you are offline."
        help="Reconnect to load it."
      />
    ) : (
      <GameMessage
        title="This game is not saved on this phone."
        help="Scores stay on the phone that started the game."
      />
    )
  }

  if (loading || !game) {
    return (
      <div className="flex min-h-full flex-1 flex-col">
        <AppHeader title="Game" showBack />
        <main id="main" tabIndex={-1} aria-busy="true" className="flex-1" />
      </div>
    )
  }

  const title = game.game.status === 'active' ? 'Scoring' : 'Final standings'

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader title={title} showBack syncStatus={syncStatus} pendingCount={pendingCount} />
      {saveFailed ? (
        <p role="alert" className="bg-surface px-4 py-2 text-sm text-danger">
          Quiddler could not save your last change. Try it again.
        </p>
      ) : null}
      {game.game.status === 'active' ? (
        <ActiveGame game={game} onUpsertEntry={upsertEntry} onFinish={finishGame} />
      ) : (
        <GameDetail game={game} onReopen={reopenGame} />
      )}
    </div>
  )
}
