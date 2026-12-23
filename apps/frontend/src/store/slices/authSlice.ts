import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { isAxiosError } from 'axios';
import { api } from '@/utils/api';
import type { User, AuthResponse } from '@/types';

/**
 * Session state only: who is signed in and their token. Every other server call
 * (profile, password, enterprise key, apps, …) goes through RTK Query in `@/store/api`.
 */
interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: localStorage.getItem('token'),
  loading: !!localStorage.getItem('token'),
  error: null,
};

/** The server's display message (`error.response.data.message`), else `fallback`. */
const messageOf = (error: unknown, fallback: string): string => {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
};

export const loginUser = createAsyncThunk<
  AuthResponse,
  { email: string; password: string },
  { rejectValue: string }
>('auth/login', async ({ email, password }, { rejectWithValue }) => {
  try {
    const { data } = await api.post('/auth/login', { email, password });
    const { token, user } = data.data as AuthResponse;
    localStorage.setItem('token', token);
    return { token, user };
  } catch (error) {
    return rejectWithValue(messageOf(error, 'Login failed'));
  }
});

export const signupUser = createAsyncThunk<
  AuthResponse,
  { name: string; email: string; password: string },
  { rejectValue: string }
>('auth/signup', async ({ name, email, password }, { rejectWithValue }) => {
  try {
    const { data } = await api.post('/auth/signup', { name, email, password });
    const { token, user } = data.data as AuthResponse;
    localStorage.setItem('token', token);
    return { token, user };
  } catch (error) {
    return rejectWithValue(messageOf(error, 'Signup failed'));
  }
});

export const getCurrentUser = createAsyncThunk<User, void, { rejectValue: string }>(
  'auth/getCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get('/auth/me');
      return data.data as User;
    } catch (error) {
      return rejectWithValue(messageOf(error, 'Failed to fetch user'));
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logoutUser: (state) => {
      state.user = null;
      state.token = null;
      localStorage.removeItem('token');
    },
    clearError: (state) => {
      state.error = null;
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
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Login failed';
      })
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Signup failed';
      })
      .addCase(getCurrentUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getCurrentUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
      })
      .addCase(getCurrentUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to fetch user';
        state.user = null;
        state.token = null;
        localStorage.removeItem('token');
      });
  },
});

export const { logoutUser, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
