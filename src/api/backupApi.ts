import { BASE_URL } from './client';

export const backupApi = {
  /** The whole database as a gzipped file. The server checks the admin login and the password. */
  download: async (password: string, signal?: AbortSignal): Promise<Blob> => {
    const token = localStorage.getItem('authToken');
    const response = await fetch(`${BASE_URL}/backup/database`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ password }),
      signal,
    });

    if (!response.ok) {
      if (response.status === 404) throw new Error('The server does not support backups yet. Deploy the latest server.');
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || 'Backup failed.');
    }

    // Rejects if the connection drops part-way, so a partial file is never saved.
    return response.blob().catch(() => {
      throw new Error('The download was interrupted. Please try again.');
    });
  },
};
