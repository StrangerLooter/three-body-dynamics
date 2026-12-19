import React from 'react';
import ReactDOM from 'react-dom/client';
import Root from './Root.jsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <div style={{ width: '100%', height: 'var(--app-height)', overflow: 'hidden' }}>
        <Root />
      </div>
    </ErrorBoundary>
  </React.StrictMode>
);
