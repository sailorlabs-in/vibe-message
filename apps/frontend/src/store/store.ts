import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import type { TypedUseSelectorHook } from 'react-redux';
import { useDispatch, useSelector } from 'react-redux';
import { baseApi } from '@/store/api/baseApi';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  sessionEnded,
  signupUser,
} from '@/store/slices/authSlice';
import type { RootState } from './rootReducer';
import rootReducer from './rootReducer';

/**
 * Clears the RTK Query cache whenever the session changes, so one user never
 * sees data cached for another (login, signup, logout, which account deletion
 * also dispatches, a session the gateway refused to refresh, or a failed `getCurrentUser`).
 */
const sessionListener = createListenerMiddleware();
sessionListener.startListening({
  matcher: isAnyOf(
    loginUser.fulfilled,
    signupUser.fulfilled,
    logoutUser.fulfilled,
    sessionEnded,
    getCurrentUser.rejected
  ),
  effect: (_action, listenerApi) => {
    listenerApi.dispatch(baseApi.util.resetApiState());
  },
});

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore these action types
        ignoredActions: ['persist/PERSIST'],
      },
    })
      .prepend(sessionListener.middleware)
      .concat(baseApi.middleware),
  devTools: import.meta.env.MODE !== 'production',
});

// Enables refetchOnReconnect (and refetchOnFocus where a hook opts in).
setupListeners(store.dispatch);

export type AppDispatch = typeof store.dispatch;

// Export typed hooks
export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

export default store;
