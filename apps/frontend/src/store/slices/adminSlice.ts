import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import ApiRequest from '@/utils/ApiRequest';
import type { User, UserStatus, UserRole } from '@/types';

interface AdminState {
  users: User[];
  loading: boolean;
  error: string | null;
}

const initialState: AdminState = {
  users: [],
  loading: false,
  error: null,
};

// Async thunks
export const fetchAllUsers = createAsyncThunk<
  User[],
  UserStatus | undefined,
  { rejectValue: string }
>('admin/fetchAllUsers', async (status, { rejectWithValue }) => {
  try {
    const url = status ? `/admin/users?status=${status}` : '/admin/users';
    const response = await ApiRequest(url, 'get');
    if (Array.isArray(response?.data)) {
      return response.data;
    }
    if (Array.isArray(response)) {
      return response;
    }
    return [];
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch users');
  }
});

export const updateStatus = createAsyncThunk<
  User,
  { userId: number; status: UserStatus },
  { rejectValue: string }
>('admin/updateStatus', async ({ userId, status }, { rejectWithValue }) => {
  try {
    const response = await ApiRequest(`/admin/users/${userId}/status`, 'patch', { status });
    return response.data;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to update status');
  }
});

export const updateRole = createAsyncThunk<
  User,
  { userId: number; role: UserRole },
  { rejectValue: string }
>('admin/updateRole', async ({ userId, role }, { rejectWithValue }) => {
  try {
    const response = await ApiRequest(`/admin/users/${userId}/role`, 'patch', { role });
    return response.data;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to update role');
  }
});

export const updateAppLimit = createAsyncThunk<
  User,
  { userId: number; appLimit: number | null },
  { rejectValue: string }
>('admin/updateAppLimit', async ({ userId, appLimit }, { rejectWithValue }) => {
  try {
    const response = await ApiRequest(`/admin/users/${userId}/app-limit`, 'patch', { appLimit });
    return response.data;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to update app limit');
  }
});

export const updateCronJobLimit = createAsyncThunk<
  User,
  { userId: number; cronJobLimit: number | null },
  { rejectValue: string }
>('admin/updateCronJobLimit', async ({ userId, cronJobLimit }, { rejectWithValue }) => {
  try {
    const response = await ApiRequest(`/admin/users/${userId}/cron-job-limit`, 'patch', {
      cronJobLimit,
    });
    return response.data;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to update cron job limit');
  }
});

export const updateUserRetentionPermission = createAsyncThunk<
  User,
  { userId: number; canManageRetention: boolean },
  { rejectValue: string }
>(
  'admin/updateUserRetentionPermission',
  async ({ userId, canManageRetention }, { rejectWithValue }) => {
    try {
      const response = await ApiRequest(`/admin/users/${userId}/retention-permission`, 'patch', {
        canManageRetention,
      });
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || 'Failed to update retention permission'
      );
    }
  }
);

export const sendWarning = createAsyncThunk<
  void,
  { userId: number; message: string },
  { rejectValue: string }
>('admin/sendWarning', async ({ userId, message }, { rejectWithValue }) => {
  try {
    await ApiRequest(`/admin/users/${userId}/warn`, 'post', { message });
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to send warning');
  }
});

export const removeUser = createAsyncThunk<
  { userId: number; deletedAppsCount: number },
  number,
  { rejectValue: string }
>('admin/removeUser', async (userId, { rejectWithValue }) => {
  try {
    const response = await ApiRequest(`/admin/users/${userId}`, 'delete');
    return { userId, deletedAppsCount: response.data?.deletedAppsCount || 0 };
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Failed to delete user');
  }
});

export const unregisterAllSystemDevices = createAsyncThunk<void, void, { rejectValue: string }>(
  'admin/unregisterAllSystemDevices',
  async (_, { rejectWithValue }) => {
    try {
      await ApiRequest('/admin/devices', 'delete');
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || 'Failed to unregister all system devices'
      );
    }
  }
);

export const approveEnterpriseKey = createAsyncThunk<User, number, { rejectValue: string }>(
  'admin/approveEnterpriseKey',
  async (userId, { rejectWithValue }) => {
    try {
      const response = await ApiRequest(`/admin/users/${userId}/enterprise-key`, 'post');
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to approve enterprise key');
    }
  }
);

export const revokeEnterpriseKey = createAsyncThunk<User, number, { rejectValue: string }>(
  'admin/revokeEnterpriseKey',
  async (userId, { rejectWithValue }) => {
    try {
      const response = await ApiRequest(`/admin/users/${userId}/enterprise-key`, 'delete');
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to revoke enterprise key');
    }
  }
);

// Slice
const adminSlice = createSlice({
  name: 'admin',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch all users
    builder
      .addCase(fetchAllUsers.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAllUsers.fulfilled, (state, action) => {
        state.loading = false;
        state.users = Array.isArray(action.payload) ? action.payload : [];
      })
      .addCase(fetchAllUsers.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to fetch users';
      });

    // Update status
    builder
      .addCase(updateStatus.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateStatus.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(updateStatus.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to update status';
      });

    // Update app limit
    builder
      .addCase(updateAppLimit.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateAppLimit.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(updateAppLimit.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to update app limit';
      });

    // Update cron job limit
    builder
      .addCase(updateCronJobLimit.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateCronJobLimit.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(updateCronJobLimit.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to update cron job limit';
      });

    // Update retention permission
    builder
      .addCase(updateUserRetentionPermission.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateUserRetentionPermission.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(updateUserRetentionPermission.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to update retention permission';
      });

    // Update role
    builder
      .addCase(updateRole.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateRole.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(updateRole.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to update role';
      });

    // Send warning
    builder
      .addCase(sendWarning.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(sendWarning.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(sendWarning.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to send warning';
      });

    // Remove user
    builder
      .addCase(removeUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(removeUser.fulfilled, (state, action) => {
        state.loading = false;
        state.users = state.users.filter((user) => user.id !== action.payload.userId);
      })
      .addCase(removeUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to delete user';
      });

    // Unregister all system devices
    builder
      .addCase(unregisterAllSystemDevices.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(unregisterAllSystemDevices.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(unregisterAllSystemDevices.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to unregister devices';
      });

    // Approve Enterprise Key
    builder
      .addCase(approveEnterpriseKey.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(approveEnterpriseKey.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(approveEnterpriseKey.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to approve enterprise key';
      });

    // Revoke Enterprise Key
    builder
      .addCase(revokeEnterpriseKey.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(revokeEnterpriseKey.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.users.findIndex((user) => user.id === action.payload.id);
        if (index !== -1) {
          state.users[index] = action.payload;
        }
      })
      .addCase(revokeEnterpriseKey.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to revoke enterprise key';
      });
  },
});

export const { clearError } = adminSlice.actions;
export default adminSlice.reducer;
