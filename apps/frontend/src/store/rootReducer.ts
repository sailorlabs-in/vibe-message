import { combineReducers } from '@reduxjs/toolkit';
import authReducer from '@/store/slices/authSlice';
import appsReducer from '@/store/slices/appsSlice';
import adminReducer from '@/store/slices/adminSlice';
import dripReducer from '@/store/slices/dripSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  apps: appsReducer,
  admin: adminReducer,
  drip: dripReducer,
});

export type RootState = ReturnType<typeof rootReducer>;
export default rootReducer;
