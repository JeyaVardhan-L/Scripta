import { useEffect, useMemo, useState } from 'react';
import Lenis from 'lenis';
import { MotionConfig } from 'motion/react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { openGuide, type GuideView } from './components/Guide';
import { ItemDrawer } from './components/ItemDrawer';
import { SkeletonList } from './components/SkeletonList';
import { TopBar, type NavTab } from './components/TopBar';
import { UnpairedView } from './components/UnpairedView';
import { syncNow, trashedItems, unpair, useStore } from './data/store';
import { useTheme } from './lib/theme';
import { FeedView, type ViewSlice } from './views/FeedView';
import { GraphView } from './views/GraphView';
import { ResortView } from './views/ResortView';
import { TrashView } from './views/TrashView';
import './app.css';

export default function App() {
  const { config, state, phase, lastSyncAt, error, ready } = useStore();
  const [theme, toggleTheme] = useTheme();
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [viewSlice, setViewSlice] = useState<ViewSlice>('today');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [unpairOpen, setUnpairOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // One Lenis smooth-scroll instance for the window
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      smoothWheel: true,
      lerp: 0.12,
      respectReducedMotion: true,
    });
    return () => {
      lenis.destroy();
    };
  }, []);

  // Keep relative timestamps and masthead clock fresh
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    const found = state.items.find((i) => i.id === selectedItemId);
    return found && !found.deleted_at ? found : null;
  }, [state.items, selectedItemId]);

  const trashCount = useMemo(() => trashedItems(state).length, [state]);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'today') setViewSlice('today');
    else if (tab === 'all') setViewSlice('all');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleChangeViewSlice = (slice: ViewSlice) => {
    setViewSlice(slice);
    setActiveTab(slice === 'today' ? 'today' : 'all');
  };

  const currentGuideView: GuideView = activeTab === 'today' || activeTab === 'all' ? 'feed' : activeTab;

  if (!config) {
    return (
      <MotionConfig reducedMotion="user">
        <UnpairedView storeError={error} theme={theme} onToggleTheme={toggleTheme} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="ib-app-shell">
        <TopBar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          phase={phase}
          lastSyncAt={lastSyncAt}
          error={error}
          onSyncNow={() => void syncNow()}
          theme={theme}
          onToggleTheme={toggleTheme}
          onRequestUnpair={() => setUnpairOpen(true)}
          onOpenGuide={() => openGuide(currentGuideView)}
          trashCount={trashCount}
          nowMs={nowMs}
        />

        <main className="ib-main">
          {!ready ? (
            <SkeletonList />
          ) : activeTab === 'today' || activeTab === 'all' ? (
            <FeedView
              state={state}
              viewSlice={viewSlice}
              onChangeViewSlice={handleChangeViewSlice}
              selectedItemId={selectedItem?.id ?? null}
              onSelectItem={setSelectedItemId}
              drawerOpen={selectedItem !== null}
              lastSyncAt={lastSyncAt}
              nowMs={nowMs}
            />
          ) : activeTab === 'graph' ? (
            <GraphView
              state={state}
              theme={theme}
              selectedItemId={selectedItem?.id ?? null}
              onSelectItem={setSelectedItemId}
            />
          ) : activeTab === 'trash' ? (
            <TrashView state={state} nowMs={nowMs} />
          ) : (
            <ResortView />
          )}
        </main>

        <ItemDrawer
          item={selectedItem}
          state={state}
          onClose={() => setSelectedItemId(null)}
          onSelectItem={setSelectedItemId}
          nowMs={nowMs}
        />

        <ConfirmDialog
          open={unpairOpen}
          title="Unpair this browser?"
          body="Local vault cache and pairing credentials will be removed from this browser. Your encrypted vault in GitHub stays untouched."
          confirmLabel="Unpair"
          danger
          onCancel={() => setUnpairOpen(false)}
          onConfirm={() => {
            setUnpairOpen(false);
            setSelectedItemId(null);
            setActiveTab('today');
            setViewSlice('today');
            unpair();
          }}
        />
      </div>
    </MotionConfig>
  );
}
