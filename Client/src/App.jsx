import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import GitHubAnalytics from './pages/GitHubAnalytics';
import Notes from './pages/Notes';
import Tasks from './pages/Tasks';
import HealthTracker from './pages/HealthTracker';
import AISummary from './pages/AISummary';
import Settings from './pages/Settings';

export default function App() {
  const [page, setPage] = useState('dashboard');

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <Dashboard />;
      case 'github': return <GitHubAnalytics />;
      case 'notes': return <Notes />;
      case 'tasks': return <Tasks />;
      case 'health': return <HealthTracker />;
      case 'ai': return <AISummary />;
      case 'settings': return <Settings />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#0D0D0F' }}>
      <Sidebar currentPage={page} onNavigate={setPage} />
      <main
        className="flex-1 flex flex-col overflow-hidden"
        style={{ marginLeft: 236 }}
      >
        {renderPage()}
      </main>
    </div>
  );
}
