import React from 'react';
import { BIProvider, useBI } from './context/BIContext';
import { AppShell } from './components/layout/AppShell';
import { OverviewPage } from './pages/OverviewPage';
import { DataExplorerPage } from './pages/DataExplorerPage';
import { DataQualityLabPage } from './pages/DataQualityLabPage';
import { ExcelAnalyticsPage } from './pages/ExcelAnalyticsPage';
import { SQLStudioPage } from './pages/SQLStudioPage';
import { RegionalIntelligencePage } from './pages/RegionalIntelligencePage';
import { ProductIntelligencePage } from './pages/ProductIntelligencePage';
import { CustomerIntelligencePage } from './pages/CustomerIntelligencePage';
import { KPICommandCenterPage } from './pages/KPICommandCenterPage';
import { BusinessInsightsPage } from './pages/BusinessInsightsPage';
import { ReportsDownloadsPage } from './pages/ReportsDownloadsPage';
import { ProjectDocsPage } from './pages/ProjectDocsPage';
import { AlertCircle } from 'lucide-react';

const PageRouter: React.FC = () => {
  const { activePage, error, refreshRemoteDataset } = useBI();

  if (error) {
    return (
      <div className="bi-card rounded-xl p-8 max-w-lg mx-auto mt-12 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Dataset Load Error
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={refreshRemoteDataset}
          className="px-4 py-2 rounded-lg bg-[#4C8DFF] text-white text-xs font-semibold hover:bg-[#3B7BEE]"
        >
          Retry Loading Dataset
        </button>
      </div>
    );
  }

  switch (activePage) {
    case 'overview':
      return <OverviewPage />;
    case 'explorer':
      return <DataExplorerPage />;
    case 'quality':
      return <DataQualityLabPage />;
    case 'excel':
      return <ExcelAnalyticsPage />;
    case 'sql':
      return <SQLStudioPage />;
    case 'regional':
      return <RegionalIntelligencePage />;
    case 'products':
      return <ProductIntelligencePage />;
    case 'customers':
      return <CustomerIntelligencePage />;
    case 'kpi':
      return <KPICommandCenterPage />;
    case 'insights':
      return <BusinessInsightsPage />;
    case 'reports':
      return <ReportsDownloadsPage />;
    case 'docs':
      return <ProjectDocsPage />;
    default:
      return <OverviewPage />;
  }
};

export default function App() {
  return (
    <BIProvider>
      <AppShell>
        <PageRouter />
      </AppShell>
    </BIProvider>
  );
}
