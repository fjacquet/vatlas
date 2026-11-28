import { lazy, Suspense, useState } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { Toaster } from 'sonner'
import { GlobalDashboard } from './components/dashboard/GlobalDashboard'
import { ExportButtons } from './components/ExportButtons'
import { FallbackError } from './components/FallbackError'
import { LanguageToggle } from './components/LanguageToggle'
import { SnapshotListSidebar } from './components/SnapshotListSidebar'
import { ThemeToggle } from './components/ThemeToggle'
import { UploadZone } from './components/UploadZone'
import { type AppView, ViewToggle } from './components/ViewToggle'
import { useSnapshotUpload } from './hooks/useSnapshotUpload'
import { useTheme } from './hooks/useTheme'
import { selectHasSnapshots, useSnapshotStore } from './store/snapshotStore'

// Heavy views load on demand; the dashboard stays eager (first paint).
const EosView = lazy(() => import('./components/eos/EosView').then((m) => ({ default: m.EosView })))
const HostsView = lazy(() =>
  import('./components/hosts/HostsView').then((m) => ({ default: m.HostsView })),
)
const InventoryView = lazy(() =>
  import('./components/inventory/InventoryView').then((m) => ({ default: m.InventoryView })),
)
const MonsterVmView = lazy(() =>
  import('./components/monstervm/MonsterVmView').then((m) => ({ default: m.MonsterVmView })),
)
const NetworkView = lazy(() =>
  import('./components/network/NetworkView').then((m) => ({ default: m.NetworkView })),
)
const PlanningView = lazy(() =>
  import('./components/planning/PlanningView').then((m) => ({ default: m.PlanningView })),
)
const RightSizingView = lazy(() =>
  import('./components/rightsizing/RightSizingView').then((m) => ({ default: m.RightSizingView })),
)
const StorageView = lazy(() =>
  import('./components/storage/StorageView').then((m) => ({ default: m.StorageView })),
)
const TrendsView = lazy(() =>
  import('./components/trends/TrendsView').then((m) => ({ default: m.TrendsView })),
)

function App() {
  const { resolved } = useTheme()
  const hasSnapshots = useSnapshotStore(selectHasSnapshots)
  const { upload, isUploading } = useSnapshotUpload()
  const [activeView, setActiveView] = useState<AppView>('dashboard')

  return (
    <ErrorBoundary FallbackComponent={FallbackError}>
      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-3 dark:border-surface-700">
          <h1 className="text-lg font-semibold text-slate-700 dark:text-slate-200">vAtlas</h1>
          <div className="flex items-center gap-2">
            {hasSnapshots ? <ExportButtons /> : null}
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>
        {hasSnapshots ? (
          <div className="flex flex-1 overflow-hidden">
            {/* ONE left column: the primary nav (vertical) sits at the top of
                the snapshot sidebar, above the drop zone + snapshot list — no
                more two separate left rails. Keyboard/ARIA unchanged. */}
            <SnapshotListSidebar
              header={
                <ViewToggle value={activeView} onChange={setActiveView} orientation="vertical" />
              }
            />
            <Suspense fallback={null}>
              {activeView === 'inventory' ? (
                <InventoryView />
              ) : activeView === 'hosts' ? (
                <HostsView />
              ) : activeView === 'planning' ? (
                <PlanningView />
              ) : activeView === 'eos' ? (
                <EosView />
              ) : activeView === 'trends' ? (
                <TrendsView />
              ) : activeView === 'storage' ? (
                <StorageView />
              ) : activeView === 'network' ? (
                <NetworkView />
              ) : activeView === 'rightsizing' ? (
                <RightSizingView />
              ) : activeView === 'monstervm' ? (
                <MonsterVmView />
              ) : (
                <GlobalDashboard />
              )}
            </Suspense>
          </div>
        ) : (
          <main className="flex flex-1 items-center justify-center p-8">
            <UploadZone onFiles={upload} disabled={isUploading} variant="hero" />
          </main>
        )}
      </div>
      <Toaster theme={resolved} position="bottom-right" />
    </ErrorBoundary>
  )
}

export default App
