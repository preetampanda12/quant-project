import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/app-shell';
import { EmptyState, LoadingState } from './components/data-state';

const OverviewPage = lazy(() => import('./pages/overview').then((module) => ({ default: module.OverviewPage })));
const LiveObservationPage = lazy(() => import('./pages/live-observation').then((module) => ({ default: module.LiveObservationPage })));
const OpenInterestPage = lazy(() => import('./pages/open-interest').then((module) => ({ default: module.OpenInterestPage })));
const CvdPage = lazy(() => import('./pages/cvd').then((module) => ({ default: module.CvdPage })));
const FundingPage = lazy(() => import('./pages/funding').then((module) => ({ default: module.FundingPage })));
const OrderBookPage = lazy(() => import('./pages/order-book').then((module) => ({ default: module.OrderBookPage })));
const PositioningPage = lazy(() => import('./pages/positioning').then((module) => ({ default: module.PositioningPage })));
const LiquidationsPage = lazy(() => import('./pages/liquidations').then((module) => ({ default: module.LiquidationsPage })));
const HistoryPage = lazy(() => import('./pages/history').then((module) => ({ default: module.HistoryPage })));
const ReportsPage = lazy(() => import('./pages/reports').then((module) => ({ default: module.ReportsPage })));
const AssistantPage = lazy(() => import('./pages/assistant').then((module) => ({ default: module.AssistantPage })));
const DataHealthPage = lazy(() => import('./pages/data-health').then((module) => ({ default: module.DataHealthPage })));
const NewsPage = lazy(() => import('./pages/news').then((module) => ({ default: module.NewsPage })));

export function App() {
  return <AppShell><Suspense fallback={<LoadingState label="Loading application module…" />}><Routes>
    <Route path="/" element={<OverviewPage />} />
    <Route path="/live" element={<LiveObservationPage />} />
    <Route path="/open-interest" element={<OpenInterestPage />} />
    <Route path="/cvd" element={<CvdPage />} />
    <Route path="/funding" element={<FundingPage />} />
    <Route path="/order-book" element={<OrderBookPage />} />
    <Route path="/positioning" element={<PositioningPage />} />
    <Route path="/liquidations" element={<LiquidationsPage />} />
    <Route path="/news" element={<NewsPage />} />
    <Route path="/history" element={<HistoryPage />} />
    <Route path="/reports" element={<ReportsPage />} />
    <Route path="/assistant" element={<AssistantPage />} />
    <Route path="/health" element={<DataHealthPage />} />
    <Route path="*" element={<EmptyState title="Page not found" detail="This route does not exist in ETH Session Intelligence." />} />
  </Routes></Suspense></AppShell>;
}
