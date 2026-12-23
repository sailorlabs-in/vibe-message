// import React from "react";
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import '@/styles/index.css';
import { Toaster } from 'react-hot-toast';
import store from '@/store/store';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  // <React.StrictMode>
  <Provider store={store}>
    <App />
    <Toaster position="top-right" />
  </Provider>
  // </React.StrictMode>,
);
