import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  // StrictMode can sometimes cause double-invocations which might mess with the Canvas ref initialization logic if not careful,
  // but our useEffect checks for ref.current existence so it should be fine.
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
