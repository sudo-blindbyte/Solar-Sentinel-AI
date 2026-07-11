import { AppShell } from './components/AppShell';
import { useRoute } from './components/router';
import { DashboardPage } from './pages/DashboardPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { HistoricalPage } from './pages/HistoricalPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { ModelsPage } from './pages/ModelsPage';
import { AlertsPage } from './pages/AlertsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [route] = useRoute();

  return (
    <AppShell>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'predictions' && <PredictionsPage />}
      {route === 'historical' && <HistoricalPage />}
      {route === 'explorer' && <ExplorerPage />}
      {route === 'models' && <ModelsPage />}
      {route === 'alerts' && <AlertsPage />}
      {route === 'settings' && <SettingsPage />}
    </AppShell>
  );
}
