import { FrameReward } from './portal/FrameCollection';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ApiActivityIndicator } from './components/ApiActivityIndicator';
import { RewardCelebration } from './components/RewardCelebration';
import { PlayTimeBoundary } from './components/PlayTimeBoundary';
import { SchoolTimeBoundary } from './components/SchoolTimeBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SchoolTimeBoundary>
      <PlayTimeBoundary>
        <App />
        <ApiActivityIndicator />
        <RewardCelebration />
        <FrameReward />
      </PlayTimeBoundary>
    </SchoolTimeBoundary>
  </React.StrictMode>,
);
