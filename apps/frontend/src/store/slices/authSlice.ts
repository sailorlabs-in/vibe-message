import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { isAxiosError } from 'axios';
import { api } from '@/utils/api';
import { encryptPassword } from '@/utils/passwordEncryption';
import {
  clearSessionHint,
  hasSessionHint,
  removeLegacyToken,
  runSignOutTasks,
  setSessionHint,
} from '@/utils/session';
import type { User, AuthResponse } from '@/types';

/**
 * Session state only: who is signed in. The session itself lives in httpOnly cookies the
 * gateway sets on login and signup; `vm_session` in localStorage is only a hint that one
 * exists. Every other server call (profile, password, enterprise key, apps, …) goes through
 * RTK Query in `@/store/api`.
 */
interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
  /** The server's `errorCode` for `error`, when it sent one. Branch on this, not on `error`. */
  errorCode: string | null;
}

/** Rejection of the auth thunks: the message to show and the server's error code. */
export interface AuthRejection {
  message: string;
  errorCode?: string;
}

// Older builds kept a Bearer token here; it no longer signs anyone in.
removeLegacyToken();

const initialState: AuthState = {
  user: null,
  loading: hasSessionHint(),
  error: null,
  errorCode: null,
};

/** The server's display message and error code, else `fallback`. */
const rejectionOf = (error: unknown, fallback: string): AuthRejection => {
  if (isAxiosError<{ message?: string; errorCode?: string }>(error)) {
    return {
      message: error.response?.data?.message || fallback,
      errorCode: error.response?.data?.errorCode,
    };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message };
  }
  return { message: fallback };
};

export const loginUser = createAsyncThunk<
  AuthResponse,
  { email: string; password: string; keepMeSignedIn?: boolean },
  { rejectValue: AuthRejection }
>('auth/login', async ({ email, password, keepMeSignedIn = false }, { rejectWithValue }) => {
  try {
    const encrypted = await encryptPassword(password);
    const { data } = await api.post('/auth/login', {
      email,
      password: encrypted,
      keepMeSignedIn,
    });
    const { user } = data.data as AuthResponse;
    setSessionHint();
    return { user };
  } catch (error) {
    return rejectWithValue(rejectionOf(error, 'Login failed'));
  }
});

export const signupUser = createAsyncThunk<
  AuthResponse,
  { name: string; email: string; password: string },
  { rejectValue: AuthRejection }
>('auth/signup', async ({ name, email, password }, { rejectWithValue }) => {
  try {
    const encrypted = await encryptPassword(password);
    const { data } = await api.post('/auth/signup', { name, email, password: encrypted });
    const { user } = data.data as AuthResponse;
    setSessionHint();
    return { user };
  } catch (error) {
    return rejectWithValue(rejectionOf(error, 'Signup failed'));
  }
});

export const getCurrentUser = createAsyncThunk<User, void, { rejectValue: AuthRejection }>(
  'auth/getCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get('/auth/me');
      return data.data as User;
    } catch (error) {
      clearSessionHint();
      return rejectWithValue(rejectionOf(error, 'Failed to fetch user'));
    }
  }
);

/**
 * Signs out: runs the `beforeSignOut` tasks (this browser stops receiving the account's push
 * notifications), then POST /auth/logout clears the cookies (its errors are ignored, the local
 * session ends either way), then the user is cleared and `store.ts` resets the API cache.
 */
export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await runSignOutTasks();
    await api.post('/auth/logout');
  } catch {
    // Signed out locally regardless.
  } finally {
    clearSessionHint();
  }
});

const signedOut = (state: AuthState) => {
  state.user = null;
  state.loading = false;
};

const rejected = (state: AuthState, payload: AuthRejection | undefined, fallback: string) => {
  state.loading = false;
  state.error = payload?.message || fallback;
  state.errorCode = payload?.errorCode ?? null;
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /** The gateway refused to refresh the session (cookies gone). Dispatched by AuthProvider. */
    sessionEnded: signedOut,
    clearError: (state) => {
      state.error = null;
      state.errorCode = null;
    },
    /** Replaces the signed-in user (dispatched by RTK Query account mutations in `accountApi`). */
    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.errorCode = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
      })
      .addCase(loginUser.rejected, (state, action) => {
        rejected(state, action.payload, 'Login failed');
      })
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.errorCode = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
      })
      .addCase(signupUser.rejected, (state, action) => {
        rejected(state, action.payload, 'Signup failed');
      })
      .addCase(getCurrentUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.errorCode = null;
      })
      .addCase(getCurrentUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
      })
      .addCase(getCurrentUser.rejected, (state, action) => {
        rejected(state, action.payload, 'Failed to fetch user');
        state.user = null;
      })
      .addCase(logoutUser.fulfilled, signedOut);
  },
});

export const { sessionEnded, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
