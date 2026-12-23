import { combineReducers } from '@reduxjs/toolkit';
import authReducer from '@/store/slices/authSlice';
import { baseApi } from '@/store/api/baseApi';

const rootReducer = combineReducers({
  /** Session: signed-in user and token. */
  auth: authReducer,
  /** RTK Query cache (`state.api`) for every other server call. */
  [baseApi.reducerPath]: baseApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;
export default rootReducer;
