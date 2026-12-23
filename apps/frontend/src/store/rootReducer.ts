import { combineReducers } from '@reduxjs/toolkit';
import authReducer from '@/store/slices/authSlice';
import { baseApi } from '@/store/api/baseApi';

const rootReducer = combineReducers({
  /** Session: the signed-in user (the session itself is in httpOnly cookies). */
  auth: authReducer,
  /** RTK Query cache (`state.api`) for every other server call. */
  [baseApi.reducerPath]: baseApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;
export default rootReducer;
