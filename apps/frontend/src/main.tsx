import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import App from './App';
import '@/styles/index.css';
import store from '@/store/store';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <Provider store={store}>
    <App />
    <Toaster
      position="bottom-right"
      gutter={10}
      toastOptions={{
        duration: 4000,
        className:
          '!rounded-panel !border !border-line !bg-surface !text-ink !shadow-pop !text-sm !font-medium !px-4 !py-3',
        success: { iconTheme: { primary: 'rgb(var(--c-ok))', secondary: 'rgb(var(--c-surface))' } },
        error: {
          duration: 6000,
          iconTheme: { primary: 'rgb(var(--c-bad))', secondary: 'rgb(var(--c-surface))' },
        },
      }}
    />
  </Provider>
);
